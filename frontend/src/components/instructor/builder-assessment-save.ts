import { ApiError } from "@/lib/api";
import { getCourseById } from "@/lib/api/courses";
import { assignmentDueDate, assignmentFileTypes, type AssignmentDraft, type AssignmentDrafts, type RubricDraft } from "@/lib/instructor-assignment";
import { selectedOptionIndices, type InstructorQuizDraft, type QuestionDraft } from "@/lib/instructor-quiz";
import type { Chapter } from "@/types/course";
import { assignmentToDraft, quizAnswerParts, readBuilderAssessments, type BuilderAssessments, type QuizRecord } from "./builder-assessment-data";
import { serverId, syncOrdered, writeBuilder, type BuilderJournal, type SaveStep } from "./builder-curriculum";

type Ordered = { id: string; orderIndex: number };

export function rememberAssessments(journal: BuilderJournal, source: BuilderAssessments) {
  for (const entries of Object.values(source.quizRecords)) for (const { record } of entries) {
    journal.known.add(record.id);
    for (const question of record.questions) journal.known.add(question.id);
  }
  for (const assignment of Object.values(source.assignmentRecords)) {
    journal.known.add(assignment.id);
    for (const rubric of assignment.rubrics) journal.known.add(rubric.id);
  }
}

// Creation is keyed by the draft ID until the server confirms the new record ID.
// The parent APIs allow one assessment per lesson but have no idempotency key.
async function syncAssessment<T extends object>(
  label: string, lessonId: string, draftId: string | undefined, wanted: T | undefined,
  existing: { id: string; fields: T } | undefined, resource: "quizzes" | "assignments",
  journal: BuilderJournal, step: SaveStep,
) {
  const signature = wanted ? JSON.stringify(wanted) : "";
  if (existing && !journal.known.has(existing.id)) {
    if (!draftId || journal.pendingParents.get(draftId) !== JSON.stringify(existing.fields)) {
      throw new Error(`${label} changed on the server. Reload before saving it.`);
    }
    journal.ids.set(draftId, existing.id);
    journal.known.add(existing.id);
    journal.pendingParents.delete(draftId);
  }
  if (existing && (!draftId || serverId(journal, draftId) !== existing.id)) {
    const removed = existing.id;
    await step(`${label} deleted`, () => writeBuilder("DELETE", `${resource}/${removed}`));
    existing = undefined;
  }
  if (!draftId || !wanted) return;
  if (existing) {
    const id = existing.id;
    if (signature !== JSON.stringify(existing.fields)) {
      await step(`${label} updated`, () => writeBuilder("PUT", `${resource}/${id}`, wanted));
    }
    return id;
  }
  if (journal.known.has(serverId(journal, draftId))) {
    throw new Error(`${label} was removed on the server. Reload before saving it.`);
  }
  if (journal.pendingParents.has(draftId)) {
    throw new Error(`The previous ${label.toLowerCase()} create could not be confirmed. Reload to check before adding it again.`);
  }
  journal.pendingParents.set(draftId, signature);
  try {
    const created = await step(`${label} created`, async () => {
      const result = await writeBuilder<{ id: string }>("POST", `lessons/${lessonId}/${resource}`, wanted);
      if (!result?.id) throw new Error("The create response did not include an ID.");
      return result;
    });
    journal.ids.set(draftId, created.id);
    journal.known.add(created.id);
    journal.pendingParents.delete(draftId);
    return created.id;
  } catch (err) {
    if (err instanceof ApiError && err.status >= 400 && err.status < 500) journal.pendingParents.delete(draftId);
    throw err;
  }
}

function quizFields(draft: InstructorQuizDraft) {
  return {
    title: draft.title.trim(),
    timeLimitMinutes: draft.settings.timeLimitMinutes ? Number(draft.settings.timeLimitMinutes) : null,
    maxAttempts: draft.settings.unlimitedAttempts ? null : Number(draft.settings.maxAttempts),
  };
}

