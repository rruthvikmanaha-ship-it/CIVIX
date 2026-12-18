// Validation helpers synchronized verbatim with firebase-blueprint.json & firestore.rules

export const REF_CODE_REGEX = /^#CIVX[0-9]{4}-[0-9]{4,6}$/;
export const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const MAX_EVIDENCE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_EVIDENCE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
];

export function clampText(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const id = `${prefix}-${Date.now()}-${rand}`;
  return id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

export function formatDateTimeLabel(ms: number | null | undefined): string {
  if (!ms) return 'Pending';
  const d = new Date(ms);
  const datePart = d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timePart = d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${datePart} • ${timePart}`;
}

export function formatRelativeTime(ms: number): string {
  const diffSec = Math.floor((Date.now() - ms) / 1000);
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const days = Math.floor(diffSec / 86400);
  if (days < 30) return `${days}d ago`;
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getFirstName(fullName: string): string {
  const cleaned = fullName.trim();
  if (!cleaned) return 'User';
  return cleaned.split(/\s+/)[0];
}
