import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  Timestamp,
  Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  StudyMaterial,
  StudyNote,
  ChatSession,
  BLUEPRINT_LIMITS,
  sanitizeMaterialTags,
} from '../types/study';

// Initialize Firebase App, Firestore (with provisioned databaseId), and Auth
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

// Standard Google Login Provider (no blocked enterprise scopes)
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Dedicated Google Keep Workspace Provider (opt-in from Study Notes / Keep panel)
export const KEEP_SCOPE = 'https://www.googleapis.com/auth/keep';
const keepProvider = new GoogleAuthProvider();
keepProvider.addScope(KEEP_SCOPE);

// In-memory cache ONLY for Google Keep OAuth access token (never localStorage/sessionStorage)
let cachedKeepAccessToken: string | null = null;
let isSigningInForKeep = false;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup Firestore connectivity verification
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration: Firestore client is offline.');
    }
  }
}
testConnection();

// Auth state subscription (clears in-memory Keep token when user signs out)
export function subscribeAuthState(
  onUserChange: (user: User | null) => void
): Unsubscribe {
  return onAuthStateChanged(auth, (user) => {
    if (!user && !isSigningInForKeep) {
      cachedKeepAccessToken = null;
    }
    onUserChange(user);
  });
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  await ensureUserProfile(result.user);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  cachedKeepAccessToken = null;
  await signOut(auth);
}

export async function connectGoogleKeep(): Promise<{
  user: User;
  accessToken: string;
}> {
  try {
    isSigningInForKeep = true;
    const result = await signInWithPopup(auth, keepProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google did not return an OAuth access token for Google Keep.');
    }
    cachedKeepAccessToken = credential.accessToken;
    await ensureUserProfile(result.user);
    return { user: result.user, accessToken: cachedKeepAccessToken };
  } finally {
    isSigningInForKeep = false;
  }
}

export function getKeepAccessToken(): string | null {
  return cachedKeepAccessToken;
}

export function clearKeepAccessToken(): void {
  cachedKeepAccessToken = null;
}

