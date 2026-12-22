import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { processAIMessage } from "../api/llm.ts";
import { usePlanora } from "../context/PlanoraContext";
import type { AIMessage, ProposedPlanBlock } from "../types";
import { addDays, formatDate, formatTime, nowInTimezone } from "../utils/date.ts";

interface CentralAIInputProps {
  activeDate: string;
  onToast: (msg: string) => void;
  compact?: boolean;
}

export default function CentralAIInput({
  activeDate,
  onToast,
  compact = false,
}: CentralAIInputProps) {
  const {
    settings,
    messages,
    setMessages,
    executeAIActions,
    undoAIBatch,
    confirmProposedPlan,
    buildAIContext,
    todayKey,
  } = usePlanora();

  const [inputValue, setInputValue] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [editingPlanMsgId, setEditingPlanMsgId] = useState<string | null>(null);
  const [draftBlocks, setDraftBlocks] = useState<ProposedPlanBlock[]>([]);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const recognitionRef = useRef<any>(null);

  const SpeechRecognitionCtor =
    typeof window !== "undefined"
      ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
      : null;
  const speechSupported = Boolean(SpeechRecognitionCtor);

  useEffect(() => {
    if (!SpeechRecognitionCtor) return;
    const rec = new SpeechRecognitionCtor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-IN";

    rec.onresult = (event: any) => {
      let finalSegment = "";
      let interimSegment = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const piece = event.results[i][0]?.transcript || "";
        if (event.results[i].isFinal) {
          finalSegment += piece;
        } else {
          interimSegment += piece;
        }
      }
      if (finalSegment) {
        setInputValue((prev) => (prev ? `${prev.trimEnd()} ${finalSegment.trim()}` : finalSegment.trim()));
      }
      setInterimText(interimSegment);
    };

    rec.onend = () => {
      setIsListening(false);
      setInterimText("");
    };

    rec.onerror = (event: any) => {
      setIsListening(false);
      setInterimText("");
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setVoiceError("Microphone permission denied. Type or edit text directly.");
      } else if (event.error === "no-speech") {
        setVoiceError("No speech detected. Try again or type.");
      } else {
        setVoiceError("Speech recognition failed. Type your message instead.");
      }
    };

    recognitionRef.current = rec;
    return () => {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    };
  }, [SpeechRecognitionCtor]);

  const toggleVoice = () => {
    setVoiceError(null);
    if (!SpeechRecognitionCtor) {
      setVoiceError("Speech-to-text is not supported in this browser. Please type your input.");
      return;
    }
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
    } else {
      try {
        recognitionRef.current?.start();
        setIsListening(true);
      } catch {
        setVoiceError("Could not start microphone. Check browser permissions.");
        setIsListening(false);
      }
    }
  };

  const dispatchMessage = useCallback(
    async (
      rawText: string,
      mode: "chat" | "plan_day" = "chat",
      targetDateOverride?: string
    ) => {
      const text = rawText.trim();
      if (!text || isSubmitting) return;

      if (isListening) {
        try {
          recognitionRef.current?.stop();
        } catch {
          // ignore
        }
        setIsListening(false);
      }

      const targetDate = targetDateOverride || activeDate;
      const tzNow = nowInTimezone(settings.timezone);

      const userMsg: AIMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: text,
        status: "done",
        createdAt: new Date().toISOString(),
      };

      const pendingId = crypto.randomUUID();
      const pendingMsg: AIMessage = {
        id: pendingId,
        role: "assistant",
        content: "Processing…",
        status: "pending",
        createdAt: new Date().toISOString(),
      };

      setMessages((prev) => {
        const base = Array.isArray(prev) ? prev : [];
        return [...base, userMsg, pendingMsg];
      });
      setInputValue("");
      setInterimText("");
      setIsSubmitting(true);

      try {
        const historySource = Array.isArray(messages) ? messages : [];
        const result = await processAIMessage({
          message: text,
          current_date: tzNow.dateKey,
          current_time: tzNow.timeHHMM,
          timezone: settings.timezone,
          mode,
          target_date: targetDate,
          context: buildAIContext(targetDate),
          history: historySource.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        });

        const aiBatchId = crypto.randomUUID();
        // When a proposed plan is returned, do not auto-persist timed schedule blocks —
        // user must Confirm first. Still apply logging/CRUD actions from the same reply.
        const rawActions = Array.isArray(result.actions) ? result.actions : [];
        const hasProposedBlocks = Boolean(result.proposedPlan?.blocks?.length);
        const actionsToApply = hasProposedBlocks
          ? rawActions.filter((act: any) => {
              const type = String(act?.type || "");
              if (type === "create_task" || type === "reschedule_task") {
                const data = act?.data || {};
                // Keep untimed / non-schedule logs (DSA, academic, etc.); hold timed planner blocks
                if (data.startTime || data.endTime || type === "reschedule_task") return false;
              }
              return true;
            })
          : rawActions;
        const appliedSummaries = executeAIActions(actionsToApply, aiBatchId, targetDate);

        setMessages((prev) =>
          prev.map((m) =>
            m.id === pendingId
              ? {
                  ...m,
                  content: result.reply || (appliedSummaries.length ? "Recorded." : "Done."),
                  status: "done",
                  aiBatchId: appliedSummaries.length ? aiBatchId : undefined,
                  appliedSummaries,
                  proposedPlan: result.proposedPlan || null,
                  healthSuggestion: result.healthSuggestion || null,
                  clarifications: result.clarifications || [],
                  modelUsed: result.model_used,
                }
              : m
          )
        );

        if (result.proposedPlan?.blocks?.length) {
          setEditingPlanMsgId(pendingId);
          setDraftBlocks(result.proposedPlan.blocks);
        }

        if (appliedSummaries.length > 0) {
          onToast(`Saved ${appliedSummaries.length} item${appliedSummaries.length === 1 ? "" : "s"}.`);
        }
      } catch (err: any) {
        const errMsg = err?.message || "Could not reach AI assistant.";
        setMessages((prev) =>
          prev.map((m) =>
            m.id === pendingId
              ? { ...m, content: errMsg, status: "error" }
              : m
          )
        );
      } finally {
        setIsSubmitting(false);
      }
    },
    [
      isSubmitting,
      isListening,
      activeDate,
      settings.timezone,
      setMessages,
      buildAIContext,
      messages,
      executeAIActions,
      onToast,
    ]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    dispatchMessage(inputValue, "chat");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      dispatchMessage(inputValue, "chat");
    }
  };

  const handleUndo = (msgId: string, batchId: string) => {
    const removed = undoAIBatch(batchId);
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? {
              ...m,
              appliedSummaries: [],
              aiBatchId: undefined,
              content: `${m.content} (Undid ${removed} record${removed === 1 ? "" : "s"}.)`,
            }
          : m
      )
    );
    onToast("AI records undone.");
  };

  const handleConfirmPlan = (msg: AIMessage) => {
    const blocks =
      editingPlanMsgId === msg.id ? draftBlocks : msg.proposedPlan?.blocks || [];
    const targetDate = msg.proposedPlan?.date || activeDate;
    const batchId = crypto.randomUUID();
    const added = confirmProposedPlan(blocks, targetDate, batchId);
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msg.id && m.proposedPlan
          ? { ...m, proposedPlan: { ...m.proposedPlan, confirmed: true, blocks } }
          : m
      )
    );
    setEditingPlanMsgId(null);
    onToast(`Added ${added} scheduled block${added === 1 ? "" : "s"} to ${formatDate(targetDate)}.`);
  };

  const safeMessages = Array.isArray(messages) ? messages : [];
  const recentMessages = useMemo(
    () => safeMessages.slice(compact ? -3 : -6),
    [safeMessages, compact]
  );
  const tomorrowKey = addDays(todayKey, 1);

  return (
    <div className="p-card-dark p-5 sm:p-6 relative overflow-hidden">
      {/* Top status bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <span
            className="px-2.5 py-0.5 rounded-full font-mono text-[11px] font-semibold uppercase tracking-wider"
            style={{
              backgroundColor: "var(--accent-primary)",
              color: "var(--accent-primary-text)",
            }}
          >
            Assistant
          </span>
          <span className="font-mono text-[11px] text-white/70">
            Plans, logs &amp; schedules across all workspaces
          </span>
        </div>
        {!compact && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() =>
                dispatchMessage(
                  `Plan my schedule for ${todayKey} around my college timetable, existing commitments, pending tasks, and preferences.`,
                  "plan_day",
                  todayKey
                )
              }
              className="px-3 py-1 rounded-full text-[11px] font-medium border border-white/20 bg-white/5 text-white hover:bg-white/15 transition-colors"
            >
              Plan Today
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() =>
                dispatchMessage(
                  `Plan my schedule for tomorrow (${tomorrowKey}) around my college timetable, existing commitments, pending tasks, and preferences.`,
                  "plan_day",
                  tomorrowKey
                )
              }
              className="px-3 py-1 rounded-full text-[11px] font-medium border border-white/20 bg-white/5 text-white hover:bg-white/15 transition-colors"
            >
              Plan Tomorrow
            </button>
          </div>
        )}
      </div>

      {/* Conversation history */}
      {recentMessages.length > 0 && (
        <div className="mb-4 max-h-72 overflow-y-auto space-y-3 pr-1">
          {recentMessages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"} gap-1.5`}
            >
              <div
                className={`max-w-[92%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                  msg.role === "user"
                    ? "bg-white/12 text-white border border-white/15"
                    : msg.status === "error"
                    ? "bg-[#FF1F7A]/15 text-[#FF8FBB] border border-[#FF1F7A]/40"
                    : "bg-white/6 text-white/95 border border-white/10"
                }`}
              >
                <p className="m-0 whitespace-pre-wrap">{msg.content}</p>

                {/* Applied DB/State records with Undo */}
                {msg.appliedSummaries && msg.appliedSummaries.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-white/10 flex flex-wrap items-center gap-1.5">
                    {msg.appliedSummaries.map((sum, idx) => (
                      <span
                        key={idx}
                        className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-white/90 border border-white/15"
                      >
                        {sum}
                      </span>
                    ))}
                    {msg.aiBatchId && (
                      <button
                        type="button"
                        onClick={() => handleUndo(msg.id, msg.aiBatchId!)}
                        className="ml-auto font-mono text-[10px] underline text-[#FF8FBB] hover:text-white"
                      >
                        Undo
                      </button>
                    )}
                  </div>
                )}

                {/* Clarifications */}
                {msg.clarifications && msg.clarifications.length > 0 && (
                  <div className="mt-2 text-xs font-mono text-[#FFB829]">
                    {msg.clarifications.join(" ")}
                  </div>
                )}

                {/* Proposed Schedule Review */}
                {msg.proposedPlan && msg.proposedPlan.blocks?.length > 0 && (
                  <div className="mt-3 p-3 rounded-xl bg-black/50 border border-white/15 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-white/80">
                        Proposed Plan • {formatDate(msg.proposedPlan.date)}
                      </span>
                      {msg.proposedPlan.confirmed ? (
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#9BE067] text-black font-semibold">
                          Confirmed
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleConfirmPlan(msg)}
                          className="px-3 py-1 rounded-lg text-[11px] font-semibold"
                          style={{
                            backgroundColor: "var(--accent-primary)",
                            color: "var(--accent-primary-text)",
                          }}
                        >
                          Confirm &amp; Add to Calendar
                        </button>
                      )}
                    </div>

                    {msg.proposedPlan.conflicts && msg.proposedPlan.conflicts.length > 0 && (
                      <div className="p-2 rounded-lg bg-[#FFB829]/15 border border-[#FFB829]/40 text-[#FFB829] text-xs">
                        {msg.proposedPlan.conflicts.join(" ")}
                      </div>
                    )}

                    <div className="space-y-1.5">
                      {(editingPlanMsgId === msg.id ? draftBlocks : msg.proposedPlan.blocks).map(
                        (block, idx) => (
                          <div
                            key={idx}
                            className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs"
                          >
                            {editingPlanMsgId === msg.id && !msg.proposedPlan?.confirmed ? (
                              <>
                                <input
                                  type="time"
                                  value={block.startTime}
                                  onChange={(e) => {
                                    const next = [...draftBlocks];
                                    next[idx] = { ...next[idx], startTime: e.target.value };
                                    setDraftBlocks(next);
                                  }}
                                  className="bg-black/40 border border-white/20 rounded px-1.5 py-0.5 font-mono text-[11px] text-white"
                                />
                                <input
                                  type="time"
                                  value={block.endTime}
                                  onChange={(e) => {
                                    const next = [...draftBlocks];
                                    next[idx] = { ...next[idx], endTime: e.target.value };
                                    setDraftBlocks(next);
                                  }}
                                  className="bg-black/40 border border-white/20 rounded px-1.5 py-0.5 font-mono text-[11px] text-white"
                                />
                                <input
                                  type="text"
                                  value={block.title}
                                  onChange={(e) => {
                                    const next = [...draftBlocks];
                                    next[idx] = { ...next[idx], title: e.target.value };
                                    setDraftBlocks(next);
                                  }}
                                  className="flex-1 min-w-[120px] bg-black/40 border border-white/20 rounded px-2 py-0.5 text-xs text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraftBlocks((prev) => prev.filter((_, i) => i !== idx))
                                  }
                                  className="text-white/60 hover:text-[#FF4691] text-xs px-1"
                                  title="Remove block"
                                >
                                  ×
                                </button>
                              </>
                            ) : (
                              <>
                                <span className="font-mono text-[11px] text-white/75">
                                  {formatTime(block.startTime)} – {formatTime(block.endTime)}
                                </span>
                                <span className="font-medium text-white flex-1">{block.title}</span>
                                <span className="font-mono text-[10px] text-white/60">
                                  {block.isFixed ? "Fixed" : block.category}
                                </span>
                              </>
                            )}
                          </div>
                        )
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Input box */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-white/20 bg-white/5 p-2.5 flex flex-col gap-2 focus-within:border-white/50 transition-colors"
      >
        <textarea
          ref={textareaRef}
          rows={compact ? 2 : 3}
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Tell Planora what happened today, schedule a meeting, or ask to plan your day around classes…"
          className="w-full bg-transparent text-sm text-white placeholder:text-white/45 resize-y min-h-[54px] px-2 py-1 focus:outline-none"
          aria-label="Central AI assistant input"
        />

        {(isListening || interimText) && (
          <div className="px-2 py-1 rounded-lg bg-white/10 text-xs font-mono text-white/85 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#FF1F7A] animate-pulse" />
            <span>{interimText || "Listening… speak naturally, then edit or send."}</span>
          </div>
        )}

        {voiceError && (
          <div className="px-2 py-1 rounded-lg bg-[#FF1F7A]/15 border border-[#FF1F7A]/30 text-[11px] font-mono text-[#FF8FBB] flex items-center justify-between gap-2">
            <span>{voiceError}</span>
            <button
              type="button"
              onClick={() => setVoiceError(null)}
              className="underline hover:text-white"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
          <span className="font-mono text-[10px] text-white/50 pl-2 hidden sm:inline">
            Enter to send • Shift+Enter for new line
          </span>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={toggleVoice}
              disabled={isSubmitting}
              aria-pressed={isListening}
              title={
                speechSupported
                  ? isListening
                    ? "Stop voice recording"
                    : "Record voice input"
                  : "Speech-to-text not supported in this browser"
              }
              className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-colors ${
                isListening
                  ? "bg-[#FF1F7A] text-white border-[#FF1F7A]"
                  : "bg-white/5 text-white/80 border-white/15 hover:text-white hover:bg-white/15"
              }`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {isListening ? "graphic_eq" : "mic"}
              </span>
            </button>

            <button
              type="submit"
              disabled={isSubmitting || !inputValue.trim()}
              className="px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-opacity"
              style={{
                backgroundColor: "var(--accent-primary)",
                color: "var(--accent-primary-text)",
              }}
            >
              <span>{isSubmitting ? "Working…" : "Send"}</span>
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                arrow_upward
              </span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
