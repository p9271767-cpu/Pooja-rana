import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Eye, FileUp, Loader2, Trash2, X } from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  DIFFICULTIES,
  Difficulty,
  FILE_TYPES,
  FileType,
  RESOURCE_TYPES,
  ResourceType,
  SUBJECTS,
  StudyMaterial,
  Subject,
  generateSafeId,
  sanitizeMaterialTags,
} from '../types/study';
import {
  detectFileTypeFromName,
  extractDocumentContent,
} from '../lib/fileStore';
import { SUBJECT_STYLES } from '../lib/subjectTheme';

interface UploadModalProps {
  open: boolean;
  defaultUploaderName: string;
  defaultUploaderUid: string;
  onClose: () => void;
  onSubmit: (
    material: StudyMaterial,
    file?: File | null,
    openPreviewAfter?: boolean
  ) => Promise<void> | void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function filenameToTitle(filename: string): string {
  return filename
    .replace(/\.[^/.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, BLUEPRINT_LIMITS.TITLE_MAX);
}

export const UploadModal: React.FC<UploadModalProps> = ({
  open,
  defaultUploaderName,
  defaultUploaderUid,
  onClose,
  onSubmit,
}) => {
  const [title, setTitle] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [subject, setSubject] = useState<Subject>('Computer Science');
  const [resourceType, setResourceType] = useState<ResourceType>('Lecture Notes');
  const [difficulty, setDifficulty] = useState<Difficulty>('Intermediate');
  const [fileType, setFileType] = useState<FileType>('PDF');
  const [tagsInput, setTagsInput] = useState('');
  const [description, setDescription] = useState('');
  const [previewContent, setPreviewContent] = useState('');
  const [uploaderName, setUploaderName] = useState(defaultUploaderName);
  const [openPreviewAfter, setOpenPreviewAfter] = useState(true);

  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const [fileSummaryNote, setFileSummaryNote] = useState('');
  const [detectedPages, setDetectedPages] = useState<number | undefined>(undefined);
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [showInlinePdf, setShowInlinePdf] = useState(false);

  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setUploaderName(defaultUploaderName);
  }, [defaultUploaderName]);

  useEffect(() => {
    return () => {
      if (filePreviewUrl) URL.revokeObjectURL(filePreviewUrl);
    };
  }, [filePreviewUrl]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const subjectTheme = SUBJECT_STYLES[subject];

  const clearAttachedFile = () => {
    setAttachedFile(null);
    setFileSummaryNote('');
    setDetectedPages(undefined);
    setShowInlinePdf(false);
    setFilePreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFilePick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setAttachedFile(file);
    setShowInlinePdf(false);

    const detected = detectFileTypeFromName(file.name, file.type);
    setFileType(detected);

    if (!title.trim()) {
      const suggested = filenameToTitle(file.name);
      if (suggested.length >= BLUEPRINT_LIMITS.TITLE_MIN) {
        setTitle(suggested);
      }
    }

    const nextBlobUrl = URL.createObjectURL(file);
    setFilePreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextBlobUrl;
    });

