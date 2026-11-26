import React from 'react';
import {
  ArrowUp,
  Bookmark,
  Download,
  Eye,
  FileText,
} from 'lucide-react';
import { StudyMaterial } from '../types/study';
import { FILE_TYPE_COLORS, SUBJECT_STYLES } from '../lib/subjectTheme';

interface ResourceCardProps {
  material: StudyMaterial;
  viewMode?: 'grid' | 'list';
  isBookmarked: boolean;
  isUpvoted: boolean;
  onPreview: (material: StudyMaterial) => void;
  onDownload: (material: StudyMaterial) => void;
  onToggleBookmark: (materialId: string) => void;
  onToggleUpvote: (material: StudyMaterial) => void;
  onTagClick: (tag: string) => void;
}

function formatDate(dateStr: string): string {
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export const ResourceCard: React.FC<ResourceCardProps> = ({
  material,
  viewMode = 'grid',
  isBookmarked,
  isUpvoted,
  onPreview,
  onDownload,
  onToggleBookmark,
  onToggleUpvote,
  onTagClick,
}) => {
  const theme = SUBJECT_STYLES[material.subject];
  const fileColor = FILE_TYPE_COLORS[material.fileType] || 'text-zinc-600 dark:text-zinc-300';

  if (viewMode === 'list') {
    return (
      <article
        className="group relative overflow-hidden bg-white dark:bg-[#131519] border border-zinc-200/90 dark:border-zinc-800 rounded-xl transition-all duration-150 hover:border-zinc-300 dark:hover:border-zinc-700 hover:shadow-sm"
        aria-label={material.title}
      >
        <div className={`h-[3px] w-full ${theme.topBar}`} aria-hidden="true" />
        <div className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400">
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

            <button
              type="button"
              onClick={() => onPreview(material)}
              className="text-left focus-visible:outline-2 focus-visible:outline-blue-600 rounded-sm cursor-pointer block"
            >
              <h3 className="text-[15px] font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors truncate">
                {material.title}
              </h3>
            </button>

            <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                {material.uploaderName}
              </span>
              <span aria-hidden="true">·</span>
              <time dateTime={material.uploadDate}>{formatDate(material.uploadDate)}</time>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {material.downloads.toLocaleString()} downloads
              </span>
              {material.tags.slice(0, 3).map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onTagClick(tag)}
                  className="font-mono text-zinc-500 dark:text-zinc-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
                >
                  #{tag}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onToggleUpvote(material)}
              aria-pressed={isUpvoted}
              aria-label={isUpvoted ? `Remove upvote (${material.upvotes})` : `Upvote resource (${material.upvotes})`}
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isUpvoted
                  ? 'border-emerald-500/50 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="font-mono tabular-nums">{material.upvotes}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleBookmark(material.id)}
              aria-pressed={isBookmarked}
              aria-label={isBookmarked ? 'Remove from Saved Library' : 'Save to Library'}
              className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                isBookmarked
                  ? 'border-amber-400/60 bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400'
                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Bookmark
                className="w-4 h-4"
                fill={isBookmarked ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() => onPreview(material)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              Preview
            </button>

            <button
              type="button"
              onClick={() => onDownload(material)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Download
            </button>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      className="group relative overflow-hidden flex flex-col justify-between bg-white dark:bg-[#131519] border border-zinc-200/90 dark:border-zinc-800 rounded-xl transition-all duration-150 hover:-translate-y-0.5 hover:border-zinc-300 dark:hover:border-zinc-700 hover:shadow-md hover:shadow-zinc-900/5 dark:hover:shadow-black/30"
      aria-label={material.title}
    >
      {/* Subject-coded 3px top accent bar */}
      <div className={`h-[3px] w-full ${theme.topBar}`} aria-hidden="true" />

      <div className="p-5 flex-1 flex flex-col justify-between">
        <div className="space-y-3">
          {/* Quiet unboxed metadata kicker — zero pill enclosures */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400 min-w-0">
              <span className={`font-mono font-semibold ${theme.text}`}>
                {material.courseCode}
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{material.subject}</span>
              <span aria-hidden="true">·</span>
              <span>{material.difficulty}</span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className={`font-mono text-xs font-semibold ${fileColor}`}>
                {material.fileType}
              </span>
              <button
                type="button"
                onClick={() => onToggleBookmark(material.id)}
                aria-label={isBookmarked ? 'Remove from Saved Library' : 'Save to Library'}
                aria-pressed={isBookmarked}
                title={isBookmarked ? 'Saved in Library' : 'Save to Library'}
                className={`p-2 -mr-1.5 rounded-lg transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 ${
                  isBookmarked
                    ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40'
                    : 'text-zinc-400 dark:text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <Bookmark
                  className="w-4 h-4"
                  fill={isBookmarked ? 'currentColor' : 'none'}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          {/* Title & Resource Type */}
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => onPreview(material)}
              className="text-left w-full focus-visible:outline-2 focus-visible:outline-blue-600 rounded-sm cursor-pointer"
            >
              <h3 className="text-[15px] font-semibold leading-snug text-zinc-900 dark:text-zinc-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors line-clamp-2">
                {material.title}
              </h3>
            </button>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
              <FileText className={`w-3.5 h-3.5 shrink-0 ${theme.text}`} aria-hidden="true" />
              <span>{material.resourceType}</span>
              {material.pages ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {material.pages} {material.fileType === 'PPTX' ? 'slides' : 'pp'}
                  </span>
                </>
              ) : null}
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{material.fileSize}</span>
            </p>
          </div>

          {/* Concise Description */}
          <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed line-clamp-2">
            {material.description}
          </p>

          {/* Clickable unboxed inline tags */}
          {material.tags.length > 0 && (
            <div className="flex items-center flex-wrap gap-x-2.5 gap-y-1 text-xs font-mono text-zinc-500 dark:text-zinc-400">
              {material.tags.slice(0, 4).map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onTagClick(tag)}
                  title={`Filter by #${tag}`}
                  className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Hairline Footer */}
        <div className="mt-5 pt-3.5 border-t border-zinc-100 dark:border-zinc-800/80 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <div className="flex items-center gap-1.5 min-w-0 truncate">
              <span className="font-medium text-zinc-700 dark:text-zinc-300 truncate">
                {material.uploaderName}
              </span>
              <span aria-hidden="true">·</span>
              <time dateTime={material.uploadDate} className="whitespace-nowrap">
                {formatDate(material.uploadDate)}
              </time>
            </div>
            <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
              {material.downloads.toLocaleString()} downloads
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onToggleUpvote(material)}
              aria-pressed={isUpvoted}
              aria-label={isUpvoted ? `Remove upvote (${material.upvotes})` : `Upvote resource (${material.upvotes})`}
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 ${
                isUpvoted
                  ? 'border-emerald-500/50 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="font-mono tabular-nums">{material.upvotes}</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onPreview(material)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:border-blue-300 dark:hover:border-blue-700 hover:bg-blue-50/50 dark:hover:bg-blue-950/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                Preview
              </button>
              <button
                type="button"
                onClick={() => onDownload(material)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Download
              </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
};
