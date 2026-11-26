import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowUpDown,
  BookOpen,
  Bookmark,
  Download,
  LayoutGrid,
  List,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  SlidersHorizontal,
  StickyNote,
  Sun,
  X,
} from 'lucide-react';
import {
  ActiveTab,
  ChatSession,
  DIFFICULTIES,
  Difficulty,
  RESOURCE_TYPES,
  ResourceType,
  SUBJECTS,
  SortOption,
  StudyMaterial,
  StudyNote,
  Subject,
  generateSafeId,
} from './types/study';
import { SAMPLE_MATERIALS } from './data/sampleMaterials';
import {
  createFirestoreMaterial,
  deleteFirestoreNote,
  incrementFirestoreDownloads,
  saveFirestoreChatSession,
  saveFirestoreNote,
  setFirestoreBookmark,
  signInWithGoogle,
  signOutUser,
  subscribeAuthState,
  subscribePublicMaterials,
  subscribeUserBookmarks,
  subscribeUserChatSessions,
  subscribeUserNotes,
  updateFirestoreUpvotes,
} from './lib/firebase';
import { SUBJECT_STYLES } from './lib/subjectTheme';
import { ResourceCard } from './components/ResourceCard';
import { PreviewModal } from './components/PreviewModal';
import { UploadModal } from './components/UploadModal';
import { NotesKeepView } from './components/NotesKeepView';
import { StudyTutorView } from './components/StudyTutorView';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { getUploadedFile, saveUploadedFile } from './lib/fileStore';

const STORAGE_KEYS = {
  THEME: 'folio_theme',
  VIEW_MODE: 'folio_view_mode_v1',
  LOCAL_MATERIALS: 'folio_local_materials_v1',
  BOOKMARKS: 'folio_bookmarks_v1',
  UPVOTES: 'folio_upvotes_v1',
  DOWNLOAD_DELTAS: 'folio_download_deltas_v1',
  UPVOTE_DELTAS: 'folio_upvote_deltas_v1',
  NOTES: 'folio_notes_v1',
  CHAT_SESSIONS: 'folio_chat_sessions_v1',
};

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function createInitialSession(): ChatSession {
  return {
    id: generateSafeId('chat'),
    title: 'New Study Session',
    model: 'gemini-4-hydrogen',
    persona: 'socratic',
    reasoningMode: 'balanced',
    materialId: null,
    messages: [],
    updatedAtIso: new Date().toISOString(),
  };
}

