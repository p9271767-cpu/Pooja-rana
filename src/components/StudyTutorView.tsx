import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Loader2,
  Plus,
  Send,
  Sparkles,
  StickyNote,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  ChatMessage,
  ChatSession,
  ReasoningMode,
  StudyMaterial,
  TutorPersona,
  generateSafeId,
} from '../types/study';
import { SUBJECT_STYLES } from '../lib/subjectTheme';
import { FormattedMessage } from './FormattedMessage';

interface StudyTutorViewProps {
  materials: StudyMaterial[];
  sessions: ChatSession[];
  activeSessionId: string;
  initialMaterialId: string | null;
  onSelectSession: (sessionId: string) => void;
  onCreateSession: (session: ChatSession) => void;
  onUpdateSession: (session: ChatSession) => void;
  onDeleteSession?: (sessionId: string) => void;
  onSaveReplyToNotes?: (title: string, body: string, courseCode: string) => void;
}

const PERSONAS: Array<{
  id: TutorPersona;
  label: string;
  summary: string;
  topBar: string;
  activeBg: string;
  dot: string;
}> = [
  {
    id: 'socratic',
    label: 'Socratic Tutor',
    summary: 'Step-by-step guidance with understanding checks',
    topBar: 'bg-gradient-to-r from-blue-600 to-indigo-500',
    activeBg:
      'bg-blue-50/90 dark:bg-blue-950/45 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/70',
    dot: 'bg-blue-500',
  },
  {
    id: 'exam_coach',
    label: 'Exam Prep Coach',
    summary: 'Practice questions, mark schemes, and common pitfalls',
    topBar: 'bg-gradient-to-r from-emerald-600 to-teal-500',
    activeBg:
      'bg-emerald-50/90 dark:bg-emerald-950/45 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70',
    dot: 'bg-emerald-500',
  },
  {
    id: 'simplifier',
    label: 'Concept Simplifier',
    summary: 'Clear intuition and concrete analogies',
    topBar: 'bg-gradient-to-r from-violet-600 to-purple-500',
    activeBg:
      'bg-violet-50/90 dark:bg-violet-950/45 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800/70',
    dot: 'bg-violet-500',
  },
  {
    id: 'proof_reviewer',
    label: 'Proof & Code Reviewer',
    summary: 'Rigorous verification of derivations and algorithms',
    topBar: 'bg-gradient-to-r from-rose-600 to-pink-500',
    activeBg:
      'bg-rose-50/90 dark:bg-rose-950/45 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/70',
    dot: 'bg-rose-500',
  },
];

const REASONING_MODES: Array<{
  id: ReasoningMode;
  label: string;
  model: 'gemini-3.1-flash-lite' | 'gemini-4-hydrogen';
}> = [
  { id: 'fast', label: 'Fast (Flash Lite)', model: 'gemini-3.1-flash-lite' },
  { id: 'balanced', label: 'Balanced (Hydrogen)', model: 'gemini-4-hydrogen' },
  { id: 'deep', label: 'Deep Reasoning (Hydrogen High)', model: 'gemini-4-hydrogen' },
];

const STARTER_PROMPTS = [
  'Quiz me with 3 short-answer exam questions on the attached material.',
  'Explain the core intuition behind this topic in plain language.',
  'Walk through a worked example step by step and flag common mistakes.',
];