    setIsParsingFile(true);
    try {
      const extracted = await extractDocumentContent(file);
      setFileSummaryNote(extracted.summaryNote);
      setDetectedPages(extracted.pages);
      if (extracted.text.trim().length > 0) {
        setPreviewContent(extracted.text);
      }
    } catch {
      setFileSummaryNote(`${file.name} attached and ready to view/download.`);
    } finally {
      setIsParsingFile(false);
    }
  };

  const handleAddQuickTag = (tag: string) => {
    const existing = sanitizeMaterialTags(tagsInput.split(','));
    if (existing.includes(tag) || existing.length >= BLUEPRINT_LIMITS.TAGS_MAX_COUNT) return;
    setTagsInput([...existing, tag].join(', '));
  };

  const resetForm = () => {
    setTitle('');
    setCourseCode('');
    setSubject('Computer Science');
    setResourceType('Lecture Notes');
    setDifficulty('Intermediate');
    setFileType('PDF');
    setTagsInput('');
    setDescription('');
    setPreviewContent('');
    clearAttachedFile();
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanTitle = title.trim();
    const cleanCourse = courseCode.trim().toUpperCase();
    const cleanDesc = description.trim();
    const cleanUploader = (uploaderName.trim() || defaultUploaderName || 'Student').slice(
      0,
      BLUEPRINT_LIMITS.UPLOADER_NAME_MAX
    );

    if (cleanTitle.length < BLUEPRINT_LIMITS.TITLE_MIN || cleanTitle.length > BLUEPRINT_LIMITS.TITLE_MAX) {
      setError(`Title must be between ${BLUEPRINT_LIMITS.TITLE_MIN} and ${BLUEPRINT_LIMITS.TITLE_MAX} characters.`);
      return;
    }
    if (
      cleanCourse.length < BLUEPRINT_LIMITS.COURSE_CODE_MIN ||
      cleanCourse.length > BLUEPRINT_LIMITS.COURSE_CODE_MAX ||
      !BLUEPRINT_LIMITS.COURSE_CODE_PATTERN.test(cleanCourse)
    ) {
      setError('Course code must be 2–24 letters, numbers, spaces, or hyphens (e.g., CS-204).');
      return;
    }
    if (
      cleanDesc.length < BLUEPRINT_LIMITS.DESCRIPTION_MIN ||
      cleanDesc.length > BLUEPRINT_LIMITS.DESCRIPTION_MAX
    ) {
      setError(
        `Description must be between ${BLUEPRINT_LIMITS.DESCRIPTION_MIN} and ${BLUEPRINT_LIMITS.DESCRIPTION_MAX} characters.`
      );
      return;
    }

    const tags = sanitizeMaterialTags(tagsInput.split(','));
    const generatedFileName =
      attachedFile?.name ||
      `${cleanCourse.replace(/\s+/g, '_')}_${cleanTitle
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .slice(0, 40)}.${fileType.toLowerCase()}`;

    const finalPreview =
      previewContent.trim().length >= BLUEPRINT_LIMITS.PREVIEW_MIN
        ? previewContent.trim().slice(0, BLUEPRINT_LIMITS.PREVIEW_MAX)
        : `1. Overview — ${cleanCourse}: ${cleanTitle}\n${cleanDesc}\n\n2. Study Focus & Key Topics\n- Subject Area: ${subject} (${difficulty})\n- Format: ${resourceType} (${fileType})\n${
            tags.length > 0 ? `- Indexed Topics: ${tags.join(', ')}` : '- Uploaded directly for peer review'
          }`;

    const newMaterial: StudyMaterial = {
      id: generateSafeId('mat'),
      title: cleanTitle,
      courseCode: cleanCourse,
      subject,
      resourceType,
      difficulty,
      fileType,
      description: cleanDesc,
      previewContent: finalPreview,
      tags,
      uploaderUid: defaultUploaderUid || 'local_student',
      uploaderName: cleanUploader,
      uploadDate: new Date().toISOString().slice(0, 10),
      fileName: generatedFileName.slice(0, BLUEPRINT_LIMITS.FILE_NAME_MAX),
      fileSize: attachedFile ? formatBytes(attachedFile.size) : '1.4 MB',
      pages: detectedPages,
      downloads: 0,
      upvotes: 0,
      visibility: 'public',
      source: 'local',
    };

    try {
      setSubmitting(true);
      await onSubmit(newMaterial, attachedFile, openPreviewAfter);
      resetForm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save study material.');
    } finally {
      setSubmitting(false);
    }
  };

  const isAttachedPdf =
    attachedFile &&
    (attachedFile.type === 'application/pdf' ||
      attachedFile.name.toLowerCase().endsWith('.pdf'));

  const isAttachedImage =
    attachedFile &&
    (attachedFile.type.startsWith('image/') ||
      /\.(png|jpe?g|webp)$/i.test(attachedFile.name));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-zinc-950/60 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-2xl overflow-hidden">
        {/* Dynamic subject-coded top accent strip */}
        <div className={`h-1 w-full shrink-0 ${subjectTheme.topBar}`} aria-hidden="true" />

        <div className={`flex items-center justify-between gap-4 px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 ${subjectTheme.softBg}`}>
          <div>
            <h2
              id="upload-modal-title"
              className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
            >
              Share Study Material
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Upload PDF, DOCX, PPTX, TXT, Markdown, or note photos for instant preview and download.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close share dialog"
            className="p-2 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-white/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3 text-xs rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {/* Colourful Drag-and-Drop File Selector */}
          <div className="space-y-2.5">
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Upload Notes File (PDF, DOCX, PPTX, TXT, MD, PNG, JPG)
            </label>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFilePick(e.dataTransfer.files?.[0]);
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`flex flex-col items-center justify-center gap-2 p-5 rounded-xl border border-dashed text-center transition-colors cursor-pointer ${
                isDragging
                  ? 'border-blue-600 bg-blue-50/80 dark:bg-blue-950/40'
                  : 'border-indigo-300/80 dark:border-indigo-800/70 bg-gradient-to-br from-blue-50/40 via-white to-violet-50/40 dark:from-blue-950/20 dark:via-[#0E1014] dark:to-violet-950/20 hover:border-blue-500 dark:hover:border-blue-600'
              }`}
            >
              {isParsingFile ? (
                <Loader2 className="w-6 h-6 text-blue-600 animate-spin" aria-hidden="true" />
              ) : (
                <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center">
                  <FileUp className="w-4 h-4" aria-hidden="true" />
                </div>
              )}
              {attachedFile ? (
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {attachedFile.name}
                  </p>
                  <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                    {fileType} · {formatBytes(attachedFile.size)}
                    {detectedPages ? ` · ${detectedPages} ${fileType === 'PPTX' ? 'slides' : 'pp'}` : ''}
                    {' · Click or drop to replace'}
                  </p>
                </div>
              ) : (
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                    Drop your study file here, or click to browse
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    PDF & images render natively; DOCX, PPTX, TXT & MD extract slides and text automatically
                  </p>
                </div>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.md,.png,.jpg,.jpeg,.webp"
                className="sr-only"
                onChange={(e) => handleFilePick(e.target.files?.[0])}
              />
            </div>

            {/* Instant Attached File Confirmation & Live Preview */}
            {attachedFile && (
              <div className="rounded-lg border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-3 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 min-w-0">
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {isParsingFile
                        ? 'Reading uploaded file...'
                        : fileSummaryNote || 'File attached and ready to view.'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isAttachedPdf && filePreviewUrl && (
                      <button
                        type="button"
                        onClick={() => setShowInlinePdf((v) => !v)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#131519] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        {showInlinePdf ? 'Hide PDF' : 'Check PDF'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={clearAttachedFile}
                      aria-label="Remove attached file"
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md text-zinc-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Remove
                    </button>
                  </div>
                </div>

                {isAttachedImage && filePreviewUrl && (
                  <div className="rounded-lg overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-2 flex justify-center">
                    <img
                      src={filePreviewUrl}
                      alt={`Preview of ${attachedFile.name}`}
                      referrerPolicy="no-referrer"
                      className="max-h-48 w-auto object-contain rounded"
                    />
                  </div>
                )}

                {isAttachedPdf && showInlinePdf && filePreviewUrl && (
                  <div className="rounded-lg overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 h-64">
                    <iframe
                      src={filePreviewUrl}
                      title={`Preview of ${attachedFile.name}`}
                      className="w-full h-full border-0"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="upload-title"
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Title *
                </label>
                <span className="text-[11px] font-mono tabular-nums text-zinc-400">
                  {title.length}/{BLUEPRINT_LIMITS.TITLE_MAX}
                </span>
              </div>
              <input
                id="upload-title"
                type="text"
                required
                minLength={BLUEPRINT_LIMITS.TITLE_MIN}
                maxLength={BLUEPRINT_LIMITS.TITLE_MAX}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Organic Chemistry Reaction Mechanisms Summary"
                className="w-full h-10 px-3 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E1014] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="upload-course"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Course Code *
              </label>
              <input
                id="upload-course"
                type="text"
                required
                minLength={BLUEPRINT_LIMITS.COURSE_CODE_MIN}
                maxLength={BLUEPRINT_LIMITS.COURSE_CODE_MAX}
                value={courseCode}
                onChange={(e) => setCourseCode(e.target.value)}
                placeholder="CS-204"
                className="w-full h-10 px-3 text-sm font-mono uppercase rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E1014] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label
                htmlFor="upload-subject"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Subject
              </label>
              <select
                id="upload-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value as Subject)}
                className="w-full h-10 px-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E1014] text-zinc-900 dark:text-zinc-100 focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                {SUBJECTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="upload-type"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Resource Type
              </label>
              <select
                id="upload-type"
                value={resourceType}
                onChange={(e) => setResourceType(e.target.value as ResourceType)}
                className="w-full h-10 px-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E1014] text-zinc-900 dark:text-zinc-100 focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                {RESOURCE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="upload-difficulty"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Difficulty
              </label>
              <select
                id="upload-difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                className="w-full h-10 px-2.5 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E1014] text-zinc-900 dark:text-zinc-100 focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                {DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="upload-filetype"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                File Format
              </label>
              <select
                id="upload-filetype"
                value={fileType}
                onChange={(e) => setFileType(e.target.value as FileType)}
                className="w-full h-10 px-2.5 text-sm font-mono rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E1014] text-zinc-900 dark:text-zinc-100 focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                {FILE_TYPES.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="upload-tags"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Tags (comma-separated, up to 8)
              </label>
              <input
                id="upload-tags"
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="algorithms, graphs, midterm"
                className="w-full h-10 px-3 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E1014] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-blue-600"
              />
              <div className="flex items-center flex-wrap gap-1.5 pt-0.5">
                {subjectTheme.quickTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => handleAddQuickTag(tag)}
                    className={`px-2 py-0.5 text-[11px] font-mono rounded border transition-colors cursor-pointer ${subjectTheme.softBg} ${subjectTheme.softBorder} ${subjectTheme.text} hover:opacity-85`}
                  >
                    +{tag}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="upload-author"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Contributor Name
              </label>
              <input
                id="upload-author"
                type="text"
                maxLength={BLUEPRINT_LIMITS.UPLOADER_NAME_MAX}
                value={uploaderName}
                onChange={(e) => setUploaderName(e.target.value)}
                placeholder="Your name"
                className="w-full h-10 px-3 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E1014] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-blue-600"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="upload-desc"
                className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Description *
              </label>
              <span className="text-[11px] font-mono tabular-nums text-zinc-400">
                {description.length}/{BLUEPRINT_LIMITS.DESCRIPTION_MAX}
              </span>
            </div>
            <textarea
              id="upload-desc"
              required
              rows={2}
              minLength={BLUEPRINT_LIMITS.DESCRIPTION_MIN}
              maxLength={BLUEPRINT_LIMITS.DESCRIPTION_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Summarize the key concepts, chapters, or exam topics covered."
              className="w-full p-3 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E1014] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="upload-preview"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              Document Text / Outline (auto-extracted for DOCX, PPTX, TXT & MD)
            </label>
            <textarea
              id="upload-preview"
              rows={4}
              maxLength={BLUEPRINT_LIMITS.PREVIEW_MAX}
              value={previewContent}
              onChange={(e) => setPreviewContent(e.target.value)}
              placeholder="Auto-filled from uploaded documents, or paste key notes & formulas for preview and TTS narration."
              className="w-full p-3 text-sm rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#0E1014] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-blue-600"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <label className="inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={openPreviewAfter}
                onChange={(e) => setOpenPreviewAfter(e.target.checked)}
                className="rounded border-zinc-300 dark:border-zinc-600 text-blue-600 focus:ring-blue-600"
              />
              Open file preview immediately after publishing
            </label>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || isParsingFile}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Publishing...' : 'Publish Material'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
