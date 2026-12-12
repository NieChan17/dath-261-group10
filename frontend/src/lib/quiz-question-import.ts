import { selectedOptionIndices, validateQuestionDraft, type QuestionDraft } from "@/lib/instructor-quiz";

export type ImportedQuestion = Omit<QuestionDraft, "id">;
export interface ImportError { row: number; column?: string; message: string }
export interface ImportSheet { name: string; rows: unknown[][]; errors?: ImportError[] }
export interface ImportRow { row: number; question: ImportedQuestion }
export interface ImportResult {
  rows: ImportRow[];
  errors: ImportError[];
  questionCount: number;
  blankRowCount: number;
}

export const MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024;
const REQUIRED_COLUMNS = ["question", "correct"];
const OPTION_COLUMNS = ["a", "b", "c", "d"];
const OPTIONAL_COLUMNS = [...OPTION_COLUMNS, "type", "points", "explanation"];
const FIELD_COLUMNS: Record<string, string> = {
  prompt: "Question", correct: "Correct", points: "Points", options: "A–D",
  "options-0": "A", "options-1": "B", "options-2": "C", "options-3": "D",
};
const isBlank = (value: unknown) => value === null || value === undefined || (typeof value === "string" && !value.trim());
const isBlankRow = (row: unknown[]) => row.every(isBlank);

function textCell(value: unknown): string | undefined {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return undefined;
}

function columnLetter(index: number): string {
  let name = "";
  for (let value = index + 1; value > 0; value = Math.floor((value - 1) / 26)) {
    name = String.fromCharCode(65 + (value - 1) % 26) + name;
  }
  return name;
}

export async function readQuestionImportFile(file: File): Promise<ImportSheet[]> {
  if (!/\.(csv|xlsx)$/i.test(file.name)) throw new Error("Choose a .csv or .xlsx file. Other formats are not supported.");
  if (file.size === 0) throw new Error("The selected file is empty.");
  if (file.size > MAX_IMPORT_FILE_BYTES) throw new Error("Choose a file no larger than 10 MiB.");
  if (/\.csv$/i.test(file.name)) {
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    } catch {
      throw new Error("Could not read this CSV as UTF-8. Save it as CSV UTF-8 and try again.");
    }
    const { default: Papa } = await import("papaparse");
    const parsed = Papa.parse<string[]>(text, { delimiter: ",", skipEmptyLines: false, dynamicTyping: false });
    return [{
      name: "CSV",
      rows: parsed.data,
      errors: parsed.errors.map((error) => ({ row: (error.row ?? 0) + 1, message: error.message })),
    }];
  }
  try {
    const { default: readExcelFile } = await import("read-excel-file/browser");
    const sheets = await readExcelFile(file, { trim: false });
    if (!sheets.length) throw new Error("The workbook contains no worksheets.");
    return sheets.map(({ sheet, data }) => ({ name: sheet, rows: data }));
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Invalid workbook data.";
    throw new Error(`Could not read this XLSX workbook. ${detail}`);
  }
}

