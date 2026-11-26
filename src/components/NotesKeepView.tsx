import React, { useMemo, useState } from 'react';
import {
  Check,
  CloudUpload,
  Copy,
  Download,
  Info,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  KeepRemoteNote,
  StudyNote,
  generateSafeId,
} from '../types/study';
import {
  clearKeepAccessToken,
  connectGoogleKeep,
  getKeepAccessToken,
} from '../lib/firebase';
import {
  KeepApiError,
  createKeepNote,
  deleteKeepNote,
  listKeepNotes,
} from '../lib/keepApi';
import {
  SUBJECT_STYLES,
  inferSubjectFromCourseCode,
} from '../lib/subjectTheme';
import { ConfirmDialog } from './ConfirmDialog';
import { GoogleSignInButton } from './GoogleSignInButton';

interface NotesKeepViewProps {
  notes: StudyNote[];
  isSignedIn: boolean;
  onSaveNote: (note: StudyNote, isNew: boolean) => Promise<void> | void;
  onDeleteNote: (noteId: string) => Promise<void> | void;
  onNotify: (message: string) => void;
}

type PendingAction =
  | { type: 'push_keep'; note: StudyNote }
  | { type: 'delete_keep'; keepNote: KeepRemoteNote }
  | { type: 'delete_local'; note: StudyNote }
  | null;

const DEFAULT_NOTE_ACCENT = {
  topBar: 'bg-gradient-to-r from-amber-500 to-orange-500',
  text: 'text-amber-700 dark:text-amber-400',
  softBg: 'bg-amber-50/75 dark:bg-amber-950/30',
};

function getNoteStyle(courseCode: string) {
  const subject = inferSubjectFromCourseCode(courseCode);
  if (subject) {
    return {
      topBar: SUBJECT_STYLES[subject].topBar,
      text: SUBJECT_STYLES[subject].text,
      softBg: SUBJECT_STYLES[subject].softBg,
    };
  }
  return DEFAULT_NOTE_ACCENT;
}

function extractKeepBody(note: KeepRemoteNote): string {
  if (note.body?.text?.text) return note.body.text.text;
  if (note.body?.list?.listItems) {
    return note.body.list.listItems
      .map((item) => `${item.checked ? '[x]' : '[ ]'} ${item.text?.text || ''}`)
      .join('\n');
  }
  return '';
}

