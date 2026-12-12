import { getAssignmentDetail, getAssignmentsList, type FileAssignmentDetail } from "@/lib/api/assignments";
import type { BackendCourseDetail } from "@/lib/api/courses";
import { getQuizDetail, type QuizQuestionDto } from "@/lib/api/quizzes";
import type { AssignmentDraft, AssignmentDrafts } from "@/lib/instructor-assignment";
import type { InstructorQuizDraft, QuestionDraft } from "@/lib/instructor-quiz";

export type QuizRecord = Omit<Awaited<ReturnType<typeof getQuizDetail>>["data"], "questions"> & {
  questions: (QuizQuestionDto & { correctAnswer?: string; explanation?: string | null })[];
};

export type LessonQuiz = { record: QuizRecord; draft: InstructorQuizDraft | null };

export interface BuilderAssessments {
  quizzes: InstructorQuizDraft[];
  assignments: AssignmentDrafts;
  quizLimits: Record<string, { message: string; titles: string[] }>;
  quizRecords: Record<string, LessonQuiz[]>;
  assignmentRecords: Record<string, FileAssignmentDetail>;
}

function localDateTime(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export function assignmentToDraft(data: FileAssignmentDetail): AssignmentDraft {
  return {
    id: data.id, title: data.title, description: data.description ?? "",
    allowedFileTypes: data.allowedFileTypes.join(", "), maxFileSizeMb: String(data.maxFileSizeMb),
    dueDate: localDateTime(data.dueDate), totalPoints: String(data.totalPoints), passScore: String(data.passScore),
    rubrics: data.rubrics.map(({ id, criterionName, description, maxPoints }) => ({
      id, criterionName, description: description ?? "", maxPoints: String(maxPoints),
    })),
  };
}

// Quiz scoring splits the saved key on commas only when the submitted answer is an array.
export function quizAnswerParts(answer: string, multiple: boolean): string[] {
  return (multiple ? answer.split(",") : [answer]).map((value) => value.trim().toLowerCase()).sort();
}

function questionToDraft(question: QuizRecord["questions"][number]): QuestionDraft | null {
  const { options, correctAnswer, questionType } = question;
  const multiple = questionType === "multiple_answers";
  if ((!multiple && questionType !== "multiple_choice" && questionType !== "single_choice" && questionType !== "true_false") ||
      options.length !== (questionType === "true_false" ? 2 : 4) ||
      !options.every((option): option is string => typeof option === "string") ||
      !correctAnswer) return null;
  const answers = quizAnswerParts(correctAnswer, multiple);
  if (answers.some((answer) => !answer) || new Set(answers).size !== answers.length || (multiple && answers.length < 2)) return null;
  const normalizedOptions = options.map((option) => option.trim().toLowerCase());
  const selected = answers.map((answer) => {
    const index = normalizedOptions.indexOf(answer);
    return index === normalizedOptions.lastIndexOf(answer) ? index : -1;
  });
  if (selected.includes(-1)) return null;
  return {
    id: question.id, prompt: question.prompt, options: [...options], questionType,
    ...(multiple ? { correctOptionIndices: selected } : { correctOptionIndex: selected[0] }),
    points: String(question.points), explanation: question.explanation ?? "",
  };
}

export async function readBuilderAssessments(course: BackendCourseDetail): Promise<BuilderAssessments> {
  const assignments = (await getAssignmentsList()).data.filter((assignment) => assignment.course.id === course.id);
  const quizPlacements = new Map(course.sections.flatMap((chapter) => chapter.lessons.flatMap((lesson) => lesson.quiz
    ? [[lesson.quiz.id, { kind: "lesson", chapterId: chapter.id, lessonId: lesson.id }] as const]
    : [])));
  const result: BuilderAssessments = { quizzes: [], assignments: {}, quizLimits: {}, quizRecords: {}, assignmentRecords: {} };
  for (const { id, lesson } of assignments) {
    if (result.assignmentRecords[lesson.id]) throw new Error("A lesson has multiple assignments. The builder requires one assignment per lesson.");
    const { data } = await getAssignmentDetail(id);
    result.assignmentRecords[lesson.id] = data;
    result.assignments[lesson.id] = assignmentToDraft(data);
  }
  for (const [quizId, placement] of Array.from(quizPlacements)) {
    const { data } = await getQuizDetail(quizId);
    const record = data as QuizRecord;
    const questions = record.questions.map(questionToDraft);
    const draft = questions.every((question): question is QuestionDraft => question !== null) ? {
      id: quizId, courseId: course.id, title: data.title, placement,
      settings: {
        timeLimitMinutes: data.timeLimitMinutes === null ? "" : String(data.timeLimitMinutes),
        availableFrom: "", availableUntil: "", gradingMethod: "highest" as const,
        unlimitedAttempts: data.maxAttempts == null, maxAttempts: String(data.maxAttempts ?? 1),
      },
      questions,
    } : null;
    (result.quizRecords[placement.lessonId] ??= []).push({ draft, record });
  }
  for (const [lessonId, entries] of Object.entries(result.quizRecords)) {
    if (entries.length === 1 && entries[0].draft) result.quizzes.push(entries[0].draft);
    else result.quizLimits[lessonId] = {
      titles: entries.map(({ record }) => record.title),
      message: entries.length > 1
        ? "This lesson has multiple saved quizzes. The builder can edit one quiz per lesson."
        : "The saved quiz uses an answer format this editor cannot represent.",
    };
  }
  return result;
}

export function savedQuizDrafts(quizzes: InstructorQuizDraft[]) {
  return quizzes.filter(({ placement }) => placement.kind === "lesson").map(({ defaultPoints, ...quiz }) => ({
    ...quiz, settings: { ...quiz.settings, availableFrom: "", availableUntil: "", gradingMethod: "highest" as const },
  }));
}
