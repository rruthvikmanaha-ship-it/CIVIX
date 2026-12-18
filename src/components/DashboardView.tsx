import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bell,
  BellRing,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Droplets,
  FileCheck2,
  FilePlus2,
  FileText,
  Hourglass,
  Layers,
  Lightbulb,
  MapPin,
  Paperclip,
  SearchCheck,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useCivix } from '../context/CivixContext';
import { useI18n } from '../context/I18nContext';
import { computeComplaintTrends } from '../lib/civicTools';
import { computeSlaStatus } from '../lib/sla';
import {
  formatDateTimeLabel,
  formatRelativeTime,
  getFirstName,
} from '../lib/validation';
import {
  ComplaintStatus,
  SLA_TARGET_DAYS,
  WORKFLOW_STAGES,
} from '../types/civix';
import { CivicHeroIllustration } from './CivicVisuals';
import { CivicIssueHeatmap, ComplaintsOverviewMap } from './ComplaintMap';
import { SlaCountdown } from './SlaCountdown';

function statusBadgeClasses(status: ComplaintStatus): string {
  switch (status) {
    case 'Resolved':
      return 'bg-[#eef8f1] dark:bg-emerald-950/60 text-[#166534] dark:text-emerald-300 border border-[#ccebd6] dark:border-emerald-800/60';
    case 'Rejected':
      return 'bg-[#fef2f2] dark:bg-rose-950/60 text-[#991b1b] dark:text-rose-300 border border-[#fecaca] dark:border-rose-800/60';
    case 'Escalated':
      return 'bg-[#fff1f2] dark:bg-rose-950/70 text-[#9f1239] dark:text-rose-300 border border-[#fecdd3] dark:border-rose-800/60';
    case 'Evidence Uploaded':
      return 'bg-[#eef2ff] dark:bg-indigo-950/60 text-[#3730a3] dark:text-indigo-300 border border-[#d6defe] dark:border-indigo-800/60';
    case 'In Progress':
      return 'bg-[#fdf0f6] dark:bg-pink-950/60 text-[#9d174d] dark:text-pink-300 border border-[#f5d0e1] dark:border-pink-800/60';
    case 'Info Requested':
      return 'bg-[#fff8eb] dark:bg-amber-950/60 text-[#92400e] dark:text-amber-300 border border-[#f3dcb3] dark:border-amber-800/60';
    case 'Under Review':
      return 'bg-[#f3effc] dark:bg-violet-950/60 text-[#4c289f] dark:text-violet-300 border border-[#dfd5f7] dark:border-violet-800/60';
    default:
      return 'bg-[#f1f2f9] dark:bg-slate-800/70 text-[#394169] dark:text-slate-300 border border-[#dce0ee] dark:border-slate-700';
  }
}