function questionFields(draft: QuestionDraft) {
  const options = draft.options.map((option) => option.trim());
  const selected = selectedOptionIndices(draft);
  return {
    questionType: draft.questionType ?? "multiple_choice",
    prompt: draft.prompt.trim(), options, points: Number(draft.points),
    correctAnswer: options.filter((_, index) => selected.includes(index)).join(","),
    explanation: draft.explanation?.trim() || "",
  };
}

async function saveQuestions(quizId: string, title: string, quiz: InstructorQuizDraft, record: QuizRecord | undefined, journal: BuilderJournal, step: SaveStep) {
  type QuestionRow = QuizRecord["questions"][number];
  const current = record?.questions ?? [];
  const byId = new Map(current.map((row) => [row.id, row]));

  function changes(draft: QuestionDraft, row: QuestionRow) {
    const fields = questionFields(draft);
    const patch: Partial<typeof fields> = {};
    if (fields.questionType !== row.questionType) patch.questionType = fields.questionType;
    if (draft.prompt !== row.prompt && fields.prompt !== row.prompt) patch.prompt = fields.prompt;
    if (fields.points !== row.points) patch.points = fields.points;
    if (draft.explanation !== (row.explanation ?? "") && fields.explanation !== (row.explanation ?? "")) patch.explanation = fields.explanation;
    const options = fields.options.map((option, index) => draft.options[index] === row.options[index] ? draft.options[index] : option);
    if (JSON.stringify(options) !== JSON.stringify(row.options)) patch.options = options;
    const multiple = fields.questionType === "multiple_answers";
    if (patch.questionType || JSON.stringify(quizAnswerParts(fields.correctAnswer, multiple)) !==
        JSON.stringify(quizAnswerParts(row.correctAnswer ?? "", multiple))) patch.correctAnswer = fields.correctAnswer;
    return patch;
  }

  await syncOrdered<QuestionDraft, QuestionRow>({
    label: `Question in "${title}"`, scope: quizId, desired: quiz.questions, current, journal, step,
    preserveOrder: true,
    create: (draft, orderIndex) => writeBuilder<{ id: string }>("POST", `quizzes/${quizId}/questions`, {
      ...questionFields(draft), orderIndex,
    }),
    fromDraft: (draft, id, orderIndex) => ({ id, orderIndex, ...questionFields(draft) }),
    same: (draft, row) => Object.keys(changes(draft, row)).length === 0,
    update: (id, draft) => writeBuilder("PUT", `quizzes/questions/${id}`, changes(draft, byId.get(id)!)),
    reorder: (id, orderIndex) => writeBuilder("PUT", `quizzes/questions/${id}`, { orderIndex }),
    remove: (id) => writeBuilder("DELETE", `quizzes/questions/${id}`),
  });
}

function assignmentFields(draft: AssignmentDraft, existing?: { timestamp: string | null; display: string }) {
  return {
    title: draft.title.trim(), description: draft.description.trim(),
    totalPoints: Number(draft.totalPoints), passScore: Number(draft.passScore),
    maxFileSizeMb: Number(draft.maxFileSizeMb), allowedFileTypes: assignmentFileTypes(draft.allowedFileTypes),
    dueDate: existing && existing.display === draft.dueDate ? existing.timestamp : assignmentDueDate(draft.dueDate)?.toISOString() ?? null,
  };
}

function rubricFields(draft: RubricDraft) {
  return { criterionName: draft.criterionName.trim(), description: draft.description.trim(), maxPoints: Number(draft.maxPoints) };
}

