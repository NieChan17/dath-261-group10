"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DemoDialog } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  assignmentDraftsEqual, createAssignmentDraft, validateAssignmentDraft,
  type AssignmentDraft, type AssignmentErrors, type RubricDraft,
} from "@/lib/instructor-assignment";

interface LessonAssignmentProps {
  lessonId: string;
  lessonTitle: string;
  value?: AssignmentDraft;
  onChange: (draft: AssignmentDraft | undefined) => void;
  onDirtyChange: (dirty: boolean) => void;
  disabled: boolean;
}

const FIELDS = [
  ["title", "Assignment Title", "text"],
  ["description", "Instructions / Requirements", "textarea"],
  ["dueDate", "Deadline (optional, local time)", "datetime-local"],
  ["totalPoints", "Maximum Score (points)", "number"],
  ["passScore", "Passing Score (points)", "number"],
  ["maxFileSizeMb", "Maximum File Size (MB)", "number"],
  ["allowedFileTypes", "Allowed File Extensions", "text"],
] as const;

function AssignmentEditor({ value, lessonTitle, onApply, onClose, onDirtyChange }: {
  value?: AssignmentDraft;
  lessonTitle: string;
  onApply: (draft: AssignmentDraft) => void;
  onClose: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [initial] = useState(() => ({ ...(value ?? createAssignmentDraft()) }));
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<AssignmentErrors>({});
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const dirty = !assignmentDraftsEqual(initial, draft);
  useEffect(() => { titleRef.current?.focus(); }, []);
  useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);
  const requestClose = () => dirty ? setConfirmDiscard(true) : onClose();
  const addCriterion = () => setDraft((previous) => ({
    ...previous,
    rubrics: [...(previous.rubrics ?? []), { id: crypto.randomUUID(), criterionName: "", description: "", maxPoints: "" }],
  }));
  const changeCriterion = (id: string, fields: Partial<RubricDraft>) => setDraft((previous) => ({
    ...previous, rubrics: previous.rubrics?.map((criterion) => criterion.id === id ? { ...criterion, ...fields } : criterion),
  }));

  return (
    <DemoDialog title={value ? "Edit File Assignment" : "Create File Assignment"}
      description="Apply assignment and rubric edits to the course draft, then select Save Course Changes."
      onClose={requestClose}>
      <div data-component="AssignmentEditor" className="assignment-editor__container_01 min-w-0 space-y-4">
        <p className="assignment-editor__placement_01 break-words text-sm">Lesson: {lessonTitle.trim() || "Untitled lesson"}</p>
        <Badge variant="outline">{dirty ? "Unsaved assignment changes" : "Local draft"}</Badge>
        <form noValidate className="assignment-editor__form_01 grid min-w-0 gap-4 sm:grid-cols-2" onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          const nextErrors = validateAssignmentDraft(draft);
          setErrors(nextErrors);
          const first = FIELDS.find(([key]) => nextErrors[key]);
          if (first) document.getElementById(`assignment-${first[0]}`)?.focus();
          else if (nextErrors.rubrics) document.getElementById("assignment-rubrics")?.focus();
          else onApply({ ...draft, id: draft.id ?? crypto.randomUUID() });
        }}>
          {FIELDS.map(([key, label, type]) => {
            const id = `assignment-${key}`;
            const props = {
              id, value: draft[key], required: key !== "dueDate",
              "aria-invalid": Boolean(errors[key]),
              "aria-describedby": `${id}-help${errors[key] ? ` ${id}-error` : ""}`,
              onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
                setDraft((previous) => ({ ...previous, [key]: event.target.value }));
                setErrors((previous) => ({ ...previous, [key]: undefined }));
              },
            };
            const help = key === "dueDate" ? "Uses your browser's timezone. Leave empty for no deadline; past deadlines are allowed when editing."
              : key === "passScore" ? "Minimum points to pass. The API accepts values from 0 to 100."
              : key === "allowedFileTypes" ? "Comma-separated, without leading dots: pdf, docx, zip, tar.gz."
              : key === "maxFileSizeMb" ? "Positive whole MB."
              : key === "totalPoints" ? "At least 1 point; fractional scores are allowed."
              : key === "description" ? "Describe what students must submit and how their work will be assessed."
              : "A descriptive name for this lesson's file submission assignment.";
            return (
              <div key={key} className={`assignment-editor__field_01 min-w-0 space-y-2 ${["title", "description", "allowedFileTypes"].includes(key) ? "sm:col-span-2" : ""}`}>
                <label htmlFor={id} className="assignment-editor__label_01 block text-sm font-medium">{label}</label>
                {type === "textarea" ? <textarea {...props} rows={5} className="assignment-editor__instructions_01 w-full resize-y rounded-lg border border-input bg-card px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                  : <Input {...props} ref={key === "title" ? titleRef : undefined} type={type}
                    min={type === "number" ? key === "passScore" ? 0 : 1 : undefined}
                    max={key === "passScore" ? 100 : undefined}
                    step={type === "number" ? key === "maxFileSizeMb" ? 1 : "any" : undefined} />}
                <p id={`${id}-help`} className="assignment-editor__help_01 text-xs text-muted-foreground">{help}</p>
                {errors[key] && <p id={`${id}-error`} role="alert" className="assignment-editor__error_01 text-sm text-destructive">{errors[key]}</p>}
              </div>
            );
          })}
          <fieldset id="assignment-rubrics" tabIndex={-1} className="space-y-3 sm:col-span-2">
            <legend className="font-medium">Rubric criteria</legend>
            {errors.rubrics && <p role="alert" className="text-sm text-destructive">{errors.rubrics}</p>}
            {(draft.rubrics ?? []).map((criterion, index) => (
              <div key={criterion.id} className="space-y-2 rounded-lg border border-border p-3">
                <label className="block text-sm" htmlFor={`rubric-name-${criterion.id}`}>Criterion {index + 1} Name</label>
                <Input id={`rubric-name-${criterion.id}`} value={criterion.criterionName}
                  onChange={(event) => changeCriterion(criterion.id, { criterionName: event.target.value })} />
                <label className="block text-sm" htmlFor={`rubric-description-${criterion.id}`}>Description</label>
                <Input id={`rubric-description-${criterion.id}`} value={criterion.description}
                  onChange={(event) => changeCriterion(criterion.id, { description: event.target.value })} />
                <label className="block text-sm" htmlFor={`rubric-points-${criterion.id}`}>Maximum Points</label>
                <Input id={`rubric-points-${criterion.id}`} type="number" min={0.1} step={0.01} value={criterion.maxPoints}
                  onChange={(event) => changeCriterion(criterion.id, { maxPoints: event.target.value })} />
                <Button type="button" variant="outline" size="sm" onClick={() => setDraft((previous) => ({
                  ...previous, rubrics: previous.rubrics?.filter(({ id }) => id !== criterion.id),
                }))}>Remove Criterion</Button>
              </div>
            ))}
            <Button type="button" variant="outline" onClick={addCriterion}>Add Criterion</Button>
          </fieldset>
          <div className="assignment-editor__actions_01 flex flex-col gap-3 sm:col-span-2 sm:flex-row">
            <Button type="submit">Apply to Course Draft</Button>
            <Button type="button" variant="outline" onClick={requestClose}>Cancel</Button>
          </div>
        </form>
        {confirmDiscard && (
          <DemoDialog title="Discard assignment edits?" description="Only edits made in this editor will be discarded. The previously applied course draft is kept."
            onClose={() => setConfirmDiscard(false)}>
            <div className="assignment-editor__confirmation_01 flex flex-col gap-3 sm:flex-row">
              <Button type="button" variant="outline" onClick={() => setConfirmDiscard(false)}>Keep Editing Assignment</Button>
              <Button type="button" variant="destructive" onClick={onClose}>Discard Assignment Edits</Button>
            </div>
          </DemoDialog>
        )}
      </div>
    </DemoDialog>
  );
}

