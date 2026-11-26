import { FileType, Subject } from '../types/study';

export interface SubjectStyle {
  topBar: string;
  text: string;
  softBg: string;
  softBorder: string;
  activeBtn: string;
  dot: string;
  quickTags: string[];
}

export const SUBJECT_STYLES: Record<Subject, SubjectStyle> = {
  'Computer Science': {
    topBar: 'bg-gradient-to-r from-blue-600 to-indigo-500',
    text: 'text-blue-600 dark:text-blue-400',
    softBg: 'bg-blue-50/75 dark:bg-blue-950/35',
    softBorder: 'border-blue-200/80 dark:border-blue-800/60',
    activeBtn:
      'bg-blue-600 text-white border-blue-600 dark:bg-blue-500 dark:border-blue-500 dark:text-white',
    dot: 'bg-blue-500',
    quickTags: ['algorithms', 'systems', 'graphs', 'midterm', 'cheatsheet'],
  },
  Mathematics: {
    topBar: 'bg-gradient-to-r from-violet-600 to-purple-500',
    text: 'text-violet-600 dark:text-violet-400',
    softBg: 'bg-violet-50/75 dark:bg-violet-950/35',
    softBorder: 'border-violet-200/80 dark:border-violet-800/60',
    activeBtn:
      'bg-violet-600 text-white border-violet-600 dark:bg-violet-500 dark:border-violet-500 dark:text-white',
    dot: 'bg-violet-500',
    quickTags: ['calculus', 'linear-algebra', 'proofs', 'solutions', 'exam'],
  },
  Physics: {
    topBar: 'bg-gradient-to-r from-cyan-600 to-sky-500',
    text: 'text-cyan-700 dark:text-cyan-400',
    softBg: 'bg-cyan-50/75 dark:bg-cyan-950/35',
    softBorder: 'border-cyan-200/80 dark:border-cyan-800/60',
    activeBtn:
      'bg-cyan-600 text-white border-cyan-600 dark:bg-cyan-500 dark:border-cyan-500 dark:text-zinc-950',
    dot: 'bg-cyan-500',
    quickTags: ['electromagnetism', 'mechanics', 'formulas', 'quantum', 'lab'],
  },
  Economics: {
    topBar: 'bg-gradient-to-r from-emerald-600 to-teal-500',
    text: 'text-emerald-700 dark:text-emerald-400',
    softBg: 'bg-emerald-50/75 dark:bg-emerald-950/35',
    softBorder: 'border-emerald-200/80 dark:border-emerald-800/60',
    activeBtn:
      'bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-500 dark:border-emerald-500 dark:text-zinc-950',
    dot: 'bg-emerald-500',
    quickTags: ['macroeconomics', 'game-theory', 'models', 'policy', 'final-exam'],
  },
  Literature: {
    topBar: 'bg-gradient-to-r from-rose-600 to-pink-500',
    text: 'text-rose-600 dark:text-rose-400',
    softBg: 'bg-rose-50/75 dark:bg-rose-950/35',
    softBorder: 'border-rose-200/80 dark:border-rose-800/60',
    activeBtn:
      'bg-rose-600 text-white border-rose-600 dark:bg-rose-500 dark:border-rose-500 dark:text-white',
    dot: 'bg-rose-500',
    quickTags: ['modernism', 'close-reading', 'essays', 'poetry', 'seminar'],
  },
};

export const FILE_TYPE_COLORS: Record<FileType, string> = {
  PDF: 'text-rose-600 dark:text-rose-400',
  DOCX: 'text-blue-600 dark:text-blue-400',
  PPTX: 'text-amber-600 dark:text-amber-400',
  TXT: 'text-emerald-600 dark:text-emerald-400',
  IMG: 'text-violet-600 dark:text-violet-400',
};

export function inferSubjectFromCourseCode(courseCode: string): Subject | null {
  const code = courseCode.trim().toUpperCase();
  if (code.startsWith('CS') || code.startsWith('COMP') || code.startsWith('SWE')) {
    return 'Computer Science';
  }
  if (code.startsWith('MATH') || code.startsWith('STAT')) {
    return 'Mathematics';
  }
  if (code.startsWith('PHYS') || code.startsWith('CHEM')) {
    return 'Physics';
  }
  if (code.startsWith('ECON') || code.startsWith('FIN')) {
    return 'Economics';
  }
  if (code.startsWith('LIT') || code.startsWith('ENG') || code.startsWith('HIST')) {
    return 'Literature';
  }
  return null;
}