async function saveRubrics(assignmentId: string, title: string, draft: AssignmentDraft, record: BuilderAssessments["assignmentRecords"][string] | undefined, journal: BuilderJournal, step: SaveStep) {
  type RubricRow = Ordered & ReturnType<typeof rubricFields>;
  await syncOrdered<RubricDraft, RubricRow>({
    label: `Rubric criterion in "${title}"`, scope: assignmentId, desired: draft.rubrics ?? [], journal, step,
    uniqueOrder: false,
    current: (record?.rubrics ?? []).map(({ id, orderIndex, criterionName, description, maxPoints }) => ({
      id, orderIndex, criterionName, description: description ?? "", maxPoints,
    })),
    create: (rubric, orderIndex) => writeBuilder<{ id: string }>("POST", `assignments/${assignmentId}/rubrics`, { ...rubricFields(rubric), orderIndex }),
    fromDraft: (rubric, id, orderIndex) => ({ id, orderIndex, ...rubricFields(rubric) }),
    same: (rubric, row) => {
      const fields = rubricFields(rubric);
      return fields.criterionName === row.criterionName && fields.description === row.description && fields.maxPoints === row.maxPoints;
    },
    update: (id, rubric) => writeBuilder("PUT", `assignments/rubrics/${id}`, rubricFields(rubric)),
    reorder: (id, orderIndex) => writeBuilder("PUT", `assignments/rubrics/${id}`, { orderIndex }),
    remove: (id) => writeBuilder("DELETE", `assignments/rubrics/${id}`),
  });
}

export async function saveBuilderAssessments(
  courseId: string, chapters: Chapter[], quizzes: InstructorQuizDraft[], assignments: AssignmentDrafts,
  journal: BuilderJournal, step: SaveStep,
) {
  const { data: course } = await getCourseById(courseId);
  const source = await readBuilderAssessments(course);
  const lessonTypes = new Map(course.sections.flatMap((section) => section.lessons.map((lesson) => [lesson.id, lesson.contentType])));
  for (const lesson of chapters.flatMap((chapter) => chapter.lessons)) {
    const lessonId = serverId(journal, lesson.id);
    const quiz = quizzes.find(({ placement }) => placement.kind === "lesson" && placement.lessonId === lesson.id);
    const assignment = assignments[lesson.id];
    if (source.quizLimits[lessonId] && quiz) throw new Error(`Quiz in "${lesson.title}" cannot be edited. Reload to review the server format.`);
    if (!source.quizLimits[lessonId]) {
      const entry = source.quizRecords[lessonId]?.[0];
      const label = `Quiz in "${lesson.title}"`;
      const fields = quiz ? quizFields(quiz) : undefined;
      // POST defaults a null time limit to 15 minutes. PUT can explicitly clear it.
      const createFields = !entry && fields?.timeLimitMinutes === null ? { ...fields, timeLimitMinutes: 15 } : fields;
      const id = await syncAssessment(label, lessonId, quiz?.id, createFields,
        entry?.draft ? { id: entry.record.id, fields: quizFields(entry.draft) } : undefined, "quizzes", journal, step);
      if (id && quiz) {
        if (createFields !== fields) await step(`${label} time limit cleared`, () => writeBuilder("PUT", `quizzes/${id}`, { timeLimitMinutes: null }));
        await saveQuestions(id, quiz.title, quiz, entry?.record.id === id ? entry.record : undefined, journal, step);
      }
    }
    const record = source.assignmentRecords[lessonId];
    const date = record ? { timestamp: record.dueDate, display: assignmentToDraft(record).dueDate } : undefined;
    const assignmentId = await syncAssessment(`Assignment in "${lesson.title}"`, lessonId, assignment?.id,
      assignment ? assignmentFields(assignment, date) : undefined,
      record ? { id: record.id, fields: assignmentFields(assignmentToDraft(record), date) } : undefined,
      "assignments", journal, step);
    if (assignmentId && assignment) {
      await saveRubrics(assignmentId, assignment.title, assignment, record?.id === assignmentId ? record : undefined, journal, step);
    }
    const originalType = lessonTypes.get(lessonId);
    const hasQuiz = !!quiz || !!source.quizLimits[lessonId];
    const replacementType = originalType === "quiz" && !hasQuiz ? (assignment ? "assignment" : "text")
      : originalType === "assignment" && !assignment ? (hasQuiz ? "quiz" : "text") : undefined;
    if (replacementType) await step(`Lesson type updated for "${lesson.title}"`,
      () => writeBuilder("PUT", `lessons/${lessonId}`, { contentType: replacementType }));
  }
}
