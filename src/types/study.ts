export type Subject =
  | 'Computer Science'
  | 'Mathematics'
  | 'Physics'
  | 'Economics'
  | 'Literature';

export type ResourceType =
  | 'Lecture Notes'
  | 'Past Papers'
  | 'Cheat Sheets'
  | 'Slides';

export type Difficulty = 'Introductory' | 'Intermediate' | 'Advanced';

export type FileType = 'PDF' | 'DOCX' | 'PPTX' | 'TXT' | 'IMG';

export type SortOption = 'newest' | 'most_downloaded' | 'highest_rated';

export type ActiveTab = 'all' | 'saved' | 'notes' | 'tutor';

export type TutorPersona = 'socratic' | 'exam_coach' | 'simplifier' | 'proof_reviewer';

export type ReasoningMode = 'fast' | 'balanced' | 'deep';

export const SUBJECTS: Subject[] = [
  'Computer Science',
  'Mathematics',
  'Physics',
  'Economics',
  'Literature',
];

export const RESOURCE_TYPES: ResourceType[] = [
  'Lecture Notes',
  'Past Papers',
  'Cheat Sheets',
  'Slides',
];

export const DIFFICULTIES: Difficulty[] = [
  'Introductory',
  'Intermediate',
  'Advanced',
];

export const FILE_TYPES: FileType[] = ['PDF', 'DOCX', 'PPTX', 'TXT', 'IMG'];

// Blueprint validation constants synchronized verbatim with firebase-blueprint.json
export const BLUEPRINT_LIMITS = {
  TITLE_MIN: 3,
  TITLE_MAX: 140,
  COURSE_CODE_MIN: 2,
  COURSE_CODE_MAX: 24,
  COURSE_CODE_PATTERN: /^[A-Za-z0-9\-\s]+$/,
  DESCRIPTION_MIN: 10,
  DESCRIPTION_MAX: 600,
  PREVIEW_MIN: 10,
  PREVIEW_MAX: 8000,
  TAGS_MAX_COUNT: 8,
  TAG_MAX_LEN: 32,
  UPLOADER_NAME_MAX: 80,
  FILE_NAME_MAX: 160,
  FILE_SIZE_MAX: 32,
  NOTE_TITLE_MAX: 140,
  NOTE_BODY_MAX: 4000,
  CHAT_TITLE_MAX: 120,
  CHAT_MESSAGES_MAX: 40,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
} as const;

export interface StudyMaterial {
  id: string;
  title: string;
  courseCode: string;
  subject: Subject;
  resourceType: ResourceType;
  difficulty: Difficulty;
  fileType: FileType;
  description: string;
  previewContent: string;
  tags: string[];
  uploaderUid: string;
  uploaderName: string;
  uploadDate: string; // ISO date YYYY-MM-DD for display & sorting
  fileName: string;
  fileSize: string;
  pages?: number;
  downloads: number;
  upvotes: number;
  visibility: 'public' | 'private';
  source: 'sample' | 'local' | 'firestore';
}

export interface StudyNote {
  id: string;
  title: string;
  body: string;
  courseCode: string;
  materialId: string;
  syncedToKeep: boolean;
  keepNoteName: string;
  updatedAtIso: string;
}

export interface KeepRemoteNote {
  name: string;
  title?: string;
  body?: {
    text?: { text?: string };
    list?: { listItems?: Array<{ text?: { text?: string }; checked?: boolean }> };
  };
  updateTime?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  model?: string;
  timestamp: string;
}

export interface ChatSession {
  id: string;
  title: string;
  model: 'gemini-3.1-flash-lite' | 'gemini-4-hydrogen';
  persona: TutorPersona;
  reasoningMode: ReasoningMode;
  materialId: string | null;
  messages: ChatMessage[];
  updatedAtIso: string;
}

export function sanitizeMaterialTags(rawTags: string[]): string[] {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const tag of rawTags) {
    const normalized = tag.trim().toLowerCase().replace(/^#+/, '').slice(0, BLUEPRINT_LIMITS.TAG_MAX_LEN);
    if (normalized.length > 0 && !seen.has(normalized)) {
      seen.add(normalized);
      cleaned.push(normalized);
    }
    if (cleaned.length >= BLUEPRINT_LIMITS.TAGS_MAX_COUNT) break;
  }
  return cleaned;
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}
