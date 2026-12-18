import {
  AlertTriangle,
  BookOpen,
  Bot,
  Camera,
  CheckCircle2,
  Droplets,
  HelpCircle,
  Images,
  Lightbulb,
  MapPin,
  Megaphone,
  MessageSquarePlus,
  Pin,
  Plus,
  QrCode,
  Send,
  ThumbsUp,
  Trash2,
  Vote,
  Wrench,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useCivix } from '../context/CivixContext';
import { fetchMultiProviderAiStatus, runAiAssist } from '../lib/aiService';
import {
  addSavedLocation,
  castPollVote,
  createCommunityPoll,
  createPublicSuggestion,
  deleteCivicNotice,
  deleteSavedLocation,
  getUserPollVote,
  publishCivicNotice,
  publishToResolutionGallery,
  saveInfrastructureAsset,
  subscribeCivicNotices,
  subscribeCommunityPolls,
  subscribeInfrastructureAssets,
  subscribePublicResolutions,
  subscribePublicSuggestions,
  subscribeSavedLocations,
  togglePollStatus,
  toggleSuggestionVote,
  updateSuggestionStatus,
} from '../lib/expansionStore';
import {
  AssetType,
  CivicNotice,
  CommunityPoll,
  COMPLAINT_CATEGORIES,
  ComplaintCategory,
  DEPARTMENT_BY_CATEGORY,
  InfrastructureAsset,
  MUNICIPAL_DEPARTMENTS,
  PublicResolutionItem,
  PublicSuggestion,
  SavedLocation,
} from '../types/civix';
import { QrCodeModal } from './QrCodeModal';

type HubTab =
  | 'tools'
  | 'polls'
  | 'suggestions'
  | 'notices'
  | 'infrastructure'
  | 'gallery'
  | 'directory'
  | 'helpdesk';

const ASSET_TYPES: AssetType[] = [
  'Road Segment',
  'Streetlight Pole',
  'Water Pipeline / Valve',
  'Drainage Line',
  'Waste Collection Point',
  'Public Facility',
];

const SERVICE_DIRECTORY: Array<{
  department: string;
  scope: string;
  standardSla: string;
  intakeCategories: ComplaintCategory[];
  guidance: string;
}> = [
  {
    department: 'Public Works Department',
    scope: 'Potholes, asphalt resurfacing, footpaths, culverts, and civic bridges.',
    standardSla: 'Urgent 1d · High 2d · Medium 3d · Low 5d',
    intakeCategories: ['Roads & Infrastructure'],
    guidance: 'Include clear roadway landmark and GPS pin for faster crew dispatch.',
  },
  {
    department: 'Electrical & Lighting Wing',
    scope: 'Streetlight poles, LED outages, dark stretches, and public wiring hazards.',
    standardSla: 'Urgent 1d · High 2d · Medium 3d · Low 5d',
    intakeCategories: ['Street Lighting'],
    guidance: 'Note the pole number printed on the fixture whenever visible.',
  },
  {
    department: 'Water Supply & Sewerage',
    scope: 'Pipeline leaks, low pressure, sewage overflow, clogged drains, and manholes.',
    standardSla: 'Urgent 1d · High 2d · Medium 3d · Low 5d',
    intakeCategories: ['Water & Drainage'],
    guidance: 'Flag open manholes or heavy potable water loss as Emergency.',
  },
  {
    department: 'Municipal Sanitation Dept.',
    scope: 'Garbage collection, illegal dumping, public bins, sweeping, and waste pickup.',
    standardSla: 'Urgent 1d · High 2d · Medium 3d · Low 5d',
    intakeCategories: ['Sanitation & Waste'],
    guidance: 'Attach a daylight photograph showing the volume and exact pickup corner.',
  },
  {
    department: 'Civic Safety Division',
    scope: 'Public hazards, exposed cables, blocked emergency access, and unsafe structures.',
    standardSla: 'Urgent 1d · High 2d · Medium 3d · Low 5d',
    intakeCategories: ['Public Safety'],
    guidance: 'Use Emergency Civic Reporting for immediate hazards risking injury.',
  },
  {
    department: 'Revenue Department',
    scope: 'Municipal property records, encroachments, trade compliance, and public land.',
    standardSla: 'Medium 3d · Low 5d',
    intakeCategories: ['Revenue & Land'],
    guidance: 'Reference ward number and parcel or road stretch in your description.',
  },
  {
    department: 'Horticulture Department',
    scope: 'Fallen tree branches, park upkeep, dangerous limbs, and public greenery.',
    standardSla: 'Urgent 1d · High 2d · Medium 3d · Low 5d',
    intakeCategories: ['Parks & Trees'],
    guidance: 'Flag trees blocking active roadways or power lines as High or Urgent.',
  },
  {
    department: 'General Civic Desk',
    scope: 'Cross-department civic grievances, policy feedback, and citizen support.',
    standardSla: 'Standard 3–5 business days',
    intakeCategories: ['Other'],
    guidance: 'Use this desk if an issue spans multiple municipal departments.',
  },
];

function assetCategoryMatch(type: AssetType): ComplaintCategory {
  switch (type) {
    case 'Road Segment':
      return 'Roads & Infrastructure';
    case 'Streetlight Pole':
      return 'Street Lighting';
    case 'Water Pipeline / Valve':
    case 'Drainage Line':
      return 'Water & Drainage';
    case 'Waste Collection Point':
      return 'Sanitation & Waste';
    default:
      return 'Other';
  }
}

