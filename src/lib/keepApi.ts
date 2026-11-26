import { KeepRemoteNote } from '../types/study';

const KEEP_API_BASE = 'https://keep.googleapis.com/v1/notes';

export class KeepApiError extends Error {
  status: number;
  isEnterpriseRestriction: boolean;

  constructor(message: string, status: number, isEnterpriseRestriction = false) {
    super(message);
    this.name = 'KeepApiError';
    this.status = status;
    this.isEnterpriseRestriction = isEnterpriseRestriction;
  }
}

async function parseKeepError(res: Response): Promise<KeepApiError> {
  let detail = `Google Keep API returned HTTP ${res.status}.`;
  try {
    const data = await res.json();
    if (data?.error?.message) {
      detail = data.error.message;
    }
  } catch {
    // ignore JSON parse failure
  }
  const isEnterprise =
    res.status === 403 ||
    res.status === 401 ||
    detail.toLowerCase().includes('enterprise') ||
    detail.toLowerCase().includes('domain') ||
    detail.toLowerCase().includes('scope');

  return new KeepApiError(detail, res.status, isEnterprise);
}

export async function listKeepNotes(accessToken: string): Promise<KeepRemoteNote[]> {
  const res = await fetch(`${KEEP_API_BASE}?pageSize=25`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    throw await parseKeepError(res);
  }

  const data = (await res.json()) as { notes?: KeepRemoteNote[] };
  return Array.isArray(data.notes) ? data.notes : [];
}

export async function createKeepNote(
  accessToken: string,
  title: string,
  text: string
): Promise<KeepRemoteNote> {
  const res = await fetch(KEEP_API_BASE, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      title: title.slice(0, 140),
      body: {
        text: {
          text: text.slice(0, 4000),
        },
      },
    }),
  });

  if (!res.ok) {
    throw await parseKeepError(res);
  }

  return (await res.json()) as KeepRemoteNote;
}

export async function deleteKeepNote(
  accessToken: string,
  noteName: string
): Promise<void> {
  const safePath = noteName.startsWith('notes/') ? noteName : `notes/${noteName}`;
  const res = await fetch(`https://keep.googleapis.com/v1/${safePath}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    throw await parseKeepError(res);
  }
}
