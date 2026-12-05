"use client";

import * as React from "react";
import {
  ArrowUp,
  Award,
  Check,
  Pencil,
  Reply,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { validateCommentDraft, type UiDiscussionReply } from "@/lib/m5-adapters";

export interface ReplyItemProps {
  threadId: string;
  reply: UiDiscussionReply;
  isThreadLocked?: boolean;
  canModerate?: boolean;
  currentUserId?: string;
  onToggleUpvote: (threadId: string, replyId: string) => void;
  onStartReply: (threadId: string, parentReplyId?: string, authorName?: string) => void;
  onReport: (itemTitle: string, authorName: string, replyId: string) => void;
  onToggleEndorse?: (threadId: string, replyId: string) => void;
  onUpdateComment?: (threadId: string, replyId: string, content: string) => Promise<void>;
  onDeleteComment?: (threadId: string, replyId: string) => Promise<void>;
  depth?: number;
}

/** Renders a single comment/reply and recursively renders nested child replies. */
export function ReplyItem({
  threadId,
  reply,
  isThreadLocked = false,
  canModerate = false,
  currentUserId,
  onToggleUpvote,
  onStartReply,
  onReport,
  onToggleEndorse,
  onUpdateComment,
  onDeleteComment,
  depth = 0,
}: ReplyItemProps) {
  const [isEditing, setIsEditing] = React.useState(false);
  const [editContent, setEditContent] = React.useState(reply.content);
  const [editError, setEditError] = React.useState<string | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);

  const isInstructor = reply.role === "Lead Instructor" || reply.isEndorsed;
  const isOwner = Boolean(currentUserId && reply.authorId && currentUserId === reply.authorId);

  const handleSaveEdit = async () => {
    const validationErr = validateCommentDraft(editContent);
    if (validationErr) {
      setEditError(validationErr);
      return;
    }
    if (!onUpdateComment) return;
    setIsSaving(true);
    setEditError(null);
    try {
      await onUpdateComment(threadId, reply.id, editContent.trim());
      setIsEditing(false);
    } catch (err: any) {
      setEditError(err?.message || "Could not update comment.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      data-component="ReplyItem"
      className={`reply-item__wrapper_01 space-y-3 ${depth > 0 ? "mt-3 pl-3 sm:pl-5 border-l-2 border-[#dce9ff]" : ""}`}
    >
      <div
        className={`reply-item__card_01 rounded-xl p-4 space-y-3 ${
          isInstructor
            ? "border border-emerald-200 bg-emerald-50/30 border-l-4 border-l-emerald-600 shadow-2xs"
            : "border border-[#e2e8f0] bg-[#f8f9ff]"
        }`}
      >
        {/* Reply Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <img
              src={reply.avatar}
              alt={reply.author}
              className="h-7 w-7 rounded-full object-cover border border-[#e2e8f0]"
            />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-display text-xs font-bold text-[#0b1c30]">
                  {reply.author}
                </span>
                <span
                  className={`rounded px-1.5 py-0.2 text-[9px] font-bold ${
                    reply.role === "Lead Instructor"
                      ? "bg-emerald-600 text-white"
                      : reply.role === "Author"
                      ? "bg-[#2563eb] text-white"
                      : "bg-slate-200 text-slate-700"
                  }`}
                >
                  {reply.role}
                </span>
                <span className="text-[10px] text-[#737686]">{reply.timestamp}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap justify-end">
            {(reply.citationBadge || reply.isEndorsed) && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 border border-emerald-200">
                <Award className="h-3 w-3" />
                <span>{reply.citationBadge || "Instructor Endorsed"}</span>
              </span>
            )}
            {reply.isResolvedBadge && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                <Check className="h-3 w-3" />
                <span>Resolved</span>
              </span>
            )}
          </div>
        </div>

        {/* Reply Content or Inline Edit */}
        {isEditing ? (
          <div className="space-y-2">
            <textarea
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              rows={3}
              className="w-full rounded-xl border border-[#e2e8f0] bg-white p-2.5 text-xs text-[#0b1c30] focus:outline-none focus:ring-2 focus:ring-[#2563eb]"
            />
            {editError && <p className="text-[11px] text-[#ba1a1a]">{editError}</p>}
            <div className="flex items-center gap-2 justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setIsEditing(false);
                  setEditContent(reply.content);
                  setEditError(null);
                }}
                className="h-7 px-2.5 text-[11px]"
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={isSaving}
                onClick={handleSaveEdit}
                className="h-7 px-3 text-[11px] font-bold bg-[#2563eb] hover:bg-[#1d4ed8] text-white"
              >
                {isSaving ? "Saving..." : "Save"}
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#434655] leading-relaxed whitespace-pre-line">
            {reply.content}
          </p>
        )}

        {/* Optional Formula Box */}
        {reply.formulaBox && (
          <div className="rounded-lg border border-emerald-200 bg-white p-3 space-y-1.5 font-mono text-xs">
            <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block">
              {reply.formulaBox.title}
            </span>
            <div className="rounded bg-emerald-50/60 p-2 text-emerald-900 font-semibold text-[11px] border border-emerald-100">
              {reply.formulaBox.body}
            </div>
            <span className="text-[10px] text-[#737686] font-sans block">
              {reply.formulaBox.caption}
            </span>
          </div>
        )}

        {/* Reply Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#737686] pt-1">
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => onToggleUpvote(threadId, reply.id)}
              className={`inline-flex items-center gap-1 hover:text-[#2563eb] font-semibold cursor-pointer ${
                reply.hasUpvoted ? "text-[#2563eb]" : ""
              }`}
            >
              <ArrowUp className="h-3 w-3" />
              <span>{reply.upvotes} Upvotes</span>
            </button>

            {!isThreadLocked && (
              <button
                type="button"
                onClick={() => onStartReply(threadId, reply.id, reply.author)}
                className="inline-flex items-center gap-1 hover:text-[#0b1c30] cursor-pointer"
              >
                <Reply className="h-3 w-3" />
                <span>Reply</span>
              </button>
            )}

            {canModerate && onToggleEndorse && (
              <button
                type="button"
                onClick={() => onToggleEndorse(threadId, reply.id)}
                className={`inline-flex items-center gap-1 font-semibold cursor-pointer ${
                  reply.isEndorsed ? "text-emerald-700" : "hover:text-emerald-700"
                }`}
              >
                <Award className="h-3 w-3" />
                <span>{reply.isEndorsed ? "Endorsed" : "Endorse"}</span>
              </button>
            )}

            {isOwner && onUpdateComment && !isEditing && (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="inline-flex items-center gap-1 hover:text-[#0b1c30] cursor-pointer"
              >
                <Pencil className="h-3 w-3" />
                <span>Edit</span>
              </button>
            )}

            {(isOwner || canModerate) && onDeleteComment && (
              <button
                type="button"
                onClick={() => onDeleteComment(threadId, reply.id)}
                className="inline-flex items-center gap-1 hover:text-[#ba1a1a] cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
                <span>Delete</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => onReport(reply.content.slice(0, 60), reply.author, reply.id)}
            className="hover:text-[#ba1a1a] cursor-pointer"
          >
            Report
          </button>
        </div>
      </div>

      {/* Nested child replies */}
      {reply.replies && reply.replies.length > 0 && (
        <div className="space-y-2">
          {reply.replies.map((child) => (
            <ReplyItem
              key={child.id}
              threadId={threadId}
              reply={child}
              isThreadLocked={isThreadLocked}
              canModerate={canModerate}
              currentUserId={currentUserId}
              onToggleUpvote={onToggleUpvote}
              onStartReply={onStartReply}
              onReport={onReport}
              onToggleEndorse={onToggleEndorse}
              onUpdateComment={onUpdateComment}
              onDeleteComment={onDeleteComment}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}
