import { apiClient, ApiError } from "@/lib/api";
import { getCourseById, type BackendCourseDetail } from "@/lib/api/courses";
import type { Chapter, Lesson } from "@/types/course";

type OrderedRow = { id: string; orderIndex: number };
type DraftRow = { id: string };
type PendingCreate = { scope: string; orderIndex: number; matches: (row: OrderedRow) => boolean };

export function createBuilderJournal(initial: Chapter[]) {
  return {
    ids: new Map<string, string>(),
    known: new Set(initial.flatMap(({ id, lessons }) => [id, ...lessons.map((lesson) => lesson.id)])),
    pending: new Map<string, PendingCreate>(),
    pendingParents: new Map<string, string>(),
  };
}

export type BuilderJournal = ReturnType<typeof createBuilderJournal>;
export type SaveStep = <T>(message: string, request: () => Promise<T>) => Promise<T>;

export function serverId(journal: BuilderJournal, id: string) {
  return journal.ids.get(id) ?? id;
}

export function curriculumFields(chapters: Chapter[]) {
  return chapters.map(({ id, title, lessons }) => ({
    id, title, lessons: lessons.map((lesson) => ({ id: lesson.id, title: lesson.title, durationMinutes: lesson.durationMinutes ?? 0 })),
  }));
}