export const NotesKeepView: React.FC<NotesKeepViewProps> = ({
  notes,
  isSignedIn,
  onSaveNote,
  onDeleteNote,
  onNotify,
}) => {
  const [title, setTitle] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [body, setBody] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [savingNote, setSavingNote] = useState(false);

  // Search & quick action feedback
  const [noteQuery, setNoteQuery] = useState('');
  const [copiedNoteId, setCopiedNoteId] = useState<string | null>(null);

  // Google Keep state (token stored strictly in memory via firebase.ts)
  const [keepConnected, setKeepConnected] = useState(Boolean(getKeepAccessToken()));
  const [keepNotes, setKeepNotes] = useState<KeepRemoteNote[]>([]);
  const [keepLoading, setKeepLoading] = useState(false);
  const [keepError, setKeepError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const composerAccent = useMemo(() => {
    const subject = inferSubjectFromCourseCode(courseCode);
    return subject
      ? SUBJECT_STYLES[subject].topBar
      : 'bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500';
  }, [courseCode]);

  const filteredNotes = useMemo(() => {
    const q = noteQuery.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter((n) =>
      `${n.title} ${n.courseCode} ${n.body}`.toLowerCase().includes(q)
    );
  }, [notes, noteQuery]);

  const handleEditSelect = (note: StudyNote) => {
    setEditingId(note.id);
    setTitle(note.title);
    setCourseCode(note.courseCode);
    setBody(note.body);
  };

  const handleResetEditor = () => {
    setEditingId(null);
    setTitle('');
    setCourseCode('');
    setBody('');
  };

  const handleCopyNote = async (note: StudyNote) => {
    const text = note.courseCode
      ? `[${note.courseCode}] ${note.title}\n\n${note.body}`
      : `${note.title}\n\n${note.body}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNoteId(note.id);
      onNotify('Note copied to clipboard.');
      window.setTimeout(() => {
        setCopiedNoteId((curr) => (curr === note.id ? null : curr));
      }, 2000);
    } catch {
      onNotify('Unable to copy note to clipboard.');
    }
  };

  const handleExportMarkdown = (note: StudyNote) => {
    const mdLines = [
      `# ${note.courseCode ? `[${note.courseCode}] ` : ''}${note.title}`,
      '',
      `_Updated ${new Date(note.updatedAtIso).toLocaleDateString()}_`,
      '',
      note.body,
      '',
    ].join('\n');

    const blob = new Blob([mdLines], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const safeSlug = note.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 48);
    anchor.href = url;
    anchor.download = `${safeSlug || 'study_note'}.md`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    onNotify(`Exported ${anchor.download}`);
  };

  const handleNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;

    const existing = editingId ? notes.find((n) => n.id === editingId) : null;
    const nextNote: StudyNote = {
      id: existing ? existing.id : generateSafeId('note'),
      title: title.trim().slice(0, BLUEPRINT_LIMITS.NOTE_TITLE_MAX),
      body: body.trim().slice(0, BLUEPRINT_LIMITS.NOTE_BODY_MAX),
      courseCode: courseCode.trim().toUpperCase().slice(0, BLUEPRINT_LIMITS.COURSE_CODE_MAX),
      materialId: existing?.materialId || '',
      syncedToKeep: existing?.syncedToKeep || false,
      keepNoteName: existing?.keepNoteName || '',
      updatedAtIso: new Date().toISOString(),
    };

    try {
      setSavingNote(true);
      await onSaveNote(nextNote, !existing);
      handleResetEditor();
      onNotify(existing ? 'Study note updated.' : 'Study note saved.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleConnectKeep = async () => {
    setKeepLoading(true);
    setKeepError(null);
    try {
      const { accessToken } = await connectGoogleKeep();
      setKeepConnected(true);
      const remoteNotes = await listKeepNotes(accessToken);
      setKeepNotes(remoteNotes);
      onNotify('Connected to Google Keep.');
    } catch (err) {
      clearKeepAccessToken();
      setKeepConnected(false);
      if (err instanceof KeepApiError && err.isEnterpriseRestriction) {
        setKeepError(
          `Google Keep API rejected this account (${err.message}). Google Keep API requires an enterprise Google Workspace account with domain-wide delegation enabled by an administrator. Your notes remain saved locally and in Firebase Firestore.`
        );
      } else {
        const msg = err instanceof Error ? err.message : 'Unable to connect Google Keep.';
        setKeepError(
          `${msg} Note: The Google Keep API is restricted to enterprise Google Workspace accounts with domain-wide delegation.`
        );
      }
    } finally {
      setKeepLoading(false);
    }
  };

  const handleRefreshKeep = async () => {
    const token = getKeepAccessToken();
    if (!token) {
      setKeepConnected(false);
      return;
    }
    setKeepLoading(true);
    setKeepError(null);
    try {
      const remoteNotes = await listKeepNotes(token);
      setKeepNotes(remoteNotes);
    } catch (err) {
      setKeepError(err instanceof Error ? err.message : 'Could not fetch Google Keep notes.');
    } finally {
      setKeepLoading(false);
    }
  };

  const executeConfirmedAction = async () => {
    if (!pendingAction) return;
    setConfirmBusy(true);
    setKeepError(null);

    try {
      if (pendingAction.type === 'delete_local') {
        await onDeleteNote(pendingAction.note.id);
        if (editingId === pendingAction.note.id) handleResetEditor();
        onNotify('Study note deleted.');
      } else if (pendingAction.type === 'push_keep') {
        const token = getKeepAccessToken();
        if (!token) {
          setKeepConnected(false);
          setKeepError('Connect Google Keep first before syncing a note.');
        } else {
          const fullTitle = pendingAction.note.courseCode
            ? `[${pendingAction.note.courseCode}] ${pendingAction.note.title}`
            : pendingAction.note.title;
          const created = await createKeepNote(token, fullTitle, pendingAction.note.body);
          await onSaveNote(
            {
              ...pendingAction.note,
              syncedToKeep: true,
              keepNoteName: created.name || '',
              updatedAtIso: new Date().toISOString(),
            },
            false
          );
          setKeepNotes((prev) => [created, ...prev]);
          onNotify('Note exported to Google Keep.');
        }
      } else if (pendingAction.type === 'delete_keep') {
        const token = getKeepAccessToken();
        if (!token) {
          setKeepConnected(false);
          setKeepError('Google Keep session expired. Please reconnect.');
        } else {
          await deleteKeepNote(token, pendingAction.keepNote.name);
          setKeepNotes((prev) =>
            prev.filter((n) => n.name !== pendingAction.keepNote.name)
          );
          onNotify('Note permanently deleted from Google Keep.');
        }
      }
    } catch (err) {
      setKeepError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setConfirmBusy(false);
      setPendingAction(null);
    }
  };

  const getConfirmCopy = () => {
    if (!pendingAction) return { title: '', desc: '', label: 'Confirm', destructive: false };
    if (pendingAction.type === 'push_keep') {
      return {
        title: 'Create note in Google Keep?',
        desc: `This will create a new note titled "${pendingAction.note.title}" in your Google Keep account.`,
        label: 'Save to Google Keep',
        destructive: false,
      };
    }
    if (pendingAction.type === 'delete_keep') {
      return {
        title: 'Delete note from Google Keep?',
        desc: `Permanently delete "${pendingAction.keepNote.title || 'Untitled Keep Note'}" from Google Keep? This cannot be undone.`,
        label: 'Delete from Keep',
        destructive: true,
      };
    }
    return {
      title: 'Delete study note?',
      desc: `Remove "${pendingAction.note.title}" from your Study Notes library?`,
      label: 'Delete Note',
      destructive: true,
    };
  };

  const confirmCopy = getConfirmCopy();

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Study Notes & Google Keep
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Capture lecture takeaways, key formulas, and exam reminders.{' '}
            {isSignedIn
              ? 'Synced to your Firebase account.'
              : 'Saved locally — sign in with Google to sync across devices.'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Study Notes Composer & Saved List */}
        <div className="lg:col-span-7 space-y-6">
          <form
            onSubmit={handleNoteSubmit}
            className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-xs"
          >
            <div className={`h-[3px] w-full ${composerAccent}`} aria-hidden="true" />
            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {editingId ? 'Edit Study Note' : 'New Study Note'}
                </h2>
                {editingId && (
                  <button
                    type="button"
                    onClick={handleResetEditor}
                    className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    Cancel edit
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="note-title" className="sr-only">
                    Note title
                  </label>
                  <input
                    id="note-title"
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.NOTE_TITLE_MAX}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Note title (e.g., Dijkstra vs Bellman-Ford summary)"
                    className="w-full h-10 px-3 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-[#0E1014] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="note-course" className="sr-only">
                    Course code
                  </label>
                  <input
                    id="note-course"
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.COURSE_CODE_MAX}
                    value={courseCode}
                    onChange={(e) => setCourseCode(e.target.value)}
                    placeholder="Course (e.g., CS-204)"
                    className="w-full h-10 px-3 text-sm font-mono uppercase rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-[#0E1014] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-blue-600"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="note-body" className="sr-only">
                  Note content
                </label>
                <textarea
                  id="note-body"
                  required
                  rows={4}
                  maxLength={BLUEPRINT_LIMITS.NOTE_BODY_MAX}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Write key definitions, proof sketches, or questions for office hours..."
                  className="w-full p-3 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50/70 dark:bg-[#0E1014] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-blue-600"
                />
                <div className="flex items-center justify-between text-[11px] text-zinc-400 dark:text-zinc-500">
                  <span>Tip: Start course code with CS, MATH, PHYS, ECON, or LIT for subject colour coding.</span>
                  <span className="font-mono tabular-nums">
                    {body.length}/{BLUEPRINT_LIMITS.NOTE_BODY_MAX}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end">
                <button
                  type="submit"
                  disabled={savingNote}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-xs transition-all cursor-pointer disabled:opacity-60"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  {savingNote ? 'Saving...' : editingId ? 'Update Note' : 'Save Note'}
                </button>
              </div>
            </div>
          </form>

          {/* Saved Notes List + Real-time Search */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Your Notes
                </h2>
                <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                  · {filteredNotes.length}
                  {noteQuery.trim() ? ` of ${notes.length}` : ''}{' '}
                  {notes.length === 1 ? 'note' : 'notes'}
                </span>
              </div>

              {notes.length > 0 && (
                <div className="relative w-full sm:w-64">
                  <Search
                    className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <label htmlFor="notes-search" className="sr-only">
                    Search your notes
                  </label>
                  <input
                    id="notes-search"
                    type="text"
                    value={noteQuery}
                    onChange={(e) => setNoteQuery(e.target.value)}
                    placeholder="Filter notes by title or course..."
                    className="w-full h-8 pl-8 pr-7 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-blue-600"
                  />
                  {noteQuery && (
                    <button
                      type="button"
                      onClick={() => setNoteQuery('')}
                      aria-label="Clear note filter"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {notes.length === 0 ? (
              <div className="p-8 text-center rounded-xl border border-dashed border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/30 dark:bg-indigo-950/15 space-y-2">
                <StickyNote
                  className="w-6 h-6 mx-auto text-indigo-500 dark:text-indigo-400"
                  aria-hidden="true"
                />
                <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                  No study notes yet
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Write a note above, save an AI Tutor explanation, or click &ldquo;Add to Notes&rdquo; inside any material preview.
                </p>
              </div>
            ) : filteredNotes.length === 0 ? (
              <div className="p-8 text-center rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 space-y-2">
                <Search className="w-5 h-5 mx-auto text-zinc-400" aria-hidden="true" />
                <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                  No notes match &ldquo;{noteQuery}&rdquo;
                </p>
                <button
                  type="button"
                  onClick={() => setNoteQuery('')}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Clear search filter
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredNotes.map((note) => {
                  const style = getNoteStyle(note.courseCode);
                  const isCopied = copiedNoteId === note.id;
                  return (
                    <article
                      key={note.id}
                      className="bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-xs hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors"
                    >
                      <div className={`h-[3px] w-full ${style.topBar}`} aria-hidden="true" />
                      <div className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                              {note.courseCode && (
                                <>
                                  <span className={`font-mono font-semibold ${style.text}`}>
                                    {note.courseCode}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                </>
                              )}
                              <span>
                                Updated {new Date(note.updatedAtIso).toLocaleDateString()}
                              </span>
                              {note.syncedToKeep && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-medium text-emerald-600 dark:text-emerald-400">
                                    Synced to Keep
                                  </span>
                                </>
                              )}
                            </div>
                            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                              {note.title}
                            </h3>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleCopyNote(note)}
                              title="Copy note text"
                              aria-label={`Copy ${note.title}`}
                              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                                isCopied
                                  ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40'
                                  : 'text-zinc-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                              }`}
                            >
                              {isCopied ? (
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleExportMarkdown(note)}
                              title="Export as Markdown (.md)"
                              aria-label={`Export ${note.title} as Markdown`}
                              className="p-1.5 rounded-md text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditSelect(note)}
                              className="px-2 py-1 text-xs font-medium rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                            >
                              Edit
                            </button>
                            {keepConnected && (
                              <button
                                type="button"
                                onClick={() => setPendingAction({ type: 'push_keep', note })}
                                title="Save note to Google Keep"
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors cursor-pointer"
                              >
                                <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
                                Keep
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setPendingAction({ type: 'delete_local', note })}
                              aria-label={`Delete ${note.title}`}
                              className="p-1.5 rounded-md text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <p className="text-sm text-zinc-600 dark:text-zinc-400 whitespace-pre-line leading-relaxed">
                          {note.body}
                        </p>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Google Keep Workspace Integration Panel */}
        <aside className="lg:col-span-5 bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-xs">
          <div
            className="h-[3px] w-full bg-gradient-to-r from-amber-400 via-yellow-500 to-orange-500"
            aria-hidden="true"
          />
          <div className="px-5 py-4 bg-amber-50/60 dark:bg-amber-950/20 border-b border-amber-200/60 dark:border-amber-900/40 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Google Keep Workspace
              </h2>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Read and sync notes directly with Google Keep
              </p>
            </div>
            {keepConnected && (
              <button
                type="button"
                onClick={handleRefreshKeep}
                disabled={keepLoading}
                aria-label="Refresh Google Keep notes"
                className="p-2 rounded-lg border border-amber-200 dark:border-amber-800/70 bg-white dark:bg-[#131519] text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${keepLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              </button>
            )}
          </div>

          <div className="p-5 space-y-4">
            <div className="p-3 rounded-lg bg-amber-50/50 dark:bg-[#0E1014] border border-amber-200/70 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-400 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="leading-relaxed">
                The Google Keep API is an enterprise Google Workspace service. Personal{' '}
                <span className="font-mono">@gmail.com</span> accounts cannot authorize Keep API scopes without domain-wide delegation; all Study Notes on the left remain synced via Firebase Firestore.
              </p>
            </div>

            {!keepConnected ? (
              <div className="space-y-3 pt-1">
                <GoogleSignInButton
                  onClick={handleConnectKeep}
                  disabled={keepLoading}
                  label={keepLoading ? 'Connecting Google Keep...' : 'Connect Google Keep'}
                  className="w-full"
                />
              </div>
            ) : (
              <div className="space-y-3">
                {keepLoading ? (
                  <div className="flex items-center gap-2 py-6 justify-center text-xs text-zinc-500">
                    <Loader2 className="w-4 h-4 animate-spin text-amber-500" aria-hidden="true" />
                    Loading Google Keep notes...
                  </div>
                ) : keepNotes.length === 0 ? (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 py-4 text-center">
                    No Google Keep notes returned. Click &ldquo;Keep&rdquo; on any study note to push it to Keep.
                  </p>
                ) : (
                  <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {keepNotes.map((kn) => (
                      <li key={kn.name} className="py-3 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                            {kn.title || 'Untitled Keep Note'}
                          </h3>
                          <button
                            type="button"
                            onClick={() => setPendingAction({ type: 'delete_keep', keepNote: kn })}
                            aria-label={`Delete ${kn.title || 'note'} from Google Keep`}
                            className="p-1 text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                        <p className="text-xs text-zinc-600 dark:text-zinc-400 whitespace-pre-line line-clamp-4">
                          {extractKeepBody(kn)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {keepError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/70 text-xs text-amber-800 dark:text-amber-200 leading-relaxed"
              >
                {keepError}
              </div>
            )}
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={confirmCopy.title}
        description={confirmCopy.desc}
        confirmLabel={confirmCopy.label}
        destructive={confirmCopy.destructive}
        busy={confirmBusy}
        onConfirm={executeConfirmedAction}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
};
