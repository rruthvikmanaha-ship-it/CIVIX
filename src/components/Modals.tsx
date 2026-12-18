import {
  AlertCircle,
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  FileText,
  Images,
  Loader2,
  MapPin,
  MessageSquare,
  Pin,
  Printer,
  ScanEye,
  Star,
  Trash2,
  Upload,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import { useCivix } from '../context/CivixContext';
import { useI18n } from '../context/I18nContext';
import { analyzeCivicImage } from '../lib/aiAnalysis';
import {
  checkImageQuality,
  DuplicateMatch,
  findDuplicateComplaints,
  ImageQualityReport,
} from '../lib/civicTools';
import {
  subscribeComplaintEvidence,
  subscribeComplaintUpdates,
} from '../lib/civixStore';
import {
  subscribeSavedLocations,
  subscribeWards,
} from '../lib/expansionStore';
import { printComplaintReportWithQr } from '../lib/printReport';
import { formatDateTimeLabel, formatFileSize } from '../lib/validation';
import {
  AI_CATEGORY_TO_COMPLAINT_CATEGORY,
  AiImageAnalysis,
  CivicAiCategory,
  Complaint,
  COMPLAINT_CATEGORIES,
  COMPLAINT_PRIORITIES,
  ComplaintCategory,
  ComplaintEvidence,
  ComplaintPriority,
  ComplaintUpdate,
  DEPARTMENT_BY_CATEGORY,
  MUNICIPAL_DEPARTMENTS,
  MunicipalWard,
  SavedLocation,
  SUPPORT_CATEGORIES,
  SupportCategory,
  WORKFLOW_STAGES,
} from '../types/civix';
import { AiAnalysisCard } from './AiAnalysisCard';
import { BeforeAfterVerification } from './BeforeAfterVerification';
import { CameraCaptureModal } from './CameraCaptureModal';
import {
  ComplaintLocationPicker,
  ComplaintMiniMap,
  PickedLocation,
} from './ComplaintMap';
import {
  ComplaintAiSummaryBar,
  ComplaintSharingPanel,
  VoiceAndAiAssistantBar,
} from './ComplaintSmartTools';
import {
  ComplaintThread,
  LightboxItem,
  PhotoLightboxModal,
} from './ComplaintThread';
import { EscalationPipeline } from './EscalationPipeline';
import { SlaCountdown } from './SlaCountdown';

export function NewComplaintModal() {
  const {
    profile,
    complaints,
    isNewComplaintOpen,
    newComplaintPrefill,
    closeNewComplaint,
    openComplaintDetail,
    submitComplaint,
    showToast,
  } = useCivix();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ComplaintCategory>('Roads & Infrastructure');
  const [priority, setPriority] = useState<ComplaintPriority>('Medium');
  const [isEmergency, setIsEmergency] = useState(false);
  const [ward, setWard] = useState('');
  const [location, setLocation] = useState('');
  const [pickedLocation, setPickedLocation] = useState<PickedLocation>({
    latitude: null,
    longitude: null,
  });
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [savedLocations, setSavedLocations] = useState<SavedLocation[]>([]);
  const [wards, setWards] = useState<MunicipalWard[]>([]);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [imageQuality, setImageQuality] = useState<ImageQualityReport | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<AiImageAnalysis | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisMissingVars, setAnalysisMissingVars] = useState<string[]>([]);

  useEffect(() => {
    if (!isNewComplaintOpen) return;
    if (newComplaintPrefill) {
      if (newComplaintPrefill.title) setTitle(newComplaintPrefill.title);
      if (newComplaintPrefill.category) setCategory(newComplaintPrefill.category);
      if (newComplaintPrefill.priority) setPriority(newComplaintPrefill.priority);
      if (newComplaintPrefill.location) setLocation(newComplaintPrefill.location);
      if (newComplaintPrefill.ward) setWard(newComplaintPrefill.ward);
      if (newComplaintPrefill.isEmergency) {
        setIsEmergency(true);
        setPriority('Urgent');
      }
      if (
        typeof newComplaintPrefill.latitude === 'number' &&
        typeof newComplaintPrefill.longitude === 'number'
      ) {
        setPickedLocation({
          latitude: newComplaintPrefill.latitude,
          longitude: newComplaintPrefill.longitude,
        });
      }
    }
  }, [isNewComplaintOpen, newComplaintPrefill]);

  useEffect(() => {
    if (!isNewComplaintOpen || !profile?.uid) return;
    const u1 = subscribeSavedLocations(profile.uid, setSavedLocations);
    const u2 = subscribeWards(setWards);
    return () => {
      u1();
      u2();
    };
  }, [isNewComplaintOpen, profile?.uid]);

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreviewUrl(null);
      setImageQuality(null);
      return;
    }
    const url = URL.createObjectURL(photoFile);
    setPhotoPreviewUrl(url);
    let active = true;
    checkImageQuality(photoFile)
      .then((rep) => {
        if (active) setImageQuality(rep);
      })
      .catch(() => {
        if (active) setImageQuality(null);
      });
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [photoFile]);

  const duplicateMatches: DuplicateMatch[] = isNewComplaintOpen
    ? findDuplicateComplaints(
        {
          title,
          description,
          location,
          category,
          latitude: pickedLocation.latitude,
          longitude: pickedLocation.longitude,
        },
        complaints
      )
    : [];

  if (!isNewComplaintOpen) return null;

  const resetForm = () => {
    setTitle('');
    setLocation('');
    setWard('');
    setIsEmergency(false);
    setPickedLocation({ latitude: null, longitude: null });
    setDescription('');
    setCategory('Roads & Infrastructure');
    setPriority('Medium');
    setPhotoFile(null);
    setImageQuality(null);
    setAnalysisResult(null);
    setAnalysisError(null);
    setAnalysisMissingVars([]);
  };

  const handleSelectPhoto = (file: File | null) => {
    setPhotoFile(file);
    setAnalysisResult(null);
    setAnalysisError(null);
    setAnalysisMissingVars([]);
  };

  const handleAnalyzePhoto = async () => {
    if (!photoFile) return;
    setAnalyzing(true);
    setAnalysisError(null);
    setAnalysisMissingVars([]);

    try {
      const response = await analyzeCivicImage(photoFile, description || title);
      if (!response.ok) {
        setAnalysisError(response.error);
        setAnalysisMissingVars(response.missingVars || []);
        return;
      }

      const ai = response.analysis;
      setAnalysisResult(ai);

      // Apply structured suggestions without blocking user overrides
      if (!ai.isUnclear) {
        const mappedCat = AI_CATEGORY_TO_COMPLAINT_CATEGORY[ai.category] || 'Other';
        setCategory(mappedCat);
        if (!title.trim() && ai.issueIdentified) {
          setTitle(ai.issueIdentified.slice(0, 120));
        }
        if (!description.trim() && ai.description) {
          setDescription(ai.description.slice(0, 1500));
        }
        if (ai.severity === 'High') setPriority('High');
        else if (ai.severity === 'Medium') setPriority('Medium');
        else if (ai.severity === 'Low') setPriority('Low');
      }
      showToast('Image analysis complete. Review or edit details before submitting.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCorrectAiCategory = (nextCat: CivicAiCategory) => {
    if (!analysisResult) return;
    setAnalysisResult({
      ...analysisResult,
      correctedCategory: nextCat,
    });
    const mapped = AI_CATEGORY_TO_COMPLAINT_CATEGORY[nextCat] || 'Other';
    setCategory(mapped);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3 || location.trim().length < 2 || !description.trim()) {
      return;
    }
    setSubmitting(true);
    try {
      await submitComplaint({
        title,
        category,
        priority: isEmergency ? 'Urgent' : priority,
        isEmergency,
        ward,
        location,
        latitude: pickedLocation.latitude,
        longitude: pickedLocation.longitude,
        placeId: pickedLocation.placeId,
        description,
        department: DEPARTMENT_BY_CATEGORY[category],
        aiAnalysis: analysisResult,
        originalPhotoFile: photoFile,
      });
      resetForm();
      closeNewComplaint();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not register complaint.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1b1734]/40 backdrop-blur-[2px]">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-complaint-heading"
          className="civix-card rounded-xl w-full max-w-[560px] max-h-[92vh] overflow-y-auto p-5"
        >
          <div className="flex items-start justify-between gap-4 pb-3.5 mb-4 border-b border-[#efebf7] dark:border-[#2f294d]">
            <div>
              <h2
                id="new-complaint-heading"
                className="font-display text-[17px] font-semibold text-[#1b1734] dark:text-[#f2effa]"
              >
                Register New Complaint
              </h2>
              <p className="text-[12.5px] text-[#645d7d] dark:text-[#a8a0c2] mt-0.5">
                Attach or capture a photo for Cloudflare Workers AI analysis, or submit manually.
              </p>
            </div>
            <button
              onClick={closeNewComplaint}
              aria-label="Close modal"
              className="p-1.5 rounded-lg text-[#5e5878] dark:text-[#b4acd0] hover:bg-[#f2eef9] dark:hover:bg-[#2a2444] cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {/* Photo Capture & Cloudflare Workers AI Analysis Block */}
            <div className="rounded-lg border border-dashed border-[#c9bfe2] dark:border-[#413966] bg-[#faf9fd] dark:bg-[#211d36] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12.5px] font-semibold text-[#1b1734] dark:text-[#f2effa] flex items-center gap-1.5">
                  <ScanEye className="w-4 h-4 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
                  <span>Photo Inspection (Cloudflare Workers AI)</span>
                </p>
                <button
                  type="button"
                  onClick={() => setCameraOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-white border border-[#d6cde8] hover:bg-[#f2eef9] text-[#463087] text-[12px] font-medium cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Open Camera</span>
                </button>
              </div>

              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                onChange={(e) => handleSelectPhoto(e.target.files?.[0] || null)}
                className="block w-full text-[12px] text-[#4e4668] file:mr-2.5 file:py-1 file:px-3 file:rounded-md file:border file:border-[#ded8eb] file:text-[11.5px] file:font-medium file:bg-white file:text-[#3c3657] hover:file:bg-[#f2eef9]"
              />

              {photoFile && photoPreviewUrl && (
                <div className="flex flex-col sm:flex-row gap-3 pt-1">
                  <img
                    src={photoPreviewUrl}
                    alt="Selected complaint photograph"
                    className="w-full sm:w-32 h-24 rounded-md object-cover border border-[#dfd8ee] shrink-0"
                  />
                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                    <div className="text-[11.5px] text-[#5e5878]">
                      <p className="font-medium text-[#1b1734] truncate">{photoFile.name}</p>
                      <p className="tabular-nums">{formatFileSize(photoFile.size)}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={analyzing}
                        onClick={() => void handleAnalyzePhoto()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[12px] font-semibold disabled:opacity-60 cursor-pointer"
                      >
                        {analyzing ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={2} />
                            <span>ANALYSING...</span>
                          </>
                        ) : (
                          <>
                            <ScanEye className="w-3.5 h-3.5" strokeWidth={1.75} />
                            <span>ANALYSE IMAGE</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={analyzing}
                        onClick={() => handleSelectPhoto(null)}
                        className="px-2.5 py-1.5 rounded-md text-[12px] text-[#645d7d] hover:bg-[#efeaf7] cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {analysisError && (
                <div className="rounded-md bg-[#fef2f2] border border-[#fecaca] p-2.5 text-[12px] text-[#991b1b] space-y-1">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} />
                    <span>{analysisError}</span>
                  </div>
                  {analysisMissingVars.length > 0 && (
                    <p className="text-[11px] pl-6 text-[#7f1d1d] font-medium">
                      Missing configuration: {analysisMissingVars.join(', ')}. Manual complaint submission remains available below.
                    </p>
                  )}
                </div>
              )}

              {imageQuality && (
                <div
                  className={`rounded-md border px-2.5 py-2 text-[11px] space-y-0.5 ${
                    imageQuality.rating === 'Good'
                      ? 'bg-[#eef8f1] dark:bg-emerald-950/45 border-[#ccebd6] dark:border-emerald-800/60 text-[#166534] dark:text-emerald-200'
                      : imageQuality.rating === 'Fair'
                        ? 'bg-[#fff8eb] dark:bg-amber-950/45 border-[#f3dcb3] dark:border-amber-800/60 text-[#92400e] dark:text-amber-200'
                        : 'bg-[#fff1f2] dark:bg-rose-950/45 border-[#fecdd3] dark:border-rose-800/60 text-[#9f1239] dark:text-rose-200'
                  }`}
                >
                  <p className="font-semibold tabular-nums">
                    Image Quality Check: {imageQuality.rating} ({imageQuality.width}×{imageQuality.height} · Brightness {imageQuality.brightness}/255 · Sharpness {imageQuality.sharpnessVariance})
                  </p>
                  {imageQuality.issues.map((iss) => (
                    <p key={iss}>{iss}</p>
                  ))}
                </div>
              )}

              {analysisResult && (
                <AiAnalysisCard
                  analysis={analysisResult}
                  onCorrectCategory={handleCorrectAiCategory}
                  compact
                />
              )}
            </div>

            {/* Emergency Civic Reporting Toggle */}
            <label className="flex items-center justify-between gap-3 rounded-lg bg-[#fff1f2] dark:bg-rose-950/40 border border-[#fecdd3] dark:border-rose-800/70 px-3 py-2 cursor-pointer">
              <div className="min-w-0">
                <p className="text-[12px] font-semibold text-[#9f1239] dark:text-rose-200 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" strokeWidth={2} />
                  Emergency Civic Hazard Report
                </p>
                <p className="text-[11px] text-[#9f1239]/80 dark:text-rose-300/80">
                  Flags as Urgent priority for immediate triage (e.g., live wire, open manhole, burst main).
                </p>
              </div>
              <input
                type="checkbox"
                checked={isEmergency}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIsEmergency(checked);
                  if (checked) setPriority('Urgent');
                }}
                className="w-4 h-4 accent-[#be123c] shrink-0"
              />
            </label>

            <label className="block">
              <span className="text-[12.5px] font-medium text-[#3c3657] dark:text-[#d6cfe9]">Issue Title</span>
              <input
                type="text"
                required
                minLength={3}
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Concise summary of the civic issue"
                className="mt-1 w-full h-[38px] px-3 rounded-lg bg-[#faf9fd] dark:bg-[#231f3b] border border-[#ded8eb] dark:border-[#39335c] text-[13.5px] text-[#1b1734] dark:text-[#f2effa] focus:outline-none focus:border-[#7c56d4]"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="block">
                <span className="text-[12.5px] font-medium text-[#3c3657] dark:text-[#d6cfe9]">Category</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ComplaintCategory)}
                  className="mt-1 w-full h-[38px] px-3 rounded-lg bg-[#faf9fd] dark:bg-[#231f3b] border border-[#ded8eb] dark:border-[#39335c] text-[13.5px] text-[#1b1734] dark:text-[#f2effa] focus:outline-none focus:border-[#7c56d4]"
                >
                  {COMPLAINT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-[12.5px] font-medium text-[#3c3657] dark:text-[#d6cfe9]">Priority</span>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as ComplaintPriority)}
                  className="mt-1 w-full h-[38px] px-3 rounded-lg bg-[#faf9fd] dark:bg-[#231f3b] border border-[#ded8eb] dark:border-[#39335c] text-[13.5px] text-[#1b1734] dark:text-[#f2effa] focus:outline-none focus:border-[#7c56d4]"
                >
                  {COMPLAINT_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[12.5px] font-medium text-[#3c3657] dark:text-[#d6cfe9]">Location / Landmark</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={160}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Street name, gate number, or nearby landmark"
                  className="mt-1 w-full h-[38px] px-3 rounded-lg bg-[#faf9fd] dark:bg-[#231f3b] border border-[#ded8eb] dark:border-[#39335c] text-[13.5px] text-[#1b1734] dark:text-[#f2effa] focus:outline-none focus:border-[#7c56d4]"
                />
              </label>

              <label className="block">
                <span className="text-[12.5px] font-medium text-[#3c3657] dark:text-[#d6cfe9]">Ward (optional)</span>
                {wards.length > 0 ? (
                  <select
                    value={ward}
                    onChange={(e) => setWard(e.target.value)}
                    className="mt-1 w-full h-[38px] px-3 rounded-lg bg-[#faf9fd] dark:bg-[#231f3b] border border-[#ded8eb] dark:border-[#39335c] text-[13.5px] text-[#1b1734] dark:text-[#f2effa] focus:outline-none focus:border-[#7c56d4]"
                  >
                    <option value="">Select Ward</option>
                    {wards.filter((w) => w.active).map((w) => (
                      <option key={w.id} value={`Ward ${w.wardNumber} - ${w.name}`}>
                        Ward {w.wardNumber} - {w.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    maxLength={80}
                    value={ward}
                    onChange={(e) => setWard(e.target.value)}
                    placeholder="e.g., Ward 14"
                    className="mt-1 w-full h-[38px] px-3 rounded-lg bg-[#faf9fd] dark:bg-[#231f3b] border border-[#ded8eb] dark:border-[#39335c] text-[13.5px] text-[#1b1734] dark:text-[#f2effa] focus:outline-none focus:border-[#7c56d4]"
                  />
                )}
              </label>
            </div>

            {savedLocations.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-[#645d7d] dark:text-[#a8a0c2]">
                  Saved locations:
                </span>
                {savedLocations.map((loc) => (
                  <button
                    key={loc.id}
                    type="button"
                    onClick={() => {
                      setLocation(loc.address);
                      if (loc.ward) setWard(loc.ward);
                      if (typeof loc.latitude === 'number' && typeof loc.longitude === 'number') {
                        setPickedLocation({ latitude: loc.latitude, longitude: loc.longitude });
                      }
                    }}
                    className="px-2 py-0.5 rounded-md bg-[#f4f1fa] dark:bg-[#2a2347] hover:bg-[#eae4f6] border border-[#dfd5f7] dark:border-[#3e3566] text-[11px] font-medium text-[#463087] dark:text-[#d6c9ff] cursor-pointer"
                  >
                    {loc.label}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <span className="text-[12.5px] font-medium text-[#3c3657] dark:text-[#d6cfe9] block">
                Map Pin &amp; GPS Location (optional)
              </span>
              <ComplaintLocationPicker
                value={pickedLocation}
                onChange={(next) => {
                  setPickedLocation(next);
                  if (next.address) {
                    setLocation(next.address.slice(0, 160));
                  }
                }}
              />
            </div>

            <div className="space-y-1.5">
              <span className="text-[12.5px] font-medium text-[#3c3657] dark:text-[#d6cfe9] block">
                Description (Voice &amp; AI Assistant)
              </span>
              <VoiceAndAiAssistantBar
                title={title}
                description={description}
                onUpdateDescription={setDescription}
                onSuggestCategory={setCategory}
              />
              <textarea
                required
                rows={4}
                maxLength={1500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the issue clearly for officer review, or use Speak / Polish Draft above."
                className="w-full p-3 rounded-lg bg-[#faf9fd] dark:bg-[#231f3b] border border-[#ded8eb] dark:border-[#39335c] text-[13.5px] text-[#1b1734] dark:text-[#f2effa] focus:outline-none focus:border-[#7c56d4] resize-none"
              />
            </div>

            {duplicateMatches.length > 0 && (
              <div className="rounded-lg bg-[#fff8eb] dark:bg-amber-950/45 border border-[#f3dcb3] dark:border-amber-800/70 p-3 space-y-1.5">
                <p className="text-[12px] font-semibold text-[#92400e] dark:text-amber-200 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  Possible duplicate complaint(s) found
                </p>
                {duplicateMatches.map((m) => (
                  <div
                    key={m.complaint.id}
                    className="flex items-center justify-between gap-2 text-[11.5px] text-[#78350f] dark:text-amber-100"
                  >
                    <span className="truncate">
                      <strong>{m.complaint.referenceCode}</strong> — {m.complaint.title} ({m.reasons.join(', ')})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        closeNewComplaint();
                        openComplaintDetail(m.complaint.id);
                      }}
                      className="text-[#5b32b8] dark:text-[#c4b5fd] font-semibold hover:underline shrink-0 cursor-pointer"
                    >
                      View
                    </button>
                  </div>
                ))}
                <p className="text-[10.5px] text-[#92400e]/80 dark:text-amber-200/80">
                  You can still submit if this is a separate civic issue.
                </p>
              </div>
            )}

            <div className="rounded-lg bg-[#f7f5fc] dark:bg-[#221e38] border border-[#e9e3f4] dark:border-[#342e52] px-3.5 py-2.5 text-[12.5px] text-[#5e5878] dark:text-[#b4acd0]">
              Assigned department:{' '}
              <span className="font-semibold text-[#1b1734] dark:text-[#f2effa]">
                {DEPARTMENT_BY_CATEGORY[category]}
              </span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#efebf7] dark:border-[#2f294d]">
              <button
                type="button"
                onClick={closeNewComplaint}
                className="px-4 py-2 rounded-lg text-[13px] font-medium text-[#4e4668] dark:text-[#c4bdd9] hover:bg-[#f2eef9] dark:hover:bg-[#2a2444] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[13px] font-medium disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Registering...' : 'Submit Complaint'}
              </button>
            </div>
          </form>
        </div>
      </div>

      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => {
          handleSelectPhoto(file);
          showToast('Photo captured. Click ANALYSE IMAGE to inspect it.', 'info');
        }}
      />
    </>
  );
}

export function ComplaintDetailDrawer() {
  const {
    profile,
    complaints,
    staffDirectory,
    selectedComplaintId,
    selectedComplaintTab,
    setSelectedComplaintTab,
    closeComplaintDetail,
    assignStaff,
    changeWorkflowStatus,
    uploadEvidence,
    pinComplaintToHome,
    deleteComplaint,
    escalateComplaint,
    postCitizenFeedback,
    openSupportModal,
    showToast,
  } = useCivix();

  const { t } = useI18n();
  const complaint = complaints.find((c) => c.id === selectedComplaintId) || null;
  const [updates, setUpdates] = useState<ComplaintUpdate[]>([]);
  const [threadError, setThreadError] = useState<string | null>(null);
  const [evidenceList, setEvidenceList] = useState<ComplaintEvidence[]>([]);
  const [lightboxItem, setLightboxItem] = useState<LightboxItem | null>(null);
  const [actionRemarks, setActionRemarks] = useState('');
  const [progressDraft, setProgressDraft] = useState(50);

  const [deptDraft, setDeptDraft] = useState('');
  const [officerDraft, setOfficerDraft] = useState('');
  const [workerDraft, setWorkerDraft] = useState('');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [evidenceCaption, setEvidenceCaption] = useState('');
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);

  const [ratingDraft, setRatingDraft] = useState<number>(5);
  const [feedbackDraft, setFeedbackDraft] = useState('');
  const [escalateReason, setEscalateReason] = useState('');
  const [showEscalateBox, setShowEscalateBox] = useState(false);

  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!complaint) return;
    setDeptDraft(complaint.department);
    setOfficerDraft(complaint.assignedOfficerId);
    setWorkerDraft(complaint.assignedFieldWorkerId);
    setProgressDraft(Math.max(25, complaint.stageProgress || 50));
    setActionRemarks('');
    setThreadError(null);
    setLightboxItem(null);
    setUploadError(null);
    setSelectedFile(null);
    setEvidenceCaption('');
    setRatingDraft(complaint.citizenRating ?? 5);
    setFeedbackDraft(complaint.citizenFeedback || '');
    setEscalateReason('');
    setShowEscalateBox(false);

    const unsubUpd = subscribeComplaintUpdates(
      complaint.id,
      (items) => {
        setUpdates(items);
        setThreadError(null);
      },
      (err) => setThreadError(err)
    );
    const unsubEv = subscribeComplaintEvidence(
      complaint.id,
      setEvidenceList,
      (err) => setUploadError(err)
    );
    return () => {
      unsubUpd();
      unsubEv();
    };
  }, [complaint?.id]);

  if (!complaint || !profile) return null;

  const isAdmin = profile.role === 'super_admin';
  const isAssignedOfficer = complaint.assignedOfficerId === profile.uid;
  const isAssignedWorker = complaint.assignedFieldWorkerId === profile.uid;
  const isOwner = complaint.ownerId === profile.uid;
  const isClosed = complaint.status === 'Resolved' || complaint.status === 'Rejected';

  const canManageOfficerFlow = (isAdmin || isAssignedOfficer) && !isClosed;
  const canWorkerUpdate =
    isAssignedWorker &&
    !isClosed &&
    (complaint.status === 'Under Review' ||
      complaint.status === 'In Progress' ||
      complaint.status === 'Escalated');
  const canCitizenEscalate =
    isOwner &&
    ['Registered', 'Under Review', 'In Progress', 'Info Requested'].includes(complaint.status);
  const canUploadEvidence =
    !isClosed &&
    (isAdmin ||
      isAssignedOfficer ||
      isAssignedWorker ||
      (isOwner && complaint.status === 'Info Requested'));

  const officers = staffDirectory.filter(
    (s) => s.active && (s.role === 'officer' || s.role === 'super_admin')
  );
  const fieldWorkers = staffDirectory.filter(
    (s) => s.active && s.role === 'field_worker'
  );

  const stageTimes = [
    complaint.registeredAtMs,
    complaint.reviewAcceptedAtMs,
    complaint.inProgressAtMs || complaint.evidenceUploadedAtMs,
    complaint.resolvedAtMs,
  ];

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setSelectedFile(file);
    setUploadError(null);
  };

  const handleUploadEvidence = async () => {
    if (!selectedFile) return;
    setBusy(true);
    setUploadError(null);
    setUploadProgress(5);
    try {
      await uploadEvidence(complaint, selectedFile, evidenceCaption, setUploadProgress);
      setSelectedFile(null);
      setEvidenceCaption('');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploadProgress(null);
      setBusy(false);
    }
  };

  const handleAssignmentSave = async () => {
    setBusy(true);
    try {
      const officerObj = officers.find((o) => o.uid === officerDraft) || null;
      const workerObj = fieldWorkers.find((w) => w.uid === workerDraft) || null;
      await assignStaff(complaint, {
        department: isAdmin ? deptDraft : complaint.department,
        officer: isAdmin ? officerObj : undefined,
        fieldWorker: workerObj,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Assignment failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (
    nextStatus: Complaint['status'],
    customProgress?: number
  ) => {
    if (nextStatus === 'Resolved' && complaint.evidenceCount < 1) {
      showToast('Upload at least one resolution evidence file before resolving.', 'error');
      return;
    }
    setBusy(true);
    try {
      await changeWorkflowStatus(complaint, {
        status: nextStatus,
        stageProgress: customProgress,
        remarks: actionRemarks,
      });
      setActionRemarks('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status update failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const threadPhotos = updates.filter(
    (u) => Boolean(u.attachmentURL) && u.entryType !== 'evidence'
  );
  const totalMediaCount = evidenceList.length + threadPhotos.length;

  return (
    <>
      <div className="fixed inset-0 z-50 flex justify-end bg-[#1b1734]/40 backdrop-blur-[1px]">
        <button
          type="button"
          aria-label="Close drawer backdrop"
          onClick={closeComplaintDetail}
          className="flex-1 cursor-pointer"
        />
        <aside
          role="dialog"
          aria-modal="true"
          className="w-full max-w-[540px] bg-white dark:bg-[#1a162b] border-l border-[#e6e1f1] dark:border-[#342e52] h-full shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-5 py-4 border-b border-[#efebf7] dark:border-[#2f294d] flex items-start justify-between gap-3 bg-[#faf9fd] dark:bg-[#211d36]">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-display text-[13.5px] font-semibold text-[#5b32b8] dark:text-[#c4b5fd] tabular-nums">
                  {complaint.referenceCode}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                    complaint.status === 'Resolved'
                      ? 'bg-[#eef8f1] dark:bg-emerald-950/60 text-[#166534] dark:text-emerald-300 border-[#ccebd6] dark:border-emerald-800/60'
                      : complaint.status === 'Rejected'
                        ? 'bg-[#fef2f2] dark:bg-rose-950/60 text-[#991b1b] dark:text-rose-300 border-[#fecaca] dark:border-rose-800/60'
                        : complaint.status === 'Escalated'
                          ? 'bg-[#fff1f2] dark:bg-rose-950/70 text-[#9f1239] dark:text-rose-300 border-[#fecdd3] dark:border-rose-800/60'
                          : complaint.status === 'Info Requested'
                            ? 'bg-[#fff8eb] dark:bg-amber-950/60 text-[#92400e] dark:text-amber-300 border-[#f3dcb3] dark:border-amber-800/60'
                            : 'bg-[#fdf0f6] dark:bg-pink-950/60 text-[#9d174d] dark:text-pink-300 border-[#f5d0e1] dark:border-pink-800/60'
                  }`}
                >
                  {complaint.status}
                </span>
                <SlaCountdown complaint={complaint} compact />
              </div>
              <h2 className="font-display text-[17px] font-semibold text-[#1b1734] dark:text-[#f2effa] mt-1 leading-snug">
                {complaint.title}
              </h2>
              <p className="text-[12px] text-[#6d6687] dark:text-[#a8a0c2] mt-0.5 tabular-nums">
                Registered {complaint.createdLabel} by {complaint.ownerName}
              </p>
            </div>
            <button
              onClick={closeComplaintDetail}
              aria-label="Close details"
              className="p-1.5 rounded-lg text-[#5e5878] dark:text-[#b4acd0] hover:bg-[#efeaf7] dark:hover:bg-[#2a2444] cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>

          {/* Drawer Section Tabs */}
          <div className="px-5 border-b border-[#efebf7] dark:border-[#2f294d] bg-white dark:bg-[#1a162b] flex items-center gap-1 shrink-0">
            {(
              [
                { key: 'overview', label: 'Overview', count: null },
                { key: 'thread', label: 'Live Thread', count: updates.length },
                { key: 'photos', label: 'Photos & Evidence', count: totalMediaCount },
              ] as const
            ).map((item) => {
              const active = selectedComplaintTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSelectedComplaintTab(item.key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-[12.5px] font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-[#5b32b8] dark:border-[#a78bfa] text-[#5b32b8] dark:text-[#ddd2ff]'
                      : 'border-transparent text-[#5e5878] dark:text-[#a8a0c2] hover:text-[#1b1734] dark:hover:text-[#f2effa]'
                  }`}
                >
                  {item.key === 'thread' && (
                    <MessageSquare className="w-3.5 h-3.5" strokeWidth={1.75} />
                  )}
                  {item.key === 'photos' && (
                    <Images className="w-3.5 h-3.5" strokeWidth={1.75} />
                  )}
                  <span>{item.label}</span>
                  {item.count !== null && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] tabular-nums font-semibold ${
                        active
                          ? 'bg-[#efeaf9] dark:bg-[#312657] text-[#5b32b8] dark:text-[#ddd2ff]'
                          : 'bg-[#f4f1fa] dark:bg-[#26213d] text-[#645d7d] dark:text-[#a8a0c2]'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {selectedComplaintTab === 'thread' ? (
            <ComplaintThread
              complaint={complaint}
              profile={profile}
              updates={updates}
              threadError={threadError}
              onOpenLightbox={setLightboxItem}
            />
          ) : (
          /* Body (Overview or Photos & Evidence) */
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
            {selectedComplaintTab === 'overview' && (
              <>
            <div className="flex flex-wrap items-center gap-2">
              {isOwner && (
                <button
                  onClick={() => void pinComplaintToHome(complaint.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors cursor-pointer border ${
                    complaint.isTrackedOnHome
                      ? 'bg-[#5b32b8] text-white border-[#5b32b8]'
                      : 'bg-[#f7f5fc] dark:bg-[#231f3b] text-[#3c3657] dark:text-[#e4def4] border-[#e6e1f1] dark:border-[#342e52] hover:bg-[#efeaf7] dark:hover:bg-[#2d274b]'
                  }`}
                >
                  <Pin className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{complaint.isTrackedOnHome ? 'Pinned on Dashboard' : 'Pin to Dashboard'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void printComplaintReportWithQr(complaint, updates, evidenceList)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#f7f5fc] dark:bg-[#231f3b] hover:bg-[#efeaf7] dark:hover:bg-[#2d274b] border border-[#e6e1f1] dark:border-[#342e52] text-[#3c3657] dark:text-[#e4def4] text-[12px] font-medium cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
                <span>{t('btn.printPdf')} (QR)</span>
              </button>
              <button
                onClick={() => openSupportModal(complaint.referenceCode)}
                className="px-3 py-1.5 rounded-md bg-[#f7f5fc] dark:bg-[#231f3b] hover:bg-[#efeaf7] dark:hover:bg-[#2d274b] border border-[#e6e1f1] dark:border-[#342e52] text-[#3c3657] dark:text-[#e4def4] text-[12px] font-medium cursor-pointer"
              >
                Contact Support
              </button>
              {canCitizenEscalate && (
                <button
                  onClick={() => setShowEscalateBox((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#fff1f2] dark:bg-rose-950/60 hover:bg-[#ffe4e6] dark:hover:bg-rose-900 border border-[#fecdd3] dark:border-rose-800 text-[#9f1239] dark:text-rose-200 text-[12px] font-medium cursor-pointer"
                >
                  <AlertTriangle className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Escalate</span>
                </button>
              )}
              {(isAdmin || (isOwner && complaint.status === 'Registered')) && (
                <button
                  onClick={() => void deleteComplaint(complaint.id)}
                  className="p-1.5 rounded-md text-[#756e8f] dark:text-[#a8a0c2] hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors ml-auto cursor-pointer"
                  title="Delete complaint"
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                </button>
              )}
            </div>

            {showEscalateBox && canCitizenEscalate && (
              <div className="rounded-lg bg-[#fff1f2] dark:bg-rose-950/50 border border-[#fecdd3] dark:border-rose-800/70 p-3.5 space-y-2">
                <p className="text-[12.5px] font-semibold text-[#9f1239] dark:text-rose-200">
                  Escalate Complaint for Priority Review
                </p>
                <textarea
                  rows={2}
                  maxLength={280}
                  value={escalateReason}
                  onChange={(e) => setEscalateReason(e.target.value)}
                  placeholder="State the reason for escalating this complaint (delay, safety impact, etc.)..."
                  className="w-full p-2.5 rounded-md bg-white dark:bg-[#1a162b] border border-[#fecdd3] dark:border-rose-800 text-[12.5px] text-[#1b1734] dark:text-[#f2effa] focus:outline-none resize-none"
                />
                <div className="flex items-center gap-2">
                  <button
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await escalateComplaint(complaint, escalateReason);
                        setShowEscalateBox(false);
                        setEscalateReason('');
                      } catch (err) {
                        showToast(
                          err instanceof Error ? err.message : 'Could not escalate complaint.',
                          'error'
                        );
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="px-3.5 py-1.5 rounded-md bg-[#be123c] hover:bg-[#9f1239] text-white text-[12px] font-medium disabled:opacity-50 cursor-pointer"
                  >
                    Confirm Escalation
                  </button>
                  <button
                    onClick={() => setShowEscalateBox(false)}
                    className="px-3 py-1.5 rounded-md text-[12px] text-[#645d7d] dark:text-[#c4bdd9] hover:bg-white dark:hover:bg-[#2a2444] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* 4-Stage Timeline */}
            <div className="rounded-lg bg-[#f7f5fc] dark:bg-[#221e38] border border-[#e9e3f4] dark:border-[#342e52] p-3.5">
              <p className="text-[12px] font-semibold text-[#1b1734] dark:text-[#f2effa] mb-2.5">
                Complaint Progress Timeline
              </p>
              <div className="grid grid-cols-4 gap-2 text-center">
                {WORKFLOW_STAGES.map((st, idx) => {
                  const done =
                    idx < complaint.stageIndex ||
                    (idx === 3 && complaint.status === 'Resolved');
                  const current =
                    idx === complaint.stageIndex && complaint.status !== 'Resolved';
                  return (
                    <div key={st.key} className="flex flex-col items-center">
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-semibold ${
                          done
                            ? 'bg-[#5b32b8] text-white'
                            : current
                              ? 'bg-[#efeaf9] dark:bg-[#2d2450] border-2 border-[#5b32b8] dark:border-[#a78bfa] text-[#5b32b8] dark:text-[#c4b5fd]'
                              : 'bg-white dark:bg-[#1a162b] border border-[#cfcae0] dark:border-[#3e3761] text-[#86809e]'
                        }`}
                      >
                        {done ? <Check className="w-3 h-3" strokeWidth={2.5} /> : idx + 1}
                      </span>
                      <span className="text-[10.5px] font-medium text-[#2d2549] dark:text-[#e4def4] mt-1 leading-tight">
                        {st.shortTitle}
                      </span>
                      <span className="text-[10px] font-semibold text-[#5b32b8] tabular-nums mt-0.5">
                        {done ? '100%' : current ? `${complaint.stageProgress}%` : '0%'}
                      </span>
                      <span className="text-[9.5px] text-[#736c8c] tabular-nums mt-0.5">
                        {stageTimes[idx] ? formatDateTimeLabel(stageTimes[idx]).split('•')[0] : 'Pending'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Automatic Escalation Lifecycle */}
            <EscalationPipeline complaint={complaint} />

            {/* AI Summary, Kannada Translation & Officer Suggestions */}
            <ComplaintAiSummaryBar
              complaint={complaint}
              isStaff={isAdmin || isAssignedOfficer || isAssignedWorker}
            />

            {/* Sharing, QR Code, Update Subscription & Family Tracking */}
            <ComplaintSharingPanel
              complaint={complaint}
              currentUid={profile.uid}
              isOwner={isOwner}
            />

            {/* Before-and-After Verification in Overview when resolved or reopened */}
            {(complaint.status === 'Resolved' ||
              complaint.citizenVerificationStatus === 'reopen_requested' ||
              (complaint.reopenCount ?? 0) > 0) && (
              <BeforeAfterVerification
                complaint={complaint}
                evidenceList={evidenceList}
                updates={updates}
                isOwner={isOwner}
                onOpenLightbox={setLightboxItem}
              />
            )}

            {/* Metadata */}
            <div className="space-y-3 text-[13px]">
              <p className="text-[#423b5e] dark:text-[#c7bfd9] leading-relaxed">{complaint.description}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="rounded-lg bg-[#faf9fd] dark:bg-[#221e38] border border-[#efebf7] dark:border-[#342e52] p-2.5">
                  <p className="text-[11px] text-[#736c8c] dark:text-[#a8a0c2]">Location</p>
                  <p className="font-medium text-[#1b1734] dark:text-[#f2effa] flex items-center gap-1.5 mt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-[#5b32b8] dark:text-[#c4b5fd] shrink-0" strokeWidth={1.75} />
                    <span>{complaint.location}</span>
                  </p>
                </div>
                <div className="rounded-lg bg-[#faf9fd] dark:bg-[#221e38] border border-[#efebf7] dark:border-[#342e52] p-2.5">
                  <p className="text-[11px] text-[#736c8c] dark:text-[#a8a0c2]">Department</p>
                  <p className="font-medium text-[#1b1734] dark:text-[#f2effa] mt-0.5">{complaint.department}</p>
                </div>
                <div className="rounded-lg bg-[#faf9fd] dark:bg-[#221e38] border border-[#efebf7] dark:border-[#342e52] p-2.5">
                  <p className="text-[11px] text-[#736c8c] dark:text-[#a8a0c2]">Assigned Officer</p>
                  <p className="font-medium text-[#1b1734] dark:text-[#f2effa] flex items-center gap-1.5 mt-0.5">
                    <UserCheck className="w-3.5 h-3.5 text-[#5b32b8] dark:text-[#c4b5fd] shrink-0" strokeWidth={1.75} />
                    <span>{complaint.assignedOfficerName}</span>
                  </p>
                </div>
                <div className="rounded-lg bg-[#faf9fd] dark:bg-[#221e38] border border-[#efebf7] dark:border-[#342e52] p-2.5">
                  <p className="text-[11px] text-[#736c8c] dark:text-[#a8a0c2]">Field Worker</p>
                  <p className="font-medium text-[#1b1734] dark:text-[#f2effa] flex items-center gap-1.5 mt-0.5">
                    <Wrench className="w-3.5 h-3.5 text-[#5b32b8] dark:text-[#c4b5fd] shrink-0" strokeWidth={1.75} />
                    <span>{complaint.assignedFieldWorkerName}</span>
                  </p>
                </div>
              </div>
              <ComplaintMiniMap complaint={complaint} />
            </div>

            {complaint.aiAnalysis && (
              <AiAnalysisCard analysis={complaint.aiAnalysis} compact />
            )}

            {isOwner && complaint.status === 'Info Requested' && (
              <div className="rounded-lg bg-[#fff8eb] border border-[#f3dcb3] p-3.5 space-y-2.5">
                <p className="text-[12.5px] font-semibold text-[#92400e]">
                  Additional Information Requested
                </p>
                <p className="text-[12.5px] text-[#78350f]">{complaint.statusSummary}</p>
                <textarea
                  rows={2}
                  value={actionRemarks}
                  onChange={(e) => setActionRemarks(e.target.value)}
                  placeholder="Provide the requested clarification for the reviewing officer..."
                  className="w-full p-2.5 rounded-md bg-white border border-[#f3dcb3] text-[13px] focus:outline-none resize-none"
                />
                <button
                  disabled={busy || !actionRemarks.trim()}
                  onClick={() => void handleStatusChange('Under Review')}
                  className="px-3.5 py-1.5 rounded-md bg-[#b45309] hover:bg-[#92400e] text-white text-[12.5px] font-medium disabled:opacity-50 cursor-pointer"
                >
                  Submit Response
                </button>
              </div>
            )}

            {(isAdmin || isAssignedOfficer) && !isClosed && (
              <div className="rounded-lg border border-[#e6e1f1] dark:border-[#342e52] bg-[#faf9fd] dark:bg-[#221e38] p-3.5 space-y-2.5">
                <p className="text-[12.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
                  Staff Assignment
                </p>
                <div className="grid grid-cols-1 gap-2.5">
                  {isAdmin && (
                    <>
                      <label className="block">
                        <span className="text-[11.5px] font-medium text-[#5e5878] dark:text-[#b4acd0]">Department</span>
                        <select
                          value={deptDraft}
                          onChange={(e) => setDeptDraft(e.target.value)}
                          className="mt-1 w-full h-[36px] px-2.5 rounded-md bg-white dark:bg-[#1a162b] border border-[#ded8eb] dark:border-[#39335c] text-[12.5px] text-[#1b1734] dark:text-[#f2effa]"
                        >
                          {MUNICIPAL_DEPARTMENTS.map((dept) => (
                            <option key={dept} value={dept}>
                              {dept}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-[11.5px] font-medium text-[#5e5878] dark:text-[#b4acd0]">Assigned Officer</span>
                        <select
                          value={officerDraft}
                          onChange={(e) => setOfficerDraft(e.target.value)}
                          className="mt-1 w-full h-[36px] px-2.5 rounded-md bg-white dark:bg-[#1a162b] border border-[#ded8eb] dark:border-[#39335c] text-[12.5px] text-[#1b1734] dark:text-[#f2effa]"
                        >
                          <option value="">Unassigned</option>
                          {officers.map((o) => (
                            <option key={o.uid} value={o.uid}>
                              {o.displayName} ({o.department})
                            </option>
                          ))}
                        </select>
                      </label>
                    </>
                  )}
                  <label className="block">
                    <span className="text-[11.5px] font-medium text-[#5e5878] dark:text-[#b4acd0]">Assigned Field Worker</span>
                    <select
                      value={workerDraft}
                      onChange={(e) => setWorkerDraft(e.target.value)}
                      className="mt-1 w-full h-[36px] px-2.5 rounded-md bg-white dark:bg-[#1a162b] border border-[#ded8eb] dark:border-[#39335c] text-[12.5px] text-[#1b1734] dark:text-[#f2effa]"
                    >
                      <option value="">Unassigned</option>
                      {fieldWorkers.map((w) => (
                        <option key={w.uid} value={w.uid}>
                          {w.displayName} ({w.department})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <button
                  disabled={busy}
                  onClick={() => void handleAssignmentSave()}
                  className="px-3.5 py-1.5 rounded-md bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[12px] font-medium disabled:opacity-50 cursor-pointer"
                >
                  Save Assignment &amp; Notify
                </button>
              </div>
            )}

              </>
            )}

            {selectedComplaintTab === 'photos' && (
              <>
            {(complaint.status === 'Resolved' || Boolean(complaint.originalPhotoURL)) && (
              <BeforeAfterVerification
                complaint={complaint}
                evidenceList={evidenceList}
                updates={updates}
                isOwner={isOwner}
                onOpenLightbox={setLightboxItem}
              />
            )}

            {/* Resolution Evidence Gallery + Camera Capture & File Upload */}
            <div className="space-y-3">
              <h3 className="font-display text-[14px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
                Resolution Evidence ({evidenceList.length})
              </h3>

              {evidenceList.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {evidenceList.map((ev) => {
                    const isImage = ev.mimeType.startsWith('image/');
                    return isImage ? (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() =>
                          setLightboxItem({
                            url: ev.downloadURL,
                            title: ev.fileName,
                            subtitle: `${ev.uploadedByName} · ${ev.createdLabel}`,
                            caption: ev.caption || undefined,
                            sizeBytes: ev.fileSizeBytes,
                          })
                        }
                        className="rounded-lg border border-[#e6e1f1] dark:border-[#342e52] bg-[#faf9fd] dark:bg-[#221e38] overflow-hidden hover:border-[#7c56d4] transition-colors block text-left cursor-zoom-in"
                      >
                        <div className="h-28 bg-[#efebf7] dark:bg-[#2b2546] overflow-hidden">
                          <img
                            src={ev.downloadURL}
                            alt={ev.caption || ev.fileName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="p-2.5">
                          <p className="text-[12px] font-medium text-[#1b1734] dark:text-[#f2effa] truncate flex items-center gap-1">
                            <span className="truncate">{ev.fileName}</span>
                            <ExternalLink className="w-3 h-3 shrink-0 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
                          </p>
                          {ev.caption && (
                            <p className="text-[11px] text-[#5e5878] dark:text-[#b4acd0] mt-0.5 line-clamp-2">
                              {ev.caption}
                            </p>
                          )}
                          <p className="text-[10.5px] text-[#756e8f] dark:text-[#9c94b8] mt-1 tabular-nums">
                            {ev.uploadedByName} · {formatFileSize(ev.fileSizeBytes)}
                          </p>
                        </div>
                      </button>
                    ) : (
                      <a
                        key={ev.id}
                        href={ev.downloadURL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg border border-[#e6e1f1] dark:border-[#342e52] bg-[#faf9fd] dark:bg-[#221e38] overflow-hidden hover:border-[#7c56d4] transition-colors block"
                      >
                        <div className="h-20 bg-[#f2eef9] dark:bg-[#2b2546] flex items-center justify-center text-[#5b32b8] dark:text-[#c4b5fd]">
                          <FileText className="w-6 h-6" strokeWidth={1.75} />
                        </div>
                        <div className="p-2.5">
                          <p className="text-[12px] font-medium text-[#1b1734] dark:text-[#f2effa] truncate flex items-center gap-1">
                            <span className="truncate">{ev.fileName}</span>
                            <ExternalLink className="w-3 h-3 shrink-0 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
                          </p>
                          {ev.caption && (
                            <p className="text-[11px] text-[#5e5878] dark:text-[#b4acd0] mt-0.5 line-clamp-2">
                              {ev.caption}
                            </p>
                          )}
                          <p className="text-[10.5px] text-[#756e8f] dark:text-[#9c94b8] mt-1 tabular-nums">
                            {ev.uploadedByName} · {formatFileSize(ev.fileSizeBytes)}
                          </p>
                        </div>
                      </a>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[12.5px] text-[#736c8c] dark:text-[#a8a0c2] rounded-lg bg-[#f8f6fc] dark:bg-[#221e38] border border-[#efebf7] dark:border-[#342e52] px-3.5 py-2.5">
                  No evidence files uploaded yet.
                </p>
              )}

              {canUploadEvidence && (
                <div className="rounded-lg border border-dashed border-[#c9bfe2] dark:border-[#423969] bg-[#faf9fd] dark:bg-[#221e38] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[12.5px] font-semibold text-[#1b1734] dark:text-[#f2effa] flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
                      Add Resolution Evidence
                    </p>
                    <button
                      type="button"
                      onClick={() => setCameraOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-white dark:bg-[#1a162b] border border-[#d6cde8] dark:border-[#3d3560] hover:bg-[#f2eef9] dark:hover:bg-[#2c2548] text-[#463087] dark:text-[#d6c9ff] text-[12px] font-medium cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" strokeWidth={1.75} />
                      Open Camera
                    </button>
                  </div>

                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    capture="environment"
                    onChange={handleFileChange}
                    className="block w-full text-[12px] text-[#4e4668] dark:text-[#c2b9da] file:mr-2.5 file:py-1 file:px-3 file:rounded-md file:border file:border-[#ded8eb] dark:file:border-[#3d3560] file:text-[11.5px] file:font-medium file:bg-white dark:file:bg-[#1a162b] file:text-[#3c3657] dark:file:text-[#e4def4] hover:file:bg-[#f2eef9]"
                  />

                  {selectedFile && (
                    <p className="text-[11.5px] text-[#5b32b8] dark:text-[#c4b5fd] font-medium truncate">
                      Selected: {selectedFile.name} ({formatFileSize(selectedFile.size)})
                    </p>
                  )}

                  <input
                    type="text"
                    maxLength={300}
                    value={evidenceCaption}
                    onChange={(e) => setEvidenceCaption(e.target.value)}
                    placeholder="Optional caption for this photo or document..."
                    className="w-full h-[36px] px-3 rounded-md bg-white dark:bg-[#1a162b] border border-[#ded8eb] dark:border-[#39335c] text-[12.5px] text-[#1b1734] dark:text-[#f2effa] focus:outline-none focus:border-[#7c56d4]"
                  />
                  {uploadProgress !== null && (
                    <div className="h-1.5 rounded-full bg-[#e6e1f1] overflow-hidden">
                      <div
                        className="h-full bg-[#5b32b8] transition-all duration-150"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  )}
                  {uploadError && (
                    <div className="flex items-start gap-2 text-[12px] text-rose-800 bg-rose-50 border border-rose-200 rounded-md p-2">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" strokeWidth={1.75} />
                      <span>{uploadError}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={busy || !selectedFile}
                    onClick={() => void handleUploadEvidence()}
                    className="px-3.5 py-1.5 rounded-md bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[12px] font-medium disabled:opacity-50 cursor-pointer"
                  >
                    {uploadProgress !== null ? `Uploading ${uploadProgress}%` : 'Upload Evidence'}
                  </button>
                </div>
              )}
            </div>

            {/* Photos posted in the collaborative thread */}
            <div className="space-y-2.5 pt-2 border-t border-[#efebf7] dark:border-[#2f294d]">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-[14px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
                  Thread Status Photos ({threadPhotos.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedComplaintTab('thread')}
                  className="text-[12px] font-medium text-[#5b32b8] dark:text-[#c4b5fd] hover:underline cursor-pointer"
                >
                  Open Live Thread
                </button>
              </div>
              {threadPhotos.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {threadPhotos.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() =>
                        setLightboxItem({
                          url: u.attachmentURL!,
                          title: u.attachmentName || 'Thread Status Photo',
                          subtitle: `${u.authorName} (${u.authorRole}) · ${u.createdLabel}`,
                          caption: u.note,
                          sizeBytes: u.attachmentSizeBytes,
                        })
                      }
                      className="rounded-lg border border-[#e6e1f1] dark:border-[#342e52] bg-[#faf9fd] dark:bg-[#221e38] overflow-hidden hover:border-[#7c56d4] transition-colors text-left cursor-zoom-in"
                    >
                      <div className="h-28 bg-[#efebf7] dark:bg-[#2b2546] overflow-hidden">
                        <img
                          src={u.attachmentURL}
                          alt={u.attachmentName || 'Thread photo'}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-2.5">
                        <p className="text-[11.5px] font-medium text-[#1b1734] dark:text-[#f2effa] truncate">
                          {u.authorName} · {u.authorRole}
                        </p>
                        <p className="text-[11px] text-[#5e5878] dark:text-[#b4acd0] mt-0.5 line-clamp-2">
                          {u.note}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-[12.5px] text-[#736c8c] dark:text-[#a8a0c2] rounded-lg bg-[#f8f6fc] dark:bg-[#221e38] border border-[#efebf7] dark:border-[#342e52] px-3.5 py-2.5">
                  No status photos posted in the thread yet.
                </p>
              )}
            </div>
              </>
            )}

            {selectedComplaintTab === 'overview' && (
              <>
            {canManageOfficerFlow && (
              <div className="rounded-lg border border-[#e6e1f1] dark:border-[#342e52] bg-[#faf9fd] dark:bg-[#221e38] p-3.5 space-y-2.5">
                <p className="text-[12.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
                  Officer Review &amp; Resolution Controls
                </p>
                <textarea
                  rows={2}
                  maxLength={1200}
                  value={actionRemarks}
                  onChange={(e) => setActionRemarks(e.target.value)}
                  placeholder="Enter review notes or final resolution remarks..."
                  className="w-full p-2.5 rounded-md bg-white dark:bg-[#1a162b] border border-[#ded8eb] dark:border-[#39335c] text-[12.5px] text-[#1b1734] dark:text-[#f2effa] focus:outline-none focus:border-[#7c56d4] resize-none"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  {complaint.stageIndex === 0 && (
                    <button
                      disabled={busy}
                      onClick={() => void handleStatusChange('Under Review')}
                      className="px-3 py-1.5 rounded-md bg-[#f3effc] hover:bg-[#e6ddf7] border border-[#dfd5f7] text-[#4c289f] text-[12px] font-medium cursor-pointer"
                    >
                      Accept for Review
                    </button>
                  )}
                  <button
                    disabled={busy}
                    onClick={() => void handleStatusChange('In Progress', progressDraft)}
                    className="px-3 py-1.5 rounded-md bg-[#fdf0f6] hover:bg-[#f9deec] border border-[#f5d0e1] text-[#9d174d] text-[12px] font-medium cursor-pointer"
                  >
                    Mark In Progress
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => void handleStatusChange('Info Requested')}
                    className="px-3 py-1.5 rounded-md bg-[#fff8eb] hover:bg-[#fcefd4] border border-[#f3dcb3] text-[#92400e] text-[12px] font-medium cursor-pointer"
                  >
                    Request Info
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => void handleStatusChange('Escalated')}
                    className="px-3 py-1.5 rounded-md bg-[#fff1f2] hover:bg-[#ffe4e6] border border-[#fecdd3] text-[#9f1239] text-[12px] font-medium cursor-pointer"
                  >
                    Escalate
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => void handleStatusChange('Rejected')}
                    className="px-3 py-1.5 rounded-md bg-[#fef2f2] hover:bg-[#fde2e2] border border-[#fecaca] text-[#991b1b] text-[12px] font-medium cursor-pointer"
                  >
                    Reject
                  </button>
                </div>

                <div className="pt-2 border-t border-[#e9e3f4] space-y-1.5">
                  <button
                    disabled={busy || complaint.evidenceCount < 1}
                    onClick={() => void handleStatusChange('Resolved')}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#166534] hover:bg-[#14532d] text-white text-[13px] font-medium disabled:opacity-45 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
                    <span>Mark Complaint as Resolved</span>
                  </button>
                  {complaint.evidenceCount < 1 && (
                    <p className="text-[11px] text-[#736c8c] text-center">
                      Upload at least 1 evidence file before resolving.
                    </p>
                  )}
                </div>
              </div>
            )}

            {canWorkerUpdate && (
              <div className="rounded-lg border border-[#e6e1f1] bg-[#faf9fd] p-3.5 space-y-2.5">
                <p className="text-[12.5px] font-semibold text-[#1b1734]">
                  Field Worker Progress Update
                </p>
                <label className="block">
                  <span className="text-[11.5px] font-medium text-[#5e5878] flex justify-between">
                    <span>Completion</span>
                    <span className="tabular-nums text-[#5b32b8]">{progressDraft}%</span>
                  </span>
                  <input
                    type="range"
                    min={25}
                    max={95}
                    step={5}
                    value={progressDraft}
                    onChange={(e) => setProgressDraft(Number(e.target.value))}
                    className="w-full mt-1 accent-[#5b32b8]"
                  />
                </label>
                <textarea
                  rows={2}
                  value={actionRemarks}
                  onChange={(e) => setActionRemarks(e.target.value)}
                  placeholder="Describe current on-site work progress..."
                  className="w-full p-2.5 rounded-md bg-white border border-[#ded8eb] text-[12.5px] resize-none"
                />
                <button
                  disabled={busy}
                  onClick={() => void handleStatusChange('In Progress', progressDraft)}
                  className="px-3.5 py-1.5 rounded-md bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[12px] font-medium cursor-pointer"
                >
                  Update Progress
                </button>
              </div>
            )}

            {complaint.resolutionRemarks && (
              <div className="rounded-lg bg-[#eef8f1] border border-[#ccebd6] p-3.5 flex items-start gap-2.5">
                <FileCheck2 className="w-4 h-4 text-[#166534] shrink-0 mt-0.5" strokeWidth={1.75} />
                <div>
                  <p className="text-[12.5px] font-semibold text-[#14532d]">Resolution Remarks</p>
                  <p className="text-[12.5px] text-[#166534] mt-0.5 leading-relaxed">
                    {complaint.resolutionRemarks}
                  </p>
                </div>
              </div>
            )}

            {/* Citizen Feedback Section (real Firestore record on Resolved complaints) */}
            {complaint.status === 'Resolved' && (
              <div className="rounded-lg border border-[#e6e1f1] bg-[#faf9fd] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[12.5px] font-semibold text-[#1b1734] flex items-center gap-1.5">
                    <Star className="w-3.5 h-3.5 text-[#5b32b8]" strokeWidth={1.75} />
                    <span>Citizen Feedback</span>
                  </p>
                  {complaint.citizenRating && (
                    <span className="text-[12px] font-semibold text-[#5b32b8] tabular-nums">
                      Rated {complaint.citizenRating} / 5
                    </span>
                  )}
                </div>

                {isOwner ? (
                  <>
                    <div className="flex items-center gap-1" role="group" aria-label="Rate resolution">
                      {[1, 2, 3, 4, 5].map((starVal) => {
                        const active = starVal <= ratingDraft;
                        return (
                          <button
                            key={starVal}
                            type="button"
                            onClick={() => setRatingDraft(starVal)}
                            aria-label={`Rate ${starVal} out of 5`}
                            className={`p-1 rounded-md transition-colors cursor-pointer ${
                              active ? 'text-[#5b32b8]' : 'text-[#cfc7e2] hover:text-[#9c8bc7]'
                            }`}
                          >
                            <Star
                              className="w-5 h-5"
                              strokeWidth={1.75}
                              fill={active ? 'currentColor' : 'none'}
                            />
                          </button>
                        );
                      })}
                    </div>
                    <textarea
                      rows={2}
                      maxLength={600}
                      value={feedbackDraft}
                      onChange={(e) => setFeedbackDraft(e.target.value)}
                      placeholder="Share your feedback on the resolution quality and response time..."
                      className="w-full p-2.5 rounded-md bg-white border border-[#ded8eb] text-[12.5px] focus:outline-none focus:border-[#7c56d4] resize-none"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await postCitizenFeedback(complaint, ratingDraft, feedbackDraft);
                        } catch (err) {
                          showToast(
                            err instanceof Error ? err.message : 'Could not save feedback.',
                            'error'
                          );
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="px-3.5 py-1.5 rounded-md bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[12px] font-medium disabled:opacity-50 cursor-pointer"
                    >
                      {complaint.citizenRating ? 'Update Feedback' : 'Submit Feedback'}
                    </button>
                  </>
                ) : complaint.citizenRating ? (
                  <p className="text-[12.5px] text-[#4e4668] leading-relaxed">
                    {complaint.citizenFeedback || 'Rating submitted without additional comments.'}
                  </p>
                ) : (
                  <p className="text-[12px] text-[#736c8c]">
                    Awaiting citizen feedback on this resolution.
                  </p>
                )}
              </div>
            )}

            {/* Quick link into Live Thread */}
            <div className="rounded-lg bg-[#f4f0fd] dark:bg-[#261e44] border border-[#dcd1f7] dark:border-[#433570] p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[12.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
                  Real-Time Collaboration Thread
                </p>
                <p className="text-[11.5px] text-[#5e5878] dark:text-[#b4acd0] mt-0.5">
                  {updates.length} update(s) · {threadPhotos.length} thread photo(s)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedComplaintTab('thread')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[12px] font-medium shrink-0 cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Open Thread</span>
              </button>
            </div>
              </>
            )}
          </div>
          )}
        </aside>
      </div>

      <PhotoLightboxModal item={lightboxItem} onClose={() => setLightboxItem(null)} />

      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => {
          setSelectedFile(file);
          setUploadError(null);
          showToast('Photo captured. Click Upload Evidence to save it.', 'info');
        }}
      />
    </>
  );
}

export function SupportModal() {
  const {
    profile,
    isSupportOpen,
    supportPrefillRef,
    closeSupportModal,
    submitSupportTicket,
    setSupportTicketStatus,
    supportTickets,
    complaints,
    showToast,
  } = useCivix();

  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<SupportCategory>('General Inquiry');
  const [complaintRef, setComplaintRef] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isSupportOpen) {
      setComplaintRef(supportPrefillRef || '');
    }
  }, [isSupportOpen, supportPrefillRef]);

  if (!isSupportOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (subject.trim().length < 3 || message.trim().length < 5) return;
    setSubmitting(true);
    try {
      await submitSupportTicket({
        subject,
        category,
        complaintRef,
        message,
      });
      setSubject('');
      setMessage('');
      setComplaintRef('');
      closeSupportModal();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to submit ticket.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1b1734]/40 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-modal="true"
        className="civix-card rounded-xl w-full max-w-[520px] max-h-[90vh] overflow-y-auto p-5"
      >
        <div className="flex items-start justify-between gap-4 pb-3.5 mb-4 border-b border-[#efebf7] dark:border-[#2f294d]">
          <div>
            <h2 className="font-display text-[17px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
              Contact Support
            </h2>
            <p className="text-[12.5px] text-[#645d7d] dark:text-[#a8a0c2] mt-0.5">
              Submit an inquiry linked directly to your account and complaint ID.
            </p>
          </div>
          <button
            onClick={closeSupportModal}
            aria-label="Close support dialog"
            className="p-1.5 rounded-lg text-[#5e5878] dark:text-[#b4acd0] hover:bg-[#f2eef9] dark:hover:bg-[#2a2444] cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <label className="block">
            <span className="text-[12.5px] font-medium text-[#3c3657] dark:text-[#d6cfe9]">Subject</span>
            <input
              type="text"
              required
              minLength={3}
              maxLength={120}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="How can we assist you?"
              className="mt-1 w-full h-[38px] px-3 rounded-lg bg-[#faf9fd] dark:bg-[#231f3b] border border-[#ded8eb] dark:border-[#39335c] text-[13.5px] text-[#1b1734] dark:text-[#f2effa] focus:outline-none focus:border-[#7c56d4]"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block">
              <span className="text-[12.5px] font-medium text-[#3c3657] dark:text-[#d6cfe9]">Topic</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SupportCategory)}
                className="mt-1 w-full h-[38px] px-3 rounded-lg bg-[#faf9fd] dark:bg-[#231f3b] border border-[#ded8eb] dark:border-[#39335c] text-[13.5px] text-[#1b1734] dark:text-[#f2effa] focus:outline-none focus:border-[#7c56d4]"
              >
                {SUPPORT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-[12.5px] font-medium text-[#3c3657] dark:text-[#d6cfe9]">
                Complaint Ref (optional)
              </span>
              <select
                value={complaintRef}
                onChange={(e) => setComplaintRef(e.target.value)}
                className="mt-1 w-full h-[38px] px-3 rounded-lg bg-[#faf9fd] dark:bg-[#231f3b] border border-[#ded8eb] dark:border-[#39335c] text-[13.5px] text-[#1b1734] dark:text-[#f2effa] focus:outline-none focus:border-[#7c56d4]"
              >
                <option value="">None</option>
                {complaints.map((c) => (
                  <option key={c.id} value={c.referenceCode}>
                    {c.referenceCode}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block">
            <span className="text-[12.5px] font-medium text-[#3c3657] dark:text-[#d6cfe9]">Message</span>
            <textarea
              required
              rows={4}
              minLength={5}
              maxLength={1200}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Share details of your inquiry or escalation..."
              className="mt-1 w-full p-3 rounded-lg bg-[#faf9fd] dark:bg-[#231f3b] border border-[#ded8eb] dark:border-[#39335c] text-[13.5px] text-[#1b1734] dark:text-[#f2effa] focus:outline-none focus:border-[#7c56d4] resize-none"
            />
          </label>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#efebf7] dark:border-[#2f294d]">
            <button
              type="button"
              onClick={closeSupportModal}
              className="px-4 py-2 rounded-lg text-[13px] font-medium text-[#4e4668] dark:text-[#c4bdd9] hover:bg-[#f2eef9] dark:hover:bg-[#2a2444] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[13px] font-medium disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Sending...' : 'Send Inquiry'}
            </button>
          </div>
        </form>

        {supportTickets.length > 0 && (
          <div className="mt-5 pt-4 border-t border-[#efebf7] dark:border-[#2f294d]">
            <p className="text-[12px] font-semibold text-[#1b1734] dark:text-[#f2effa] mb-2">
              Submitted Inquiries ({supportTickets.length})
            </p>
            <div className="space-y-1.5 max-h-[150px] overflow-y-auto pr-1">
              {supportTickets.slice(0, 6).map((t) => (
                <div
                  key={t.id}
                  className="rounded-lg bg-[#f8f6fc] dark:bg-[#221e38] border border-[#efebf7] dark:border-[#342e52] px-3 py-2 flex items-center justify-between gap-2 text-[12px]"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[#1b1734] dark:text-[#f2effa] truncate">{t.subject}</p>
                    <p className="text-[11px] text-[#736c8c] dark:text-[#a8a0c2] truncate">
                      {t.complaintRef ? `${t.complaintRef} · ` : ''}
                      {t.category}
                    </p>
                  </div>
                  {profile?.role === 'super_admin' ? (
                    <select
                      value={t.status}
                      onChange={(e) =>
                        void setSupportTicketStatus(
                          t,
                          e.target.value as 'Open' | 'In Review' | 'Closed'
                        )
                      }
                      className="h-7 px-2 rounded-md bg-white dark:bg-[#1a162b] border border-[#ded8eb] dark:border-[#39335c] text-[11px] font-medium text-[#3c3657] dark:text-[#e4def4]"
                    >
                      <option value="Open">Open</option>
                      <option value="In Review">In Review</option>
                      <option value="Closed">Closed</option>
                    </select>
                  ) : (
                    <span className="text-[#5b32b8] dark:text-[#c4b5fd] font-medium shrink-0">{t.status}</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