export async function writeBuilder<T>(method: "POST" | "PUT" | "DELETE", path: string, body?: object) {
  const response = await apiClient<{ success: boolean; data: T }>(`/v1/${path}`, {
    method,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.success) throw new Error("The server did not confirm the change.");
  return response.data;
}

// Use individual non-negative order updates. The section reorder endpoint temporarily
// writes negative indexes, which the database rejects. Lessons have no bulk endpoint.
export async function syncOrdered<D extends DraftRow, R extends OrderedRow>(options: {
  label: string;
  scope: string;
  desired: D[];
  current: R[];
  journal: BuilderJournal;
  step: SaveStep;
  create: (draft: D, orderIndex: number) => Promise<{ id: string }>;
  fromDraft: (draft: D, id: string, orderIndex: number) => R;
  same: (draft: D, row: R) => boolean;
  update: (id: string, draft: D) => Promise<unknown>;
  reorder: (id: string, orderIndex: number) => Promise<unknown>;
  remove: (id: string) => Promise<unknown>;
  uniqueOrder?: boolean;
  preserveOrder?: boolean;
}) {
  const { label, scope, desired, journal, step } = options;
  const rows = new Map(options.current.map((row) => [row.id, { ...row }]));
  const remember = (draftId: string, id: string) => {
    journal.ids.set(draftId, id);
    journal.known.add(id);
    journal.pending.delete(draftId);
  };
  for (const [draftId, pending] of Array.from(journal.pending)) {
    if (pending.scope !== scope) continue;
    const found = Array.from(rows.values()).find((row) => row.orderIndex === pending.orderIndex && pending.matches(row));
    if (found) remember(draftId, found.id);
  }
  if (Array.from(rows.keys()).some((id) => !journal.known.has(id))) {
    throw new Error(`${label} changed on the server. Reload the editor before saving these changes.`);
  }

  const desiredIds = new Set(desired.map(({ id }) => serverId(journal, id)));
  for (const id of Array.from(rows.keys())) {
    if (desiredIds.has(id)) continue;
    await step(`${label} deleted`, () => options.remove(id));
    rows.delete(id);
  }
  let nextOrder = Math.max(desired.length, ...Array.from(rows.values(), ({ orderIndex }) => orderIndex)) + 1;
  for (const draft of desired) {
    const id = serverId(journal, draft.id);
    const row = rows.get(id);
    if (row) {
      if (!options.same(draft, row)) await step(`${label} updated`, () => options.update(id, draft));
      continue;
    }
    if (journal.known.has(id)) throw new Error(`${label} was removed on the server. Reload the editor before saving.`);
    const pending = journal.pending.get(draft.id);
    if (pending && options.uniqueOrder === false) {
      throw new Error(`The previous ${label.toLowerCase()} create could not be confirmed. Reload to check the saved records before adding it again.`);
    }
    const orderIndex = pending?.orderIndex ?? nextOrder++;
    nextOrder = Math.max(nextOrder, orderIndex + 1);
    if (Array.from(rows.values()).some((item) => item.orderIndex === orderIndex)) {
      throw new Error(`${label} order changed on the server. Reload before retrying.`);
    }
    journal.pending.set(draft.id, {
      scope, orderIndex, matches: (candidate) => options.same(draft, candidate as R),
    });
    try {
      const created = await step(`${label} created`, async () => {
        const result = await options.create(draft, orderIndex);
        if (!result?.id) throw new Error("The create response did not include an ID.");
        return result;
      });
      remember(draft.id, created.id);
      rows.set(created.id, options.fromDraft(draft, created.id, orderIndex));
    } catch (err) {
      if (err instanceof ApiError && err.status >= 400 && err.status < 500 && !pending) journal.pending.delete(draft.id);
      throw err;
    }
  }

  if (options.preserveOrder && desired.length === options.current.length &&
      desired.every(({ id }, index) => serverId(journal, id) === options.current[index].id)) return;

  for (const [index, draft] of desired.map((item, index) => [index, item] as const)) {
    const id = serverId(journal, draft.id);
    const row = rows.get(id)!;
    const orderIndex = index + 1;
    if (row.orderIndex === orderIndex) continue;
    const occupant = options.uniqueOrder === false ? undefined : Array.from(rows.values()).find((item) => item.orderIndex === orderIndex);
    if (occupant) {
      const temporaryOrder = Math.max(...Array.from(rows.values(), (item) => item.orderIndex), nextOrder) + 1;
      await step(`${label} order staged`, () => options.reorder(occupant.id, temporaryOrder));
      occupant.orderIndex = temporaryOrder;
    }
    await step(`${label} order updated`, () => options.reorder(id, orderIndex));
    row.orderIndex = orderIndex;
  }
}

export async function saveCurriculum(
  courseId: string, chapters: Chapter[], journal: BuilderJournal, step: SaveStep, remote?: BackendCourseDetail,
) {
  const course = remote ?? (await getCourseById(courseId)).data;
  const sections = new Map(course.sections.map((section) => [section.id, section]));
  await syncOrdered<Chapter, OrderedRow & { title: string }>({
    label: "Chapter", scope: courseId, desired: chapters,
    current: course.sections.map(({ id, title, orderIndex }) => ({ id, title, orderIndex })), journal, step,
    create: ({ title }, orderIndex) => writeBuilder<{ id: string }>("POST", `courses/${courseId}/sections`, { title: title.trim(), orderIndex }),
    fromDraft: ({ title }, id, orderIndex) => ({ title: title.trim(), id, orderIndex }),
    same: (draft, row) => draft.title.trim() === row.title,
    update: (id, { title }) => writeBuilder("PUT", `sections/${id}`, { title: title.trim() }),
    reorder: (id, orderIndex) => writeBuilder("PUT", `sections/${id}`, { orderIndex }),
    remove: (id) => writeBuilder("DELETE", `sections/${id}`),
  });
  for (const chapter of chapters) {
    const chapterId = serverId(journal, chapter.id);
    const unique = new Map(sections.get(chapterId)?.lessons.map((lesson) => [lesson.id, lesson]));
    const lessonFields = ({ title, durationMinutes }: Chapter["lessons"][number]) => ({
      title: title.trim(), durationMinutes: durationMinutes ?? 0,
    });
    await syncOrdered<Lesson, OrderedRow & { title: string; durationMinutes: number }>({
      label: "Lesson", scope: chapterId, desired: chapter.lessons,
      current: Array.from(unique.values(), ({ id, title, durationMinutes, orderIndex }) => ({ id, title, durationMinutes, orderIndex })), journal, step,
      create: (lesson, orderIndex) => writeBuilder<{ id: string }>("POST", `sections/${chapterId}/lessons`,
        { ...lessonFields(lesson), contentType: "text", orderIndex }),
      fromDraft: (lesson, id, orderIndex) => ({ ...lessonFields(lesson), id, orderIndex }),
      same: (draft, row) =>
        draft.title.trim() === row.title && (draft.durationMinutes ?? 0) === row.durationMinutes,
      update: (id, lesson) => writeBuilder("PUT", `lessons/${id}`, lessonFields(lesson)),
      reorder: (id, orderIndex) => writeBuilder("PUT", `lessons/${id}`, { orderIndex }),
      remove: (id) => writeBuilder("DELETE", `lessons/${id}`),
    });
  }
}
