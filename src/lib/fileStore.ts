import JSZip from 'jszip';
import { BLUEPRINT_LIMITS, FileType } from '../types/study';

const DB_NAME = 'folio_uploaded_files_v1';
const DB_VERSION = 1;
const STORE_NAME = 'files';

export interface StoredFileRecord {
  id: string;
  name: string;
  type: string;
  size: number;
  blob: Blob;
  updatedAt: number;
}

export interface ExtractedDocumentInfo {
  text: string;
  pages?: number;
  summaryNote: string;
}

// In-memory cache so freshly uploaded files open instantaneously and work even if IndexedDB is restricted
const memoryCache = new Map<string, StoredFileRecord>();

function openDatabase(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveUploadedFile(
  materialId: string,
  file: File
): Promise<StoredFileRecord> {
  const record: StoredFileRecord = {
    id: materialId,
    name: file.name,
    type: file.type || inferMimeFromName(file.name),
    size: file.size,
    blob: file,
    updatedAt: Date.now(),
  };

  memoryCache.set(materialId, record);

  const db = await openDatabase();
  if (!db) return record;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve(record);
      tx.onerror = () => resolve(record);
    } catch {
      resolve(record);
    }
  });
}

export async function getUploadedFile(
  materialId: string
): Promise<StoredFileRecord | null> {
  const cached = memoryCache.get(materialId);
  if (cached) return cached;

  const db = await openDatabase();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(materialId);
      req.onsuccess = () => {
        const record = req.result as StoredFileRecord | undefined;
        if (record) {
          memoryCache.set(materialId, record);
          resolve(record);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function inferMimeFromName(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.docx'))
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (lower.endsWith('.doc')) return 'application/msword';
  if (lower.endsWith('.pptx'))
    return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  if (lower.endsWith('.ppt')) return 'application/vnd.ms-powerpoint';
  if (lower.endsWith('.md')) return 'text/markdown';
  if (lower.endsWith('.txt')) return 'text/plain';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'application/octet-stream';
}

export function detectFileTypeFromName(name: string, mime?: string): FileType {
  const lower = name.toLowerCase();
  if (lower.endsWith('.pdf') || mime === 'application/pdf') return 'PDF';
  if (lower.endsWith('.doc') || lower.endsWith('.docx')) return 'DOCX';
  if (lower.endsWith('.ppt') || lower.endsWith('.pptx')) return 'PPTX';
  if (
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.webp') ||
    mime?.startsWith('image/')
  ) {
    return 'IMG';
  }
  if (lower.endsWith('.txt') || lower.endsWith('.md') || mime?.startsWith('text/')) {
    return 'TXT';
  }
  return 'PDF';
}

function parseXmlParagraphs(xmlText: string, paragraphLocalName: string): string[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const paragraphs: string[] = [];

  const nodes = Array.from(doc.getElementsByTagName('*')).filter(
    (el) => el.localName === paragraphLocalName
  );

  for (const p of nodes) {
    const textRuns = Array.from(p.getElementsByTagName('*'))
      .filter((el) => el.localName === 't')
      .map((el) => el.textContent || '');
    const line = textRuns.join('').replace(/\s+/g, ' ').trim();
    if (line.length > 0) {
      paragraphs.push(line);
    }
  }

  return paragraphs;
}

async function extractDocxText(file: File): Promise<ExtractedDocumentInfo> {
  const zip = await JSZip.loadAsync(file);
  const docEntry = zip.file('word/document.xml');
  if (!docEntry) {
    return {
      text: '',
      summaryNote: 'DOCX attached and ready to download.',
    };
  }
  const xml = await docEntry.async('text');
  const paragraphs = parseXmlParagraphs(xml, 'p');
  const joined = paragraphs.join('\n\n').slice(0, BLUEPRINT_LIMITS.PREVIEW_MAX);
  const estimatedPages = Math.max(1, Math.ceil(joined.length / 1800));
  return {
    text: joined,
    pages: estimatedPages,
    summaryNote: `Extracted ${paragraphs.length} paragraphs from Word document.`,
  };
}

async function extractPptxText(file: File): Promise<ExtractedDocumentInfo> {
  const zip = await JSZip.loadAsync(file);
  const slideEntries = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const numA = Number(a.match(/slide(\d+)\.xml/i)?.[1] || 0);
      const numB = Number(b.match(/slide(\d+)\.xml/i)?.[1] || 0);
      return numA - numB;
    });

  if (slideEntries.length === 0) {
    return {
      text: '',
      summaryNote: 'PPTX presentation attached and ready to download.',
    };
  }

  const slideBlocks: string[] = [];
  for (let i = 0; i < slideEntries.length; i++) {
    const xml = await zip.files[slideEntries[i]].async('text');
    const lines = parseXmlParagraphs(xml, 'p');
    if (lines.length === 0) {
      slideBlocks.push(`Slide ${i + 1}\n- (Visual slide)`);
    } else {
      const [first, ...rest] = lines;
      const body = rest.map((l) => `- ${l}`).join('\n');
      slideBlocks.push(body ? `Slide ${i + 1}: ${first}\n${body}` : `Slide ${i + 1}: ${first}`);
    }
  }

  const joined = slideBlocks.join('\n\n').slice(0, BLUEPRINT_LIMITS.PREVIEW_MAX);
  return {
    text: joined,
    pages: slideEntries.length,
    summaryNote: `Extracted ${slideEntries.length} slides from PowerPoint deck.`,
  };
}

async function inspectPdfFile(file: File): Promise<ExtractedDocumentInfo> {
  try {
    const buffer = await file.arrayBuffer();
    // Decode as Latin-1 to scan standard PDF page markers safely without corrupting binary bytes
    const sampleBytes = new Uint8Array(buffer.slice(0, Math.min(buffer.byteLength, 2_000_000)));
    let raw = '';
    const chunkSize = 32768;
    for (let i = 0; i < sampleBytes.length; i += chunkSize) {
      raw += String.fromCharCode(...sampleBytes.subarray(i, i + chunkSize));
    }
    const pageMatches = raw.match(/\/Type\s*\/Page\b(?!s)/g);
    const pages = pageMatches && pageMatches.length > 0 ? pageMatches.length : undefined;
    return {
      text: '',
      pages,
      summaryNote: pages
        ? `PDF attached (${pages} ${pages === 1 ? 'page' : 'pages'} detected) — interactive PDF viewer ready.`
        : 'PDF attached — interactive PDF viewer ready.',
    };
  } catch {
    return {
      text: '',
      summaryNote: 'PDF attached — interactive PDF viewer ready.',
    };
  }
}

export async function extractDocumentContent(
  file: File
): Promise<ExtractedDocumentInfo> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.docx')) {
    try {
      return await extractDocxText(file);
    } catch {
      return {
        text: '',
        summaryNote: 'DOCX attached and ready to download.',
      };
    }
  }

  if (lower.endsWith('.pptx')) {
    try {
      return await extractPptxText(file);
    } catch {
      return {
        text: '',
        summaryNote: 'PPTX attached and ready to download.',
      };
    }
  }

  if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
    return await inspectPdfFile(file);
  }

  if (
    file.type.startsWith('image/') ||
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.webp')
  ) {
    return {
      text: '',
      pages: 1,
      summaryNote: 'Image notes attached — zoomable full-resolution viewer ready.',
    };
  }

  if (
    file.type.startsWith('text/') ||
    lower.endsWith('.txt') ||
    lower.endsWith('.md') ||
    lower.endsWith('.csv')
  ) {
    try {
      const content = (await file.text()).trim();
      const pages = Math.max(1, Math.ceil(content.length / 2200));
      return {
        text: content.slice(0, BLUEPRINT_LIMITS.PREVIEW_MAX),
        pages,
        summaryNote: `Loaded ${content.length.toLocaleString()} characters from ${file.name}.`,
      };
    } catch {
      return {
        text: '',
        summaryNote: 'Text file attached.',
      };
    }
  }

  return {
    text: '',
    summaryNote: `${file.name} attached and ready to view/download.`,
  };
}
