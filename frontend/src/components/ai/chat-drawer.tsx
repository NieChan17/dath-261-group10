"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CitationChip } from "@/components/ai/citation";
import { askAi } from "@/lib/api/ai";
import { getMyEnrollments } from "@/lib/api/enrollments";
import type { ChatMessage } from "@/types/ai";
import type { UserEnrolledCourse } from "@/types/enrollment";
import { Sparkles, X, Send, Bot, User } from "lucide-react";

interface ChatDrawerProps {
  currentLessonTitle?: string;
  isOpen: boolean;
  onClose: () => void;
}

export function ChatDrawer({
  currentLessonTitle = "Answers come only from the selected course's materials",
  isOpen,
  onClose,
}: ChatDrawerProps) {
  const [messages, setMessages] = React.useState<ChatMessage[]>([
    {
      id: "msg-1",
      sender: "ai",
      content:
        "Hello! I am your AI Teaching Assistant. Choose one of your courses and ask a question; I answer only from that course's materials and cite the slides or pages I used.",
      timestamp: "Just now",
    },
  ]);
  const [input, setInput] = React.useState("");
  const [isTyping, setIsTyping] = React.useState(false);
  const [courses, setCourses] = React.useState<UserEnrolledCourse["course"][] | null>(null);
  const [courseId, setCourseId] = React.useState("");
  const messagesEndRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  React.useEffect(() => {
    if (!isOpen || courses !== null) return;
    getMyEnrollments()
      .then((res) => {
        const list = res.data
          .filter((e) => e.status === "active" || e.status === "completed")
          .map((e) => e.course);
        setCourses(list);
        if (list.length) setCourseId(list[0].id);
      })
      .catch(() => setCourses([]));
  }, [isOpen, courses]);

  const updateMessage = (id: string, update: (msg: ChatMessage) => ChatMessage) =>
    setMessages((prev) => prev.map((msg) => (msg.id === id ? update(msg) : msg)));

  const handleSendPrompt = async (promptText: string) => {
    if (!promptText.trim() || !courseId || isTyping) return;

    const now = Date.now();
    const replyId = `msg-${now + 1}`;
    setMessages((prev) => [
      ...prev,
      { id: `msg-${now}`, sender: "user", content: promptText, timestamp: "Just now" },
      { id: replyId, sender: "ai", content: "", citations: [], timestamp: "Just now" },
    ]);
    setInput("");
    setIsTyping(true);

    try {
      await askAi(courseId, promptText, {
        onToken: (text) => updateMessage(replyId, (msg) => ({ ...msg, content: msg.content + text })),
        onCitation: (cit) =>
          updateMessage(replyId, (msg) => ({
            ...msg,
            citations: [
              ...(msg.citations ?? []),
              {
                id: `${replyId}-cit-${cit.index}`,
                sourceTitle: `[${cit.index}] ${cit.label}`,
                lessonId: cit.lesson_id ?? undefined,
                timestampSeconds: cit.ts_start ?? undefined,
                snippet: cit.label,
              },
            ],
          })),
        onDone: (done) => {
          /* Old logic appended duplicate forum suggestion when rag-service REFUSAL already included one:
          if (done.suggest_forum) {
            updateMessage(replyId, (msg) => ({
              ...msg,
              content: `${msg.content}\n\nYou can also ask this question in the course discussion forum.`,
            }));
          }
          */
          if (done.suggest_forum) {
            updateMessage(replyId, (msg) => {
              if (/discussion forum/i.test(msg.content)) {
                return msg;
              }
              return {
                ...msg,
                content: `${msg.content}\n\nYou can also ask this question in the course discussion forum.`,
              };
            });
          }
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      updateMessage(replyId, (msg) => ({
        ...msg,
        content: `${msg.content}${msg.content ? "\n\n" : ""}The assistant could not answer: ${message}`,
      }));
    } finally {
      setIsTyping(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSendPrompt(input);
  };

  return (
    <>
      {/* 1. Backdrop Overlay */}
      <div
        onClick={onClose}
        className={`fixed inset-0 z-50 bg-black/40 backdrop-blur-xs transition-opacity duration-300 ${
          isOpen
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none"
        }`}
      />

      {/* 2. Slide-out Drawer Panel */}
      <aside
        data-component="ChatDrawer"
        className={`fixed top-0 right-0 z-50 flex h-full w-full sm:w-[420px] md:w-[460px] flex-col border-l border-[#e2e8f0] bg-white shadow-2xl transition-transform duration-300 ease-in-out ${
          isOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#e2e8f0] bg-[#f8f9ff] p-4 select-none">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#006a61] text-white shadow-xs">
                <Bot className="h-3.5 w-3.5" />
              </span>
              <h3 className="font-display text-sm font-bold text-[#0b1c30]">
                AI Teaching Assistant
              </h3>
              <span className="rounded-full bg-[#86f2e4]/40 px-2 py-0.5 text-[9px] font-bold text-[#004f47]">
                RAG Grounded
              </span>
            </div>
            <p className="text-[11px] text-[#737686] truncate max-w-[320px]">
              {currentLessonTitle}
            </p>
          </div>

          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#737686] hover:bg-[#eff4ff] hover:text-[#0b1c30] transition-colors"
            title="Close Assistant (Esc)"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Message Stream */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-white">
          {messages.filter((msg) => msg.content || msg.citations?.length).map((msg) => {
            const isAi = msg.sender === "ai";
            return (
              <div
                key={msg.id}
                className={`flex gap-3 ${isAi ? "items-start" : "items-end flex-row-reverse"}`}
              >
                {/* Avatar Icon */}
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    isAi
                      ? "bg-[#006a61] text-white shadow-xs"
                      : "bg-[#2563eb] text-white"
                  }`}
                >
                  {isAi ? <Sparkles className="h-3.5 w-3.5" /> : <User className="h-3.5 w-3.5" />}
                </div>

                {/* Message Bubble */}
                <div className="max-w-[85%] space-y-1.5">
                  <div
                    className={`rounded-[14px] p-3.5 text-xs leading-relaxed ${
                      isAi
                        ? "bg-[#f8f9ff] text-[#0b1c30] border-l-3 border-l-[#006a61] border border-[#e2e8f0] shadow-2xs"
                        : "bg-[#2563eb] text-white shadow-xs font-medium"
                    }`}
                  >
                    <p className="whitespace-pre-line">{msg.content}</p>

                    {/* Citations */}
                    {msg.citations && msg.citations.length > 0 && (
                      <div className="mt-3 space-y-1 pt-2 border-t border-[#dce9ff]">
                        <span className="text-[10px] font-bold text-[#006a61] uppercase tracking-wider block">
                          Verified Citations:
                        </span>
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {msg.citations.map((cit) => (
                            <CitationChip key={cit.id} citation={cit} />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                  <span
                    className={`text-[10px] text-[#737686] block px-1 ${
                      isAi ? "text-left" : "text-right"
                    }`}
                  >
                    {msg.timestamp}
                  </span>
                </div>
              </div>
            );
          })}

          {/* Typing Indicator */}
          {isTyping && !messages[messages.length - 1]?.content && (
            <div className="flex items-center gap-2 text-xs text-[#006a61] font-medium p-2 bg-[#eff4ff] rounded-lg w-fit">
              <span className="h-2 w-2 rounded-full bg-[#006a61] animate-ping" />
              <span>Synthesizing grounded answer from course materials...</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Course Selector */}
        <div className="border-t border-[#e2e8f0] bg-[#f8f9ff] px-4 py-2.5 space-y-1.5">
          <label htmlFor="ai-course" className="text-[10px] font-bold text-[#737686] uppercase tracking-wider block">
            Course
          </label>
          {courses && courses.length === 0 ? (
            <p className="text-[11px] text-[#737686]">Enroll in a course to ask the assistant.</p>
          ) : (
            <select
              id="ai-course"
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              disabled={!courses}
              className="w-full h-8 rounded-md border border-[#dce9ff] bg-white px-2 text-[11px] text-[#0b1c30]"
            >
              {(courses ?? []).map((course) => (
                <option key={course.id} value={course.id}>
                  {course.code} · {course.title}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Chat Input Bar */}
        <form
          onSubmit={handleFormSubmit}
          className="border-t border-[#e2e8f0] bg-white p-3.5 flex items-center gap-2 shadow-inner"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about this course's materials..."
            className="flex-1 text-xs h-10 rounded-lg bg-[#f8f9ff] border-[#e2e8f0] focus:bg-white"
          />
          <Button
            type="submit"
            size="sm"
            disabled={!input.trim() || !courseId || isTyping}
            className="h-10 px-4 bg-[#006a61] hover:bg-[#004f47] text-white font-bold rounded-lg shrink-0 gap-1.5 shadow-xs"
          >
            <span>Ask</span>
            <Send className="h-3.5 w-3.5" />
          </Button>
        </form>
      </aside>
    </>
  );
}
