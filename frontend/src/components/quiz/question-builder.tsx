"use client";

import { selectedOptionIndices, validPoints } from "@/lib/instructor-quiz";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { QuestionDraft, QuestionType, QuizErrors } from "@/lib/instructor-quiz";
import { cn } from "@/lib/utils";

export interface QuestionBuilderProps {
  question: QuestionDraft;
  index: number;
  onApplyPoints: () => void;
  onSave: () => void;
  errors?: QuizErrors;
  onChange: (question: QuestionDraft) => void;
  onRemove: () => void;
  disabled?: boolean;
}

const OPTION_LABELS = ["A", "B", "C", "D"] as const;

export function QuestionBuilder({ question, index, onApplyPoints, onSave, errors = {}, onChange, onRemove, disabled = false }: QuestionBuilderProps) {
  const number = index + 1;
  const typeId = `${question.id}-type`;
  const promptId = `${question.id}-prompt`;
  const correctId = `${question.id}-correct`;
  const pointsId = `${question.id}-points`;
  const explanationId = `${question.id}-explanation`;
  const headingId = `${question.id}-heading`;
  const bodyId = `${question.id}-body`;
  const trueFalse = question.questionType === "true_false";
  const multiple = question.questionType === "multiple_answers";
  const selected = selectedOptionIndices(question);

  function updateType(questionType: QuestionType) {
    const isTrueFalse = questionType === "true_false";
    const options = isTrueFalse ? ["True", "False"] : OPTION_LABELS.map((_, index) => question.options[index] ?? "");
    const keep = isTrueFalse ? [] : selected;
    onChange({
      ...question,
      questionType,
      options,
      correctOptionIndex: questionType !== "multiple_answers" && keep.length === 1 ? keep[0] : undefined,
      correctOptionIndices: questionType === "multiple_answers" ? keep : undefined,
    });
  }

  function selectAnswer(index: number, checked: boolean) {
    if (!multiple) {
      onChange({ ...question, correctOptionIndex: index });
      return;
    }
    const correctOptionIndices = checked ? [...selected, index] : selected.filter((option) => option !== index);
    onChange({ ...question, correctOptionIndices });
  }

  const updateOption = (optionIndex: number, text: string) => {
    const options: QuestionDraft["options"] = [...question.options];
    options[optionIndex] = text;
    onChange({ ...question, options });
  };

  return (
    <Card data-component="QuestionBuilder" data-question-id={question.id} className="question-builder__container_01 min-w-0 rounded-[15px]">
      <CardHeader><CardTitle id={headingId}>Edit Question {String(number).padStart(2, "0")}</CardTitle></CardHeader>
      <CardContent id={bodyId} aria-labelledby={headingId} className="space-y-5">
        <div className="question-builder__points-field_01 flex flex-wrap items-center gap-2">
          <label htmlFor={pointsId} className="question-builder__label_01 block text-sm font-medium">Points</label>
          <Input id={pointsId} type="text" inputMode="decimal" value={question.points} disabled={disabled}
            onChange={(event) => {
              const points = event.target.value;
              if (/^[+-]?\d*\.?\d*(?:[eE][+-]?\d*)?$/.test(points)) onChange({ ...question, points });
            }}
            aria-invalid={Boolean(errors[pointsId])} aria-describedby={errors[pointsId] ? `${pointsId}-error` : undefined}
            className={cn("!w-[76px]", errors[pointsId] && "border-destructive")} />
          <Button type="button" size="sm" variant="outline" className="ml-auto whitespace-normal" disabled={!validPoints(question.points)} onClick={onApplyPoints}>Apply to All Questions</Button>
          {errors[pointsId] && <p id={`${pointsId}-error`} role="alert" className="question-builder__error_01 text-sm text-destructive">{errors[pointsId]}</p>}
        </div>

        <div className="space-y-2">
          <label htmlFor={typeId} className="block text-sm font-medium">Question type</label>
          <select id={typeId} value={multiple ? "multiple_answers" : trueFalse ? "true_false" : "multiple_choice"}
            disabled={disabled} onChange={(event) => updateType(event.target.value as QuestionType)}
            className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <option value="multiple_choice">Single Answer</option>
            <option value="true_false">True/False</option>
            <option value="multiple_answers">Multiple Answers</option>
          </select>
        </div>

        <div className="question-builder__prompt-field_01 space-y-2">
          <label htmlFor={promptId} className="question-builder__label_01 block text-sm font-medium">Question text</label>
          <textarea id={promptId} value={question.prompt} rows={3} disabled={disabled}
            onChange={(event) => onChange({ ...question, prompt: event.target.value })}
            aria-invalid={Boolean(errors[promptId])} aria-describedby={errors[promptId] ? `${promptId}-error` : undefined}
            className={cn("question-builder__prompt_01 w-full resize-y rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50", errors[promptId] && "border-destructive")} />
          {errors[promptId] && <p id={`${promptId}-error`} role="alert" className="question-builder__error_01 text-sm text-destructive">{errors[promptId]}</p>}
        </div>

        <fieldset id={correctId} tabIndex={-1} disabled={disabled}
          aria-invalid={Boolean(errors[correctId])} aria-describedby={`${correctId}-help${errors[correctId] ? ` ${correctId}-error` : ""}`}
          className={cn("question-builder__options_01 min-w-0 space-y-3 rounded-lg border border-border p-3 focus:outline-none focus:ring-2 focus:ring-ring sm:p-4", errors[correctId] && "border-destructive")}>
          <legend className="question-builder__legend_01 px-1 text-sm font-medium">Answer options</legend>
          <p id={`${correctId}-help`} className="question-builder__options-help_01 text-xs text-muted-foreground">
            {multiple ? "Select at least two correct answers. Selected answers cannot contain commas." : "Select the correct answer."}
          </p>
          {OPTION_LABELS.slice(0, trueFalse ? 2 : 4).map((label, optionIndex) => {
            const optionId = `${question.id}-options-${optionIndex}`;
            const answerId = `${question.id}-correct-${optionIndex}`;
            return (
              <div key={label} className="question-builder__option_01 space-y-2">
                <label htmlFor={optionId} className="question-builder__option-label_01 block text-sm font-medium">Option {label}</label>
                <Input id={optionId} value={question.options[optionIndex]} disabled={disabled}
                  onChange={(event) => updateOption(optionIndex, event.target.value)}
                  aria-invalid={Boolean(errors[optionId])} aria-describedby={errors[optionId] ? `${optionId}-error` : undefined}
                  className={cn("question-builder__option-input_01", errors[optionId] && "border-destructive")} />
                {errors[optionId] && <p id={`${optionId}-error`} role="alert" className="question-builder__error_01 text-sm text-destructive">{errors[optionId]}</p>}
                <label htmlFor={answerId} className="question-builder__correct-label_01 inline-flex items-center gap-2 text-xs text-muted-foreground">
                  <input id={answerId} type={multiple ? "checkbox" : "radio"} name={`${question.id}-correct-answer`} value={optionIndex}
                    checked={selected.includes(optionIndex)} disabled={disabled}
                    onChange={(event) => selectAnswer(optionIndex, event.target.checked)}
                    aria-invalid={Boolean(errors[correctId])} aria-describedby={errors[correctId] ? `${correctId}-error` : undefined}
                    className="question-builder__correct-radio_01 h-[18px] w-[18px] shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" />
                  Mark option {label} as correct
                </label>
              </div>
            );
          })}
          {errors[correctId] && <p id={`${correctId}-error`} role="alert" className="question-builder__error_01 text-sm text-destructive">{errors[correctId]}</p>}
        </fieldset>

        <div className="question-builder__explanation-field_01 space-y-2">
          <label htmlFor={explanationId} className="question-builder__label_01 block text-sm font-medium">Explanation (optional)</label>
          <textarea id={explanationId} value={question.explanation ?? ""} rows={3} disabled={disabled}
            onChange={(event) => onChange({ ...question, explanation: event.target.value })}
            className="question-builder__explanation_01 w-full resize-y rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50" />
        </div>
        <div className="flex items-center justify-between gap-2 border-t pt-4">
          <Button type="button" variant="outline" className="border-red-300 bg-white text-red-700 hover:border-red-500 hover:bg-red-50 hover:text-red-800 focus-visible:ring-red-600" onClick={onRemove}>Delete Question</Button>
          <Button type="button" onClick={onSave}>Save Question</Button>
        </div>
      </CardContent>
    </Card>
  );
}