export const StudyTutorView: React.FC<StudyTutorViewProps> = ({
  materials,
  sessions,
  activeSessionId,
  initialMaterialId,
  onSelectSession,
  onCreateSession,
  onUpdateSession,
  onDeleteSession,
  onSaveReplyToNotes,
}) => {
  const activeSession =
    sessions.find((s) => s.id === activeSessionId) || sessions[0] || null;

  const activePersona =
    PERSONAS.find((p) => p.id === activeSession?.persona) || PERSONAS[0];

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attachedMaterialId, setAttachedMaterialId] = useState<string | null>(
    initialMaterialId || activeSession?.materialId || null
  );
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);
  const [ttsLoadingId, setTtsLoadingId] = useState<string | null>(null);
  const [ttsAudioUrl, setTtsAudioUrl] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [savedMsgId, setSavedMsgId] = useState<string | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialMaterialId) {
      setAttachedMaterialId(initialMaterialId);
    }
  }, [initialMaterialId]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeSession?.messages.length, sending]);

  useEffect(() => {
    return () => {
      if (ttsAudioUrl) URL.revokeObjectURL(ttsAudioUrl);
    };
  }, [ttsAudioUrl]);

  const attachedMaterial = materials.find((m) => m.id === attachedMaterialId) || null;
  const attachedSubjectStyle = attachedMaterial
    ? SUBJECT_STYLES[attachedMaterial.subject]
    : null;

  const handleNewChat = () => {
    const fresh: ChatSession = {
      id: generateSafeId('chat'),
      title: attachedMaterial
        ? `${attachedMaterial.courseCode} Study Session`
        : 'New Study Session',
      model: 'gemini-4-hydrogen',
      persona: activeSession?.persona || 'socratic',
      reasoningMode: activeSession?.reasoningMode || 'balanced',
      materialId: attachedMaterialId,
      messages: [],
      updatedAtIso: new Date().toISOString(),
    };
    onCreateSession(fresh);
    setError(null);
  };

  const handlePersonaChange = (persona: TutorPersona) => {
    if (!activeSession) return;
    onUpdateSession({
      ...activeSession,
      persona,
      updatedAtIso: new Date().toISOString(),
    });
  };

  const handleModeChange = (reasoningMode: ReasoningMode) => {
    if (!activeSession) return;
    const modeInfo = REASONING_MODES.find((m) => m.id === reasoningMode)!;
    onUpdateSession({
      ...activeSession,
      reasoningMode,
      model: modeInfo.model,
      updatedAtIso: new Date().toISOString(),
    });
  };

  const handleCopyReply = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedMsgId(msg.id);
      window.setTimeout(() => {
        setCopiedMsgId((curr) => (curr === msg.id ? null : curr));
      }, 2000);
    } catch {
      setError('Unable to copy text to clipboard.');
    }
  };

  const handleSaveReply = (msg: ChatMessage) => {
    if (!onSaveReplyToNotes) return;
    const titleBase = attachedMaterial
      ? `Tutor: ${attachedMaterial.title}`
      : activeSession?.title || 'AI Tutor Explanation';
    const course = attachedMaterial?.courseCode || '';
    onSaveReplyToNotes(titleBase.slice(0, 140), msg.text, course);
    setSavedMsgId(msg.id);
    window.setTimeout(() => {
      setSavedMsgId((curr) => (curr === msg.id ? null : curr));
    }, 2500);
  };

  const sendMessage = async (textOverride?: string) => {
    const prompt = (textOverride ?? input).trim();
    if (!prompt || sending || !activeSession) return;

    setInput('');
    setError(null);

    const userMsg: ChatMessage = {
      id: generateSafeId('msg'),
      role: 'user',
      text: prompt,
      timestamp: new Date().toISOString(),
    };

    const nextTitle =
      activeSession.messages.length === 0
        ? prompt.slice(0, 60)
        : activeSession.title;

    const updatedWithUser: ChatSession = {
      ...activeSession,
      title: nextTitle,
      materialId: attachedMaterialId,
      messages: [...activeSession.messages, userMsg],
      updatedAtIso: new Date().toISOString(),
    };

    onUpdateSession(updatedWithUser);
    setSending(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: updatedWithUser.messages.map((m) => ({
            role: m.role,
            text: m.text,
          })),
          reasoningMode: updatedWithUser.reasoningMode,
          persona: updatedWithUser.persona,
          materialContext: attachedMaterial
            ? {
                title: attachedMaterial.title,
                courseCode: attachedMaterial.courseCode,
                subject: attachedMaterial.subject,
                description: attachedMaterial.description,
                previewContent: attachedMaterial.previewContent,
              }
            : null,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to reach Study Tutor.');
      }

      const assistantMsg: ChatMessage = {
        id: generateSafeId('msg'),
        role: 'model',
        text: data.reply,
        model: data.model,
        timestamp: new Date().toISOString(),
      };

      onUpdateSession({
        ...updatedWithUser,
        messages: [...updatedWithUser.messages, assistantMsg],
        updatedAtIso: new Date().toISOString(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chat request failed.');
    } finally {
      setSending(false);
    }
  };

  const handleReadMessageAloud = async (msg: ChatMessage) => {
    setTtsLoadingId(msg.id);
    setPlayingMessageId(msg.id);
    setError(null);
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: msg.text.slice(0, 1800),
          mode: 'single',
          voiceName: 'Kore',
          style: 'Warm, clear university tutor explaining a concept',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Audio generation failed.');

      const binary = atob(data.audioBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: 'audio/wav' });
      const nextUrl = URL.createObjectURL(blob);
      setTtsAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not synthesize audio.');
      setPlayingMessageId(null);
    } finally {
      setTtsLoadingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            AI Study Tutor
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Multi-turn academic partner with role-based guidance, reasoning controls, audio read-aloud, and material grounding.
          </p>
        </div>

        <button
          type="button"
          onClick={handleNewChat}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-xs transition-all whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          New Session
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Session Sidebar */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 space-y-3 shadow-xs">
            <h2 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Tutor Role
            </h2>
            <div className="space-y-1.5">
              {PERSONAS.map((p) => {
                const selected = activeSession?.persona === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handlePersonaChange(p.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg border transition-all cursor-pointer ${
                      selected
                        ? p.activeBg
                        : 'border-transparent text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/70'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${p.dot}`}
                        aria-hidden="true"
                      />
                      <span>{p.label}</span>
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug mt-0.5 pl-4">
                      {p.summary}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 space-y-2.5 shadow-xs">
            <h2 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Recent Threads
            </h2>
            <div className="space-y-1 max-h-56 overflow-y-auto">
              {sessions.map((s) => {
                const isActive = s.id === activeSession?.id;
                return (
                  <div
                    key={s.id}
                    className={`group flex items-center gap-1 rounded-lg transition-colors ${
                      isActive
                        ? 'bg-indigo-50/90 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                        : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectSession(s.id)}
                      className={`flex-1 min-w-0 text-left px-2.5 py-2 text-xs truncate cursor-pointer ${
                        isActive ? 'font-semibold' : ''
                      }`}
                    >
                      {s.title}
                    </button>
                    {onDeleteSession && (
                      <button
                        type="button"
                        onClick={() => onDeleteSession(s.id)}
                        aria-label={`Delete thread ${s.title}`}
                        title="Delete thread"
                        className="p-1.5 mr-1 rounded-md text-zinc-400 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-rose-600 dark:hover:text-rose-400 transition-all cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Main Chat Surface */}
        <section className="lg:col-span-9 flex flex-col h-[660px] bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-xs">
          {/* Persona-coded Top Accent Bar */}
          <div className={`h-[3px] w-full shrink-0 ${activePersona.topBar}`} aria-hidden="true" />

          {/* Controls Bar */}
          <div
            className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 ${
              attachedSubjectStyle
                ? attachedSubjectStyle.softBg
                : 'bg-zinc-50/80 dark:bg-[#0E1014]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <BookOpen
                className={`w-4 h-4 shrink-0 ${
                  attachedSubjectStyle
                    ? attachedSubjectStyle.text
                    : 'text-indigo-500 dark:text-indigo-400'
                }`}
                aria-hidden="true"
              />
              <label htmlFor="tutor-material-select" className="sr-only">
                Attach study material context
              </label>
              <select
                id="tutor-material-select"
                value={attachedMaterialId || ''}
                onChange={(e) => setAttachedMaterialId(e.target.value || null)}
                className="h-8 max-w-xs w-full px-2.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#131519] text-zinc-800 dark:text-zinc-200 focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                <option value="">No material attached (General Q&A)</option>
                {materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.courseCode} — {m.title}
                  </option>
                ))}
              </select>
              {attachedMaterial && (
                <button
                  type="button"
                  onClick={() => setAttachedMaterialId(null)}
                  aria-label="Detach study material"
                  className="p-1 rounded-md text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-white/60 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <label htmlFor="tutor-mode-select" className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Depth
              </label>
              <select
                id="tutor-mode-select"
                value={activeSession?.reasoningMode || 'balanced'}
                onChange={(e) => handleModeChange(e.target.value as ReasoningMode)}
                className="h-8 px-2.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#131519] text-zinc-800 dark:text-zinc-200 focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                {REASONING_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Scrollable Message Thread */}
          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5 bg-zinc-50/40 dark:bg-[#0D0F13]">
            {!activeSession || activeSession.messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-5">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-sm">
                  <Sparkles className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    {activePersona.label} is ready
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {attachedMaterial
                      ? `Grounded in ${attachedMaterial.courseCode}: ${attachedMaterial.title}`
                      : 'Attach any study material above or ask a question across Computer Science, Mathematics, Physics, Economics, or Literature.'}
                  </p>
                </div>

                <div className="w-full space-y-2">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendMessage(prompt)}
                      className="w-full text-left px-3.5 py-2.5 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] text-zinc-700 dark:text-zinc-300 hover:border-indigo-300 dark:hover:border-indigo-700 hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30 transition-all cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              activeSession.messages.map((msg) => {
                const isUser = msg.role === 'user';
                const isCopied = copiedMsgId === msg.id;
                const isSaved = savedMsgId === msg.id;
                const isTtsLoading = ttsLoadingId === msg.id;

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                        isUser
                          ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-xs whitespace-pre-wrap'
                          : 'bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 shadow-xs'
                      }`}
                    >
                      {isUser ? msg.text : <FormattedMessage text={msg.text} />}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 mt-1.5 px-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                      <span className="font-medium">
                        {isUser ? 'You' : activePersona.label}
                      </span>
                      {!isUser && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleCopyReply(msg)}
                            className={`inline-flex items-center gap-1 transition-colors cursor-pointer ${
                              isCopied
                                ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                : 'hover:text-blue-600 dark:hover:text-blue-400'
                            }`}
                          >
                            {isCopied ? (
                              <Check className="w-3 h-3" aria-hidden="true" />
                            ) : (
                              <Copy className="w-3 h-3" aria-hidden="true" />
                            )}
                            {isCopied ? 'Copied' : 'Copy'}
                          </button>

                          {onSaveReplyToNotes && (
                            <button
                              type="button"
                              onClick={() => handleSaveReply(msg)}
                              className={`inline-flex items-center gap-1 transition-colors cursor-pointer ${
                                isSaved
                                  ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                  : 'hover:text-violet-600 dark:hover:text-violet-400'
                              }`}
                            >
                              {isSaved ? (
                                <Check className="w-3 h-3" aria-hidden="true" />
                              ) : (
                                <StickyNote className="w-3 h-3" aria-hidden="true" />
                              )}
                              {isSaved ? 'Saved to Notes' : 'Save to Notes'}
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={isTtsLoading}
                            onClick={() => handleReadMessageAloud(msg)}
                            className="inline-flex items-center gap-1 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer disabled:opacity-60"
                          >
                            {isTtsLoading ? (
                              <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                            ) : (
                              <Volume2 className="w-3 h-3" aria-hidden="true" />
                            )}
                            {isTtsLoading ? 'Generating...' : 'Listen'}
                          </button>
                        </>
                      )}
                    </div>

                    {playingMessageId === msg.id && ttsAudioUrl && (
                      <div className="mt-2 w-full max-w-sm">
                        <audio controls autoPlay src={ttsAudioUrl} className="w-full h-8" />
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {sending && (
              <div className="flex items-center gap-2 text-xs text-indigo-600 dark:text-indigo-400 font-medium">
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Working through your question...
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300"
              >
                {error}
              </div>
            )}
            <div ref={threadEndRef} />
          </div>

          {/* Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex items-center gap-2.5 p-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519]"
          >
            <label htmlFor="tutor-chat-input" className="sr-only">
              Ask the study tutor a question
            </label>
            <input
              id="tutor-chat-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
              placeholder="Ask a follow-up question, request a practice problem, or verify a proof..."
              className="flex-1 h-10 px-3.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-[#0E1014] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-blue-600"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message"
              className="inline-flex items-center gap-1.5 h-10 px-4 text-xs font-semibold rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              Send
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