// Ensure /users/{uid} exists before any subcollection or material write (Master Gate)
export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Student')
    .trim()
    .slice(0, 100);
  const email = (user.email || 'unknown@example.com').trim().slice(0, 254);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        email,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function timestampToIsoDate(ts: unknown): string {
  if (ts instanceof Timestamp) {
    return ts.toDate().toISOString().slice(0, 10);
  }
  if (typeof ts === 'string' && ts.length >= 10) {
    return ts.slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

function timestampToIso(ts: unknown): string {
  if (ts instanceof Timestamp) {
    return ts.toDate().toISOString();
  }
  if (typeof ts === 'string') {
    return ts;
  }
  return new Date().toISOString();
}

// Subscribe to public shared materials in Firestore
export function subscribePublicMaterials(
  onMaterials: (items: StudyMaterial[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'materials';
  const q = query(collection(db, path), where('visibility', '==', 'public'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: StudyMaterial[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          title: String(d.title || ''),
          courseCode: String(d.courseCode || ''),
          subject: d.subject,
          resourceType: d.resourceType,
          difficulty: d.difficulty,
          fileType: d.fileType,
          description: String(d.description || ''),
          previewContent: String(d.previewContent || ''),
          tags: Array.isArray(d.tags) ? d.tags.map(String) : [],
          uploaderUid: String(d.uploaderUid || ''),
          uploaderName: String(d.uploaderName || 'Student'),
          uploadDate: timestampToIsoDate(d.createdAt),
          fileName: String(d.fileName || 'material.pdf'),
          fileSize: String(d.fileSize || '1.0 MB'),
          downloads: typeof d.downloads === 'number' ? d.downloads : 0,
          upvotes: typeof d.upvotes === 'number' ? d.upvotes : 0,
          visibility: d.visibility === 'private' ? 'private' : 'public',
          source: 'firestore',
        };
      });
      onMaterials(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

export async function createFirestoreMaterial(
  user: User,
  material: StudyMaterial
): Promise<void> {
  await ensureUserProfile(user);
  const path = `materials/${material.id}`;
  const cleanTags = sanitizeMaterialTags(material.tags);

  const payload = {
    title: material.title.trim().slice(0, BLUEPRINT_LIMITS.TITLE_MAX),
    courseCode: material.courseCode.trim().slice(0, BLUEPRINT_LIMITS.COURSE_CODE_MAX),
    subject: material.subject,
    resourceType: material.resourceType,
    difficulty: material.difficulty,
    fileType: material.fileType,
    description: material.description.trim().slice(0, BLUEPRINT_LIMITS.DESCRIPTION_MAX),
    previewContent: material.previewContent.trim().slice(0, BLUEPRINT_LIMITS.PREVIEW_MAX),
    tags: cleanTags,
    uploaderUid: user.uid,
    uploaderName: (user.displayName || material.uploaderName || 'Student')
      .trim()
      .slice(0, BLUEPRINT_LIMITS.UPLOADER_NAME_MAX),
    fileName: material.fileName.trim().slice(0, BLUEPRINT_LIMITS.FILE_NAME_MAX),
    fileSize: material.fileSize.trim().slice(0, BLUEPRINT_LIMITS.FILE_SIZE_MAX),
    downloads: 0,
    upvotes: 0,
    visibility: 'public' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'materials', material.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function incrementFirestoreDownloads(
  materialId: string,
  nextDownloads: number
): Promise<void> {
  const path = `materials/${materialId}`;
  try {
    await updateDoc(doc(db, 'materials', materialId), {
      downloads: nextDownloads,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateFirestoreUpvotes(
  materialId: string,
  nextUpvotes: number
): Promise<void> {
  const path = `materials/${materialId}`;
  try {
    await updateDoc(doc(db, 'materials', materialId), {
      upvotes: Math.max(0, nextUpvotes),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Bookmarks
export function subscribeUserBookmarks(
  userId: string,
  onBookmarks: (materialIds: string[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${userId}/bookmarks`;
  const q = query(collection(db, path), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snapshot) => {
      onBookmarks(snapshot.docs.map((d) => d.id));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

export async function setFirestoreBookmark(
  user: User,
  materialId: string,
  saved: boolean
): Promise<void> {
  const path = `users/${user.uid}/bookmarks/${materialId}`;
  const ref = doc(db, 'users', user.uid, 'bookmarks', materialId);
  try {
    if (saved) {
      await ensureUserProfile(user);
      await setDoc(ref, {
        materialId,
        userId: user.uid,
        savedAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(ref);
    }
  } catch (error) {
    handleFirestoreError(
      error,
      saved ? OperationType.CREATE : OperationType.DELETE,
      path
    );
  }
}

// Study Notes
export function subscribeUserNotes(
  userId: string,
  onNotes: (notes: StudyNote[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${userId}/notes`;
  const q = query(collection(db, path), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: StudyNote[] = snapshot.docs
        .map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            title: String(d.title || ''),
            body: String(d.body || ''),
            courseCode: String(d.courseCode || ''),
            materialId: String(d.materialId || ''),
            syncedToKeep: Boolean(d.syncedToKeep),
            keepNoteName: String(d.keepNoteName || ''),
            updatedAtIso: timestampToIso(d.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
      onNotes(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

export async function saveFirestoreNote(
  user: User,
  note: StudyNote,
  isNew: boolean
): Promise<void> {
  await ensureUserProfile(user);
  const path = `users/${user.uid}/notes/${note.id}`;
  const ref = doc(db, 'users', user.uid, 'notes', note.id);

  const safeFields = {
    title: note.title.trim().slice(0, BLUEPRINT_LIMITS.NOTE_TITLE_MAX) || 'Untitled Note',
    body: note.body.trim().slice(0, BLUEPRINT_LIMITS.NOTE_BODY_MAX) || '-',
    courseCode: note.courseCode.trim().slice(0, BLUEPRINT_LIMITS.COURSE_CODE_MAX),
    materialId: note.materialId.trim().slice(0, 128),
    syncedToKeep: Boolean(note.syncedToKeep),
    keepNoteName: note.keepNoteName.trim().slice(0, 256),
  };

  try {
    if (isNew) {
      await setDoc(ref, {
        ...safeFields,
        userId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...safeFields,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      path
    );
  }
}

export async function deleteFirestoreNote(
  userId: string,
  noteId: string
): Promise<void> {
  const path = `users/${userId}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'notes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Chat Sessions
export function subscribeUserChatSessions(
  userId: string,
  onSessions: (sessions: ChatSession[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${userId}/chatSessions`;
  const q = query(collection(db, path), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: ChatSession[] = snapshot.docs
        .map((docSnap) => {
          const d = docSnap.data();
          const msgs = Array.isArray(d.messages)
            ? d.messages.map((m: Record<string, unknown>, idx: number) => ({
                id: String(m.id || `msg_${idx}`),
                role: m.role === 'model' ? ('model' as const) : ('user' as const),
                text: String(m.text || ''),
                model: m.model ? String(m.model) : undefined,
                timestamp: String(m.timestamp || new Date().toISOString()),
              }))
            : [];
          const model: ChatSession['model'] =
            d.model === 'gemini-3.1-flash-lite'
              ? 'gemini-3.1-flash-lite'
              : 'gemini-4-hydrogen';
          const reasoningMode: ChatSession['reasoningMode'] =
            model === 'gemini-3.1-flash-lite' ? 'fast' : 'balanced';
          return {
            id: docSnap.id,
            title: String(d.title || 'Study Session'),
            model,
            persona: d.persona || 'socratic',
            reasoningMode,
            materialId: null,
            messages: msgs,
            updatedAtIso: timestampToIso(d.updatedAt),
          };
        })
        .sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
      onSessions(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        if (onError && e instanceof Error) onError(e);
      }
    }
  );
}

export async function saveFirestoreChatSession(
  user: User,
  session: ChatSession,
  isNew: boolean
): Promise<void> {
  await ensureUserProfile(user);
  const path = `users/${user.uid}/chatSessions/${session.id}`;
  const ref = doc(db, 'users', user.uid, 'chatSessions', session.id);

  const boundedMessages = session.messages
    .slice(-BLUEPRINT_LIMITS.CHAT_MESSAGES_MAX)
    .map((m) => ({
      id: m.id,
      role: m.role,
      text: m.text.slice(0, 4000),
      model: m.model || session.model,
      timestamp: m.timestamp,
    }));

  const safeFields = {
    title: session.title.trim().slice(0, BLUEPRINT_LIMITS.CHAT_TITLE_MAX) || 'Study Session',
    model: session.model,
    persona: session.persona,
    messages: boundedMessages,
  };

  try {
    if (isNew) {
      await setDoc(ref, {
        ...safeFields,
        userId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...safeFields,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      path
    );
  }
}