export default function App() {
  // Theme state synced with <html class="dark"> & localStorage
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.THEME);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_KEYS.THEME, darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage quota errors
    }
  }, [darkMode]);

  // View mode (grid/list) persisted in localStorage
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.VIEW_MODE) === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.VIEW_MODE, viewMode);
    } catch {}
  }, [viewMode]);

  // Auth & Firebase sync state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  // Navigation & layout state
  const [activeTab, setActiveTab] = useState<ActiveTab>('all');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Search, Filter & Sort state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubjects, setSelectedSubjects] = useState<Subject[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<ResourceType[]>([]);
  const [selectedDifficulties, setSelectedDifficulties] = useState<Difficulty[]>([]);
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Data state (localStorage + Firestore sync)
  const [localMaterials, setLocalMaterials] = useState<StudyMaterial[]>(() =>
    safeReadJson<StudyMaterial[]>(STORAGE_KEYS.LOCAL_MATERIALS, [])
  );
  const [firestoreMaterials, setFirestoreMaterials] = useState<StudyMaterial[]>([]);
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>(() =>
    safeReadJson<string[]>(STORAGE_KEYS.BOOKMARKS, ['mat_cs204_graphs', 'mat_phys102_maxwell'])
  );
  const [upvotedIds, setUpvotedIds] = useState<string[]>(() =>
    safeReadJson<string[]>(STORAGE_KEYS.UPVOTES, [])
  );
  const [downloadDeltas, setDownloadDeltas] = useState<Record<string, number>>(() =>
    safeReadJson<Record<string, number>>(STORAGE_KEYS.DOWNLOAD_DELTAS, {})
  );
  const [upvoteDeltas, setUpvoteDeltas] = useState<Record<string, number>>(() =>
    safeReadJson<Record<string, number>>(STORAGE_KEYS.UPVOTE_DELTAS, {})
  );
  const [notes, setNotes] = useState<StudyNote[]>(() =>
    safeReadJson<StudyNote[]>(STORAGE_KEYS.NOTES, [])
  );
  const [chatSessions, setChatSessions] = useState<ChatSession[]>(() => {
    const stored = safeReadJson<ChatSession[]>(STORAGE_KEYS.CHAT_SESSIONS, []);
    return stored.length > 0 ? stored : [createInitialSession()];
  });
  const [activeChatId, setActiveChatId] = useState<string>(() => chatSessions[0]?.id || '');
  const [tutorMaterialId, setTutorMaterialId] = useState<string | null>(null);

  // Modals & Toast
  const [previewMaterialId, setPreviewMaterialId] = useState<string | null>(null);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToastMessage(msg);
  };

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  // Keyboard shortcuts: "/" or Cmd/Ctrl+K focuses search when viewing resource feed
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (uploadModalOpen || previewMaterialId) return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (activeTab !== 'all' && activeTab !== 'saved') {
          setActiveTab('all');
        }
        window.setTimeout(() => searchInputRef.current?.focus(), 0);
      } else if (e.key === '/' && !isTyping && (activeTab === 'all' || activeTab === 'saved')) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, uploadModalOpen, previewMaterialId]);

  // Persist local state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.LOCAL_MATERIALS, JSON.stringify(localMaterials));
    } catch {}
  }, [localMaterials]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.BOOKMARKS, JSON.stringify(bookmarkedIds));
    } catch {}
  }, [bookmarkedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.UPVOTES, JSON.stringify(upvotedIds));
    } catch {}
  }, [upvotedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.DOWNLOAD_DELTAS, JSON.stringify(downloadDeltas));
    } catch {}
  }, [downloadDeltas]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.UPVOTE_DELTAS, JSON.stringify(upvoteDeltas));
    } catch {}
  }, [upvoteDeltas]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.NOTES, JSON.stringify(notes));
    } catch {}
  }, [notes]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.CHAT_SESSIONS, JSON.stringify(chatSessions));
    } catch {}
  }, [chatSessions]);

  // Subscribe to Firebase Auth
  useEffect(() => {
    const unsub = subscribeAuthState((firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Subscribe to public Firestore materials & user private collections when authenticated
  useEffect(() => {
    if (!authReady) return;
    const unsubMaterials = subscribePublicMaterials(
      (items) => setFirestoreMaterials(items),
      () => {
        // Non-fatal: sample + localStorage materials remain fully interactive
      }
    );
    return () => unsubMaterials();
  }, [authReady]);

  useEffect(() => {
    if (!authReady || !user) return;
    const unsubBookmarks = subscribeUserBookmarks(
      user.uid,
      (remoteIds) => {
        if (remoteIds.length > 0) {
          setBookmarkedIds((prev) => Array.from(new Set([...prev, ...remoteIds])));
        }
      },
      () => {}
    );
    const unsubNotes = subscribeUserNotes(
      user.uid,
      (remoteNotes) => {
        if (remoteNotes.length > 0) {
          setNotes(remoteNotes);
        }
      },
      () => {}
    );
    const unsubChats = subscribeUserChatSessions(
      user.uid,
      (remoteSessions) => {
        if (remoteSessions.length > 0) {
          setChatSessions(remoteSessions);
          setActiveChatId((curr) =>
            remoteSessions.some((s) => s.id === curr) ? curr : remoteSessions[0].id
          );
        }
      },
      () => {}
    );
    return () => {
      unsubBookmarks();
      unsubNotes();
      unsubChats();
    };
  }, [authReady, user]);

  // Combine Firestore materials, local uploads, and 8 pre-populated sample materials
  const allMaterials = useMemo<StudyMaterial[]>(() => {
    const byId = new Map<string, StudyMaterial>();

    for (const sample of SAMPLE_MATERIALS) {
      byId.set(sample.id, {
        ...sample,
        downloads: sample.downloads + (downloadDeltas[sample.id] || 0),
        upvotes: Math.max(0, sample.upvotes + (upvoteDeltas[sample.id] || 0)),
      });
    }

    for (const local of localMaterials) {
      byId.set(local.id, {
        ...local,
        downloads: local.downloads + (downloadDeltas[local.id] || 0),
        upvotes: Math.max(0, local.upvotes + (upvoteDeltas[local.id] || 0)),
      });
    }

    for (const remote of firestoreMaterials) {
      byId.set(remote.id, remote);
    }

    return Array.from(byId.values());
  }, [localMaterials, firestoreMaterials, downloadDeltas, upvoteDeltas]);

  const totalDownloads = useMemo(
    () => allMaterials.reduce((sum, item) => sum + item.downloads, 0),
    [allMaterials]
  );

  const previewMaterial = useMemo(
    () => allMaterials.find((m) => m.id === previewMaterialId) || null,
    [allMaterials, previewMaterialId]
  );

  // Filter & sort pipeline
  const filteredMaterials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const base = allMaterials.filter((item) => {
      if (activeTab === 'saved' && !bookmarkedIds.includes(item.id)) {
        return false;
      }
      if (selectedSubjects.length > 0 && !selectedSubjects.includes(item.subject)) {
        return false;
      }
      if (selectedTypes.length > 0 && !selectedTypes.includes(item.resourceType)) {
        return false;
      }
      if (
        selectedDifficulties.length > 0 &&
        !selectedDifficulties.includes(item.difficulty)
      ) {
        return false;
      }
      if (q) {
        const haystack = [
          item.title,
          item.courseCode,
          item.subject,
          item.description,
          item.uploaderName,
          item.resourceType,
          ...item.tags,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return [...base].sort((a, b) => {
      if (sortBy === 'most_downloaded') return b.downloads - a.downloads;
      if (sortBy === 'highest_rated') return b.upvotes - a.upvotes;
      return b.uploadDate.localeCompare(a.uploadDate);
    });
  }, [
    allMaterials,
    activeTab,
    bookmarkedIds,
    selectedSubjects,
    selectedTypes,
    selectedDifficulties,
    searchQuery,
    sortBy,
  ]);

  const activeFilterCount =
    selectedSubjects.length + selectedTypes.length + selectedDifficulties.length;

  const subjectCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const m of allMaterials) {
      counts[m.subject] = (counts[m.subject] || 0) + 1;
    }
    return counts;
  }, [allMaterials]);

  const toggleFilter = <T,>(
    value: T,
    list: T[],
    setter: React.Dispatch<React.SetStateAction<T[]>>
  ) => {
    setter(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  };

  const clearAllFilters = () => {
    setSelectedSubjects([]);
    setSelectedTypes([]);
    setSelectedDifficulties([]);
    setSearchQuery('');
  };

  // Auth handlers
  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    try {
      const signedUser = await signInWithGoogle();
      notify(`Signed in as ${signedUser.displayName || signedUser.email}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Sign-in cancelled.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    notify('Signed out.');
  };

  // Resource handlers
  const handleToggleBookmark = async (materialId: string) => {
    const nextSaved = !bookmarkedIds.includes(materialId);
    setBookmarkedIds((prev) =>
      nextSaved ? [...prev, materialId] : prev.filter((id) => id !== materialId)
    );
    notify(nextSaved ? 'Saved to your library.' : 'Removed from Saved Library.');

    if (user) {
      try {
        await setFirestoreBookmark(user, materialId, nextSaved);
      } catch (err) {
        console.error('Bookmark sync error:', err);
      }
    }
  };

  const handleToggleUpvote = async (material: StudyMaterial) => {
    const alreadyUpvoted = upvotedIds.includes(material.id);
    const delta = alreadyUpvoted ? -1 : 1;

    setUpvotedIds((prev) =>
      alreadyUpvoted ? prev.filter((id) => id !== material.id) : [...prev, material.id]
    );

    if (material.source === 'firestore' && user) {
      try {
        await updateFirestoreUpvotes(material.id, Math.max(0, material.upvotes + delta));
      } catch (err) {
        console.error('Upvote sync error:', err);
      }
    } else {
      setUpvoteDeltas((prev) => ({
        ...prev,
        [material.id]: (prev[material.id] || 0) + delta,
      }));
    }
  };

  const handleDownload = async (material: StudyMaterial) => {
    const stored = await getUploadedFile(material.id);

    if (stored) {
      const url = URL.createObjectURL(stored.blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = stored.name;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      notify(`Downloaded ${stored.name}`);
    } else {
      // Generate and download a formatted academic study document for sample items
      const content = [
        `${material.courseCode} — ${material.title}`,
        `Subject: ${material.subject} | Type: ${material.resourceType} | Level: ${material.difficulty}`,
        `Shared by: ${material.uploaderName} on ${material.uploadDate}`,
        `Tags: ${material.tags.map((t) => `#${t}`).join(' ')}`,
        '',
        '------------------------------------------------------------',
        'SUMMARY',
        '------------------------------------------------------------',
        material.description,
        '',
        '------------------------------------------------------------',
        'STUDY CONTENT',
        '------------------------------------------------------------',
        material.previewContent,
        '',
      ].join('\n');

      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      const baseName = material.fileName.replace(/\.[^/.]+$/, '');
      anchor.download = `${baseName}_study_guide.txt`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      notify(`Downloaded ${material.fileName}`);
    }

    if (material.source === 'firestore' && user) {
      try {
        await incrementFirestoreDownloads(material.id, material.downloads + 1);
      } catch (err) {
        console.error('Download count sync error:', err);
      }
    } else {
      setDownloadDeltas((prev) => ({
        ...prev,
        [material.id]: (prev[material.id] || 0) + 1,
      }));
    }
  };

  const handleUploadMaterial = async (
    material: StudyMaterial,
    file?: File | null,
    openPreviewAfter = true
  ) => {
    if (file) {
      await saveUploadedFile(material.id, file);
    }

    setLocalMaterials((prev) => [material, ...prev]);

    if (openPreviewAfter) {
      setActiveTab('all');
      setPreviewMaterialId(material.id);
    }

    if (user) {
      try {
        await createFirestoreMaterial(user, material);
        notify('Material published and synced.');
        return;
      } catch (err) {
        console.error('Firestore upload error:', err);
      }
    }
    notify('Material published to feed.');
  };

  const handleSaveMaterialToNotes = async (material: StudyMaterial) => {
    const newNote: StudyNote = {
      id: generateSafeId('note'),
      title: material.title.slice(0, 140),
      courseCode: material.courseCode,
      materialId: material.id,
      body: `${material.description}\n\nKey Excerpt:\n${material.previewContent.slice(0, 1200)}`,
      syncedToKeep: false,
      keepNoteName: '',
      updatedAtIso: new Date().toISOString(),
    };
    await handleSaveNote(newNote, true);
    notify('Added summary to Study Notes.');
  };

  const handleSaveTutorReplyToNotes = async (
    title: string,
    body: string,
    courseCode: string
  ) => {
    const newNote: StudyNote = {
      id: generateSafeId('note'),
      title: title.slice(0, 140),
      courseCode: courseCode.toUpperCase().slice(0, 24),
      materialId: tutorMaterialId || '',
      body: body.slice(0, 8000),
      syncedToKeep: false,
      keepNoteName: '',
      updatedAtIso: new Date().toISOString(),
    };
    await handleSaveNote(newNote, true);
    notify('Saved AI Tutor reply to Study Notes.');
  };

  const handleSaveNote = async (note: StudyNote, isNew: boolean) => {
    setNotes((prev) => {
      const exists = prev.some((n) => n.id === note.id);
      if (exists) {
        return prev.map((n) => (n.id === note.id ? note : n));
      }
      return [note, ...prev];
    });

    if (user) {
      try {
        await saveFirestoreNote(user, note, isNew);
      } catch (err) {
        console.error('Note sync error:', err);
      }
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
    if (user) {
      try {
        await deleteFirestoreNote(user.uid, noteId);
      } catch (err) {
        console.error('Delete note sync error:', err);
      }
    }
  };

  const handleCreateChatSession = async (session: ChatSession) => {
    setChatSessions((prev) => [session, ...prev]);
    setActiveChatId(session.id);
    if (user) {
      try {
        await saveFirestoreChatSession(user, session, true);
      } catch (err) {
        console.error('Chat session create sync error:', err);
      }
    }
  };

  const handleUpdateChatSession = async (session: ChatSession) => {
    const isNew = !chatSessions.some((s) => s.id === session.id);
    setChatSessions((prev) =>
      isNew ? [session, ...prev] : prev.map((s) => (s.id === session.id ? session : s))
    );
    if (user) {
      try {
        await saveFirestoreChatSession(user, session, isNew);
      } catch (err) {
        console.error('Chat session update sync error:', err);
      }
    }
  };

  const handleDeleteChatSession = (sessionId: string) => {
    setChatSessions((prev) => {
      const remaining = prev.filter((s) => s.id !== sessionId);
      if (remaining.length === 0) {
        const fresh = createInitialSession();
        setActiveChatId(fresh.id);
        return [fresh];
      }
      if (activeChatId === sessionId) {
        setActiveChatId(remaining[0].id);
      }
      return remaining;
    });
    notify('Removed tutor thread.');
  };

  const handleAskTutorFromMaterial = (material: StudyMaterial) => {
    setTutorMaterialId(material.id);
    setActiveTab('tutor');
  };

  const handleTagClick = (tag: string) => {
    setSearchQuery(tag);
    if (activeTab !== 'all' && activeTab !== 'saved') {
      setActiveTab('all');
    }
  };

  const showResourceFeed = activeTab === 'all' || activeTab === 'saved';

  const renderFilterControls = () => (
    <div className="space-y-6">
      {/* Subject Filter */}
      <div className="space-y-2">
        <h2 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          Subject
        </h2>
        <div className="space-y-1">
          {SUBJECTS.map((subject) => {
            const active = selectedSubjects.includes(subject);
            const style = SUBJECT_STYLES[subject];
            return (
              <button
                key={subject}
                type="button"
                onClick={() => toggleFilter(subject, selectedSubjects, setSelectedSubjects)}
                aria-pressed={active}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 text-sm rounded-lg border transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 ${
                  active
                    ? `${style.softBg} ${style.softBorder} ${style.text} font-medium`
                    : 'border-transparent text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${style.dot}`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{subject}</span>
                </span>
                <span className="font-mono text-xs tabular-nums text-zinc-400 dark:text-zinc-500">
                  {subjectCounts[subject] || 0}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Resource Type Filter */}
      <div className="space-y-2">
        <h2 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          Resource Type
        </h2>
        <div className="space-y-1">
          {RESOURCE_TYPES.map((type) => {
            const active = selectedTypes.includes(type);
            return (
              <button
                key={type}
                type="button"
                onClick={() => toggleFilter(type, selectedTypes, setSelectedTypes)}
                aria-pressed={active}
                className={`w-full text-left px-2.5 py-2 text-sm rounded-lg border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 ${
                  active
                    ? 'bg-indigo-50/90 dark:bg-indigo-950/50 border-indigo-200/80 dark:border-indigo-800/60 text-indigo-700 dark:text-indigo-300 font-medium'
                    : 'border-transparent text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70'
                }`}
              >
                {type}
              </button>
            );
          })}
        </div>
      </div>

      {/* Difficulty Filter */}
      <div className="space-y-2">
        <h2 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          Difficulty Level
        </h2>
        <div className="space-y-1">
          {DIFFICULTIES.map((level) => {
            const active = selectedDifficulties.includes(level);
            return (
              <button
                key={level}
                type="button"
                onClick={() =>
                  toggleFilter(level, selectedDifficulties, setSelectedDifficulties)
                }
                aria-pressed={active}
                className={`w-full text-left px-2.5 py-2 text-sm rounded-lg border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 ${
                  active
                    ? 'bg-violet-50/90 dark:bg-violet-950/50 border-violet-200/80 dark:border-violet-800/60 text-violet-700 dark:text-violet-300 font-medium'
                    : 'border-transparent text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70'
                }`}
              >
                {level}
              </button>
            );
          })}
        </div>
      </div>

      {activeFilterCount > 0 && (
        <button
          type="button"
          onClick={clearAllFilters}
          className="w-full py-2 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 hover:bg-rose-100/70 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
        >
          Reset filters ({activeFilterCount})
        </button>
      )}

      {/* Account & Theme Controls */}
      <div className="pt-5 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
        <button
          type="button"
          onClick={() => setDarkMode((prev) => !prev)}
          className="w-full flex items-center justify-between px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          <span>{darkMode ? 'Dark theme' : 'Light theme'}</span>
          {darkMode ? (
            <Moon className="w-4 h-4 text-indigo-400" aria-hidden="true" />
          ) : (
            <Sun className="w-4 h-4 text-amber-500" aria-hidden="true" />
          )}
        </button>

        {user ? (
          <div className="p-3 rounded-lg bg-white/90 dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800 space-y-2.5 shadow-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Student profile'}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-full object-cover shrink-0 ring-2 ring-indigo-500/30"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                  {(user.displayName || user.email || 'S').slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                  {user.displayName || 'Student'}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                  {user.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Sign out
            </button>
          </div>
        ) : (
          <GoogleSignInButton
            onClick={handleGoogleSignIn}
            disabled={authBusy}
            label={authBusy ? 'Signing in...' : 'Sign in with Google'}
            className="w-full"
          />
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col folio-canvas text-zinc-900 dark:text-zinc-100">
      {/* Strict 3-Zone Sticky Top Navigation Bar */}
      <header className="sticky top-0 z-30 h-14 bg-white/90 dark:bg-[#0B0C0E]/90 backdrop-blur-md border-b border-zinc-200/90 dark:border-zinc-800">
        <div className="h-full max-w-[1440px] mx-auto px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark with colourful 2-tone geometric mark (+ mobile menu trigger) */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open navigation and filters"
              className="lg:hidden p-2 -ml-2 rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab('all');
              }}
              className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-100 whitespace-nowrap shrink-0"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                className="shrink-0"
              >
                <defs>
                  <linearGradient id="folio-brand-grad" x1="0" y1="0" x2="24" y2="24">
                    <stop offset="0%" stopColor="#2563EB" />
                    <stop offset="55%" stopColor="#4F46E5" />
                    <stop offset="100%" stopColor="#7C3AED" />
                  </linearGradient>
                </defs>
                <rect width="24" height="24" rx="6" fill="url(#folio-brand-grad)" />
                <path
                  d="M7.5 7.5H16.5V10H10.3V12.2H15.2V14.6H10.3V17.5H7.5V7.5Z"
                  fill="white"
                />
              </svg>
              <span>Folio</span>
            </a>
          </div>

          {/* Zone 2: Clean Single-Line Text Navigation Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {(
              [
                { id: 'all', label: 'All Materials' },
                {
                  id: 'saved',
                  label: `Saved Library (${bookmarkedIds.length})`,
                },
                { id: 'notes', label: 'Study Notes' },
                { id: 'tutor', label: 'AI Tutor' },
              ] as const
            ).map((nav) => {
              const active = activeTab === nav.id;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => setActiveTab(nav.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative py-4 text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 ${
                    active
                      ? 'text-zinc-900 dark:text-zinc-100 font-semibold'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {nav.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2.5px] rounded-full bg-gradient-to-r from-blue-600 via-indigo-500 to-violet-500"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setUploadModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Share Material
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Filter & Nav Drawer */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-zinc-950/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Filters and navigation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileDrawerOpen(false);
          }}
        >
          <div className="w-80 max-w-[85vw] h-full bg-white dark:bg-[#0E1014] border-r border-zinc-200 dark:border-zinc-800 p-5 overflow-y-auto space-y-6">
            <div className="flex items-center justify-between">
              <span className="font-display text-base font-bold text-zinc-900 dark:text-zinc-100">
                Folio
              </span>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close drawer"
                className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <nav className="md:hidden space-y-1 pb-4 border-b border-zinc-200 dark:border-zinc-800">
              {(
                [
                  { id: 'all', label: 'All Materials' },
                  { id: 'saved', label: `Saved Library (${bookmarkedIds.length})` },
                  { id: 'notes', label: 'Study Notes & Keep' },
                  { id: 'tutor', label: 'AI Tutor' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileDrawerOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2.5 text-sm font-medium rounded-lg cursor-pointer ${
                    activeTab === item.id
                      ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                      : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>

            {renderFilterControls()}
          </div>
        </div>
      )}

      {/* Main Responsive Workspace */}
      <div className="flex-1 w-full max-w-[1440px] mx-auto flex">
        {/* Collapsible Desktop Sidebar */}
        {!sidebarCollapsed && (
          <aside
            aria-label="Resource filters"
            className="hidden lg:block w-64 shrink-0 border-r border-zinc-200/80 dark:border-zinc-800/90 bg-white/55 dark:bg-[#0D0F13]/70 px-5 py-6"
          >
            <div className="sticky top-20 space-y-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Filters & Account
                </span>
                <button
                  type="button"
                  onClick={() => setSidebarCollapsed(true)}
                  aria-label="Collapse sidebar"
                  title="Collapse sidebar"
                  className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              {renderFilterControls()}
            </div>
          </aside>
        )}

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {showResourceFeed ? (
            <div className="space-y-5">
              {/* Heading & Context Bar */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="flex items-start gap-3">
                  {sidebarCollapsed && (
                    <button
                      type="button"
                      onClick={() => setSidebarCollapsed(false)}
                      aria-label="Expand sidebar"
                      title="Expand filters sidebar"
                      className="hidden lg:inline-flex mt-1 p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                  <div className="space-y-1">
                    <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                      {activeTab === 'saved' ? 'Saved Library' : 'Academic Study Materials'}
                    </h1>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400">
                      {activeTab === 'saved'
                        ? 'Your bookmarked lecture notes, cheat sheets, slides, and past exam papers.'
                        : 'Peer-shared lecture notes, worked past papers, formula sheets, and seminar decks.'}
                    </p>
                  </div>
                </div>

                {/* Mobile quick tab switcher */}
                <div className="flex md:hidden items-center gap-1 p-1 rounded-lg bg-zinc-200/70 dark:bg-zinc-800/80 self-start">
                  <button
                    type="button"
                    onClick={() => setActiveTab('all')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                      activeTab === 'all'
                        ? 'bg-white dark:bg-[#131519] text-zinc-900 dark:text-zinc-100'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('saved')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                      activeTab === 'saved'
                        ? 'bg-white dark:bg-[#131519] text-zinc-900 dark:text-zinc-100'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    Saved ({bookmarkedIds.length})
                  </button>
                </div>
              </div>

              {/* Compact Live Workspace Stats Strip (unboxed, clean typography) */}
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 py-2.5 border-y border-zinc-200/80 dark:border-zinc-800/80 text-xs">
                <div className="inline-flex items-center gap-2 text-zinc-600 dark:text-zinc-400">
                  <BookOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                  <span className="font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {allMaterials.length}
                  </span>
                  <span>Resources</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab(activeTab === 'saved' ? 'all' : 'saved')}
                  className="inline-flex items-center gap-2 text-zinc-600 dark:text-zinc-400 hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer"
                >
                  <Bookmark className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                  <span className="font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {bookmarkedIds.length}
                  </span>
                  <span>Saved</span>
                </button>
                <div className="inline-flex items-center gap-2 text-zinc-600 dark:text-zinc-400">
                  <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span className="font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {totalDownloads.toLocaleString()}
                  </span>
                  <span>Total Downloads</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('notes')}
                  className="inline-flex items-center gap-2 text-zinc-600 dark:text-zinc-400 hover:text-violet-600 dark:hover:text-violet-400 transition-colors cursor-pointer"
                >
                  <StickyNote className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" aria-hidden="true" />
                  <span className="font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {notes.length}
                  </span>
                  <span>Study Notes</span>
                </button>
              </div>

              {/* Colourful Interactive Subject Quick-Filter Bar */}
              <div
                className="flex items-center gap-2 overflow-x-auto pb-1"
                role="group"
                aria-label="Quick filter by subject"
              >
                <button
                  type="button"
                  onClick={() => setSelectedSubjects([])}
                  aria-pressed={selectedSubjects.length === 0}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    selectedSubjects.length === 0
                      ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100 shadow-xs'
                      : 'bg-white dark:bg-[#131519] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <span>All Subjects</span>
                  <span className="font-mono text-[11px] opacity-75 tabular-nums">
                    {allMaterials.length}
                  </span>
                </button>

                {SUBJECTS.map((subject) => {
                  const active = selectedSubjects.includes(subject);
                  const style = SUBJECT_STYLES[subject];
                  return (
                    <button
                      key={subject}
                      type="button"
                      onClick={() => toggleFilter(subject, selectedSubjects, setSelectedSubjects)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                        active
                          ? `${style.activeBtn} shadow-xs`
                          : 'bg-white dark:bg-[#131519] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          active ? 'bg-current opacity-85' : style.dot
                        }`}
                        aria-hidden="true"
                      />
                      <span>{subject}</span>
                      <span className="font-mono text-[11px] opacity-75 tabular-nums">
                        {subjectCounts[subject] || 0}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Search, Mobile Filters, Sort & View Mode Toolbar */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <div className="relative flex-1">
                  <Search
                    className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <label htmlFor="material-search" className="sr-only">
                    Search materials by title, course code, tags, or description
                  </label>
                  <input
                    ref={searchInputRef}
                    id="material-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        if (searchQuery) {
                          setSearchQuery('');
                        } else {
                          e.currentTarget.blur();
                        }
                      }
                    }}
                    placeholder="Search by title, course code (CS-204), tags, or description..."
                    className="w-full h-10 pl-10 pr-10 text-sm rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-blue-600 shadow-xs"
                  />
                  {!searchQuery && (
                    <kbd
                      aria-hidden="true"
                      className="hidden sm:inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-mono text-zinc-400 border border-zinc-200 dark:border-zinc-700 rounded bg-zinc-50 dark:bg-[#0E1014] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    >
                      /
                    </kbd>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(true)}
                    className="lg:hidden inline-flex items-center gap-1.5 h-10 px-3 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                    Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                  </button>

                  <div className="relative flex items-center">
                    <ArrowUpDown
                      className="w-3.5 h-3.5 text-zinc-400 absolute left-3 pointer-events-none"
                      aria-hidden="true"
                    />
                    <label htmlFor="material-sort" className="sr-only">
                      Sort materials
                    </label>
                    <select
                      id="material-sort"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as SortOption)}
                      className="h-10 pl-8 pr-8 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] text-zinc-800 dark:text-zinc-200 focus-visible:outline-2 focus-visible:outline-blue-600 cursor-pointer shadow-xs"
                    >
                      <option value="newest">Sort: Newest</option>
                      <option value="most_downloaded">Sort: Most Downloaded</option>
                      <option value="highest_rated">Sort: Highest Rated</option>
                    </select>
                  </div>

                  {/* Grid / List View Toggle */}
                  <div
                    role="group"
                    aria-label="Layout view"
                    className="inline-flex items-center h-10 p-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] shadow-xs"
                  >
                    <button
                      type="button"
                      onClick={() => setViewMode('grid')}
                      aria-pressed={viewMode === 'grid'}
                      aria-label="Grid view"
                      title="Grid view"
                      className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                        viewMode === 'grid'
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
                          : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200'
                      }`}
                    >
                      <LayoutGrid className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('list')}
                      aria-pressed={viewMode === 'list'}
                      aria-label="List view"
                      title="List view"
                      className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                        viewMode === 'list'
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
                          : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200'
                      }`}
                    >
                      <List className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  {sidebarCollapsed && (
                    <button
                      type="button"
                      onClick={() => setDarkMode((prev) => !prev)}
                      aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                      className="hidden lg:inline-flex items-center justify-center w-10 h-10 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      {darkMode ? (
                        <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
                      ) : (
                        <Moon className="w-4 h-4 text-indigo-500" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>
              </div>

              {/* Result summary & Removable Active Filter Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-mono tabular-nums mr-1">
                    Showing {filteredMaterials.length} of{' '}
                    {activeTab === 'saved' ? bookmarkedIds.length : allMaterials.length}{' '}
                    resources
                  </p>

                  {selectedSubjects.map((s) => (
                    <button
                      key={`sub-${s}`}
                      type="button"
                      onClick={() =>
                        setSelectedSubjects((prev) => prev.filter((item) => item !== s))
                      }
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium cursor-pointer ${SUBJECT_STYLES[s].softBg} ${SUBJECT_STYLES[s].softBorder} ${SUBJECT_STYLES[s].text}`}
                    >
                      <span>{s}</span>
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  ))}

                  {selectedTypes.map((t) => (
                    <button
                      key={`type-${t}`}
                      type="button"
                      onClick={() =>
                        setSelectedTypes((prev) => prev.filter((item) => item !== t))
                      }
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/80 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-[11px] font-medium cursor-pointer"
                    >
                      <span>{t}</span>
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  ))}

                  {selectedDifficulties.map((d) => (
                    <button
                      key={`diff-${d}`}
                      type="button"
                      onClick={() =>
                        setSelectedDifficulties((prev) => prev.filter((item) => item !== d))
                      }
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-violet-200 dark:border-violet-800/60 bg-violet-50/80 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 text-[11px] font-medium cursor-pointer"
                    >
                      <span>{d}</span>
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  ))}

                  {searchQuery.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#131519] text-zinc-700 dark:text-zinc-300 text-[11px] font-medium cursor-pointer"
                    >
                      <span>Query: &ldquo;{searchQuery.trim()}&rdquo;</span>
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {(activeFilterCount > 0 || searchQuery.trim().length > 0) && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer"
                  >
                    Clear all
                  </button>
                )}
              </div>

              {/* Resource Grid / List or Empty State */}
              {filteredMaterials.length === 0 ? (
                <div className="py-16 px-6 text-center rounded-xl border border-dashed border-indigo-200 dark:border-indigo-900/60 bg-white/70 dark:bg-[#131519]/60 space-y-4">
                  <div className="mx-auto w-11 h-11 rounded-xl bg-gradient-to-br from-blue-500/15 to-violet-500/15 dark:from-blue-500/20 dark:to-violet-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                    {activeTab === 'saved' && bookmarkedIds.length === 0 ? (
                      <Bookmark className="w-5 h-5" aria-hidden="true" />
                    ) : (
                      <Search className="w-5 h-5" aria-hidden="true" />
                    )}
                  </div>
                  <div className="space-y-1 max-w-sm mx-auto">
                    <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                      {activeTab === 'saved' && bookmarkedIds.length === 0
                        ? 'Your Saved Library is empty'
                        : 'No matching study materials'}
                    </h2>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400">
                      {activeTab === 'saved' && bookmarkedIds.length === 0
                        ? 'Bookmark lecture notes, past papers, or cheat sheets to keep them ready for exam week.'
                        : 'Try broadening your search terms or clearing active subject and difficulty filters.'}
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-3">
                    {activeTab === 'saved' && bookmarkedIds.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => setActiveTab('all')}
                        className="px-4 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white transition-all cursor-pointer"
                      >
                        Browse All Materials
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={clearAllFilters}
                        className="px-4 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white transition-all cursor-pointer"
                      >
                        Reset all filters
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div
                  className={
                    viewMode === 'list'
                      ? 'flex flex-col gap-3'
                      : 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4'
                  }
                >
                  {filteredMaterials.map((material) => (
                    <ResourceCard
                      key={material.id}
                      material={material}
                      viewMode={viewMode}
                      isBookmarked={bookmarkedIds.includes(material.id)}
                      isUpvoted={upvotedIds.includes(material.id)}
                      onPreview={(m) => setPreviewMaterialId(m.id)}
                      onDownload={handleDownload}
                      onToggleBookmark={handleToggleBookmark}
                      onToggleUpvote={handleToggleUpvote}
                      onTagClick={handleTagClick}
                    />
                  ))}
                </div>
              )}
            </div>
          ) : activeTab === 'notes' ? (
            <NotesKeepView
              notes={notes}
              isSignedIn={Boolean(user)}
              onSaveNote={handleSaveNote}
              onDeleteNote={handleDeleteNote}
              onNotify={notify}
            />
          ) : (
            <StudyTutorView
              materials={allMaterials}
              sessions={chatSessions}
              activeSessionId={activeChatId}
              initialMaterialId={tutorMaterialId}
              onSelectSession={setActiveChatId}
              onCreateSession={handleCreateChatSession}
              onUpdateSession={handleUpdateChatSession}
              onDeleteSession={handleDeleteChatSession}
              onSaveReplyToNotes={handleSaveTutorReplyToNotes}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <PreviewModal
        material={previewMaterial}
        isBookmarked={previewMaterial ? bookmarkedIds.includes(previewMaterial.id) : false}
        isUpvoted={previewMaterial ? upvotedIds.includes(previewMaterial.id) : false}
        onClose={() => setPreviewMaterialId(null)}
        onDownload={handleDownload}
        onToggleBookmark={handleToggleBookmark}
        onToggleUpvote={handleToggleUpvote}
        onSaveToNotes={handleSaveMaterialToNotes}
        onAskTutor={handleAskTutorFromMaterial}
      />

      <UploadModal
        open={uploadModalOpen}
        defaultUploaderName={user?.displayName || 'Student Contributor'}
        defaultUploaderUid={user?.uid || 'local_student'}
        onClose={() => setUploadModalOpen(false)}
        onSubmit={handleUploadMaterial}
      />

      {/* Quiet Accessible Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border border-indigo-500/40 dark:border-indigo-400/40 text-xs font-medium shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