export function DashboardView() {
  const {
    user,
    profile,
    loadingData,
    dataError,
    complaints,
    publicIssuePoints,
    staffDirectory,
    notifications,
    activities,
    trackedComplaint,
    setActiveNav,
    setComplaintsFilterStatus,
    openComplaintDetail,
    openNewComplaint,
    openNewComplaintWithPrefill,
    openSupportModal,
    markNotificationRead,
    sendOverdueAlerts,
    triggerAutoEscalation,
  } = useCivix();
  const { t } = useI18n();
  const [sendingAlerts, setSendingAlerts] = useState(false);
  const [runningEscalation, setRunningEscalation] = useState(false);
  const [mapView, setMapView] = useState<'heatmap' | 'pins'>('heatmap');

  const firstName = getFirstName(profile?.displayName || user?.displayName || 'User');
  const isStaff = profile?.role === 'officer' || profile?.role === 'super_admin';

  const overdueComplaints = useMemo(
    () => complaints.filter((c) => computeSlaStatus(c).isOverdue),
    [complaints]
  );

  const approachingCount = useMemo(
    () => complaints.filter((c) => computeSlaStatus(c).tone === 'warning').length,
    [complaints]
  );

  const stats = useMemo(() => {
    const total = complaints.length;
    const pending = complaints.filter(
      (c) => c.status === 'Registered' || c.status === 'Info Requested'
    ).length;
    const underReview = complaints.filter((c) => c.status === 'Under Review').length;
    const inProgress = complaints.filter(
      (c) => c.status === 'In Progress' || c.status === 'Evidence Uploaded'
    ).length;
    const escalated = complaints.filter((c) => c.status === 'Escalated').length;
    const resolvedList = complaints.filter((c) => c.status === 'Resolved');
    const resolved = resolvedList.length;

    const daysValues = resolvedList
      .map((c) => c.resolutionDays)
      .filter((d) => typeof d === 'number' && d > 0);
    const avgDays =
      daysValues.length > 0
        ? `${(daysValues.reduce((a, b) => a + b, 0) / daysValues.length).toFixed(1)} days`
        : '—';

    const metSlaCount = resolvedList.filter((c) => {
      const target = SLA_TARGET_DAYS[c.priority] ?? 3;
      const elapsed =
        c.resolutionDays > 0
          ? c.resolutionDays
          : c.resolvedAtMs
            ? Math.max(0.1, (c.resolvedAtMs - c.registeredAtMs) / (1000 * 60 * 60 * 24))
            : target;
      return elapsed <= target;
    }).length;
    const slaPct =
      resolved > 0 ? `${Math.round((metSlaCount / resolved) * 100)}%` : '—';

    return {
      total,
      pending,
      underReview,
      inProgress,
      escalated,
      resolved,
      avgDays,
      slaPct,
      metSlaCount,
      overdueActive: overdueComplaints.length,
    };
  }, [complaints, overdueComplaints.length]);

  const departmentStats = useMemo(() => {
    const buckets: Record<
      string,
      { department: string; total: number; active: number; resolved: number; escalated: number }
    > = {};
    for (const c of complaints) {
      const dept = c.department || 'Unassigned';
      const entry = buckets[dept] || {
        department: dept,
        total: 0,
        active: 0,
        resolved: 0,
        escalated: 0,
      };
      entry.total += 1;
      if (c.status === 'Resolved') entry.resolved += 1;
      else if (c.status === 'Escalated') entry.escalated += 1;
      else if (c.status !== 'Rejected') entry.active += 1;
      buckets[dept] = entry;
    }
    return Object.values(buckets).sort((a, b) => b.total - a.total);
  }, [complaints]);

  const officerWorkload = useMemo(() => {
    const buckets: Record<
      string,
      { uid: string; name: string; department: string; active: number; escalated: number; resolved: number }
    > = {};

    for (const staff of staffDirectory) {
      if (staff.active && staff.role === 'officer') {
        buckets[staff.uid] = {
          uid: staff.uid,
          name: staff.displayName,
          department: staff.department,
          active: 0,
          escalated: 0,
          resolved: 0,
        };
      }
    }

    for (const c of complaints) {
      if (!c.assignedOfficerId) continue;
      const existing = buckets[c.assignedOfficerId] || {
        uid: c.assignedOfficerId,
        name: c.assignedOfficerName || 'Assigned Officer',
        department: c.department,
        active: 0,
        escalated: 0,
        resolved: 0,
      };
      if (c.status === 'Resolved') existing.resolved += 1;
      else if (c.status === 'Escalated') existing.escalated += 1;
      else if (c.status !== 'Rejected') existing.active += 1;
      buckets[c.assignedOfficerId] = existing;
    }

    return Object.values(buckets).sort(
      (a, b) => b.active + b.escalated - (a.active + a.escalated) || a.name.localeCompare(b.name)
    );
  }, [complaints, staffDirectory]);

  const feedbackSummary = useMemo(() => {
    const rated = complaints
      .filter((c) => typeof c.citizenRating === 'number' && c.citizenRating >= 1)
      .sort((a, b) => (b.feedbackAtMs ?? b.updatedAtMs) - (a.feedbackAtMs ?? a.updatedAtMs));
    const avgRating =
      rated.length > 0
        ? (rated.reduce((sum, c) => sum + (c.citizenRating ?? 0), 0) / rated.length).toFixed(1)
        : null;
    return { count: rated.length, avgRating, recent: rated.slice(0, 3) };
  }, [complaints]);

  const trendSummary = useMemo(() => computeComplaintTrends(complaints), [complaints]);

  const handleKpiClick = (filter: 'All' | ComplaintStatus) => {
    setComplaintsFilterStatus(filter);
    setActiveNav('complaints');
  };

  const handleSendAlerts = async () => {
    setSendingAlerts(true);
    try {
      await sendOverdueAlerts(overdueComplaints);
    } finally {
      setSendingAlerts(false);
    }
  };

  const handleRunAutoEscalation = async () => {
    setRunningEscalation(true);
    try {
      await triggerAutoEscalation();
    } finally {
      setRunningEscalation(false);
    }
  };

  const recentNotifications = notifications.slice(0, 4);
  const recentActivities = activities.slice(0, 4);

  const trackSegmentWidth = useMemo(() => {
    if (!trackedComplaint) return 0;
    if (trackedComplaint.status === 'Resolved') return 100;
    return Math.min(100, Math.round((trackedComplaint.stageIndex / 3) * 100));
  }, [trackedComplaint]);

  const stageTimestamps = useMemo(() => {
    if (!trackedComplaint) return [null, null, null, null];
    return [
      trackedComplaint.registeredAtMs,
      trackedComplaint.reviewAcceptedAtMs,
      trackedComplaint.inProgressAtMs || trackedComplaint.evidenceUploadedAtMs,
      trackedComplaint.resolvedAtMs,
    ];
  }, [trackedComplaint]);

  const kpiCards = [
    {
      label: t('kpi.total'),
      value: String(stats.total),
      icon: FileText,
      iconBg: 'bg-[#f1ecfb] dark:bg-violet-950/60 text-[#5b32b8] dark:text-violet-300',
      onClick: () => handleKpiClick('All'),
    },
    {
      label: t('kpi.pending'),
      value: String(stats.pending),
      icon: Hourglass,
      iconBg: 'bg-[#f3f4fa] dark:bg-slate-800 text-[#454f7a] dark:text-slate-300',
      onClick: () => handleKpiClick('Registered'),
    },
    {
      label: t('kpi.underReview'),
      value: String(stats.underReview),
      icon: SearchCheck,
      iconBg: 'bg-[#f3effc] dark:bg-purple-950/60 text-[#5b32b8] dark:text-purple-300',
      onClick: () => handleKpiClick('Under Review'),
    },
    {
      label: t('kpi.inProgress'),
      value: String(stats.inProgress),
      icon: Clock,
      iconBg: 'bg-[#fdf1f7] dark:bg-pink-950/60 text-[#a6235e] dark:text-pink-300',
      onClick: () => handleKpiClick('In Progress'),
    },
    {
      label: t('kpi.resolved'),
      value: String(stats.resolved),
      icon: CheckCircle2,
      iconBg: 'bg-[#ecf7f0] dark:bg-emerald-950/60 text-[#1a7a42] dark:text-emerald-300',
      onClick: () => handleKpiClick('Resolved'),
    },
    {
      label: t('kpi.escalated'),
      value: String(stats.escalated),
      icon: AlertTriangle,
      iconBg: 'bg-[#fff1f2] dark:bg-rose-950/60 text-[#be123c] dark:text-rose-300',
      onClick: () => handleKpiClick('Escalated'),
    },
    {
      label: t('kpi.avgTime'),
      value: stats.avgDays,
      icon: Calendar,
      iconBg: 'bg-[#eef0fb] dark:bg-indigo-950/60 text-[#4550b5] dark:text-indigo-300',
      onClick: () => setActiveNav('cases'),
    },
    {
      label: t('kpi.sla'),
      value: stats.slaPct,
      sublabel:
        stats.overdueActive > 0
          ? `${stats.overdueActive} overdue`
          : stats.resolved > 0
            ? `${stats.metSlaCount}/${stats.resolved} on time`
            : undefined,
      icon: ShieldCheck,
      iconBg: 'bg-[#f5effc] dark:bg-violet-950/60 text-[#5b32b8] dark:text-violet-300',
      onClick: () => setActiveNav('cases'),
    },
  ];

  return (
    <div className="space-y-3.5">
      {dataError && (
        <div className="rounded-lg bg-[#fef2f2] dark:bg-rose-950/60 border border-[#fecaca] dark:border-rose-800 px-4 py-2.5 flex items-center gap-2 text-[13px] text-[#991b1b] dark:text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
          <span>{dataError}</span>
        </div>
      )}

      {/* Overdue SLA Alert Banner */}
      {stats.overdueActive > 0 && (
        <div className="rounded-xl bg-[#fff1f2] dark:bg-rose-950/50 border border-[#fecdd3] dark:border-rose-800/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-[13px] text-[#9f1239] dark:text-rose-200">
            <AlertTriangle className="w-4 h-4 text-[#be123c] dark:text-rose-400 shrink-0" strokeWidth={1.75} />
            <span className="font-medium tabular-nums">
              <strong>{stats.overdueActive}</strong> {t('dashboard.overdueAlert')}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isStaff && (
              <>
                <button
                  type="button"
                  disabled={runningEscalation}
                  onClick={() => void handleRunAutoEscalation()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-rose-900/50 border border-[#fecdd3] dark:border-rose-700 text-[12px] font-medium text-[#9f1239] dark:text-rose-100 hover:bg-rose-50 dark:hover:bg-rose-900 cursor-pointer disabled:opacity-60"
                >
                  <ShieldAlert className="w-3.5 h-3.5" strokeWidth={1.75} />
                  {runningEscalation ? 'Escalating...' : 'Run Auto-Escalation'}
                </button>
                <button
                  type="button"
                  disabled={sendingAlerts}
                  onClick={() => void handleSendAlerts()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-rose-900/50 border border-[#fecdd3] dark:border-rose-700 text-[12px] font-medium text-[#9f1239] dark:text-rose-100 hover:bg-rose-50 dark:hover:bg-rose-900 cursor-pointer disabled:opacity-60"
                >
                  <BellRing className="w-3.5 h-3.5" strokeWidth={1.75} />
                  {sendingAlerts ? 'Sending...' : 'Send SLA Alert'}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setComplaintsFilterStatus('All');
                setActiveNav('complaints');
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#be123c] hover:bg-[#9f1239] text-white text-[12px] font-medium cursor-pointer"
            >
              <span>{t('dashboard.viewOverdue')}</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      )}

      {/* Approaching SLA Notice when no complaints are overdue yet */}
      {stats.overdueActive === 0 && approachingCount > 0 && isStaff && (
        <div className="rounded-xl bg-[#fff8eb] dark:bg-amber-950/45 border border-[#f3dcb3] dark:border-amber-800/70 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-[12.5px] text-[#92400e] dark:text-amber-200">
            <Clock className="w-4 h-4 text-[#d97706] dark:text-amber-400 shrink-0" strokeWidth={1.75} />
            <span className="font-medium tabular-nums">
              <strong>{approachingCount}</strong>{' '}
              {approachingCount === 1 ? 'complaint is' : 'complaints are'} approaching its SLA deadline.
            </span>
          </div>
          <button
            type="button"
            disabled={runningEscalation}
            onClick={() => void handleRunAutoEscalation()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-amber-900/50 border border-[#f3dcb3] dark:border-amber-700 text-[12px] font-medium text-[#92400e] dark:text-amber-100 hover:bg-amber-50 dark:hover:bg-amber-900 cursor-pointer disabled:opacity-60"
          >
            <BellRing className="w-3.5 h-3.5" strokeWidth={1.75} />
            {runningEscalation ? 'Checking...' : 'Run Auto-Escalation'}
          </button>
        </div>
      )}

      {/* Welcome Banner with Civic Governance Service Illustration */}
      <section className="rounded-xl bg-[#f4effa] dark:bg-gradient-to-r dark:from-[#261f42] dark:to-[#1e1836] border border-[#e3daf1] dark:border-[#372f5c] px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="max-w-[560px]">
          <p className="text-[11.5px] font-semibold text-[#5b32b8] dark:text-[#c4b5fd]">
            {t('banner.kicker')}
          </p>
          <h1 className="font-display text-[20px] sm:text-[22px] font-semibold text-[#1b1734] dark:text-[#f2effa] tracking-[-0.015em] leading-tight mt-1">
            {t('banner.welcome')}, {firstName}
          </h1>
          <p className="text-[13px] text-[#544c6e] dark:text-[#c2b9da] mt-1 leading-relaxed">
            {t('banner.summary')}
          </p>
        </div>

        <div className="hidden sm:flex items-center justify-end shrink-0">
          <CivicHeroIllustration className="w-[300px] lg:w-[340px] h-auto" />
        </div>
      </section>

      {/* 8-Metric Real Database Statistics Grid (4 x 2) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              onClick={card.onClick}
              className="civix-card rounded-xl px-4 py-3 flex items-center gap-3 text-left hover:border-[#cfc4ea] dark:hover:border-[#4c4278] transition-colors cursor-pointer"
            >
              <span
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${card.iconBg}`}
              >
                <Icon className="w-[17px] h-[17px]" strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <p className="text-[11.5px] font-medium text-[#645d7d] dark:text-[#a8a0c2] truncate">
                  {card.label}
                </p>
                {loadingData ? (
                  <div className="h-5 w-10 rounded bg-[#efeaf7] dark:bg-[#2a2444] animate-pulse mt-1" />
                ) : (
                  <div className="flex items-baseline gap-2">
                    <p className="font-display text-[19px] font-semibold text-[#1b1734] dark:text-[#f2effa] leading-snug tabular-nums">
                      {card.value}
                    </p>
                    {card.sublabel && (
                      <span className="text-[11px] text-[#736c8c] dark:text-[#9f96ba] truncate tabular-nums">
                        {card.sublabel}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </section>

      {/* Main Content Split: Complaint Tracker + Notifications */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-stretch">
        <div className="xl:col-span-8 civix-card rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-3.5">
            <h2 className="font-display text-[15px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
              {t('dashboard.trackTitle')}
            </h2>
            <button
              onClick={() => {
                setComplaintsFilterStatus('All');
                setActiveNav('complaints');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#f4f1fa] dark:bg-[#2b2548] hover:bg-[#eae4f6] dark:hover:bg-[#352e59] text-[12px] font-medium text-[#463087] dark:text-[#d6c9ff] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{t('dashboard.viewAll')}</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>

          {loadingData ? (
            <div className="space-y-3 py-2">
              <div className="h-24 rounded-lg bg-[#f6f4fa] dark:bg-[#25203d] animate-pulse" />
              <div className="h-20 rounded-lg bg-[#f9f7fc] dark:bg-[#25203d] animate-pulse" />
              <div className="h-12 rounded-lg bg-[#f6f4fa] dark:bg-[#25203d] animate-pulse" />
            </div>
          ) : trackedComplaint ? (
            <div className="flex-1 flex flex-col justify-between gap-4">
              {/* Complaint summary block */}
              <button
                onClick={() => openComplaintDetail(trackedComplaint.id)}
                className="w-full text-left rounded-lg bg-[#f7f5fc] dark:bg-[#221e38] hover:bg-[#f1edf9] dark:hover:bg-[#2a2444] border border-[#e9e3f4] dark:border-[#342e52] transition-colors px-4 py-3.5 cursor-pointer"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px]">
                      <span className="font-display font-semibold text-[#5b32b8] dark:text-[#c4b5fd] tabular-nums">
                        {trackedComplaint.referenceCode}
                      </span>
                      <span className="text-[#9e96b8]" aria-hidden="true">·</span>
                      <span className="font-medium text-[#5e5878] dark:text-[#b4acd0]">
                        {trackedComplaint.category}
                      </span>
                      <SlaCountdown complaint={trackedComplaint} compact />
                    </div>
                    <p className="text-[14.5px] font-semibold text-[#1b1734] dark:text-[#f2effa] mt-0.5">
                      {trackedComplaint.title}
                    </p>
                    <p className="text-[12.5px] text-[#544c6e] dark:text-[#c2b9da] mt-1 line-clamp-2 leading-relaxed">
                      {trackedComplaint.description}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-md text-[11.5px] font-medium whitespace-nowrap shrink-0 self-start ${statusBadgeClasses(
                      trackedComplaint.status
                    )}`}
                  >
                    {trackedComplaint.status}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-[#5e5878] dark:text-[#b4acd0] mt-3 pt-2.5 border-t border-[#e8e2f3] dark:border-[#322c4f]">
                  <span className="tabular-nums">
                    Submitted: {trackedComplaint.createdLabel}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 text-[#645d7d] dark:text-[#a8a0c2]" strokeWidth={1.75} />
                    {trackedComplaint.department}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5 text-[#645d7d] dark:text-[#a8a0c2]" strokeWidth={1.75} />
                    {trackedComplaint.assignedOfficerName}
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Paperclip className="w-3.5 h-3.5 text-[#645d7d] dark:text-[#a8a0c2]" strokeWidth={1.75} />
                    {trackedComplaint.evidenceCount} evidence file(s)
                  </span>
                </div>
              </button>

              {/* 4-Stage Processing Tracker */}
              <div className="px-1 py-1.5 overflow-x-auto">
                <div className="min-w-[500px] relative">
                  <div className="absolute top-[13px] left-[12.5%] right-[12.5%] h-[2px] bg-[#e2dced] dark:bg-[#352f54] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#5b32b8] dark:bg-[#8b5cf6] rounded-full transition-all duration-500 ease-out"
                      style={{ width: `${trackSegmentWidth}%` }}
                    />
                  </div>

                  <div className="grid grid-cols-4 relative z-10 gap-2">
                    {WORKFLOW_STAGES.map((stage, idx) => {
                      const isComplete =
                        idx < trackedComplaint.stageIndex ||
                        (idx === 3 && trackedComplaint.status === 'Resolved');
                      const isCurrent =
                        idx === trackedComplaint.stageIndex &&
                        trackedComplaint.status !== 'Resolved';
                      const pctLabel = isComplete
                        ? '100%'
                        : isCurrent
                          ? `${trackedComplaint.stageProgress}%`
                          : '0%';
                      const stageTime = stageTimestamps[idx];

                      return (
                        <div key={stage.key} className="flex flex-col items-center text-center">
                          <div className="h-[28px] flex items-center justify-center">
                            {isComplete ? (
                              <span className="w-[26px] h-[26px] rounded-full bg-[#5b32b8] dark:bg-[#7c4dff] text-white flex items-center justify-center">
                                <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                              </span>
                            ) : isCurrent ? (
                              <span className="w-[28px] h-[28px] rounded-full bg-[#efeaf9] dark:bg-[#2d2450] border-2 border-[#5b32b8] dark:border-[#a78bfa] flex items-center justify-center">
                                <span className="w-2.5 h-2.5 rounded-full bg-[#5b32b8] dark:bg-[#a78bfa]" />
                              </span>
                            ) : (
                              <span className="w-[26px] h-[26px] rounded-full bg-white dark:bg-[#1e1a33] border border-[#cfcae0] dark:border-[#3e3761]" />
                            )}
                          </div>

                          <p className="text-[11px] font-semibold text-[#2d2549] dark:text-[#e4def4] leading-snug mt-2 whitespace-pre-line">
                            {stage.title}
                          </p>

                          <p
                            className={`text-[11.5px] font-semibold mt-0.5 tabular-nums ${
                              isComplete || isCurrent
                                ? 'text-[#5b32b8] dark:text-[#c4b5fd]'
                                : 'text-[#9690ab] dark:text-[#787096]'
                            }`}
                          >
                            {pctLabel}
                          </p>

                          <p className="text-[10.5px] text-[#736c8c] dark:text-[#9c94b8] mt-0.5 tabular-nums leading-tight">
                            {stageTime ? formatDateTimeLabel(stageTime) : 'Pending'}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Current Status + Evidence Summary + Last Updated */}
              <div className="rounded-lg bg-[#f7f5fc] dark:bg-[#221e38] border border-[#e9e3f4] dark:border-[#342e52] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <p className="text-[12px] font-semibold text-[#1b1734] dark:text-[#f2effa]">Current Status</p>
                  <p className="text-[12.5px] text-[#4c4566] dark:text-[#c2b9da] mt-0.5">
                    {trackedComplaint.statusSummary}
                  </p>
                </div>
                <div className="flex items-center gap-4 sm:pl-4 sm:border-l sm:border-[#e2dced] dark:sm:border-[#352f54] shrink-0">
                  <div>
                    <p className="text-[11px] text-[#6d6687] dark:text-[#a8a0c2]">Evidence</p>
                    <p className="text-[12px] font-medium text-[#1b1734] dark:text-[#f2effa] inline-flex items-center gap-1 mt-0.5 tabular-nums">
                      <FileCheck2 className="w-3.5 h-3.5 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
                      {trackedComplaint.evidenceCount > 0
                        ? `${trackedComplaint.evidenceCount} uploaded`
                        : 'Pending'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#6d6687] dark:text-[#a8a0c2]">Last Updated</p>
                    <p className="text-[12px] font-medium text-[#1b1734] dark:text-[#f2effa] tabular-nums mt-0.5">
                      {trackedComplaint.updatedLabel}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center py-10 text-center rounded-lg bg-[#f8f6fc] dark:bg-[#221e38] border border-dashed border-[#dad3eb] dark:border-[#3a335c] px-4">
              <div className="w-10 h-10 rounded-lg bg-[#efeaf9] dark:bg-[#2d2450] text-[#5b32b8] dark:text-[#c4b5fd] flex items-center justify-center mb-2.5">
                <FilePlus2 className="w-5 h-5" strokeWidth={1.75} />
              </div>
              <h3 className="font-display text-[14.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
                {t('empty.noComplaints')}
              </h3>
              <p className="text-[13px] text-[#645d7d] dark:text-[#a8a0c2] max-w-sm mt-1 mb-4">
                {t('empty.noComplaintsSub')}
              </p>
              <button
                onClick={openNewComplaint}
                className="px-4 py-2 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[13px] font-medium transition-colors cursor-pointer"
              >
                {t('btn.register')}
              </button>
            </div>
          )}
        </div>

        {/* Notifications Card */}
        <div className="xl:col-span-4 civix-card rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="font-display text-[15px] font-semibold text-[#1b1734] dark:text-[#f2effa] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
              <span>{t('dashboard.notifications')}</span>
            </h2>
            <button
              onClick={() => setActiveNav('notifications')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#f4f1fa] dark:bg-[#2b2548] hover:bg-[#eae4f6] dark:hover:bg-[#352e59] text-[12px] font-medium text-[#463087] dark:text-[#d6c9ff] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{t('dashboard.viewAll')}</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>

          <div className="flex-1 divide-y divide-[#f0ecf7] dark:divide-[#2e2849]">
            {loadingData ? (
              <div className="space-y-2.5 py-1">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-10 rounded-lg bg-[#f6f4fa] dark:bg-[#25203d] animate-pulse" />
                ))}
              </div>
            ) : recentNotifications.length > 0 ? (
              recentNotifications.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    void markNotificationRead(item.id, true);
                    if (item.complaintId && complaints.some((c) => c.id === item.complaintId)) {
                      openComplaintDetail(item.complaintId);
                    } else {
                      setActiveNav('notifications');
                    }
                  }}
                  className="w-full text-left py-3 first:pt-1.5 last:pb-1 flex items-start gap-2.5 hover:bg-[#f8f6fc] dark:hover:bg-[#262040] rounded-lg px-1.5 -mx-1.5 transition-colors cursor-pointer"
                >
                  <span
                    className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                      item.read ? 'bg-[#d0c8e2] dark:bg-[#4c4570]' : 'bg-[#5b32b8] dark:bg-[#a78bfa]'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="flex-1 min-w-0">
                    <p
                      className={`text-[12.5px] leading-snug ${
                        item.read
                          ? 'text-[#423b5e] dark:text-[#b7afcf]'
                          : 'text-[#1b1734] dark:text-[#f2effa] font-medium'
                      }`}
                    >
                      {item.message}
                    </p>
                    <p className="text-[11px] text-[#756e8f] dark:text-[#9c94b8] mt-0.5 truncate">
                      {item.department || item.senderLabel}
                    </p>
                  </div>
                  <span className="text-[11px] text-[#756e8f] dark:text-[#9c94b8] whitespace-nowrap shrink-0 pt-0.5 tabular-nums">
                    {formatRelativeTime(item.createdAtMs)}
                  </span>
                </button>
              ))
            ) : (
              <div className="flex-1 flex items-center justify-center py-10 text-center text-[12.5px] text-[#756e8f] dark:text-[#a8a0c2]">
                No notifications yet. Events linked to your account will appear here.
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Civic Issue Heatmap & Case Pins Map */}
      <section className="civix-card rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#efebf7] dark:border-[#2f294d]">
          <div className="inline-flex items-center rounded-lg bg-[#f4f1fa] dark:bg-[#231f3b] p-0.5 border border-[#e6e1f1] dark:border-[#342e52]">
            <button
              type="button"
              onClick={() => setMapView('heatmap')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[12px] font-medium transition-colors cursor-pointer ${
                mapView === 'heatmap'
                  ? 'bg-[#5b32b8] text-white shadow-xs'
                  : 'text-[#544c6e] dark:text-[#b4acd0] hover:text-[#1b1734] dark:hover:text-[#f2effa]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Issue Heatmap</span>
            </button>
            <button
              type="button"
              onClick={() => setMapView('pins')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[12px] font-medium transition-colors cursor-pointer ${
                mapView === 'pins'
                  ? 'bg-[#5b32b8] text-white shadow-xs'
                  : 'text-[#544c6e] dark:text-[#b4acd0] hover:text-[#1b1734] dark:hover:text-[#f2effa]'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>My Case Pins</span>
            </button>
          </div>
          <span className="text-[11.5px] text-[#6d6687] dark:text-[#a8a0c2]">
            {mapView === 'heatmap'
              ? 'Public community view · Anonymized zones'
              : 'Authorized complaint pins with direct dossier links'}
          </span>
        </div>

        {mapView === 'heatmap' ? (
          <CivicIssueHeatmap
            publicPoints={publicIssuePoints}
            complaints={complaints}
            title="Civic Issue Heatmap"
          />
        ) : (
          <ComplaintsOverviewMap
            complaints={complaints}
            onOpenComplaint={openComplaintDetail}
            title={t('dashboard.mapTitle')}
            embedded
          />
        )}
      </section>

      {/* Civic Analytics Row: Department Stats, Officer Workload, Citizen Feedback */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 items-stretch">
        <div className="civix-card rounded-xl p-5 flex flex-col">
          <div className="flex items-center gap-2 mb-3">
            <Building2 className="w-4 h-4 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
            <h2 className="font-display text-[14.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
              {t('dashboard.departmentStats')}
            </h2>
          </div>

          {departmentStats.length > 0 ? (
            <div className="divide-y divide-[#f0ecf7] dark:divide-[#2e2849]">
              {departmentStats.slice(0, 5).map((dept) => {
                const maxTotal = departmentStats[0].total || 1;
                const widthPct = Math.max(8, Math.round((dept.total / maxTotal) * 100));
                return (
                  <div key={dept.department} className="py-2.5 first:pt-0.5 last:pb-0.5">
                    <div className="flex items-center justify-between gap-2 text-[12.5px]">
                      <span className="font-medium text-[#1b1734] dark:text-[#f2effa] truncate">
                        {dept.department}
                      </span>
                      <span className="text-[#5e5878] dark:text-[#b4acd0] tabular-nums shrink-0">
                        {dept.total}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#efeaf7] dark:bg-[#2c2648] overflow-hidden mt-1.5">
                      <div
                        className="h-full rounded-full bg-[#5b32b8] dark:bg-[#8b5cf6]"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-[#736c8c] dark:text-[#9c94b8] mt-1 tabular-nums">
                      {dept.active} active · {dept.resolved} resolved
                      {dept.escalated > 0 ? ` · ${dept.escalated} escalated` : ''}
                    </p>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="flex-1 flex items-center text-[12.5px] text-[#756e8f] dark:text-[#a8a0c2] py-4">
              No departmental complaint records yet.
            </p>
          )}
        </div>

        <div className="civix-card rounded-xl p-5 flex flex-col">
          <div className="flex items-center gap-2 mb-3">
            <Users className="w-4 h-4 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
            <h2 className="font-display text-[14.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
              {t('dashboard.officerWorkload')}
            </h2>
          </div>

          {officerWorkload.length > 0 ? (
            <div className="divide-y divide-[#f0ecf7] dark:divide-[#2e2849]">
              {officerWorkload.slice(0, 5).map((off) => (
                <div
                  key={off.uid}
                  className="py-2.5 first:pt-0.5 last:pb-0.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-medium text-[#1b1734] dark:text-[#f2effa] truncate">
                      {off.name}
                    </p>
                    <p className="text-[11px] text-[#736c8c] dark:text-[#9c94b8] truncate">{off.department}</p>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <p className="text-[12.5px] font-semibold text-[#5b32b8] dark:text-[#c4b5fd]">
                      {off.active + off.escalated} open
                    </p>
                    <p className="text-[11px] text-[#736c8c] dark:text-[#9c94b8]">{off.resolved} resolved</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="flex-1 flex items-center text-[12.5px] text-[#756e8f] dark:text-[#a8a0c2] py-4">
              No assigned officers in the directory yet.
            </p>
          )}
        </div>

        <div className="civix-card rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="font-display text-[14.5px] font-semibold text-[#1b1734] dark:text-[#f2effa] flex items-center gap-2">
              <Star className="w-4 h-4 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
              <span>{t('dashboard.citizenFeedback')}</span>
            </h2>
            {feedbackSummary.avgRating && (
              <span className="text-[12.5px] font-semibold text-[#5b32b8] dark:text-[#c4b5fd] tabular-nums">
                {feedbackSummary.avgRating} / 5 ({feedbackSummary.count})
              </span>
            )}
          </div>

          {feedbackSummary.recent.length > 0 ? (
            <div className="divide-y divide-[#f0ecf7] dark:divide-[#2e2849]">
              {feedbackSummary.recent.map((item) => (
                <button
                  key={item.id}
                  onClick={() => openComplaintDetail(item.id)}
                  className="w-full text-left py-2.5 first:pt-0.5 last:pb-0.5 hover:bg-[#f8f6fc] dark:hover:bg-[#262040] rounded-md px-1 -mx-1 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="font-medium text-[#1b1734] dark:text-[#f2effa] tabular-nums">
                      {item.referenceCode}
                    </span>
                    <span className="font-semibold text-[#5b32b8] dark:text-[#c4b5fd] tabular-nums">
                      {item.citizenRating} / 5
                    </span>
                  </div>
                  <p className="text-[12px] text-[#544c6e] dark:text-[#c2b9da] mt-0.5 line-clamp-2">
                    {item.citizenFeedback || 'Rating submitted without additional comments.'}
                  </p>
                </button>
              ))}
            </div>
          ) : (
            <p className="flex-1 flex items-center text-[12.5px] text-[#756e8f] dark:text-[#a8a0c2] py-4">
              No citizen feedback submitted yet. Ratings appear after resolved complaints are reviewed.
            </p>
          )}
        </div>
      </section>

      {/* Complaint Trend Prediction & Quick Civic Services */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-stretch">
        <div className="xl:col-span-7 civix-card rounded-xl p-5 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-[14.5px] font-semibold text-[#1b1734] dark:text-[#f2effa] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
              <span>Complaint Trend Prediction</span>
            </h2>
            {trendSummary.sufficient && (
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                  trendSummary.direction === 'Rising'
                    ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                    : trendSummary.direction === 'Declining'
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                      : 'bg-[#f4f1fa] dark:bg-[#2b2548] text-[#463087] dark:text-[#d6c9ff]'
                }`}
              >
                {trendSummary.direction} · Est. {trendSummary.projectedNextWeek} next week
              </span>
            )}
          </div>

          {!trendSummary.sufficient ? (
            <p className="text-[12.5px] text-[#756e8f] dark:text-[#a8a0c2] py-3">
              At least 3 registered complaints are needed to calculate a 4-week volume trend and forecast.
            </p>
          ) : (
            <div className="grid grid-cols-4 gap-2.5 items-end pt-2">
              {trendSummary.buckets.map((b) => {
                const max = Math.max(1, ...trendSummary.buckets.map((x) => x.count));
                const h = Math.max(14, Math.round((b.count / max) * 76));
                return (
                  <div key={b.label} className="flex flex-col items-center gap-1.5">
                    <span className="text-[11.5px] font-semibold text-[#1b1734] dark:text-[#f2effa] tabular-nums">
                      {b.count}
                    </span>
                    <div className="w-full h-[78px] flex items-end justify-center bg-[#f8f6fc] dark:bg-[#221e38] rounded-md p-1">
                      <div
                        className="w-full max-w-[44px] rounded bg-[#5b32b8] dark:bg-[#8b5cf6]"
                        style={{ height: `${h}%` }}
                      />
                    </div>
                    <span className="text-[10.5px] text-[#6d6687] dark:text-[#a8a0c2]">{b.label}</span>
                  </div>
                );
              })}
            </div>
          )}
          {trendSummary.sufficient && (
            <p className="text-[11.5px] text-[#6d6687] dark:text-[#a8a0c2]">
              Highest volume category: <strong className="text-[#1b1734] dark:text-[#f2effa]">{trendSummary.topCategory}</strong> (computed from recorded timestamps).
            </p>
          )}
        </div>

        <div className="xl:col-span-5 civix-card rounded-xl p-5 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h2 className="font-display text-[14.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
                Quick Civic Shortcuts
              </h2>
              <button
                type="button"
                onClick={() => setActiveNav('community')}
                className="text-[12px] font-medium text-[#5b32b8] dark:text-[#c4b5fd] hover:underline cursor-pointer"
              >
                Open Community Hub
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => openNewComplaintWithPrefill({ category: 'Water & Drainage' })}
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#f7f5fc] dark:bg-[#221e38] hover:bg-[#efeaf9] dark:hover:bg-[#2c2648] border border-[#e6e1f1] dark:border-[#342e52] text-[12px] font-medium text-[#2d2549] dark:text-[#e4def4] cursor-pointer"
              >
                <Droplets className="w-3.5 h-3.5 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
                Water Supply
              </button>
              <button
                type="button"
                onClick={() => openNewComplaintWithPrefill({ category: 'Street Lighting' })}
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#f7f5fc] dark:bg-[#221e38] hover:bg-[#efeaf9] dark:hover:bg-[#2c2648] border border-[#e6e1f1] dark:border-[#342e52] text-[12px] font-medium text-[#2d2549] dark:text-[#e4def4] cursor-pointer"
              >
                <Lightbulb className="w-3.5 h-3.5 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
                Streetlights
              </button>
              <button
                type="button"
                onClick={() => openNewComplaintWithPrefill({ category: 'Sanitation & Waste' })}
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#f7f5fc] dark:bg-[#221e38] hover:bg-[#efeaf9] dark:hover:bg-[#2c2648] border border-[#e6e1f1] dark:border-[#342e52] text-[12px] font-medium text-[#2d2549] dark:text-[#e4def4] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
                Waste Collection
              </button>
              <button
                type="button"
                onClick={() => openNewComplaintWithPrefill({ category: 'Roads & Infrastructure' })}
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#f7f5fc] dark:bg-[#221e38] hover:bg-[#efeaf9] dark:hover:bg-[#2c2648] border border-[#e6e1f1] dark:border-[#342e52] text-[12px] font-medium text-[#2d2549] dark:text-[#e4def4] cursor-pointer"
              >
                <Wrench className="w-3.5 h-3.5 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
                Road Maintenance
              </button>
            </div>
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
            className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-[#be123c] hover:bg-[#9f1239] text-white text-[12.5px] font-medium cursor-pointer"
          >
            <AlertTriangle className="w-4 h-4" strokeWidth={1.75} />
            Report Emergency Civic Hazard
          </button>
        </div>
      </section>

      {/* Bottom Row: Recent Activity + Support */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-stretch">
        <div className="xl:col-span-8 civix-card rounded-xl px-5 py-4">
          <h2 className="font-display text-[15px] font-semibold text-[#1b1734] dark:text-[#f2effa] mb-2.5">
            {t('dashboard.recentActivity')}
          </h2>

          <div className="divide-y divide-[#f0ecf7] dark:divide-[#2e2849]">
            {loadingData ? (
              <div className="space-y-2 py-1">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-7 rounded bg-[#f6f4fa] dark:bg-[#25203d] animate-pulse" />
                ))}
              </div>
            ) : recentActivities.length > 0 ? (
              recentActivities.map((act) => (
                <button
                  key={act.id}
                  onClick={() => {
                    if (act.complaintId && complaints.some((c) => c.id === act.complaintId)) {
                      openComplaintDetail(act.complaintId);
                    }
                  }}
                  className="w-full py-2.5 first:pt-1 last:pb-0.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-left hover:bg-[#f8f6fc] dark:hover:bg-[#262040] rounded-md px-1.5 -mx-1.5 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 text-[13px] text-[#282140] dark:text-[#e6e0f5] min-w-0">
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-[#5b32b8] dark:bg-[#a78bfa] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">{act.label}</span>
                  </span>
                  <span className="text-[12px] text-[#736c8c] dark:text-[#9c94b8] pl-4 sm:pl-0 whitespace-nowrap shrink-0 tabular-nums">
                    {act.dateLabel}
                  </span>
                </button>
              ))
            ) : (
              <p className="py-4 text-[12.5px] text-[#756e8f] dark:text-[#a8a0c2]">
                No recent activity recorded yet.
              </p>
            )}
          </div>
        </div>

        <div className="xl:col-span-4 civix-help-card rounded-xl p-5 flex flex-col justify-between min-h-[126px]">
          <div>
            <h2 className="font-display text-[15px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
              {t('dashboard.needHelp')}
            </h2>
            <p className="text-[12.5px] text-[#4e4668] dark:text-[#c4bdd9] mt-1">
              {t('dashboard.helpDesc')}
            </p>
          </div>

          <div className="mt-4">
            <button
              onClick={() => openSupportModal()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{t('dashboard.contactSupport')}</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
