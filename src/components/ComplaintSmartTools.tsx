import {
  AlertCircle,
  Bell,
  BellOff,
  Check,
  Languages,
  Loader2,
  Mic,
  MicOff,
  QrCode,
  Share2,
  Sparkles,
  UserPlus,
  Wand2,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useCivix } from '../context/CivixContext';
import { runAiAssist } from '../lib/aiService';
import { recommendDepartmentRuleBased } from '../lib/civicTools';
import {
  toggleComplaintSubscription,
  updateComplaintFamilyShares,
} from '../lib/expansionStore';
import { Complaint, ComplaintCategory } from '../types/civix';
import { QrCodeModal } from './QrCodeModal';

interface SpeechRecLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function VoiceAndAiAssistantBar({
  title,
  description,
  onUpdateDescription,
  onSuggestCategory,
}: {
  title: string;
  description: string;
  onUpdateDescription: (next: string) => void;
  onSuggestCategory: (cat: ComplaintCategory) => void;
}) {
  const { showToast } = useCivix();
  const [listening, setListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState<'en-IN' | 'kn-IN'>('en-IN');
  const [busyTask, setBusyTask] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<{ tone: 'info' | 'warn'; text: string } | null>(null);
  const recRef = useRef<SpeechRecLike | null>(null);

  const toggleVoice = () => {
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecLike;
      webkitSpeechRecognition?: new () => SpeechRecLike;
    };
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) {
      setAiNotice({
        tone: 'warn',
        text: 'Voice-to-text is not supported in this browser. Please type your description manually.',
      });
      return;
    }

    const rec = new SpeechCtor();
    rec.lang = voiceLang;
    rec.continuous = false;
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const lastIdx = ev.results.length - 1;
      const transcript = ev.results[lastIdx]?.[0]?.transcript?.trim();
      if (transcript) {
        onUpdateDescription(description ? `${description} ${transcript}` : transcript);
        setAiNotice({ tone: 'info', text: `Voice captured (${voiceLang === 'kn-IN' ? 'Kannada' : 'English'}).` });
      }
    };
    rec.onerror = () => {
      setListening(false);
      setAiNotice({ tone: 'warn', text: 'Microphone capture failed or permission was denied.' });
    };
    rec.onend = () => setListening(false);

    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  const handleRewrite = async () => {
    if (!description.trim() && !title.trim()) {
      showToast('Enter a brief title or note before running the writing assistant.', 'info');
      return;
    }
    setBusyTask('write');
    setAiNotice(null);
    const res = await runAiAssist({
      task: 'write_assist',
      input: `Title: ${title}\nDraft: ${description}`,
    });
    setBusyTask(null);
    if (!res.ok) {
      setAiNotice({ tone: 'warn', text: res.error });
      return;
    }
    onUpdateDescription(res.output);
    setAiNotice({
      tone: 'info',
      text: `Improved via ${res.provider === 'gemini' ? 'Gemini' : 'Cloudflare Workers AI'} (${res.modelUsed}). Review before submitting.`,
    });
  };

  const handleTranslate = async (target: 'en' | 'kn') => {
    if (!description.trim()) {
      showToast('Enter a description first to translate.', 'info');
      return;
    }
    setBusyTask(`tr-${target}`);
    setAiNotice(null);
    const res = await runAiAssist({
      task: 'translate',
      input: description,
      targetLanguage: target,
    });
    setBusyTask(null);
    if (!res.ok) {
      setAiNotice({ tone: 'warn', text: res.error });
      return;
    }
    onUpdateDescription(res.output);
    setAiNotice({
      tone: 'info',
      text: `Translated to ${target === 'kn' ? 'Kannada' : 'English'} via ${res.modelUsed}.`,
    });
  };

  const handleRecommendDept = async () => {
    const combined = `${title} ${description}`.trim();
    if (!combined) {
      showToast('Enter a complaint title or description first.', 'info');
      return;
    }
    setBusyTask('dept');
    setAiNotice(null);
    const res = await runAiAssist({
      task: 'recommend_department',
      input: combined,
    });
    setBusyTask(null);

    if (res.ok) {
      const lower = res.output.toLowerCase();
      const match = recommendDepartmentRuleBased(lower);
      if (match) onSuggestCategory(match.category);
      setAiNotice({ tone: 'info', text: `AI Recommendation (${res.modelUsed}): ${res.output.split('\n')[0]}` });
      return;
    }

    // Rule-based deterministic fallback (explicitly labeled as non-AI)
    const fallback = recommendDepartmentRuleBased(combined);
    if (fallback) {
      onSuggestCategory(fallback.category);
      setAiNotice({
        tone: 'info',
        text: `Keyword routing (non-AI fallback): matched "${fallback.matchedKeyword}" -> ${fallback.department}.`,
      });
    } else {
      setAiNotice({ tone: 'warn', text: res.error });
    }
  };

  return (
    <div className="rounded-lg bg-[#f7f5fc] dark:bg-[#221e38] border border-[#e6e1f1] dark:border-[#342e52] p-2.5 space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <select
          aria-label="Voice input language"
          value={voiceLang}
          onChange={(e) => setVoiceLang(e.target.value as 'en-IN' | 'kn-IN')}
          className="h-[30px] px-2 rounded-md bg-white dark:bg-[#1a162b] border border-[#dcd4ec] dark:border-[#3c3560] text-[11px] text-[#1b1734] dark:text-[#f2effa]"
        >
          <option value="en-IN">Voice: EN</option>
          <option value="kn-IN">Voice: KN</option>
        </select>

        <button
          type="button"
          onClick={toggleVoice}
          className={`inline-flex items-center gap-1 h-[30px] px-2.5 rounded-md text-[11.5px] font-medium border cursor-pointer ${
            listening
              ? 'bg-[#be123c] text-white border-[#be123c]'
              : 'bg-white dark:bg-[#1a162b] text-[#3c3657] dark:text-[#e4def4] border-[#dcd4ec] dark:border-[#3c3560] hover:bg-[#efeaf7]'
          }`}
        >
          {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-[#5b32b8] dark:text-[#c4b5fd]" />}
          <span>{listening ? 'Stop' : 'Speak'}</span>
        </button>

        <button
          type="button"
          disabled={Boolean(busyTask)}
          onClick={() => void handleRewrite()}
          className="inline-flex items-center gap-1 h-[30px] px-2.5 rounded-md bg-white dark:bg-[#1a162b] border border-[#dcd4ec] dark:border-[#3c3560] hover:bg-[#efeaf7] text-[11.5px] font-medium text-[#463087] dark:text-[#d6c9ff] cursor-pointer disabled:opacity-60"
        >
          {busyTask === 'write' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3" />}
          <span>Polish Draft</span>
        </button>

        <button
          type="button"
          disabled={Boolean(busyTask)}
          onClick={() => void handleTranslate('en')}
          className="inline-flex items-center gap-1 h-[30px] px-2 rounded-md bg-white dark:bg-[#1a162b] border border-[#dcd4ec] dark:border-[#3c3560] hover:bg-[#efeaf7] text-[11px] font-medium text-[#3c3657] dark:text-[#e4def4] cursor-pointer disabled:opacity-60"
        >
          <Languages className="w-3 h-3 text-[#5b32b8] dark:text-[#c4b5fd]" />
          <span>KN→EN</span>
        </button>

        <button
          type="button"
          disabled={Boolean(busyTask)}
          onClick={() => void handleTranslate('kn')}
          className="inline-flex items-center gap-1 h-[30px] px-2 rounded-md bg-white dark:bg-[#1a162b] border border-[#dcd4ec] dark:border-[#3c3560] hover:bg-[#efeaf7] text-[11px] font-medium text-[#3c3657] dark:text-[#e4def4] cursor-pointer disabled:opacity-60"
        >
          <Languages className="w-3 h-3 text-[#5b32b8] dark:text-[#c4b5fd]" />
          <span>EN→KN</span>
        </button>

        <button
          type="button"
          disabled={Boolean(busyTask)}
          onClick={() => void handleRecommendDept()}
          className="inline-flex items-center gap-1 h-[30px] px-2.5 rounded-md bg-white dark:bg-[#1a162b] border border-[#dcd4ec] dark:border-[#3c3560] hover:bg-[#efeaf7] text-[11.5px] font-medium text-[#3c3657] dark:text-[#e4def4] cursor-pointer disabled:opacity-60"
        >
          {busyTask === 'dept' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3 text-[#5b32b8] dark:text-[#c4b5fd]" />}
          <span>Suggest Dept</span>
        </button>
      </div>

      {aiNotice && (
        <div
          className={`flex items-start gap-1.5 text-[11px] px-2 py-1.5 rounded-md ${
            aiNotice.tone === 'warn'
              ? 'bg-[#fff8eb] dark:bg-amber-950/50 text-[#92400e] dark:text-amber-200 border border-[#f3dcb3] dark:border-amber-800/60'
              : 'bg-[#efeaf9] dark:bg-[#2d2450] text-[#463087] dark:text-[#d6c9ff]'
          }`}
        >
          {aiNotice.tone === 'warn' && <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
          <span>{aiNotice.text}</span>
        </div>
      )}
    </div>
  );
}

export function ComplaintAiSummaryBar({
  complaint,
  isStaff,
}: {
  complaint: Complaint;
  isStaff: boolean;
}) {
  const [busyTask, setBusyTask] = useState<string | null>(null);
  const [result, setResult] = useState<{ label: string; text: string; isError?: boolean } | null>(null);

  const runTask = async (
    task: 'summarize' | 'resolution_suggestions' | 'translate',
    label: string,
    targetLanguage?: 'en' | 'kn'
  ) => {
    setBusyTask(task);
    setResult(null);
    const input =
      task === 'translate'
        ? `${complaint.title}\n\n${complaint.description}`
        : `Ref: ${complaint.referenceCode}\nTitle: ${complaint.title}\nCategory: ${complaint.category}\nDepartment: ${complaint.department}\nPriority: ${complaint.priority}\nStatus: ${complaint.status}\nLocation: ${complaint.location}\nDescription: ${complaint.description}`;
    const res = await runAiAssist({ task, input, targetLanguage });
    setBusyTask(null);
    if (!res.ok) {
      setResult({ label: 'AI Unavailable', text: res.error, isError: true });
      return;
    }
    setResult({ label: `${label} (${res.modelUsed})`, text: res.output });
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={Boolean(busyTask)}
          onClick={() => void runTask('summarize', 'AI Summary')}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#f4f1fa] dark:bg-[#2a2347] hover:bg-[#eae4f6] border border-[#e3daf1] dark:border-[#3c3463] text-[11.5px] font-medium text-[#463087] dark:text-[#d6c9ff] cursor-pointer disabled:opacity-60"
        >
          {busyTask === 'summarize' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
          <span>Summarize</span>
        </button>
        <button
          type="button"
          disabled={Boolean(busyTask)}
          onClick={() => void runTask('translate', 'Kannada Translation', 'kn')}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#f4f1fa] dark:bg-[#2a2347] hover:bg-[#eae4f6] border border-[#e3daf1] dark:border-[#3c3463] text-[11.5px] font-medium text-[#463087] dark:text-[#d6c9ff] cursor-pointer disabled:opacity-60"
        >
          <Languages className="w-3 h-3" />
          <span>Translate (KN)</span>
        </button>
        {isStaff && (
          <button
            type="button"
            disabled={Boolean(busyTask)}
            onClick={() => void runTask('resolution_suggestions', 'Resolution Steps')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#eef8f1] dark:bg-emerald-950/50 hover:bg-[#def2e4] border border-[#ccebd6] dark:border-emerald-800/60 text-[11.5px] font-medium text-[#166534] dark:text-emerald-300 cursor-pointer disabled:opacity-60"
          >
            <Wand2 className="w-3 h-3" />
            <span>Officer Suggestions</span>
          </button>
        )}
      </div>

      {result && (
        <div
          className={`rounded-lg border p-2.5 text-[12px] leading-relaxed whitespace-pre-wrap ${
            result.isError
              ? 'bg-[#fff8eb] dark:bg-amber-950/45 border-[#f3dcb3] dark:border-amber-800/60 text-[#92400e] dark:text-amber-200'
              : 'bg-[#f7f5fc] dark:bg-[#221e38] border-[#dcd3f2] dark:border-[#3e3566] text-[#1b1734] dark:text-[#e6e0f5]'
          }`}
        >
          <p className="text-[10.5px] font-semibold uppercase tracking-wide opacity-75 mb-1">
            {result.label}
          </p>
          {result.text}
        </div>
      )}
    </div>
  );
}

export function ComplaintSharingPanel({
  complaint,
  currentUid,
  isOwner,
}: {
  complaint: Complaint;
  currentUid: string;
  isOwner: boolean;
}) {
  const { showToast } = useCivix();
  const [familyEmail, setFamilyEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const shareUrl = `${window.location.origin}/?track=${encodeURIComponent(complaint.referenceCode)}`;
  const isSubscribed = (complaint.subscribedUids || []).includes(currentUid);
  const sharedEmails = complaint.sharedWithEmails || [];

  const handleCopyShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: `CIVIX ${complaint.referenceCode}`,
          text: `Track civic complaint ${complaint.referenceCode}: ${complaint.title}`,
          url: shareUrl,
        });
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      showToast('Tracking link copied to clipboard.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback copy if share cancelled
      try {
        await navigator.clipboard.writeText(shareUrl);
        showToast('Tracking link copied.');
      } catch {
        // ignore
      }
    }
  };

  const handleToggleSubscription = async () => {
    setBusy(true);
    try {
      const subscribed = await toggleComplaintSubscription(
        complaint.id,
        complaint.subscribedUids || [],
        currentUid
      );
      showToast(subscribed ? 'Subscribed to live complaint updates.' : 'Unsubscribed from updates.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update subscription.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddFamily = async () => {
    const email = familyEmail.trim().toLowerCase();
    if (!email.includes('@') || !email.includes('.')) {
      showToast('Enter a valid verified email address for the family member.', 'error');
      return;
    }
    setBusy(true);
    try {
      const code = complaint.shareCode || `FAM-${complaint.referenceCode.replace(/[^0-9]/g, '').slice(-6)}`;
      await updateComplaintFamilyShares(complaint.id, [...sharedEmails, email], code);
      setFamilyEmail('');
      showToast(`Authorized ${email} to track this complaint.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not authorize email.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveFamily = async (email: string) => {
    setBusy(true);
    try {
      await updateComplaintFamilyShares(
        complaint.id,
        sharedEmails.filter((e) => e !== email),
        complaint.shareCode || ''
      );
      showToast(`Removed ${email} from family tracking.`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove email.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="rounded-lg bg-[#faf9fd] dark:bg-[#221e38] border border-[#e6e1f1] dark:border-[#342e52] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[12px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
            Share, Track &amp; Subscribe
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleToggleSubscription()}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11.5px] font-medium border cursor-pointer ${
                isSubscribed
                  ? 'bg-[#5b32b8] text-white border-[#5b32b8]'
                  : 'bg-white dark:bg-[#1a162b] text-[#3c3657] dark:text-[#e4def4] border-[#dcd4ec] dark:border-[#3c3560]'
              }`}
            >
              {isSubscribed ? <Bell className="w-3 h-3" /> : <BellOff className="w-3 h-3" />}
              <span>{isSubscribed ? 'Subscribed' : 'Subscribe'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyShare()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-[#1a162b] border border-[#dcd4ec] dark:border-[#3c3560] text-[11.5px] font-medium text-[#3c3657] dark:text-[#e4def4] hover:bg-[#efeaf7] cursor-pointer"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Share2 className="w-3 h-3 text-[#5b32b8] dark:text-[#c4b5fd]" />}
              <span>{copied ? 'Copied' : 'Share'}</span>
            </button>
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-[#1a162b] border border-[#dcd4ec] dark:border-[#3c3560] text-[11.5px] font-medium text-[#3c3657] dark:text-[#e4def4] hover:bg-[#efeaf7] cursor-pointer"
            >
              <QrCode className="w-3 h-3 text-[#5b32b8] dark:text-[#c4b5fd]" />
              <span>QR Code</span>
            </button>
          </div>
        </div>

        {isOwner && (
          <div className="pt-2 border-t border-[#e9e3f4] dark:border-[#342e52] space-y-2">
            <p className="text-[11.5px] font-medium text-[#544c6e] dark:text-[#b4acd0] flex items-center gap-1">
              <UserPlus className="w-3.5 h-3.5 text-[#5b32b8] dark:text-[#c4b5fd]" />
              <span>Authorized Family Complaint Tracking (verified email)</span>
            </p>
            <div className="flex gap-2">
              <input
                type="email"
                value={familyEmail}
                onChange={(e) => setFamilyEmail(e.target.value)}
                placeholder="family.member@example.com"
                className="flex-1 h-[34px] px-2.5 rounded-md bg-white dark:bg-[#1a162b] border border-[#ded8eb] dark:border-[#39335c] text-[12px] text-[#1b1734] dark:text-[#f2effa] focus:outline-none"
              />
              <button
                type="button"
                disabled={busy || !familyEmail.trim()}
                onClick={() => void handleAddFamily()}
                className="px-3 h-[34px] rounded-md bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[11.5px] font-medium disabled:opacity-50 cursor-pointer"
              >
                Authorize
              </button>
            </div>
            {sharedEmails.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {sharedEmails.map((em) => (
                  <span
                    key={em}
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white dark:bg-[#1a162b] border border-[#dcd4ec] dark:border-[#3c3560] text-[11px] text-[#2d2549] dark:text-[#e4def4]"
                  >
                    {em}
                    <button
                      type="button"
                      onClick={() => void handleRemoveFamily(em)}
                      className="text-[#756e8f] hover:text-rose-600 cursor-pointer"
                      aria-label={`Remove ${em}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      <QrCodeModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        title={`Track ${complaint.referenceCode}`}
        subtitle={complaint.title}
        value={shareUrl}
      />
    </>
  );
}
