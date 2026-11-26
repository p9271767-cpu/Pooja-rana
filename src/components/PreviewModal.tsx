import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Bookmark,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  MessageSquare,
  Quote,
  RotateCw,
  StickyNote,
  Volume2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { StudyMaterial } from '../types/study';
import { StoredFileRecord, getUploadedFile } from '../lib/fileStore';
import { FILE_TYPE_COLORS, SUBJECT_STYLES } from '../lib/subjectTheme';

interface PreviewModalProps {
  material: StudyMaterial | null;
  isBookmarked: boolean;
  isUpvoted: boolean;
  onClose: () => void;
  onDownload: (material: StudyMaterial) => void;
  onToggleBookmark: (materialId: string) => void;
  onToggleUpvote: (material: StudyMaterial) => void;
  onSaveToNotes: (material: StudyMaterial) => void;
  onAskTutor: (material: StudyMaterial) => void;
}

const VOICES = [
  { id: 'Kore', label: 'Kore — Clear Lecturer' },
  { id: 'Puck', label: 'Puck — Energetic Tutor' },
  { id: 'Charon', label: 'Charon — Calm Narrator' },
  { id: 'Fenrir', label: 'Fenrir — Deep Studio' },
  { id: 'Zephyr', label: 'Zephyr — Bright Guide' },
];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const PreviewModal: React.FC<PreviewModalProps> = ({
  material,
  isBookmarked,
  isUpvoted,
  onClose,
  onDownload,
  onToggleBookmark,
  onToggleUpvote,
  onSaveToNotes,
  onAskTutor,
}) => {
  // Stored uploaded file viewer state
  const [storedFile, setStoredFile] = useState<StoredFileRecord | null>(null);
  const [fileBlobUrl, setFileBlobUrl] = useState<string | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [viewerTab, setViewerTab] = useState<'file' | 'outline'>('outline');
  const [imageZoom, setImageZoom] = useState<number>(100);
  const [imageRotation, setImageRotation] = useState<number>(0);
  const [readerScale, setReaderScale] = useState<'sm' | 'md' | 'lg'>('md');

  // Copy feedback
  const [copiedType, setCopiedType] = useState<'citation' | 'text' | null>(null);

  // Audio Reader (Gemini 3.8 Flash TTS) state
  const [ttsMode, setTtsMode] = useState<'single' | 'podcast'>('single');
  const [voiceName, setVoiceName] = useState<string>('Kore');
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [podcastScript, setPodcastScript] = useState<string | null>(null);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    setStoredFile(null);
    setFileBlobUrl(null);
    setImageZoom(100);
    setImageRotation(0);
    setViewerTab('outline');
    setCopiedType(null);

    if (!material) return;

    setLoadingFile(true);
    getUploadedFile(material.id)
      .then((record) => {
        if (!active) return;
        if (record) {
          createdUrl = URL.createObjectURL(record.blob);
          setStoredFile(record);
          setFileBlobUrl(createdUrl);
          const isVisualFile =
            record.type === 'application/pdf' ||
            record.name.toLowerCase().endsWith('.pdf') ||
            record.type.startsWith('image/') ||
            /\.(png|jpe?g|webp)$/i.test(record.name);
          setViewerTab(isVisualFile ? 'file' : 'outline');
        }
      })
      .finally(() => {
        if (active) setLoadingFile(false);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [material?.id]);

  useEffect(() => {
    setAudioError(null);
    setPodcastScript(null);
    setAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, [material?.id]);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, audioUrl]);

  useEffect(() => {
    if (!material) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [material, onClose]);

  if (!material) return null;

  const theme = SUBJECT_STYLES[material.subject];
  const fileColor = FILE_TYPE_COLORS[material.fileType] || 'text-zinc-600 dark:text-zinc-300';

  const isPdfFile = Boolean(
    storedFile &&
      (storedFile.type === 'application/pdf' ||
        storedFile.name.toLowerCase().endsWith('.pdf'))
  );

  const isImageFile = Boolean(
    storedFile &&
      (storedFile.type.startsWith('image/') ||
        /\.(png|jpe?g|webp)$/i.test(storedFile.name))
  );

  const hasVisualFileViewer = Boolean(fileBlobUrl && (isPdfFile || isImageFile));

  const copyToClipboard = async (text: string, type: 'citation' | 'text') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      window.setTimeout(() => setCopiedType(null), 2000);
    } catch {
      // ignore clipboard denial
    }
  };

  const handleCopyCitation = () => {
    const year = material.uploadDate.slice(0, 4);
    const citation = `${material.uploaderName}. (${year}). ${material.title} [${material.resourceType}, ${material.courseCode}]. Folio Academic Library.`;
    copyToClipboard(citation, 'citation');
  };

  const handleGenerateAudio = async () => {
    setIsGeneratingAudio(true);
    setAudioError(null);
    setPodcastScript(null);

    try {
      const spokenText = `${material.courseCode}: ${material.title}. ${material.description}\n\n${material.previewContent}`;
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: spokenText,
          mode: ttsMode,
          voiceName,
          style: 'Clear, articulate university lecturer reading academic study notes',
          title: material.title,
          courseCode: material.courseCode,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate audio summary.');
      }

      const binary = atob(data.audioBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
      const nextUrl = URL.createObjectURL(blob);

      setAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      if (data.script) {
        setPodcastScript(data.script);
      }
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Audio synthesis failed.');
    } finally {
      setIsGeneratingAudio(false);
    }
  };

  const sections = material.previewContent
    .split(/\n\n+/)
    .map((block) => block.trim())
    .filter(Boolean);

  const isSlideDeck =
    material.fileType === 'PPTX' &&
    sections.some((block) => /^Slide\s+\d+/i.test(block));

  const readerTextClass =
    readerScale === 'sm'
      ? 'text-xs leading-relaxed'
      : readerScale === 'lg'
        ? 'text-base leading-relaxed'
        : 'text-sm leading-relaxed';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-zinc-950/60 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[92vh] flex flex-col bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-2xl overflow-hidden">
        {/* Subject-coded Top Accent Bar */}
        <div className={`h-1 w-full shrink-0 ${theme.topBar}`} aria-hidden="true" />

        {/* Modal Header with soft subject tint */}
        <div className={`flex items-start justify-between gap-4 px-6 py-5 border-b border-zinc-200 dark:border-zinc-800 ${theme.softBg}`}>
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-zinc-600 dark:text-zinc-400">
              <span className={`font-mono font-semibold ${theme.text}`}>
                {material.courseCode}
              </span>
              <span aria-hidden="true">·</span>
              <span>{material.subject}</span>
              <span aria-hidden="true">·</span>
              <span>{material.resourceType}</span>
              <span aria-hidden="true">·</span>
              <span>{material.difficulty}</span>
              <span aria-hidden="true">·</span>
              <span className={`font-mono font-semibold ${fileColor}`}>
                {material.fileType}
              </span>
            </div>
            <h2
              id="preview-modal-title"
              className="text-lg sm:text-xl font-semibold text-zinc-900 dark:text-zinc-100 leading-snug"
            >
              {material.title}
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Shared by{' '}
              <span className="font-medium text-zinc-800 dark:text-zinc-200">
                {material.uploaderName}
              </span>
              {' · '}
              <time dateTime={material.uploadDate}>{material.uploadDate}</time>
              {' · '}
              <span className="font-mono tabular-nums">{material.fileName}</span>
              {' · '}
              <span className="font-mono tabular-nums">{material.fileSize}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="p-2 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-white/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Overview, Tags & Citation Utility */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-2.5 flex-1">
              <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                {material.description}
              </p>
              {material.tags.length > 0 && (
                <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-xs font-mono text-zinc-500 dark:text-zinc-400">
                  {material.tags.map((tag) => (
                    <span key={tag}>#{tag}</span>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={handleCopyCitation}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 self-start cursor-pointer"
            >
              {copiedType === 'citation' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  Citation Copied
                </>
              ) : (
                <>
                  <Quote className="w-3.5 h-3.5" aria-hidden="true" />
                  Copy Citation
                </>
              )}
            </button>
          </div>

          {/* Document / Uploaded File Viewer */}
          <section aria-label="Document Preview" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center flex-wrap gap-3">
                <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 tracking-wide">
                  {viewerTab === 'file' && hasVisualFileViewer
                    ? 'Uploaded Notes File'
                    : isSlideDeck
                      ? 'Slide Deck Preview'
                      : 'Document Content & Study Outline'}
                </h3>

                {hasVisualFileViewer && (
                  <div
                    className="inline-flex items-center p-0.5 rounded-lg bg-zinc-200/75 dark:bg-zinc-800"
                    role="tablist"
                    aria-label="Preview mode"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={viewerTab === 'file'}
                      onClick={() => setViewerTab('file')}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        viewerTab === 'file'
                          ? 'bg-white dark:bg-zinc-900 text-blue-600 dark:text-blue-400 shadow-xs'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                      }`}
                    >
                      Uploaded File
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={viewerTab === 'outline'}
                      onClick={() => setViewerTab('outline')}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        viewerTab === 'outline'
                          ? 'bg-white dark:bg-zinc-900 text-blue-600 dark:text-blue-400 shadow-xs'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                      }`}
                    >
                      Text Outline
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                {(viewerTab === 'outline' || !hasVisualFileViewer) && (
                  <>
                    <div
                      className="inline-flex items-center p-0.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0E1014]"
                      role="group"
                      aria-label="Reading text size"
                    >
                      {(['sm', 'md', 'lg'] as const).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setReaderScale(sz)}
                          className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                            readerScale === sz
                              ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                              : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
                          }`}
                        >
                          {sz === 'sm' ? 'A-' : sz === 'md' ? 'A' : 'A+'}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(material.previewContent, 'text')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      {copiedType === 'text' ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" aria-hidden="true" />
                          Copy Text
                        </>
                      )}
                    </button>
                  </>
                )}
                <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                  {material.pages
                    ? `${material.pages} ${material.fileType === 'PPTX' ? 'slides' : 'pages'}`
                    : material.fileType}
                </span>
              </div>
            </div>

            {loadingFile ? (
              <div className="flex items-center justify-center gap-2 py-12 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-[#0E1014] text-xs text-zinc-500">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" aria-hidden="true" />
                Loading uploaded file...
              </div>
            ) : viewerTab === 'file' && isPdfFile && fileBlobUrl && storedFile ? (
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden bg-zinc-100 dark:bg-[#0E1014]">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] text-xs">
                  <div className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300 min-w-0">
                    <FileText className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
                    <span className="font-mono truncate">{storedFile.name}</span>
                    <span className="text-zinc-400" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-zinc-500 shrink-0">
                      {formatFileSize(storedFile.size)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={fileBlobUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 font-medium rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap"
                    >
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      Open Full Tab
                    </a>
                    <button
                      type="button"
                      onClick={() => onDownload(material)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 font-medium rounded-md bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Download className="w-3 h-3" aria-hidden="true" />
                      Download PDF
                    </button>
                  </div>
                </div>

                <object
                  data={fileBlobUrl}
                  type="application/pdf"
                  aria-label={`PDF viewer for ${storedFile.name}`}
                  className="w-full h-[520px] block bg-white"
                >
                  <iframe
                    src={fileBlobUrl}
                    title={`PDF viewer for ${storedFile.name}`}
                    className="w-full h-[520px] border-0 bg-white"
                  />
                </object>
              </div>
            ) : viewerTab === 'file' && isImageFile && fileBlobUrl && storedFile ? (
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden bg-zinc-100 dark:bg-[#0E1014]">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] text-xs">
                  <span className="font-mono text-zinc-700 dark:text-zinc-300 truncate">
                    {storedFile.name} ({formatFileSize(storedFile.size)})
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setImageZoom((z) => Math.max(50, z - 25))}
                      aria-label="Zoom out"
                      className="p-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <span className="font-mono tabular-nums text-zinc-600 dark:text-zinc-400 w-11 text-center">
                      {imageZoom}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setImageZoom((z) => Math.min(225, z + 25))}
                      aria-label="Zoom in"
                      className="p-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setImageRotation((r) => (r + 90) % 360)}
                      aria-label="Rotate 90 degrees"
                      className="p-1.5 rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    {(imageZoom !== 100 || imageRotation !== 0) && (
                      <button
                        type="button"
                        onClick={() => {
                          setImageZoom(100);
                          setImageRotation(0);
                        }}
                        className="px-2 py-1 rounded-md text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
                <div className="p-6 max-h-[520px] overflow-auto flex items-center justify-center">
                  <img
                    src={fileBlobUrl}
                    alt={material.title}
                    referrerPolicy="no-referrer"
                    style={{
                      width: `${imageZoom}%`,
                      maxWidth: 'none',
                      transform: `rotate(${imageRotation}deg)`,
                    }}
                    className="rounded-lg shadow-sm transition-transform duration-150"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {storedFile && !hasVisualFileViewer && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-lg border border-blue-200/80 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/30 text-xs">
                    <div className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300 min-w-0">
                      <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
                      <span className="font-mono truncate">{storedFile.name}</span>
                      <span className="text-zinc-400" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-zinc-500">
                        {formatFileSize(storedFile.size)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDownload(material)}
                      className="inline-flex items-center gap-1.5 px-3 py-1 font-medium rounded-md border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#131519] text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/60 transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      Download Original File
                    </button>
                  </div>
                )}

                {isSlideDeck ? (
                  <div className="grid grid-cols-1 gap-3">
                    {sections.map((block, index) => {
                      const lines = block.split('\n');
                      const heading = lines[0];
                      const bodyLines = lines.slice(1);
                      return (
                        <div
                          key={index}
                          className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0E1014] p-5 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-200/80 dark:border-zinc-800">
                            <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                              {heading}
                            </h4>
                            <span className={`font-mono text-[11px] font-semibold tabular-nums ${theme.text}`}>
                              {String(index + 1).padStart(2, '0')}
                            </span>
                          </div>
                          {bodyLines.length > 0 && (
                            <ul className={`space-y-1.5 text-zinc-700 dark:text-zinc-300 ${readerTextClass}`}>
                              {bodyLines.map((line, lineIdx) => (
                                <li key={lineIdx} className="pl-2">
                                  {line.replace(/^[-*]\s*/, '• ')}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-[#0E1014] p-5 sm:p-7 space-y-5">
                    {sections.map((block, index) => {
                      const lines = block.split('\n');
                      const firstLine = lines[0];
                      const cleanHeading = firstLine.replace(/^#{1,3}\s+/, '');
                      const bodyLines = lines.slice(1);

                      return (
                        <div key={index} className="space-y-2">
                          <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            {cleanHeading}
                          </h4>
                          {bodyLines.length > 0 && (
                            <div className={`space-y-1.5 text-zinc-700 dark:text-zinc-300 ${readerTextClass}`}>
                              {bodyLines.map((line, lineIdx) => {
                                const trimmed = line.trim();
                                const isBullet = /^[-*•]\s+/.test(trimmed);
                                return (
                                  <p
                                    key={lineIdx}
                                    className={isBullet ? 'pl-4' : 'whitespace-pre-wrap'}
                                  >
                                    {line}
                                  </p>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Audio Study Reader (Gemini 3.8 Flash TTS) */}
          <section
            aria-label="Audio Study Reader"
            className="p-4 rounded-xl bg-gradient-to-br from-blue-50/80 via-indigo-50/50 to-violet-50/70 dark:from-blue-950/35 dark:via-indigo-950/25 dark:to-violet-950/30 border border-indigo-200/80 dark:border-indigo-900/60 space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-violet-600 text-white flex items-center justify-center shrink-0">
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Listen to Study Guide
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">
                    Generate crisp lecturer narration or a two-host briefing via Gemini TTS
                  </p>
                </div>
              </div>

              <div className="flex items-center flex-wrap gap-2">
                <div
                  className="inline-flex items-center p-0.5 rounded-lg bg-white/80 dark:bg-zinc-900/80 border border-indigo-200/70 dark:border-indigo-800/60"
                  role="group"
                  aria-label="Audio format"
                >
                  <button
                    type="button"
                    onClick={() => setTtsMode('single')}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      ttsMode === 'single'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    Single Voice
                  </button>
                  <button
                    type="button"
                    onClick={() => setTtsMode('podcast')}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      ttsMode === 'podcast'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    Two-Host Briefing
                  </button>
                </div>

                {ttsMode === 'single' && (
                  <select
                    aria-label="Select voice"
                    value={voiceName}
                    onChange={(e) => setVoiceName(e.target.value)}
                    className="h-8 px-2.5 text-xs rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-[#131519] text-zinc-800 dark:text-zinc-200 focus-visible:outline-2 focus-visible:outline-indigo-600"
                  >
                    {VOICES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={handleGenerateAudio}
                  disabled={isGeneratingAudio}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  {isGeneratingAudio ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                      {audioUrl ? 'Regenerate Audio' : 'Generate Audio'}
                    </>
                  )}
                </button>
              </div>
            </div>

            {audioError && (
              <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                {audioError}
              </p>
            )}

            {audioUrl && (
              <div className="pt-2 space-y-2.5 border-t border-indigo-200/60 dark:border-indigo-900/60">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <audio
                    ref={audioRef}
                    controls
                    src={audioUrl}
                    className="w-full h-9"
                  />
                  <div className="flex items-center gap-1.5 shrink-0">
                    {[0.75, 1, 1.25, 1.5].map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => setPlaybackRate(rate)}
                        className={`px-2 py-1 text-xs font-mono tabular-nums rounded-md border transition-colors cursor-pointer ${
                          playbackRate === rate
                            ? 'border-indigo-600 text-indigo-700 dark:text-indigo-300 bg-indigo-100/70 dark:bg-indigo-950/60'
                            : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#131519] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                        }`}
                      >
                        {rate}x
                      </button>
                    ))}
                    <a
                      href={audioUrl}
                      download={`${material.courseCode.replace(/\s+/g, '_')}_audio.wav`}
                      className="px-2.5 py-1 text-xs font-medium rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#131519] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
                    >
                      Save WAV
                    </a>
                  </div>
                </div>

                {podcastScript && (
                  <details className="text-xs text-zinc-600 dark:text-zinc-400">
                    <summary className="cursor-pointer font-medium text-zinc-700 dark:text-zinc-300 hover:underline">
                      View dialogue transcript
                    </summary>
                    <pre className="mt-2 p-3 rounded-lg bg-white dark:bg-[#131519] border border-zinc-200 dark:border-zinc-800 whitespace-pre-wrap font-sans leading-relaxed">
                      {podcastScript}
                    </pre>
                  </details>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Modal Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0E1014]">
          <div className="flex items-center flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onToggleUpvote(material)}
              aria-pressed={isUpvoted}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isUpvoted
                  ? 'border-emerald-500/50 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                  : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#131519] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="font-mono tabular-nums">{material.upvotes}</span>
              <span>Upvotes</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleBookmark(material.id)}
              aria-pressed={isBookmarked}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isBookmarked
                  ? 'border-amber-400/60 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                  : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#131519] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Bookmark
                className="w-3.5 h-3.5"
                fill={isBookmarked ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
              {isBookmarked ? 'Saved' : 'Save'}
            </button>

            <button
              type="button"
              onClick={() => onSaveToNotes(material)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#131519] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <StickyNote className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              Add to Notes
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onAskTutor(material);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/70 dark:hover:bg-indigo-950/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
              Ask Tutor
            </button>
          </div>

          <button
            type="button"
            onClick={() => onDownload(material)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            {storedFile
              ? `Download Original (${material.downloads.toLocaleString()})`
              : `Download (${material.downloads.toLocaleString()})`}
          </button>
        </div>
      </div>
    </div>
  );
};
