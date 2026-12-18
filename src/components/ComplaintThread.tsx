import {
  Activity,
  AlertCircle,
  Camera,
  CheckCircle2,
  Download,
  FileImage,
  ImagePlus,
  Loader2,
  MessageSquare,
  Send,
  ShieldCheck,
  Tag,
  Trash2,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import {
  ClipboardEvent,
  DragEvent,
  FormEvent,
  KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useCivix } from '../context/CivixContext';
import { formatFileSize, formatRelativeTime } from '../lib/validation';
import {
  Complaint,
  ComplaintStatus,
  ComplaintUpdate,
  UserProfile,
} from '../types/civix';
import { CameraCaptureModal } from './CameraCaptureModal';

export interface LightboxItem {
  url: string;
  title: string;
  subtitle: string;
  caption?: string;
  sizeBytes?: number;
}

export function PhotoLightboxModal({
  item,
  onClose,
}: {
  item: LightboxItem | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#0f0c1d]/85 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="relative max-w-4xl w-full rounded-xl bg-[#1a162b] border border-[#3a335c] overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[#2f294d] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-[#f2effa] truncate">{item.title}</p>
            <p className="text-[11.5px] text-[#a8a0c2] truncate">
              {item.subtitle}
              {typeof item.sizeBytes === 'number' && item.sizeBytes > 0
                ? ` · ${formatFileSize(item.sizeBytes)}`
                : ''}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              download={item.title}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#2a2444] hover:bg-[#38305a] text-[#e4def4] text-[11.5px] font-medium"
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Open Original</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close image preview"
              className="p-1.5 rounded-md text-[#b4acd0] hover:bg-[#2a2444] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex items-center justify-center bg-[#0f0c1d] p-3 overflow-auto">
          <img
            src={item.url}
            alt={item.caption || item.title}
            referrerPolicy="no-referrer"
            className="max-h-[72vh] max-w-full object-contain rounded-md"
          />
        </div>

        {item.caption && (
          <div className="px-4 py-2.5 border-t border-[#2f294d] bg-[#211d36]">
            <p className="text-[12.5px] text-[#e4def4] leading-relaxed">{item.caption}</p>
          </div>
        )}
      </div>
    </div>
  );
}

type ThreadFilter = 'all' | 'comments' | 'photos' | 'status';

const ROLE_TAG_STYLES: Record<ComplaintUpdate['authorRole'], string> = {
  Citizen:
    'bg-[#f1f2f9] dark:bg-slate-800/80 text-[#394169] dark:text-slate-300 border-[#dce0ee] dark:border-slate-700',
  Officer:
    'bg-[#f3effc] dark:bg-violet-950/70 text-[#4c289f] dark:text-violet-300 border-[#dfd5f7] dark:border-violet-800/70',
  'Field Worker':
    'bg-[#fff8eb] dark:bg-amber-950/70 text-[#92400e] dark:text-amber-300 border-[#f3dcb3] dark:border-amber-800/70',
  'Super Admin':
    'bg-[#fdf0f6] dark:bg-pink-950/70 text-[#9d174d] dark:text-pink-300 border-[#f5d0e1] dark:border-pink-800/70',
  System:
    'bg-[#eef2ff] dark:bg-indigo-950/70 text-[#3730a3] dark:text-indigo-300 border-[#d6defe] dark:border-indigo-800/70',
};

const STATUS_TAG_STYLES: Record<ComplaintStatus, string> = {
  Registered:
    'bg-[#f1f2f9] dark:bg-slate-800/70 text-[#394169] dark:text-slate-300 border-[#dce0ee] dark:border-slate-700',
  'Under Review':
    'bg-[#f3effc] dark:bg-violet-950/70 text-[#4c289f] dark:text-violet-300 border-[#dfd5f7] dark:border-violet-800/70',
  'In Progress':
    'bg-[#fdf0f6] dark:bg-pink-950/70 text-[#9d174d] dark:text-pink-300 border-[#f5d0e1] dark:border-pink-800/70',
  'Evidence Uploaded':
    'bg-[#eef2ff] dark:bg-indigo-950/70 text-[#3730a3] dark:text-indigo-300 border-[#d6defe] dark:border-indigo-800/70',
  Escalated:
    'bg-[#fff1f2] dark:bg-rose-950/70 text-[#9f1239] dark:text-rose-300 border-[#fecdd3] dark:border-rose-800/70',
  'Info Requested':
    'bg-[#fff8eb] dark:bg-amber-950/70 text-[#92400e] dark:text-amber-300 border-[#f3dcb3] dark:border-amber-800/70',
  Resolved:
    'bg-[#eef8f1] dark:bg-emerald-950/70 text-[#166534] dark:text-emerald-300 border-[#ccebd6] dark:border-emerald-800/70',
  Rejected:
    'bg-[#fef2f2] dark:bg-rose-950/70 text-[#991b1b] dark:text-rose-300 border-[#fecaca] dark:border-rose-800/70',
};

const STAFF_STATUS_TAG_OPTIONS: ComplaintStatus[] = [
  'Under Review',
  'In Progress',
  'Evidence Uploaded',
  'Info Requested',
  'Escalated',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getEffectiveEntryType(u: ComplaintUpdate): NonNullable<ComplaintUpdate['entryType']> {
  if (u.entryType) return u.entryType;
  if (u.authorRole === 'System') return 'system';
  if (u.note.startsWith('Uploaded resolution evidence:')) return 'evidence';
  return 'comment';
}

export function ComplaintThread({
  complaint,
  profile,
  updates,
  threadError,
  onOpenLightbox,
}: {
  complaint: Complaint;
  profile: UserProfile;
  updates: ComplaintUpdate[];
  threadError: string | null;
  onOpenLightbox: (item: LightboxItem) => void;
}) {
  const { postComplaintRemark, removeComplaintUpdate, showToast } = useCivix();

  const [filter, setFilter] = useState<ThreadFilter>('all');
  const [note, setNote] = useState('');
  const [statusTag, setStatusTag] = useState<ComplaintStatus | ''>('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [composerError, setComposerError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const prevCountRef = useRef<number>(updates.length);

  const isStaff = profile.role !== 'citizen';
  const isAdmin = profile.role === 'super_admin';

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreview(null);
      return;
    }
    const url = URL.createObjectURL(photoFile);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  // Reset composer when switching complaints
  useEffect(() => {
    setNote('');
    setStatusTag('');
    setPhotoFile(null);
    setUploadProgress(null);
    setComposerError(null);
    setConfirmDeleteId(null);
    setFilter('all');
    prevCountRef.current = 0;
  }, [complaint.id]);

  // Smooth auto-scroll when new live entries arrive
  useEffect(() => {
    if (updates.length > prevCountRef.current) {
      scrollEndRef.current?.scrollIntoView({ behavior: prevCountRef.current === 0 ? 'auto' : 'smooth' });
    }
    prevCountRef.current = updates.length;
  }, [updates.length]);

  const counts = useMemo(() => {
    let comments = 0;
    let photos = 0;
    let status = 0;
    for (const u of updates) {
      const kind = getEffectiveEntryType(u);
      if (kind === 'comment') comments += 1;
      if (u.attachmentURL) photos += 1;
      if (kind === 'status_change' || kind === 'assignment' || kind === 'system' || u.statusTag) {
        status += 1;
      }
    }
    return { all: updates.length, comments, photos, status };
  }, [updates]);

  const filteredUpdates = useMemo(() => {
    if (filter === 'all') return updates;
    if (filter === 'comments') {
      return updates.filter((u) => getEffectiveEntryType(u) === 'comment');
    }
    if (filter === 'photos') {
      return updates.filter((u) => Boolean(u.attachmentURL));
    }
    return updates.filter((u) => {
      const kind = getEffectiveEntryType(u);
      return kind === 'status_change' || kind === 'assignment' || kind === 'system' || Boolean(u.statusTag);
    });
  }, [updates, filter]);

  const validateAndAttachPhoto = (file: File | null) => {
    setComposerError(null);
    if (!file) {
      setPhotoFile(null);
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setComposerError('Only JPG, PNG, or WebP images can be attached to the thread.');
      return;
    }
    if (file.size <= 0 || file.size > 10 * 1024 * 1024) {
      setComposerError('Image must be smaller than 10 MB.');
      return;
    }
    setPhotoFile(file);
  };

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          validateAndAttachPhoto(file);
          return;
        }
      }
    }
  };

  const handleDrop = (e: DragEvent<HTMLFormElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) validateAndAttachPhoto(file);
  };

  const submitPost = async () => {
    if ((!note.trim() && !photoFile) || submitting) return;
    setSubmitting(true);
    setComposerError(null);
    setUploadProgress(photoFile ? 5 : null);
    try {
      await postComplaintRemark(complaint, note, photoFile, {
        statusTag: statusTag || null,
        onProgress: photoFile ? setUploadProgress : undefined,
      });
      setNote('');
      setPhotoFile(null);
      setStatusTag('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not post update.';
      setComposerError(msg);
      showToast(msg, 'error');
    } finally {
      setUploadProgress(null);
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitPost();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitPost();
    }
  };

  const handleDeleteEntry = async (updateId: string) => {
    setDeletingId(updateId);
    try {
      await removeComplaintUpdate(complaint.id, updateId);
      setConfirmDeleteId(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove entry.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <>
      <div className="flex flex-col flex-1 min-h-0">
        {/* Participants & Filter Header */}
        <div className="px-5 py-3 border-b border-[#efebf7] dark:border-[#2f294d] bg-white dark:bg-[#1a162b] space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-[#5e5878] dark:text-[#b4acd0]">
              <span className="inline-flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
                <strong className="text-[#1b1734] dark:text-[#f2effa] font-medium">
                  {complaint.ownerName}
                </strong>
              </span>
              <span className="inline-flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
                <span>{complaint.assignedOfficerName}</span>
              </span>
              {complaint.assignedFieldWorkerName !== 'Unassigned' && (
                <span className="inline-flex items-center gap-1">
                  <Wrench className="w-3.5 h-3.5 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
                  <span>{complaint.assignedFieldWorkerName}</span>
                </span>
              )}
            </div>

            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                threadError
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-[#166534] dark:text-emerald-400'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  threadError ? 'bg-rose-600' : 'bg-[#16a34a] animate-pulse'
                }`}
              />
              {threadError ? 'Sync paused' : 'Live sync'}
            </span>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto">
            {(
              [
                { key: 'all', label: 'All', count: counts.all },
                { key: 'comments', label: 'Comments', count: counts.comments },
                { key: 'photos', label: 'Photos', count: counts.photos },
                { key: 'status', label: 'Status Events', count: counts.status },
              ] as { key: ThreadFilter; label: string; count: number }[]
            ).map((tab) => {
              const active = filter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilter(tab.key)}
                  className={`px-2.5 py-1 rounded-md text-[11.5px] font-medium whitespace-nowrap transition-colors border cursor-pointer ${
                    active
                      ? 'bg-[#5b32b8] text-white border-[#5b32b8]'
                      : 'bg-[#f7f5fc] dark:bg-[#231f3b] text-[#4e4668] dark:text-[#c8c0df] border-[#e6e1f1] dark:border-[#342e52] hover:bg-[#efeaf7] dark:hover:bg-[#2e274b]'
                  }`}
                >
                  {tab.label}{' '}
                  <span className="tabular-nums opacity-80 ml-0.5">{tab.count}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Thread Messages Scroll Area */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3 bg-[#fcfbfe] dark:bg-[#171327]">
          {threadError && (
            <div className="rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 p-3 flex items-start gap-2 text-[12px] text-rose-800 dark:text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} />
              <span>Could not sync live thread updates: {threadError}</span>
            </div>
          )}

          {filteredUpdates.length === 0 ? (
            <div className="py-10 text-center rounded-lg border border-dashed border-[#dad3eb] dark:border-[#3a335c] bg-white dark:bg-[#1e1a33]">
              <div className="w-10 h-10 rounded-lg bg-[#efeaf9] dark:bg-[#2d2450] text-[#5b32b8] dark:text-[#c4b5fd] flex items-center justify-center mx-auto mb-2">
                {filter === 'photos' ? (
                  <FileImage className="w-4 h-4" strokeWidth={1.75} />
                ) : (
                  <MessageSquare className="w-4 h-4" strokeWidth={1.75} />
                )}
              </div>
              <p className="text-[13.5px] font-medium text-[#1b1734] dark:text-[#f2effa]">
                {filter === 'all'
                  ? 'Start the conversation'
                  : `No ${filter} updates yet`}
              </p>
              <p className="text-[12px] text-[#6d6687] dark:text-[#a8a0c2] mt-1 max-w-xs mx-auto">
                Post a comment or attach a site photograph below to collaborate directly in real time.
              </p>
            </div>
          ) : (
            filteredUpdates.map((u) => {
              const kind = getEffectiveEntryType(u);
              const isOwn = u.authorUid === profile.uid && u.authorRole !== 'System';
              const isAuditEvent =
                kind === 'system' || kind === 'assignment' || kind === 'status_change';

              if (isAuditEvent && !u.attachmentURL) {
                return (
                  <div
                    key={u.id}
                    className="flex items-start gap-2.5 rounded-lg bg-[#f4f1fa]/85 dark:bg-[#211d36] border border-[#e6e1f1] dark:border-[#322c4f] px-3 py-2 text-[12px]"
                  >
                    <span className="w-6 h-6 rounded-md bg-white dark:bg-[#2c2548] border border-[#dfd8ee] dark:border-[#413866] text-[#5b32b8] dark:text-[#c4b5fd] flex items-center justify-center shrink-0 mt-0.5">
                      {kind === 'assignment' ? (
                        <UserCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
                      ) : kind === 'status_change' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                      ) : (
                        <Activity className="w-3.5 h-3.5" strokeWidth={1.75} />
                      )}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-[#1b1734] dark:text-[#f2effa]">
                          {u.authorName}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-medium border ${
                            ROLE_TAG_STYLES[u.authorRole]
                          }`}
                        >
                          {u.authorRole}
                        </span>
                        {u.statusTag && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-medium border ${
                              STATUS_TAG_STYLES[u.statusTag]
                            }`}
                          >
                            {u.statusTag}
                          </span>
                        )}
                        <span
                          title={u.createdLabel}
                          className="text-[11px] text-[#756e8f] dark:text-[#9c94b8] ml-auto tabular-nums whitespace-nowrap"
                        >
                          {formatRelativeTime(u.createdAtMs)}
                        </span>
                      </div>
                      <p className="text-[12.5px] text-[#423b5e] dark:text-[#cfc7e2] mt-0.5 leading-snug">
                        {u.note}
                      </p>
                    </div>
                  </div>
                );
              }

              return (
                <article
                  key={u.id}
                  className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`flex items-start gap-2.5 max-w-[92%] ${
                      isOwn ? 'flex-row-reverse' : 'flex-row'
                    }`}
                  >
                    <div
                      aria-hidden="true"
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-[10.5px] font-semibold shrink-0 mt-0.5 border ${
                        isOwn
                          ? 'bg-[#5b32b8] text-white border-[#4c27a1]'
                          : u.authorRole === 'Officer' || u.authorRole === 'Super Admin'
                            ? 'bg-[#ede8fa] dark:bg-[#32265c] text-[#4c289f] dark:text-[#ddd2ff] border-[#d8cef2] dark:border-[#4c3c82]'
                            : u.authorRole === 'Field Worker'
                              ? 'bg-[#fff3db] dark:bg-amber-950/80 text-[#92400e] dark:text-amber-300 border-[#f3dcb3] dark:border-amber-800/70'
                              : 'bg-white dark:bg-[#27223e] text-[#3c3657] dark:text-[#e4def4] border-[#dcd5eb] dark:border-[#3e3761]'
                      }`}
                    >
                      {getInitials(u.authorName)}
                    </div>

                    <div
                      className={`rounded-xl border px-3.5 py-2.5 min-w-[200px] ${
                        isOwn
                          ? 'bg-[#f4f0fd] dark:bg-[#292047] border-[#dcd1f7] dark:border-[#483a78]'
                          : 'bg-white dark:bg-[#211d36] border-[#e6e1f1] dark:border-[#342e52]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                        <span className="font-semibold text-[#1b1734] dark:text-[#f2effa]">
                          {isOwn ? 'You' : u.authorName}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium border ${
                            ROLE_TAG_STYLES[u.authorRole]
                          }`}
                        >
                          {(u.authorRole === 'Officer' || u.authorRole === 'Super Admin') && (
                            <ShieldCheck className="w-2.5 h-2.5" strokeWidth={2} />
                          )}
                          {u.authorRole}
                        </span>
                        {u.statusTag && (
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium border ${
                              STATUS_TAG_STYLES[u.statusTag]
                            }`}
                          >
                            <Tag className="w-2.5 h-2.5" strokeWidth={2} />
                            {u.statusTag}
                          </span>
                        )}
                      </div>

                      <p className="text-[13px] text-[#2e2847] dark:text-[#e6e0f5] mt-1 leading-relaxed whitespace-pre-wrap break-words">
                        {u.note}
                      </p>

                      {u.attachmentURL && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenLightbox({
                              url: u.attachmentURL!,
                              title: u.attachmentName || 'Status Photo',
                              subtitle: `${u.authorName} (${u.authorRole}) · ${u.createdLabel}`,
                              caption: u.note,
                              sizeBytes: u.attachmentSizeBytes,
                            })
                          }
                          className="mt-2 block w-full overflow-hidden rounded-lg border border-[#dfd8ee] dark:border-[#3e3761] bg-[#f7f5fc] dark:bg-[#191529] hover:border-[#7c56d4] transition-colors cursor-zoom-in text-left"
                        >
                          <img
                            src={u.attachmentURL}
                            alt={u.attachmentName || 'Photographic status update'}
                            referrerPolicy="no-referrer"
                            className="max-h-56 w-full object-cover"
                          />
                          {u.attachmentName && (
                            <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10.5px] text-[#5e5878] dark:text-[#b4acd0] border-t border-[#efebf7] dark:border-[#2f294d]">
                              <span className="truncate">{u.attachmentName}</span>
                              {u.attachmentSizeBytes ? (
                                <span className="tabular-nums shrink-0">
                                  {formatFileSize(u.attachmentSizeBytes)}
                                </span>
                              ) : null}
                            </div>
                          )}
                        </button>
                      )}

                      <div className="flex items-center justify-between gap-3 mt-1.5 pt-1 border-t border-[#efebf7]/70 dark:border-[#30294c]/70 text-[10.5px] text-[#756e8f] dark:text-[#9c94b8]">
                        <span title={u.createdLabel} className="tabular-nums">
                          {formatRelativeTime(u.createdAtMs)} · {u.createdLabel.split('•')[1]?.trim() || ''}
                        </span>
                        {isAdmin &&
                          (confirmDeleteId === u.id ? (
                            <span className="inline-flex items-center gap-1.5 font-medium">
                              <button
                                type="button"
                                disabled={deletingId === u.id}
                                onClick={() => void handleDeleteEntry(u.id)}
                                className="text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
                              >
                                {deletingId === u.id ? 'Removing...' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-[#5e5878] dark:text-[#b4acd0] hover:underline cursor-pointer"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(u.id)}
                              title="Remove entry"
                              aria-label="Remove thread entry"
                              className="text-[#8a82a3] hover:text-rose-700 dark:hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" strokeWidth={1.75} />
                            </button>
                          ))}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })
          )}
          <div ref={scrollEndRef} />
        </div>

        {/* Sticky Composer */}
        <form
          onSubmit={handleSubmit}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`px-5 py-3 border-t shrink-0 space-y-2 transition-colors ${
            dragging
              ? 'border-[#5b32b8] bg-[#f2ecfc] dark:bg-[#2a214a]'
              : 'border-[#efebf7] dark:border-[#2f294d] bg-[#faf9fd] dark:bg-[#211d36]'
          }`}
        >
          {photoFile && photoPreview && (
            <div className="rounded-lg bg-white dark:bg-[#1a162b] border border-[#e2daef] dark:border-[#342e52] p-2 space-y-1.5">
              <div className="flex items-center gap-2.5">
                <img
                  src={photoPreview}
                  alt="Selected status photo preview"
                  className="w-12 h-12 rounded-md object-cover shrink-0 border border-[#dfd8ee] dark:border-[#3e3761]"
                />
                <div className="min-w-0 flex-1 text-[11.5px]">
                  <p className="font-medium text-[#1b1734] dark:text-[#f2effa] truncate">
                    {photoFile.name}
                  </p>
                  <p className="text-[#736c8c] dark:text-[#a8a0c2] tabular-nums">
                    {formatFileSize(photoFile.size)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setPhotoFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  aria-label="Remove attached photo"
                  className="p-1.5 rounded-md text-[#736c8c] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              </div>
              {uploadProgress !== null && (
                <div className="h-1.5 rounded-full bg-[#e6e1f1] dark:bg-[#2f294d] overflow-hidden">
                  <div
                    className="h-full bg-[#5b32b8] transition-all duration-150"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {composerError && (
            <div className="flex items-start gap-2 rounded-md bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-2.5 py-1.5 text-[11.5px] text-rose-800 dark:text-rose-200">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" strokeWidth={1.75} />
              <span>{composerError}</span>
            </div>
          )}

          <div className="flex items-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => validateAndAttachPhoto(e.target.files?.[0] || null)}
              className="hidden"
            />
            <div className="flex flex-col gap-1.5 shrink-0">
              <button
                type="button"
                disabled={submitting}
                onClick={() => fileInputRef.current?.click()}
                title="Attach photo (or paste / drag onto box)"
                aria-label="Attach photo"
                className="w-[36px] h-[36px] rounded-lg bg-white dark:bg-[#1a162b] hover:bg-[#f2eef9] dark:hover:bg-[#2a2444] border border-[#ded8eb] dark:border-[#39335c] text-[#5b32b8] dark:text-[#c4b5fd] flex items-center justify-center cursor-pointer disabled:opacity-50"
              >
                <ImagePlus className="w-4 h-4" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setCameraOpen(true)}
                title="Capture live status photo"
                aria-label="Capture live status photo"
                className="w-[36px] h-[36px] rounded-lg bg-white dark:bg-[#1a162b] hover:bg-[#f2eef9] dark:hover:bg-[#2a2444] border border-[#ded8eb] dark:border-[#39335c] text-[#5b32b8] dark:text-[#c4b5fd] flex items-center justify-center cursor-pointer disabled:opacity-50"
              >
                <Camera className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="flex-1 min-w-0 space-y-1.5">
              {isStaff && (
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#5e5878] dark:text-[#b4acd0]">
                    <Tag className="w-3 h-3" strokeWidth={1.75} />
                    <span>Tag status:</span>
                  </label>
                  <select
                    value={statusTag}
                    onChange={(e) => setStatusTag(e.target.value as ComplaintStatus | '')}
                    aria-label="Optional status tag"
                    className="h-[26px] px-2 rounded-md bg-white dark:bg-[#1a162b] border border-[#ded8eb] dark:border-[#39335c] text-[11px] text-[#1b1734] dark:text-[#f2effa] focus:outline-none focus:border-[#7c56d4]"
                  >
                    <option value="">General comment</option>
                    {STAFF_STATUS_TAG_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <textarea
                rows={2}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                onPaste={handlePaste}
                onKeyDown={handleKeyDown}
                placeholder={
                  dragging
                    ? 'Drop image here to attach...'
                    : 'Write a status update or comment (Enter to send, Shift+Enter newline)...'
                }
                className="w-full p-2.5 rounded-lg bg-white dark:bg-[#1a162b] border border-[#ded8eb] dark:border-[#39335c] text-[12.5px] text-[#1b1734] dark:text-[#f2effa] placeholder:text-[#7a7394] dark:placeholder:text-[#9890b3] focus:outline-none focus:border-[#7c56d4] resize-none leading-snug"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || (!note.trim() && !photoFile)}
              aria-label="Send update"
              className="w-[40px] h-[40px] rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white flex items-center justify-center shrink-0 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
              ) : (
                <Send className="w-4 h-4" strokeWidth={1.75} />
              )}
            </button>
          </div>

          <div className="flex items-center justify-between text-[10.5px] text-[#7a7394] dark:text-[#9890b3]">
            <span>Paste or drag JPG/PNG/WebP (max 10 MB)</span>
            {note.length >= 750 && (
              <span className="tabular-nums font-medium">{note.length}/1000</span>
            )}
          </div>
        </form>
      </div>

      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => {
          validateAndAttachPhoto(file);
          showToast('Photo captured. Add a note or click send.', 'info');
        }}
      />
    </>
  );
}