export function validateQuestionImportSheet(sheet: ImportSheet, defaultPoints = "1"): ImportResult {
  const errors: ImportError[] = [...(sheet.errors || [])];
  const rows: ImportRow[] = [];
  const blankRowCount = sheet.rows.filter(isBlankRow).length;
  const headerIndex = sheet.rows.findIndex((row) => !isBlankRow(row));
  if (headerIndex === -1) {
    errors.push({ row: 1, message: "No header or question rows were found." });
    return { rows: [], errors, questionCount: 0, blankRowCount };
  }
  const headers = sheet.rows[headerIndex].map((cell, index) => {
    const value = textCell(cell);
    if (value === undefined) errors.push({ row: headerIndex + 1, column: columnLetter(index), message: "Headers must be text or numbers, not dates, booleans, or objects." });
    return value?.replace(/^\uFEFF/, "").trim().toLowerCase() || "";
  });
  const columns = new Map<string, number>();
  headers.forEach((header, index) => {
    if (!header) return;
    if (![...REQUIRED_COLUMNS, ...OPTIONAL_COLUMNS].includes(header)) {
      errors.push({ row: headerIndex + 1, column: columnLetter(index), message: `Unknown column "${header}".` });
    }
    if (columns.has(header)) errors.push({ row: headerIndex + 1, column: columnLetter(index), message: `Duplicate column "${header}".` });
    else columns.set(header, index);
  });
  REQUIRED_COLUMNS.forEach((header) => {
    if (!columns.has(header)) errors.push({ row: headerIndex + 1, column: header === "question" ? "Question" : header.toUpperCase(), message: `Missing required column "${header}".` });
  });
  let questionCount = 0;
  for (let index = headerIndex + 1; index < sheet.rows.length; index += 1) {
    const source = sheet.rows[index];
    if (isBlankRow(source)) continue;
    questionCount += 1;
    const row = index + 1;
    const invalidColumns = new Set<string>();
    const declaredType = textCell(source[columns.get("type") ?? -1])?.trim().toLowerCase();
    const cells = source.map((cell, cellIndex) => {
      const header = headers[cellIndex];
      const value = header === "correct" && declaredType === "true_false" && typeof cell === "boolean"
        ? String(cell) : textCell(cell);
      if (value === undefined) {
        invalidColumns.add(header);
        errors.push({ row, column: header || columnLetter(cellIndex), message: "Use text or a finite number in this column." });
      } else if (!isBlank(cell) && !headers[cellIndex]) {
        errors.push({ row, column: columnLetter(cellIndex), message: "Unexpected value in a column without a header." });
      }
      return value ?? "";
    });
    const value = (header: string) => cells[columns.get(header) ?? -1] ?? "";
    if (invalidColumns.has("type")) continue;
    const type = value("type").trim().toLowerCase();
    if (type !== "" && type !== "multiple_choice" && type !== "true_false" && type !== "multiple_answers") {
      errors.push({ row, column: "Type", message: "Use multiple_choice, true_false, or multiple_answers." });
      continue;
    }

    const answer = value("correct").trim().toUpperCase();
    const letters = answer.split(",").map((letter) => letter.trim());
    const options = type === "true_false" ? ["True", "False"] : OPTION_COLUMNS.map(value);
    const question: ImportedQuestion = {
      prompt: value("question"),
      options,
      questionType: type || undefined,
      points: value("points").trim() ? value("points") : defaultPoints,
      explanation: value("explanation"),
    };

    let answerFormatError = "";
    if (type === "multiple_answers") {
      if (letters.some((letter) => !/^[A-D]$/.test(letter))) {
        answerFormatError = "Use comma-separated letters A–D, for example A,C.";
      } else {
        question.correctOptionIndices = letters.map((letter) => "ABCD".indexOf(letter));
      }
    } else if (type === "true_false") {
      if (answer === "TRUE" || answer === "FALSE") question.correctOptionIndex = answer === "TRUE" ? 0 : 1;
      else answerFormatError = "Use True or False.";
    } else if (/^[A-D]$/.test(answer)) {
      question.correctOptionIndex = "ABCD".indexOf(answer);
    } else {
      answerFormatError = "Use exactly one letter: A, B, C, or D.";
    }

    const issues = validateQuestionDraft(question);
    if (answerFormatError) issues.correct = answerFormatError;
    for (const [field, message] of Object.entries(issues)) {
      const column = FIELD_COLUMNS[field];
      if (!invalidColumns.has(column.toLowerCase())) errors.push({ row, column, message });
    }
    rows.push({ row, question });
  }
  if (!questionCount) errors.push({ row: headerIndex + 1, message: "No question rows were found below the header." });
  return { rows: errors.length ? [] : rows, errors, questionCount, blankRowCount };
}

export function isUntouchedQuestionPlaceholder(question: QuestionDraft): boolean {
  return question.prompt === "" && question.options.length === 4 && question.options.every((option) => option === "") &&
    !selectedOptionIndices(question).length && question.points === "1" && (question.explanation === "" || question.explanation === undefined);
}

export function appendImportedQuestions(existing: QuestionDraft[], incoming: ImportedQuestion[], replacePlaceholder: boolean): QuestionDraft[] {
  if (incoming.some((question) => Object.keys(validateQuestionDraft(question)).length)) {
    throw new Error("Imported questions are invalid. Review and validate the complete import first.");
  }
  if (!incoming.length) return existing;
  const imported = incoming.map((question): QuestionDraft => ({
    ...question, id: crypto.randomUUID(), options: [...question.options], correctOptionIndices: question.correctOptionIndices?.slice(),
  }));
  const base = replacePlaceholder && existing.length === 1 && isUntouchedQuestionPlaceholder(existing[0]) ? [] : existing;
  return [...base, ...imported];
}
