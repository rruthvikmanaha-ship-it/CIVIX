import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ImageOff,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useCivix } from '../context/CivixContext';
import { formatDateTimeLabel } from '../lib/validation';
import {
  Complaint,
  ComplaintEvidence,
  ComplaintUpdate,
} from '../types/civix';
import { LightboxItem } from './ComplaintThread';

interface BeforeAfterVerificationProps {
  complaint: Complaint;
  evidenceList: ComplaintEvidence[];
  updates: ComplaintUpdate[];
  isOwner: boolean;
  onOpenLightbox: (item: LightboxItem) => void;
}

function isLikelyImageUrl(url?: string, mimeType?: string): boolean {
  if (!url) return false;
  if (mimeType && mimeType.startsWith('image/')) return true;
  if (mimeType && mimeType === 'application/pdf') return false;
  const clean = url.split('?')[0].toLowerCase();
  if (clean.endsWith('.pdf')) return false;
  return true;
}

export function BeforeAfterVerification({
  complaint,
  evidenceList,
  updates,
  isOwner,
  onOpenLightbox,
}: BeforeAfterVerificationProps) {
  const { verifyResolution, reopenComplaint, showToast } = useCivix();
  const [note, setNote] = useState('');
  const [showReopenBox, setShowReopenBox] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [busy, setBusy] = useState(false);

  const beforePhoto = useMemo<LightboxItem | null>(() => {
    if (complaint.originalPhotoURL) {
      return {
        url: complaint.originalPhotoURL,
        title: complaint.originalPhotoName || 'Original complaint photo',
        subtitle: `${complaint.ownerName} · ${complaint.createdLabel}`,
        caption: 'Photograph submitted when this complaint was registered.',
      };
    }

    const earliestCitizenPhoto = [...updates]
      .sort((a, b) => a.createdAtMs - b.createdAtMs)
      .find(
        (u) =>
          u.authorRole === 'Citizen' &&
          Boolean(u.attachmentURL) &&
          isLikelyImageUrl(u.attachmentURL, u.attachmentMimeType)
      );

    if (earliestCitizenPhoto?.attachmentURL) {
      return {
        url: earliestCitizenPhoto.attachmentURL,
        title: earliestCitizenPhoto.attachmentName || 'Citizen submitted photo',
        subtitle: `${earliestCitizenPhoto.authorName} · ${earliestCitizenPhoto.createdLabel}`,
        caption: earliestCitizenPhoto.note || 'Original citizen photograph from thread.',
      };
    }

    return null;
  }, [complaint, updates]);

  const afterPhoto = useMemo<LightboxItem | null>(() => {
    const images = [...evidenceList]
      .filter((ev) => ev.mimeType.startsWith('image/'))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    const staffImage =
      images.find(
        (ev) =>
          ev.uploadedByRole === 'officer' ||
          ev.uploadedByRole === 'field_worker' ||
          ev.uploadedByRole === 'super_admin'
      ) || images[0];

    if (!staffImage) return null;

    return {
      url: staffImage.downloadURL,
      title: staffImage.fileName,
      subtitle: `${staffImage.uploadedByName} · ${staffImage.createdLabel}`,
      caption: staffImage.caption || 'Resolution photograph uploaded by municipal staff.',
      sizeBytes: staffImage.fileSizeBytes,
    };
  }, [evidenceList]);

  const verificationStatus =
    complaint.citizenVerificationStatus ||
    (complaint.status === 'Resolved' ? 'pending' : undefined);

  const canCitizenAct =
    isOwner &&
    complaint.status === 'Resolved' &&
    verificationStatus !== 'verified';

  const officerRemarks =
    complaint.resolutionRemarks?.trim() ||
    complaint.statusSummary?.trim() ||
    'No officer remarks recorded yet.';

  const handleVerify = async () => {
    setBusy(true);
    try {
      await verifyResolution(complaint, note.trim());
      setNote('');
      setShowReopenBox(false);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not verify resolution.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleReopen = async () => {
    const trimmed = reopenReason.trim();
    if (trimmed.length < 5) {
      showToast('Please briefly describe why the issue needs to be reopened.', 'error');
      return;
    }
    setBusy(true);
    try {
      await reopenComplaint(complaint, trimmed);
      setReopenReason('');
      setShowReopenBox(false);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not request reopening.',
        'error'
      );
    } finally {
      setBusy(false);
    }
  };

  const reopenCount = complaint.reopenCount ?? 0;

  return (
    <section className="rounded-xl border border-[#e6e1f1] dark:border-[#342e52] bg-[#faf9fd] dark:bg-[#221e38] p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck
            className="w-4 h-4 text-[#5b32b8] dark:text-[#c4b5fd] shrink-0"
            strokeWidth={1.75}
          />
          <h3 className="font-display text-[13.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
            Before &amp; After Verification
          </h3>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {reopenCount > 0 && (
            <span className="px-2 py-0.5 rounded-md text-[10.5px] font-medium bg-[#fff1f2] dark:bg-rose-950/60 text-[#9f1239] dark:text-rose-300 border border-[#fecdd3] dark:border-rose-800/60 tabular-nums">
              Reopened {reopenCount}x
            </span>
          )}
          {verificationStatus === 'verified' ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-medium bg-[#eef8f1] dark:bg-emerald-950/60 text-[#166534] dark:text-emerald-300 border border-[#ccebd6] dark:border-emerald-800/60">
              <CheckCircle2 className="w-3 h-3" strokeWidth={2} />
              Verified by Citizen
            </span>
          ) : verificationStatus === 'reopen_requested' ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-medium bg-[#fff1f2] dark:bg-rose-950/60 text-[#9f1239] dark:text-rose-300 border border-[#fecdd3] dark:border-rose-800/60">
              <AlertTriangle className="w-3 h-3" strokeWidth={2} />
              Reopen Requested
            </span>
          ) : verificationStatus === 'pending' ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-medium bg-[#fff8eb] dark:bg-amber-950/60 text-[#92400e] dark:text-amber-300 border border-[#f3dcb3] dark:border-amber-800/60">
              <Clock className="w-3 h-3" strokeWidth={2} />
              Awaiting Citizen Verification
            </span>
          ) : null}
        </div>
      </div>

      {/* Side-by-side Before / After Comparison */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="rounded-lg border border-[#e6e1f1] dark:border-[#342e52] bg-white dark:bg-[#1a162b] overflow-hidden flex flex-col">
          <div className="px-2.5 py-1.5 border-b border-[#efebf7] dark:border-[#2f294d] flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#645d7d] dark:text-[#a8a0c2]">
              Before (Original)
            </span>
          </div>
          {beforePhoto ? (
            <button
              type="button"
              onClick={() => onOpenLightbox(beforePhoto)}
              className="group relative h-36 bg-[#efebf7] dark:bg-[#2b2546] overflow-hidden cursor-zoom-in text-left"
            >
              <img
                src={beforePhoto.url}
                alt="Original complaint photograph"
                className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
              />
              <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded bg-[#1b1734]/75 text-white text-[10px] font-medium">
                Inspect
              </span>
            </button>
          ) : (
            <div className="h-36 bg-[#f7f5fc] dark:bg-[#211d36] flex flex-col items-center justify-center text-center px-3 text-[#756e8f] dark:text-[#9c94b8]">
              <ImageOff className="w-5 h-5 mb-1 opacity-80" strokeWidth={1.6} />
              <span className="text-[11.5px]">No original photo attached at filing.</span>
            </div>
          )}
          <div className="px-2.5 py-1.5 text-[11px] text-[#645d7d] dark:text-[#a8a0c2] truncate">
            {beforePhoto ? beforePhoto.subtitle : `Submitted ${complaint.createdLabel}`}
          </div>
        </div>

        <div className="rounded-lg border border-[#e6e1f1] dark:border-[#342e52] bg-white dark:bg-[#1a162b] overflow-hidden flex flex-col">
          <div className="px-2.5 py-1.5 border-b border-[#efebf7] dark:border-[#2f294d] flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#5b32b8] dark:text-[#c4b5fd]">
              After (Resolution)
            </span>
          </div>
          {afterPhoto ? (
            <button
              type="button"
              onClick={() => onOpenLightbox(afterPhoto)}
              className="group relative h-36 bg-[#efebf7] dark:bg-[#2b2546] overflow-hidden cursor-zoom-in text-left"
            >
              <img
                src={afterPhoto.url}
                alt="Resolution verification photograph"
                className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
              />
              <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded bg-[#1b1734]/75 text-white text-[10px] font-medium">
                Inspect
              </span>
            </button>
          ) : (
            <div className="h-36 bg-[#f7f5fc] dark:bg-[#211d36] flex flex-col items-center justify-center text-center px-3 text-[#756e8f] dark:text-[#9c94b8]">
              <ImageOff className="w-5 h-5 mb-1 opacity-80" strokeWidth={1.6} />
              <span className="text-[11.5px]">No resolution photograph uploaded yet.</span>
            </div>
          )}
          <div className="px-2.5 py-1.5 text-[11px] text-[#645d7d] dark:text-[#a8a0c2] truncate">
            {afterPhoto
              ? afterPhoto.subtitle
              : complaint.resolvedAtMs
                ? `Resolved ${formatDateTimeLabel(complaint.resolvedAtMs)}`
                : 'Awaiting staff upload'}
          </div>
        </div>
      </div>

      {/* Officer Remarks */}
      <div className="rounded-lg bg-white dark:bg-[#1a162b] border border-[#efebf7] dark:border-[#2f294d] p-2.5">
        <p className="text-[11px] font-semibold text-[#5e5878] dark:text-[#b4acd0]">
          Officer&apos;s Remarks
        </p>
        <p className="text-[12.5px] text-[#282140] dark:text-[#e6e0f5] mt-0.5 leading-relaxed">
          {officerRemarks}
        </p>
      </div>

      {/* Citizen Verification Summary */}
      {verificationStatus === 'verified' && (
        <div className="rounded-lg bg-[#eef8f1] dark:bg-emerald-950/40 border border-[#ccebd6] dark:border-emerald-800/60 px-3 py-2 text-[12px] text-[#166534] dark:text-emerald-200 space-y-0.5">
          <p className="font-semibold inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2} />
            Resolution confirmed by citizen
            {complaint.citizenVerifiedAtMs
              ? ` on ${formatDateTimeLabel(complaint.citizenVerifiedAtMs)}`
              : ''}
          </p>
          {complaint.citizenVerificationNote && (
            <p className="text-[11.5px] opacity-90 pl-5">
              &ldquo;{complaint.citizenVerificationNote}&rdquo;
            </p>
          )}
        </div>
      )}

      {verificationStatus === 'reopen_requested' && complaint.citizenVerificationNote && (
        <div className="rounded-lg bg-[#fff1f2] dark:bg-rose-950/40 border border-[#fecdd3] dark:border-rose-800/60 px-3 py-2 text-[12px] text-[#9f1239] dark:text-rose-200 space-y-0.5">
          <p className="font-semibold inline-flex items-center gap-1.5">
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={2} />
            Citizen requested reopening (escalated for re-inspection)
          </p>
          <p className="text-[11.5px] opacity-90 pl-5">
            &ldquo;{complaint.citizenVerificationNote}&rdquo;
          </p>
        </div>
      )}

      {/* Citizen Action Controls */}
      {canCitizenAct && (
        <div className="space-y-2.5 pt-1 border-t border-[#e9e3f4] dark:border-[#342e52]">
          <p className="text-[12px] font-medium text-[#3c3657] dark:text-[#dcd6ef]">
            Confirm whether this civic issue has been fully resolved at the site.
          </p>

          {!showReopenBox ? (
            <>
              <input
                type="text"
                maxLength={240}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional confirmation note (e.g., road patch is smooth and clear)"
                className="w-full h-[36px] px-3 rounded-lg bg-white dark:bg-[#1a162b] border border-[#ddd6ee] dark:border-[#39335c] text-[12.5px] text-[#1b1734] dark:text-[#f2effa] placeholder:text-[#7a7394] dark:placeholder:text-[#9890b3] focus:outline-none focus:border-[#5b32b8]"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleVerify()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#166534] hover:bg-[#14532d] text-white text-[12px] font-medium disabled:opacity-60 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2} />
                  <span>{busy ? 'Saving...' : 'Verify Resolution'}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setShowReopenBox(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#fff1f2] dark:bg-rose-950/60 hover:bg-[#ffe4e6] dark:hover:bg-rose-900 border border-[#fecdd3] dark:border-rose-800 text-[#9f1239] dark:text-rose-200 text-[12px] font-medium disabled:opacity-60 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Request Reopening</span>
                </button>
              </div>
            </>
          ) : (
            <div className="rounded-lg bg-[#fff1f2] dark:bg-rose-950/50 border border-[#fecdd3] dark:border-rose-800/70 p-3 space-y-2">
              <p className="text-[12px] font-semibold text-[#9f1239] dark:text-rose-200">
                Explain why the issue remains unresolved
              </p>
              <textarea
                rows={2}
                maxLength={320}
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="Describe what still needs attention so the team can re-inspect..."
                className="w-full p-2.5 rounded-md bg-white dark:bg-[#1a162b] border border-[#fecdd3] dark:border-rose-800 text-[12.5px] text-[#1b1734] dark:text-[#f2effa] focus:outline-none resize-none"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleReopen()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#be123c] hover:bg-[#9f1239] text-white text-[12px] font-medium disabled:opacity-60 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{busy ? 'Reopening...' : 'Confirm Reopen Request'}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setShowReopenBox(false);
                    setReopenReason('');
                  }}
                  className="px-3 py-1.5 rounded-md text-[12px] text-[#645d7d] dark:text-[#c4bdd9] hover:bg-white dark:hover:bg-[#2a2444] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