export function CommunityHubView() {
  const {
    user,
    profile,
    complaints,
    openNewComplaintWithPrefill,
    showToast,
  } = useCivix();

  const [activeTab, setActiveTab] = useState<HubTab>('tools');

  // Shared Firestore state
  const [savedLocations, setSavedLocations] = useState<SavedLocation[]>([]);
  const [polls, setPolls] = useState<CommunityPoll[]>([]);
  const [userPollVotes, setUserPollVotes] = useState<Record<string, string>>({});
  const [suggestions, setSuggestions] = useState<PublicSuggestion[]>([]);
  const [notices, setNotices] = useState<CivicNotice[]>([]);
  const [assets, setAssets] = useState<InfrastructureAsset[]>([]);
  const [gallery, setGallery] = useState<PublicResolutionItem[]>([]);

  // Role helpers
  const isOfficerOrAdmin =
    profile?.role === 'officer' || profile?.role === 'super_admin';
  const isStaff =
    profile?.role === 'officer' ||
    profile?.role === 'field_worker' ||
    profile?.role === 'super_admin';

  // QR modal + camera QR scanner state
  const [qrOpen, setQrOpen] = useState(false);
  const [qrCategory, setQrCategory] = useState<ComplaintCategory>('Roads & Infrastructure');
  const [qrWard, setQrWard] = useState('');
  const [scanning, setScanning] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Saved location form
  const [locLabel, setLocLabel] = useState('');
  const [locAddress, setLocAddress] = useState('');
  const [locWard, setLocWard] = useState(profile?.ward || '');

  // Poll creation form
  const [pollTitle, setPollTitle] = useState('');
  const [pollDesc, setPollDesc] = useState('');
  const [pollWard, setPollWard] = useState('All Wards');
  const [pollOpts, setPollOpts] = useState(['', '', '']);

  // Suggestion form
  const [sugTitle, setSugTitle] = useState('');
  const [sugDesc, setSugDesc] = useState('');
  const [sugCat, setSugCat] = useState<ComplaintCategory>('Roads & Infrastructure');
  const [sugWard, setSugWard] = useState(profile?.ward || 'All Wards');
  const [sugFilter, setSugFilter] = useState<'All' | PublicSuggestion['status']>('All');

  // Notice form
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeDept, setNoticeDept] = useState(profile?.department || MUNICIPAL_DEPARTMENTS[0]);
  const [noticeWard, setNoticeWard] = useState('All Wards');
  const [noticeSeverity, setNoticeSeverity] = useState<CivicNotice['severity']>('Info');
  const [noticePinned, setNoticePinned] = useState(false);

  // Infrastructure registry form & filter
  const [assetFilter, setAssetFilter] = useState<'All' | AssetType>('All');
  const [assetCode, setAssetCode] = useState('');
  const [assetName, setAssetName] = useState('');
  const [assetType, setAssetType] = useState<AssetType>('Road Segment');
  const [assetWard, setAssetWard] = useState('');
  const [assetLocation, setAssetLocation] = useState('');
  const [assetCondition, setAssetCondition] =
    useState<InfrastructureAsset['condition']>('Operational');
  const [assetNotes, setAssetNotes] = useState('');

  // Helpdesk AI state
  const [aiStatus, setAiStatus] = useState<{
    configured: boolean;
    message: string;
    activeProvider?: string;
  } | null>(null);
  const [helpInput, setHelpInput] = useState('');
  const [helpBusy, setHelpBusy] = useState(false);
  const [helpHistory, setHelpHistory] = useState<
    Array<{ role: 'user' | 'assistant'; text: string; meta?: string }>
  >([]);

  // Subscribe to community collections
  useEffect(() => {
    const unsubs = [
      subscribeCommunityPolls(setPolls),
      subscribePublicSuggestions(setSuggestions),
      subscribeCivicNotices(setNotices),
      subscribeInfrastructureAssets(setAssets),
      subscribePublicResolutions(setGallery),
    ];
    if (user?.uid) {
      unsubs.push(subscribeSavedLocations(user.uid, setSavedLocations));
    }
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [user?.uid]);

  // Load user's existing poll votes
  useEffect(() => {
    if (!user?.uid || polls.length === 0) return;
    let active = true;
    Promise.all(
      polls.map(async (p) => [p.id, await getUserPollVote(p.id, user.uid)] as const)
    ).then((pairs) => {
      if (!active) return;
      const next: Record<string, string> = {};
      for (const [pid, oid] of pairs) {
        if (oid) next[pid] = oid;
      }
      setUserPollVotes(next);
    });
    return () => {
      active = false;
    };
  }, [polls, user?.uid]);

  // Check AI helpdesk status when tab opens
  useEffect(() => {
    if (activeTab !== 'helpdesk' || aiStatus) return;
    fetchMultiProviderAiStatus().then((st) => {
      if (!st) {
        setAiStatus({
          configured: false,
          message: 'Could not reach the server AI status endpoint.',
        });
        return;
      }
      const gem = st.providers?.gemini?.configured;
      const cf = st.providers?.cloudflareWorkersAi?.configured;
      if (gem || cf) {
        setAiStatus({
          configured: true,
          activeProvider: gem ? 'Gemini' : 'Cloudflare Workers AI',
          message: `Connected via ${gem ? 'Gemini' : 'Cloudflare Workers AI'}.`,
        });
      } else {
        setAiStatus({
          configured: false,
          message:
            'No AI provider key is configured yet. Add GEMINI_API_KEY or Cloudflare Workers AI credentials in Settings > Secrets to enable live AI answers.',
        });
      }
    });
  }, [activeTab, aiStatus]);

  // Cleanup camera stream on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const qrUrl = useMemo(() => {
    const params = new URLSearchParams({
      register: '1',
      category: qrCategory,
    });
    if (qrWard.trim()) params.set('ward', qrWard.trim());
    return `${window.location.origin}/?${params.toString()}`;
  }, [qrCategory, qrWard]);

  const stopCameraScan = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScanning(false);
  };

  const startQrScan = async () => {
    const BarcodeDetectorCtor = (
      window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => {
          detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
        };
      }
    ).BarcodeDetector;

    if (!BarcodeDetectorCtor || !navigator.mediaDevices?.getUserMedia) {
      showToast(
        'Camera QR scanning is not supported in this browser. Open a CIVIX QR link directly or register below.',
        'info'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setScanning(true);
      window.setTimeout(async () => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
          const scanLoop = async () => {
            if (!streamRef.current || !videoRef.current) return;
            try {
              const codes = await detector.detect(videoRef.current);
              if (codes.length > 0 && codes[0].rawValue) {
                const raw = codes[0].rawValue;
                stopCameraScan();
                try {
                  const u = new URL(raw);
                  const cat = u.searchParams.get('category') as ComplaintCategory | null;
                  const ward = u.searchParams.get('ward') || undefined;
                  const loc = u.searchParams.get('location') || undefined;
                  openNewComplaintWithPrefill({
                    category: cat && COMPLAINT_CATEGORIES.includes(cat) ? cat : undefined,
                    ward,
                    location: loc,
                    isEmergency: u.searchParams.get('emergency') === '1',
                  });
                  showToast('QR code scanned. Prefilled complaint form.');
                } catch {
                  showToast('Scanned QR code does not match a CIVIX registration URL.', 'error');
                }
                return;
              }
            } catch {
              // ignore transient frame errors
            }
            window.setTimeout(scanLoop, 450);
          };
          void scanLoop();
        }
      }, 150);
    } catch {
      showToast('Camera permission denied. Use manual complaint registration.', 'error');
      setScanning(false);
    }
  };

  const handleSaveLocation = async (e: FormEvent) => {
    e.preventDefault();
    if (!user?.uid || !locLabel.trim() || !locAddress.trim()) return;
    await addSavedLocation(user.uid, {
      label: locLabel,
      address: locAddress,
      ward: locWard,
    });
    setLocLabel('');
    setLocAddress('');
    showToast('Saved complaint location.');
  };

  const handleCreatePoll = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !pollTitle.trim()) return;
    try {
      await createCommunityPoll(profile, {
        title: pollTitle,
        description: pollDesc,
        category: 'Community',
        ward: pollWard,
        options: pollOpts,
      });
      setPollTitle('');
      setPollDesc('');
      setPollOpts(['', '', '']);
      showToast('Community poll published.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create poll.', 'error');
    }
  };

  const handleVote = async (pollId: string, optionId: string) => {
    if (!user?.uid) return;
    try {
      await castPollVote(pollId, optionId, user.uid);
      setUserPollVotes((prev) => ({ ...prev, [pollId]: optionId }));
      showToast('Vote recorded.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not submit vote.', 'error');
    }
  };

  const handleCreateSuggestion = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !sugTitle.trim() || !sugDesc.trim()) return;
    await createPublicSuggestion(profile, {
      title: sugTitle,
      description: sugDesc,
      category: sugCat,
      ward: sugWard,
    });
    setSugTitle('');
    setSugDesc('');
    showToast('Public suggestion posted.');
  };

  const handlePublishNotice = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !noticeTitle.trim() || !noticeBody.trim()) return;
    await publishCivicNotice(profile, {
      title: noticeTitle,
      body: noticeBody,
      department: noticeDept,
      ward: noticeWard,
      severity: noticeSeverity,
      pinned: noticePinned,
    });
    setNoticeTitle('');
    setNoticeBody('');
    setNoticePinned(false);
    showToast('Civic notice published.');
  };

  const handleSaveAsset = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !assetName.trim()) return;
    await saveInfrastructureAsset(profile, {
      assetCode: assetCode.trim() || `AST-${Date.now().toString().slice(-4)}`,
      name: assetName,
      assetType,
      department: DEPARTMENT_BY_CATEGORY[assetCategoryMatch(assetType)],
      ward: assetWard || 'General',
      location: assetLocation,
      condition: assetCondition,
      lastInspectedDate: new Date().toISOString().slice(0, 10),
      notes: assetNotes,
    });
    setAssetCode('');
    setAssetName('');
    setAssetLocation('');
    setAssetNotes('');
    showToast('Infrastructure asset saved.');
  };

  const handleAskHelpdesk = async (e: FormEvent) => {
    e.preventDefault();
    const prompt = helpInput.trim();
    if (!prompt || helpBusy) return;
    setHelpHistory((prev) => [...prev, { role: 'user', text: prompt }]);
    setHelpInput('');
    setHelpBusy(true);
    try {
      const res = await runAiAssist({
        task: 'helpdesk',
        input: prompt,
        context: { ward: profile?.ward || undefined },
      });
      if (res.ok) {
        setHelpHistory((prev) => [
          ...prev,
          { role: 'assistant', text: res.text, meta: `${res.provider} · ${res.model}` },
        ]);
      } else {
        setHelpHistory((prev) => [
          ...prev,
          {
            role: 'assistant',
            text:
              res.error ||
              'AI helpdesk is currently unavailable. Please refer to the Service Directory tab or open a Support Ticket.',
          },
        ]);
      }
    } finally {
      setHelpBusy(false);
    }
  };

  const filteredSuggestions = useMemo(
    () =>
      suggestions
        .filter((s) => sugFilter === 'All' || s.status === sugFilter)
        .sort((a, b) => b.voteCount - a.voteCount || b.createdAtMs - a.createdAtMs),
    [suggestions, sugFilter]
  );

  const filteredAssets = useMemo(
    () => assets.filter((a) => assetFilter === 'All' || a.assetType === assetFilter),
    [assets, assetFilter]
  );

  const resolvedPublishCandidates = useMemo(
    () =>
      complaints.filter(
        (c) =>
          c.status === 'Resolved' &&
          !gallery.some((g) => g.id === c.id)
      ),
    [complaints, gallery]
  );

  const tabs: Array<{ id: HubTab; label: string; icon: typeof QrCode }> = [
    { id: 'tools', label: 'Citizen Tools', icon: QrCode },
    { id: 'polls', label: 'Community Polls', icon: Vote },
    { id: 'suggestions', label: 'Suggestions & Voting', icon: Lightbulb },
    { id: 'notices', label: 'Notice Board', icon: Megaphone },
    { id: 'infrastructure', label: 'Infrastructure', icon: Wrench },
    { id: 'gallery', label: 'Resolution Gallery', icon: Images },
    { id: 'directory', label: 'Service Directory', icon: BookOpen },
    { id: 'helpdesk', label: 'AI Helpdesk', icon: Bot },
  ];

  const inputCls =
    'w-full rounded-lg border border-[#dfd8ef] dark:border-[#393259] bg-white dark:bg-[#19152b] px-3 py-2 text-[13px] text-[#1b1734] dark:text-[#f2effa] placeholder:text-[#8b84a4] focus:outline-none focus:ring-2 focus:ring-[#5b32b8]/40';

  return (
    <div className="space-y-4">
      <section className="civix-card rounded-xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11.5px] font-semibold text-[#5b32b8] dark:text-[#c4b5fd]">
              Smart Community Hub
            </p>
            <h1 className="font-display text-[20px] font-semibold text-[#1b1734] dark:text-[#f2effa] mt-0.5">
              Citizen Services &amp; Community Participation
            </h1>
            <p className="text-[13px] text-[#5c5477] dark:text-[#b4acd0] mt-1">
              Access QR intake, emergency reporting, saved locations, polls, civic notices, infrastructure status, and verified resolutions.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              openNewComplaintWithPrefill({
                isEmergency: true,
                priority: 'Urgent',
                category: 'Public Safety',
              })
            }
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#be123c] hover:bg-[#9f1239] text-white text-[12.5px] font-medium cursor-pointer shrink-0"
          >
            <AlertTriangle className="w-4 h-4" strokeWidth={1.75} />
            Emergency Civic Report
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[#efebf7] dark:border-[#2e2849] pt-3.5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#5b32b8] text-white'
                    : 'bg-[#f4f1fa] dark:bg-[#24203c] text-[#3c3558] dark:text-[#d0c8ea] hover:bg-[#eae4f6] dark:hover:bg-[#2f2a4f]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 1. CITIZEN TOOLS: QR Registration + Emergency + Saved Locations */}
      {activeTab === 'tools' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-6 civix-card rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <QrCode className="w-4 h-4 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
              <h2 className="font-display text-[15px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
                QR Code Complaint Registration
              </h2>
            </div>
            <p className="text-[12.5px] text-[#5c5477] dark:text-[#b4acd0]">
              Generate a scannable poster QR code that pre-fills ward and category, or scan an existing civic QR poster with your camera.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11.5px] font-medium text-[#5c5477] dark:text-[#b4acd0] mb-1">
                  Category
                </label>
                <select
                  value={qrCategory}
                  onChange={(e) => setQrCategory(e.target.value as ComplaintCategory)}
                  className={inputCls}
                >
                  {COMPLAINT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11.5px] font-medium text-[#5c5477] dark:text-[#b4acd0] mb-1">
                  Ward / Zone (optional)
                </label>
                <input
                  value={qrWard}
                  onChange={(e) => setQrWard(e.target.value)}
                  placeholder="e.g. Ward 12"
                  className={inputCls}
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[12.5px] font-medium cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5" strokeWidth={1.75} />
                Generate QR Poster
              </button>
              {!scanning ? (
                <button
                  type="button"
                  onClick={() => void startQrScan()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#dfd8ef] dark:border-[#393259] bg-white dark:bg-[#231f3a] text-[12.5px] font-medium text-[#312b4a] dark:text-[#dcd6ef] hover:bg-[#f4f1fa] dark:hover:bg-[#2d274a] cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" strokeWidth={1.75} />
                  Scan QR with Camera
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCameraScan}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 text-white text-[12.5px] font-medium cursor-pointer"
                >
                  Stop Scanner
                </button>
              )}
            </div>
            {scanning && (
              <div className="rounded-lg overflow-hidden border border-[#dfd8ef] dark:border-[#393259] bg-black">
                <video ref={videoRef} className="w-full max-h-[220px] object-cover" playsInline muted />
              </div>
            )}

            <div className="pt-3 border-t border-[#efebf7] dark:border-[#2e2849]">
              <p className="text-[12px] font-semibold text-[#1b1734] dark:text-[#f2effa] mb-2">
                Quick Category Filing
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { label: 'Water Supply', cat: 'Water & Drainage' as ComplaintCategory, icon: Droplets },
                    { label: 'Streetlights', cat: 'Street Lighting' as ComplaintCategory, icon: Lightbulb },
                    { label: 'Waste Collection', cat: 'Sanitation & Waste' as ComplaintCategory, icon: Trash2 },
                    { label: 'Road Maintenance', cat: 'Roads & Infrastructure' as ComplaintCategory, icon: Wrench },
                  ] as const
                ).map(({ label, cat, icon: Icon }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => openNewComplaintWithPrefill({ category: cat })}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#f7f5fc] dark:bg-[#221e38] hover:bg-[#efeaf9] dark:hover:bg-[#2c2648] border border-[#e6e1f1] dark:border-[#342e52] text-[12.5px] font-medium text-[#2d2549] dark:text-[#e4def4] cursor-pointer"
                  >
                    <Icon className="w-3.5 h-3.5 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="lg:col-span-6 civix-card rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
              <h2 className="font-display text-[15px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
                Saved Complaint Locations
              </h2>
            </div>

            <form onSubmit={(e) => void handleSaveLocation(e)} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                value={locLabel}
                onChange={(e) => setLocLabel(e.target.value)}
                placeholder="Label (Home, Office)"
                className={inputCls}
                required
              />
              <input
                value={locAddress}
                onChange={(e) => setLocAddress(e.target.value)}
                placeholder="Street address / landmark"
                className={inputCls}
                required
              />
              <input
                value={locWard}
                onChange={(e) => setLocWard(e.target.value)}
                placeholder="Ward"
                className={inputCls}
              />
              <button
                type="submit"
                className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[12.5px] font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                Save Location
              </button>
            </form>

            {savedLocations.length === 0 ? (
              <p className="py-6 text-center text-[12.5px] text-[#756e8f] dark:text-[#a8a0c2] rounded-lg bg-[#f8f6fc] dark:bg-[#221e38] border border-dashed border-[#dad3eb] dark:border-[#3a335c]">
                No saved locations yet. Add frequent places to file complaints faster.
              </p>
            ) : (
              <div className="divide-y divide-[#efebf7] dark:divide-[#2e2849]">
                {savedLocations.map((loc) => (
                  <div key={loc.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
                        {loc.label} {loc.ward ? <span className="text-[11px] font-normal text-[#6d6687] dark:text-[#a8a0c2]">· {loc.ward}</span> : null}
                      </p>
                      <p className="text-[12px] text-[#5c5477] dark:text-[#b4acd0] truncate">{loc.address}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          openNewComplaintWithPrefill({
                            location: loc.address,
                            ward: loc.ward,
                            latitude: loc.latitude,
                            longitude: loc.longitude,
                          })
                        }
                        className="px-2.5 py-1 rounded-md bg-[#f4f1fa] dark:bg-[#2b2548] text-[11.5px] font-medium text-[#5b32b8] dark:text-[#d6c9ff] hover:bg-[#eae4f6] cursor-pointer"
                      >
                        File Here
                      </button>
                      <button
                        type="button"
                        aria-label="Remove saved location"
                        onClick={() => void deleteSavedLocation(loc.id)}
                        className="p-1.5 rounded-md text-[#756e8f] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* 2. COMMUNITY POLLS */}
      {activeTab === 'polls' && (
        <div className="space-y-4">
          {isOfficerOrAdmin && (
            <form onSubmit={(e) => void handleCreatePoll(e)} className="civix-card rounded-xl p-5 space-y-3">
              <h2 className="font-display text-[14.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
                Publish Community Poll
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  value={pollTitle}
                  onChange={(e) => setPollTitle(e.target.value)}
                  placeholder="Poll question"
                  className={`sm:col-span-2 ${inputCls}`}
                  required
                />
                <input
                  value={pollWard}
                  onChange={(e) => setPollWard(e.target.value)}
                  placeholder="All Wards or Ward #"
                  className={inputCls}
                />
              </div>
              <input
                value={pollDesc}
                onChange={(e) => setPollDesc(e.target.value)}
                placeholder="Brief context for residents (optional)"
                className={inputCls}
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {pollOpts.map((opt, idx) => (
                  <input
                    key={idx}
                    value={opt}
                    onChange={(e) =>
                      setPollOpts((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                    }
                    placeholder={`Option ${idx + 1}${idx < 2 ? ' (required)' : ''}`}
                    className={inputCls}
                    required={idx < 2}
                  />
                ))}
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[12.5px] font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                Create Poll
              </button>
            </form>
          )}

          {polls.length === 0 ? (
            <div className="civix-card rounded-xl p-10 text-center text-[13px] text-[#756e8f] dark:text-[#a8a0c2]">
              No community polls published yet. Municipal consultations will appear here when launched.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {polls.map((poll) => {
                const myChoice = userPollVotes[poll.id];
                return (
                  <article key={poll.id} className="civix-card rounded-xl p-5 flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold text-[#5b32b8] dark:text-[#c4b5fd]">
                          {poll.ward} · {poll.status}
                        </span>
                        <h3 className="font-display text-[15px] font-semibold text-[#1b1734] dark:text-[#f2effa] mt-0.5">
                          {poll.title}
                        </h3>
                        {poll.description && (
                          <p className="text-[12.5px] text-[#5c5477] dark:text-[#b4acd0] mt-1">
                            {poll.description}
                          </p>
                        )}
                      </div>
                      {isOfficerOrAdmin && (
                        <button
                          type="button"
                          onClick={() =>
                            void togglePollStatus(poll.id, poll.status === 'Active' ? 'Closed' : 'Active')
                          }
                          className="text-[11.5px] px-2.5 py-1 rounded-md border border-[#dfd8ef] dark:border-[#393259] text-[#4c4566] dark:text-[#c2b9da] cursor-pointer shrink-0"
                        >
                          {poll.status === 'Active' ? 'Close' : 'Reopen'}
                        </button>
                      )}
                    </div>
                    <div className="space-y-2">
                      {poll.options.map((opt) => {
                        const pct =
                          poll.totalVotes > 0 ? Math.round((opt.votes / poll.totalVotes) * 100) : 0;
                        const picked = myChoice === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={Boolean(myChoice) || poll.status !== 'Active'}
                            onClick={() => void handleVote(poll.id, opt.id)}
                            className={`w-full text-left rounded-lg border px-3 py-2 relative overflow-hidden transition-colors ${
                              picked
                                ? 'border-[#5b32b8] bg-[#f4effc] dark:bg-violet-950/40'
                                : 'border-[#e6e1f1] dark:border-[#342e52] bg-[#faf9fd] dark:bg-[#221e38] hover:border-[#5b32b8]/60'
                            } ${myChoice || poll.status !== 'Active' ? 'cursor-default' : 'cursor-pointer'}`}
                          >
                            <div
                              className="absolute inset-y-0 left-0 bg-[#5b32b8]/10 dark:bg-[#8b5cf6]/20"
                              style={{ width: `${myChoice || poll.status === 'Closed' ? pct : 0}%` }}
                            />
                            <div className="relative flex items-center justify-between text-[12.5px]">
                              <span className="font-medium text-[#1b1734] dark:text-[#f2effa]">
                                {opt.text}
                              </span>
                              <span className="text-[11.5px] tabular-nums text-[#5c5477] dark:text-[#b4acd0]">
                                {myChoice || poll.status === 'Closed' ? `${opt.votes} (${pct}%)` : 'Vote'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11.5px] text-[#756e8f] dark:text-[#9c94b8] tabular-nums">
                      {poll.totalVotes} total vote(s) · By {poll.createdByName}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3. PUBLIC SUGGESTIONS & VOTING */}
      {activeTab === 'suggestions' && (
        <div className="space-y-4">
          <form onSubmit={(e) => void handleCreateSuggestion(e)} className="civix-card rounded-xl p-5 space-y-3">
            <h2 className="font-display text-[14.5px] font-semibold text-[#1b1734] dark:text-[#f2effa] flex items-center gap-2">
              <MessageSquarePlus className="w-4 h-4 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
              Submit Public Suggestion
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                value={sugTitle}
                onChange={(e) => setSugTitle(e.target.value)}
                placeholder="Suggestion title"
                className={inputCls}
                required
              />
              <select
                value={sugCat}
                onChange={(e) => setSugCat(e.target.value as ComplaintCategory)}
                className={inputCls}
              >
                {COMPLAINT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                value={sugWard}
                onChange={(e) => setSugWard(e.target.value)}
                placeholder="Ward or All Wards"
                className={inputCls}
              />
            </div>
            <textarea
              value={sugDesc}
              onChange={(e) => setSugDesc(e.target.value)}
              rows={2}
              placeholder="Describe the civic improvement you propose..."
              className={inputCls}
              required
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[12.5px] font-medium cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" strokeWidth={1.75} />
              Post Suggestion
            </button>
          </form>

          <div className="flex flex-wrap gap-1.5">
            {(['All', 'Open', 'Under Review', 'Planned', 'Completed'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSugFilter(s)}
                className={`px-3 py-1 rounded-md text-[12px] font-medium cursor-pointer ${
                  sugFilter === s
                    ? 'bg-[#5b32b8] text-white'
                    : 'bg-white dark:bg-[#211d36] border border-[#e6e1f1] dark:border-[#342e52] text-[#4c4566] dark:text-[#c2b9da]'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          {filteredSuggestions.length === 0 ? (
            <div className="civix-card rounded-xl p-10 text-center text-[13px] text-[#756e8f] dark:text-[#a8a0c2]">
              No public suggestions recorded yet for this filter.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredSuggestions.map((s) => (
                <article key={s.id} className="civix-card rounded-xl p-4 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
                      <span className="text-[#5b32b8] dark:text-[#c4b5fd]">{s.category}</span>
                      <span className="text-[#8b84a4]">·</span>
                      <span className="text-[#5c5477] dark:text-[#b4acd0]">{s.ward}</span>
                      <span className="px-2 py-0.5 rounded bg-[#f4f1fa] dark:bg-[#2b2548] text-[#3a2378] dark:text-[#d6c9ff]">
                        {s.status}
                      </span>
                    </div>
                    <h3 className="text-[14px] font-semibold text-[#1b1734] dark:text-[#f2effa] mt-1">
                      {s.title}
                    </h3>
                    <p className="text-[12.5px] text-[#544c6e] dark:text-[#c2b9da] mt-1">{s.description}</p>
                    <p className="text-[11px] text-[#756e8f] dark:text-[#9c94b8] mt-1.5">
                      Suggested by {s.authorName}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (!user?.uid) return;
                        void toggleSuggestionVote(s.id, user.uid).catch((err) =>
                          showToast(err instanceof Error ? err.message : 'Vote failed.', 'error')
                        );
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#dfd8ef] dark:border-[#393259] bg-[#f8f6fc] dark:bg-[#25203e] hover:border-[#5b32b8] text-[12.5px] font-semibold text-[#1b1734] dark:text-[#f2effa] tabular-nums cursor-pointer"
                    >
                      <ThumbsUp className="w-3.5 h-3.5 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
                      {s.voteCount}
                    </button>
                    {isOfficerOrAdmin && (
                      <select
                        value={s.status}
                        onChange={(e) =>
                          void updateSuggestionStatus(s.id, e.target.value as PublicSuggestion['status'])
                        }
                        className="rounded-md border border-[#dfd8ef] dark:border-[#393259] bg-white dark:bg-[#19152b] px-2 py-1 text-[11px] text-[#1b1734] dark:text-[#f2effa]"
                      >
                        <option value="Open">Open</option>
                        <option value="Under Review">Under Review</option>
                        <option value="Planned">Planned</option>
                        <option value="Completed">Completed</option>
                      </select>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. DIGITAL CIVIC NOTICE BOARD */}
      {activeTab === 'notices' && (
        <div className="space-y-4">
          {isOfficerOrAdmin && (
            <form onSubmit={(e) => void handlePublishNotice(e)} className="civix-card rounded-xl p-5 space-y-3">
              <h2 className="font-display text-[14.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
                Publish Civic Notice
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <input
                  value={noticeTitle}
                  onChange={(e) => setNoticeTitle(e.target.value)}
                  placeholder="Notice headline"
                  className={`sm:col-span-2 ${inputCls}`}
                  required
                />
                <select
                  value={noticeDept}
                  onChange={(e) => setNoticeDept(e.target.value)}
                  className={inputCls}
                >
                  {MUNICIPAL_DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  value={noticeSeverity}
                  onChange={(e) => setNoticeSeverity(e.target.value as CivicNotice['severity'])}
                  className={inputCls}
                >
                  <option value="Info">Info</option>
                  <option value="Advisory">Advisory</option>
                  <option value="Urgent">Urgent</option>
                </select>
              </div>
              <textarea
                value={noticeBody}
                onChange={(e) => setNoticeBody(e.target.value)}
                rows={2}
                placeholder="Write the official municipal advisory..."
                className={inputCls}
                required
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <input
                    value={noticeWard}
                    onChange={(e) => setNoticeWard(e.target.value)}
                    placeholder="All Wards or Ward #"
                    className="rounded-lg border border-[#dfd8ef] dark:border-[#393259] bg-white dark:bg-[#19152b] px-3 py-1.5 text-[12.5px] text-[#1b1734] dark:text-[#f2effa]"
                  />
                  <label className="inline-flex items-center gap-1.5 text-[12.5px] text-[#3c3558] dark:text-[#d0c8ea]">
                    <input
                      type="checkbox"
                      checked={noticePinned}
                      onChange={(e) => setNoticePinned(e.target.checked)}
                    />
                    Pin to top
                  </label>
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[12.5px] font-medium cursor-pointer"
                >
                  <Megaphone className="w-3.5 h-3.5" strokeWidth={1.75} />
                  Publish Notice
                </button>
              </div>
            </form>
          )}

          {notices.length === 0 ? (
            <div className="civix-card rounded-xl p-10 text-center text-[13px] text-[#756e8f] dark:text-[#a8a0c2]">
              No civic notices published yet. Official service advisories will appear here.
            </div>
          ) : (
            <div className="space-y-3">
              {notices.map((n) => (
                <article
                  key={n.id}
                  className={`civix-card rounded-xl p-4 border-l-4 ${
                    n.severity === 'Urgent'
                      ? 'border-l-rose-600'
                      : n.severity === 'Advisory'
                        ? 'border-l-amber-500'
                        : 'border-l-[#5b32b8]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                        {n.pinned && (
                          <span className="inline-flex items-center gap-1 text-[#5b32b8] dark:text-[#c4b5fd]">
                            <Pin className="w-3 h-3" strokeWidth={2} /> Pinned
                          </span>
                        )}
                        <span
                          className={
                            n.severity === 'Urgent'
                              ? 'text-rose-700 dark:text-rose-300'
                              : n.severity === 'Advisory'
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-[#5b32b8] dark:text-[#c4b5fd]'
                          }
                        >
                          {n.severity}
                        </span>
                        <span className="text-[#8b84a4]">·</span>
                        <span className="text-[#5c5477] dark:text-[#b4acd0]">{n.department}</span>
                        <span className="text-[#8b84a4]">·</span>
                        <span className="text-[#5c5477] dark:text-[#b4acd0]">{n.ward}</span>
                      </div>
                      <h3 className="text-[14.5px] font-semibold text-[#1b1734] dark:text-[#f2effa] mt-1">
                        {n.title}
                      </h3>
                      <p className="text-[13px] text-[#4c4566] dark:text-[#c2b9da] mt-1 leading-relaxed">
                        {n.body}
                      </p>
                      <p className="text-[11px] text-[#756e8f] dark:text-[#9c94b8] mt-2">
                        Published by {n.publishedByName} · {new Date(n.createdAtMs).toLocaleDateString()}
                      </p>
                    </div>
                    {isOfficerOrAdmin && (
                      <button
                        type="button"
                        aria-label="Delete notice"
                        onClick={() => void deleteCivicNotice(n.id)}
                        className="p-1.5 rounded-md text-[#756e8f] hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. INFRASTRUCTURE REGISTRY (Water, Streetlights, Waste, Roads, Drainage) */}
      {activeTab === 'infrastructure' && (
        <div className="space-y-4">
          {isStaff && (
            <form onSubmit={(e) => void handleSaveAsset(e)} className="civix-card rounded-xl p-5 space-y-3">
              <h2 className="font-display text-[14.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
                Register Infrastructure Asset
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <input
                  value={assetCode}
                  onChange={(e) => setAssetCode(e.target.value)}
                  placeholder="Asset code (e.g. SL-104)"
                  className={inputCls}
                />
                <input
                  value={assetName}
                  onChange={(e) => setAssetName(e.target.value)}
                  placeholder="Asset name / stretch"
                  className={`sm:col-span-2 ${inputCls}`}
                  required
                />
                <select
                  value={assetType}
                  onChange={(e) => setAssetType(e.target.value as AssetType)}
                  className={inputCls}
                >
                  {ASSET_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <input
                  value={assetWard}
                  onChange={(e) => setAssetWard(e.target.value)}
                  placeholder="Ward"
                  className={inputCls}
                />
                <input
                  value={assetLocation}
                  onChange={(e) => setAssetLocation(e.target.value)}
                  placeholder="Exact location / landmark"
                  className={inputCls}
                />
                <select
                  value={assetCondition}
                  onChange={(e) =>
                    setAssetCondition(e.target.value as InfrastructureAsset['condition'])
                  }
                  className={inputCls}
                >
                  <option value="Operational">Operational</option>
                  <option value="Needs Maintenance">Needs Maintenance</option>
                  <option value="Under Repair">Under Repair</option>
                  <option value="Critical">Critical</option>
                </select>
                <input
                  value={assetNotes}
                  onChange={(e) => setAssetNotes(e.target.value)}
                  placeholder="Inspection notes"
                  className={inputCls}
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[12.5px] font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                Add Asset
              </button>
            </form>
          )}

          <div className="flex flex-wrap gap-1.5">
            {(['All', ...ASSET_TYPES] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setAssetFilter(t)}
                className={`px-3 py-1 rounded-md text-[12px] font-medium cursor-pointer ${
                  assetFilter === t
                    ? 'bg-[#5b32b8] text-white'
                    : 'bg-white dark:bg-[#211d36] border border-[#e6e1f1] dark:border-[#342e52] text-[#4c4566] dark:text-[#c2b9da]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {filteredAssets.length === 0 ? (
            <div className="civix-card rounded-xl p-10 text-center text-[13px] text-[#756e8f] dark:text-[#a8a0c2]">
              No infrastructure assets registered yet under this category.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredAssets.map((a) => {
                const linkedCount = complaints.filter(
                  (c) =>
                    c.category === assetCategoryMatch(a.assetType) &&
                    (!a.ward || (c.ward && c.ward.toLowerCase() === a.ward.toLowerCase()))
                ).length;
                return (
                  <article key={a.id} className="civix-card rounded-xl p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-semibold text-[#5b32b8] dark:text-[#c4b5fd] tabular-nums">
                          {a.assetCode} · {a.assetType}
                        </p>
                        <h3 className="text-[14px] font-semibold text-[#1b1734] dark:text-[#f2effa] mt-0.5">
                          {a.name}
                        </h3>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-medium shrink-0 ${
                          a.condition === 'Operational'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : a.condition === 'Critical'
                              ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                              : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {a.condition}
                      </span>
                    </div>
                    <p className="text-[12px] text-[#5c5477] dark:text-[#b4acd0]">
                      {a.ward} {a.location ? `· ${a.location}` : ''}
                    </p>
                    <p className="text-[11.5px] text-[#756e8f] dark:text-[#9c94b8] tabular-nums">
                      Last inspected: {a.lastInspectedDate || '—'} · Linked issues: {linkedCount}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 6. PUBLIC RESOLUTION GALLERY (Privacy-Safe) */}
      {activeTab === 'gallery' && (
        <div className="space-y-4">
          {isOfficerOrAdmin && resolvedPublishCandidates.length > 0 && (
            <section className="civix-card rounded-xl p-4 space-y-2.5">
              <p className="text-[12.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
                Publish Resolved Case to Public Gallery (Citizen PII Excluded)
              </p>
              <div className="flex flex-wrap gap-2">
                {resolvedPublishCandidates.slice(0, 6).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() =>
                      void publishToResolutionGallery({
                        id: c.id,
                        complaintRef: c.referenceCode,
                        category: c.category,
                        department: c.department,
                        ward: c.ward || 'General',
                        beforePhotoURL: c.originalPhotoURL || '',
                        afterPhotoURL: '',
                        remarks: c.resolutionRemarks || c.statusSummary,
                      }).then(() => showToast(`${c.referenceCode} published to gallery.`))
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f4f1fa] dark:bg-[#2b2548] text-[12px] font-medium text-[#463087] dark:text-[#d6c9ff] hover:bg-[#eae4f6] cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                    Publish {c.referenceCode}
                  </button>
                ))}
              </div>
            </section>
          )}

          {gallery.length === 0 ? (
            <div className="civix-card rounded-xl p-10 text-center text-[13px] text-[#756e8f] dark:text-[#a8a0c2]">
              No public resolution entries published yet. Verified before-and-after closures will appear here without citizen contact details.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {gallery.map((item) => (
                <article key={item.id} className="civix-card rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="font-semibold text-[#5b32b8] dark:text-[#c4b5fd] tabular-nums">
                      {item.complaintRef}
                    </span>
                    <span className="text-[#5c5477] dark:text-[#b4acd0]">
                      {item.ward} · {item.category}
                    </span>
                  </div>
                  {(item.beforePhotoURL || item.afterPhotoURL) && (
                    <div className="grid grid-cols-2 gap-2">
                      {item.beforePhotoURL && (
                        <img
                          src={item.beforePhotoURL}
                          alt="Before"
                          className="w-full h-36 object-cover rounded-lg border border-[#e6e1f1] dark:border-[#342e52]"
                        />
                      )}
                      {item.afterPhotoURL && (
                        <img
                          src={item.afterPhotoURL}
                          alt="After"
                          className="w-full h-36 object-cover rounded-lg border border-[#e6e1f1] dark:border-[#342e52]"
                        />
                      )}
                    </div>
                  )}
                  <p className="text-[12.5px] text-[#4c4566] dark:text-[#c2b9da]">{item.remarks}</p>
                  <p className="text-[11px] text-[#756e8f] dark:text-[#9c94b8]">
                    {item.department} · Resolved {new Date(item.resolvedAtMs).toLocaleDateString()}
                  </p>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 7. GOVERNMENT SERVICE DIRECTORY (Institutional reference only) */}
      {activeTab === 'directory' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {SERVICE_DIRECTORY.map((svc) => (
            <article key={svc.department} className="civix-card rounded-xl p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-[14.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
                  {svc.department}
                </h3>
                <button
                  type="button"
                  onClick={() => openNewComplaintWithPrefill({ category: svc.intakeCategories[0] })}
                  className="text-[11.5px] font-medium px-2.5 py-1 rounded-md bg-[#f4f1fa] dark:bg-[#2b2548] text-[#5b32b8] dark:text-[#d6c9ff] hover:bg-[#eae4f6] cursor-pointer shrink-0"
                >
                  File Issue
                </button>
              </div>
              <p className="text-[12.5px] text-[#544c6e] dark:text-[#c2b9da]">{svc.scope}</p>
              <p className="text-[11.5px] text-[#5b32b8] dark:text-[#c4b5fd] font-medium">
                SLA Targets: {svc.standardSla}
              </p>
              <p className="text-[11.5px] text-[#756e8f] dark:text-[#9c94b8]">{svc.guidance}</p>
            </article>
          ))}
        </div>
      )}

      {/* 8. AI CITIZEN HELPDESK */}
      {activeTab === 'helpdesk' && (
        <section className="civix-card rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
              <h2 className="font-display text-[15px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
                AI Citizen Helpdesk
              </h2>
            </div>
            {aiStatus && (
              <span
                className={`text-[11.5px] px-2.5 py-1 rounded-md font-medium ${
                  aiStatus.configured
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                }`}
              >
                {aiStatus.configured ? aiStatus.message : 'AI Key Not Configured'}
              </span>
            )}
          </div>

          {aiStatus && !aiStatus.configured && (
            <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 px-4 py-3 text-[12.5px] text-amber-900 dark:text-amber-100">
              {aiStatus.message}
            </div>
          )}

          <div className="min-h-[160px] max-h-[320px] overflow-y-auto space-y-2.5 rounded-lg bg-[#f8f6fc] dark:bg-[#19152b] border border-[#e6e1f1] dark:border-[#342e52] p-3.5">
            {helpHistory.length === 0 ? (
              <p className="text-[12.5px] text-[#756e8f] dark:text-[#a8a0c2]">
                Ask how to file a civic grievance, which department handles an issue, SLA timelines, or how to translate a complaint between Kannada and English.
              </p>
            ) : (
              helpHistory.map((m, i) => (
                <div
                  key={i}
                  className={`rounded-lg px-3.5 py-2.5 text-[12.5px] max-w-[85%] ${
                    m.role === 'user'
                      ? 'ml-auto bg-[#5b32b8] text-white'
                      : 'bg-white dark:bg-[#231f3a] border border-[#e6e1f1] dark:border-[#342e52] text-[#1b1734] dark:text-[#f2effa]'
                  }`}
                >
                  <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
                  {m.meta && (
                    <p className="text-[10.5px] text-[#756e8f] dark:text-[#9c94b8] mt-1">{m.meta}</p>
                  )}
                </div>
              ))
            )}
          </div>

          <form onSubmit={(e) => void handleAskHelpdesk(e)} className="flex gap-2">
            <input
              value={helpInput}
              onChange={(e) => setHelpInput(e.target.value)}
              placeholder="Ask a civic service question..."
              className={`flex-1 ${inputCls}`}
            />
            <button
              type="submit"
              disabled={helpBusy || !helpInput.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[12.5px] font-medium cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" strokeWidth={1.75} />
              {helpBusy ? 'Asking...' : 'Send'}
            </button>
          </form>
        </section>
      )}

      <QrCodeModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        title="QR Code Complaint Registration"
        subtitle={`${qrCategory}${qrWard ? ` · ${qrWard}` : ''}`}
        value={qrUrl}
      />
    </div>
  );
}