export function LessonAssignment({ lessonId, lessonTitle, value, onChange, onDirtyChange, disabled }: LessonAssignmentProps) {
  const [open, setOpen] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  return (
    <Card data-component="LessonAssignment" className="lesson-assignment__container_01 min-w-0 rounded-[15px]">
      <CardHeader className="lesson-assignment__header_01 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h4 id={`lesson-assignment-${lessonId}`} className="lesson-assignment__title_01 font-display text-base font-bold">File Submission Assignment</h4>
        <Button ref={triggerRef} type="button" variant="outline" size="sm" disabled={disabled} onClick={() => setOpen(true)}>
          {value ? "Edit Assignment" : "Add Assignment"}
        </Button>
      </CardHeader>
      <CardContent className="lesson-assignment__content_01 min-w-0 space-y-2">
        <p className="lesson-assignment__notice_01 text-xs text-muted-foreground">One assignment per lesson. Apply edits, then save the course.</p>
        {value ? <div role="status" className="lesson-assignment__summary_01 space-y-1 break-words text-sm">
          <p className="font-semibold">{value.title}</p>
          <p>{value.totalPoints} points · Pass: {value.passScore} points · Maximum file: {value.maxFileSizeMb} MB</p>
          <p>Allowed: {value.allowedFileTypes}</p>
          <p>{value.dueDate ? `Deadline: ${value.dueDate.replace("T", " ")} (browser local time)` : "No deadline"}</p>
          <p>{value.rubrics?.length ?? 0} rubric criteria</p>
          <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => setConfirmRemove(true)}>Remove Assignment</Button>
        </div> : <p className="text-sm text-muted-foreground">No file assignment for this lesson.</p>}
      </CardContent>
      {confirmRemove && createPortal(
        <DemoDialog title="Remove this assignment?" description="Saving the course removes the assignment and its rubric and submissions."
          onClose={() => setConfirmRemove(false)}>
          <Button type="button" variant="destructive" onClick={() => { onChange(undefined); setConfirmRemove(false); }}>Remove Assignment</Button>
        </DemoDialog>, document.body)}
      {open && createPortal(<AssignmentEditor value={value} lessonTitle={lessonTitle} onDirtyChange={onDirtyChange}
        onClose={() => { setOpen(false); requestAnimationFrame(() => triggerRef.current?.focus()); }}
        onApply={(draft) => { onChange(draft); setOpen(false); requestAnimationFrame(() => triggerRef.current?.focus()); }} />, document.body)}
    </Card>
  );
}
