import {
  ArrowRight,
  CalendarClock,
  FileCheck2,
  FolderOpen,
  MessageSquare,
  MessageSquarePlus,
  Paperclip,
  Printer,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { useState } from 'react';
import { useCivix } from '../context/CivixContext';
import { useI18n } from '../context/I18nContext';
import { printComplaintReport } from '../lib/printReport';
import { Complaint, ROLE_LABELS } from '../types/civix';
import { SlaCountdown } from './SlaCountdown';

export function CasesView() {
  const {
    profile,
    complaints,
    loadingData,
    openComplaintDetail,
    openSupportModal,
    openNewComplaint,
  } = useCivix();
  const { t } = useI18n();

  const [tab, setTab] = useState<'active' | 'resolved'>('active');

  const activeCases = complaints.filter(
    (c) => c.status !== 'Resolved' && c.status !== 'Rejected'
  );
  const resolvedCases = complaints.filter(
    (c) => c.status === 'Resolved' || c.status === 'Rejected'
  );
  const list = tab === 'active' ? activeCases : resolvedCases;

  const progressOverall = (c: Complaint) => {
    if (c.status === 'Resolved') return 100;
    return Math.min(95, Math.round(((c.stageIndex + c.stageProgress / 100) / 4) * 100));
  };

  const roleHeading =
    profile?.role === 'officer'
      ? 'Officer Review Cases'
      : profile?.role === 'field_worker'
        ? 'Assigned Field Tasks'
        : profile?.role === 'super_admin'
          ? 'All Municipal Cases'
          : t('nav.cases');

  return (
    <div className="civix-card rounded-xl p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="font-display text-[19px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
            {roleHeading}
          </h1>
          <p className="text-[13px] text-[#645d7d] dark:text-[#a8a0c2] mt-0.5">
            Role: {profile ? ROLE_LABELS[profile.role] : 'Citizen'} — manage assignments, progress, and resolution evidence.
          </p>
        </div>
        <div className="inline-flex items-center p-0.5 rounded-lg bg-[#f4f1fa] dark:bg-[#231f3b] border border-[#e6e1f1] dark:border-[#342e52] self-start">
          <button
            onClick={() => setTab('active')}
            className={`px-3.5 py-1.5 rounded-md text-[12.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'active'
                ? 'bg-white dark:bg-[#342c57] text-[#1b1734] dark:text-[#f2effa] shadow-xs border border-[#e2dced] dark:border-[#4b4078]'
                : 'text-[#5e5878] dark:text-[#a8a0c2] hover:text-[#1b1734] dark:hover:text-[#f2effa]'
            }`}
          >
            Active <span className="tabular-nums ml-1">{activeCases.length}</span>
          </button>
          <button
            onClick={() => setTab('resolved')}
            className={`px-3.5 py-1.5 rounded-md text-[12.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'resolved'
                ? 'bg-white dark:bg-[#342c57] text-[#1b1734] dark:text-[#f2effa] shadow-xs border border-[#e2dced] dark:border-[#4b4078]'
                : 'text-[#5e5878] dark:text-[#a8a0c2] hover:text-[#1b1734] dark:hover:text-[#f2effa]'
            }`}
          >
            Closed <span className="tabular-nums ml-1">{resolvedCases.length}</span>
          </button>
        </div>
      </div>

      {loadingData ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {[1, 2].map((i) => (
            <div key={i} className="h-48 rounded-lg bg-[#f6f4fa] dark:bg-[#25203d] animate-pulse" />
          ))}
        </div>
      ) : list.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {list.map((c) => {
            const pct = progressOverall(c);
            return (
              <article
                key={c.id}
                className="rounded-lg bg-[#faf9fd] dark:bg-[#211d36] border border-[#e6e1f1] dark:border-[#342e52] p-4 flex flex-col justify-between gap-3.5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-display text-[12.5px] font-semibold text-[#5b32b8] dark:text-[#c4b5fd] tabular-nums">
                          {c.referenceCode} · {c.category}
                        </p>
                        <SlaCountdown complaint={c} compact />
                      </div>
                      <h2 className="font-display text-[15px] font-semibold text-[#1b1734] dark:text-[#f2effa] mt-0.5">
                        {c.title}
                      </h2>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-md text-[11.5px] font-medium whitespace-nowrap shrink-0 border ${
                        c.status === 'Resolved'
                          ? 'bg-[#eef8f1] dark:bg-emerald-950/60 text-[#166534] dark:text-emerald-300 border-[#ccebd6] dark:border-emerald-800/60'
                          : c.status === 'Rejected'
                            ? 'bg-[#fef2f2] dark:bg-rose-950/60 text-[#991b1b] dark:text-rose-300 border-[#fecaca] dark:border-rose-800/60'
                            : c.status === 'Escalated'
                              ? 'bg-[#fff1f2] dark:bg-rose-950/70 text-[#9f1239] dark:text-rose-300 border-[#fecdd3] dark:border-rose-800/60'
                              : 'bg-[#fdf0f6] dark:bg-pink-950/60 text-[#9d174d] dark:text-pink-300 border-[#f5d0e1] dark:border-pink-800/60'
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>

                  <p className="text-[13px] text-[#4e4668] dark:text-[#c2b9da] leading-relaxed mt-2 line-clamp-2">
                    {c.description}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3.5 text-[12px] text-[#4c4566] dark:text-[#bdb4d6]">
                    <div className="flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-[#645d7d] dark:text-[#a8a0c2] shrink-0" strokeWidth={1.75} />
                      <span className="truncate">Officer: {c.assignedOfficerName}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Wrench className="w-3.5 h-3.5 text-[#645d7d] dark:text-[#a8a0c2] shrink-0" strokeWidth={1.75} />
                      <span className="truncate">Field: {c.assignedFieldWorkerName}</span>
                    </div>
                    <div className="flex items-center gap-1.5 tabular-nums">
                      <CalendarClock className="w-3.5 h-3.5 text-[#645d7d] dark:text-[#a8a0c2] shrink-0" strokeWidth={1.75} />
                      <span>
                        {c.status === 'Resolved'
                          ? `Resolved in ${c.resolutionDays || 0.1}d`
                          : `Target: ${c.expectedResolutionDate}`}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 tabular-nums">
                      <Paperclip className="w-3.5 h-3.5 text-[#645d7d] dark:text-[#a8a0c2] shrink-0" strokeWidth={1.75} />
                      <span>{c.evidenceCount} evidence file(s)</span>
                    </div>
                  </div>

                  <div className="mt-3.5">
                    <div className="flex items-center justify-between text-[11.5px] font-medium mb-1">
                      <span className="text-[#5e5878] dark:text-[#b4acd0]">{c.department}</span>
                      <span className="text-[#5b32b8] dark:text-[#c4b5fd] tabular-nums">{pct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#e6e1f1] dark:bg-[#2e2849] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          c.status === 'Resolved'
                            ? 'bg-[#1a7a42] dark:bg-emerald-500'
                            : 'bg-[#5b32b8] dark:bg-[#8b5cf6]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {c.resolutionRemarks && (
                    <div className="mt-3 rounded-md bg-[#eef8f1] dark:bg-emerald-950/40 border border-[#ccebd6] dark:border-emerald-800/60 p-2.5 flex items-start gap-2">
                      <FileCheck2 className="w-3.5 h-3.5 text-[#166534] dark:text-emerald-300 shrink-0 mt-0.5" strokeWidth={1.75} />
                      <p className="text-[12px] text-[#14532d] dark:text-emerald-200 leading-snug">
                        {c.resolutionRemarks}
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#e9e3f4] dark:border-[#322c4f]">
                  <button
                    onClick={() => openComplaintDetail(c.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[12.5px] font-medium transition-colors cursor-pointer"
                  >
                    <span>Open Dossier</span>
                    <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    onClick={() => openComplaintDetail(c.id, 'thread')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#dfd7f2] dark:border-[#3e3761] bg-white dark:bg-[#2a2444] text-[#4c289f] dark:text-[#d6c9ff] hover:bg-[#efeaf9] dark:hover:bg-[#352e59] text-[12.5px] font-medium transition-colors cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>Thread</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => printComplaintReport(c, [], [])}
                    title={t('btn.printPdf')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#dfd7f2] dark:border-[#3e3761] bg-white dark:bg-[#2a2444] text-[#4c289f] dark:text-[#d6c9ff] hover:bg-[#efeaf9] dark:hover:bg-[#352e59] text-[12.5px] font-medium transition-colors cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>PDF</span>
                  </button>
                  <button
                    onClick={() => openSupportModal(c.referenceCode)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[#4c289f] dark:text-[#c4b5fd] hover:bg-[#efeaf9] dark:hover:bg-[#2d254b] text-[12.5px] font-medium transition-colors cursor-pointer ml-auto"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>Support</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="py-10 text-center rounded-lg bg-[#f8f6fc] dark:bg-[#221e38] border border-dashed border-[#dad3eb] dark:border-[#3a335c]">
          <div className="w-10 h-10 rounded-lg bg-[#efeaf9] dark:bg-[#2d2450] text-[#5b32b8] dark:text-[#c4b5fd] flex items-center justify-center mx-auto mb-2.5">
            <FolderOpen className="w-4 h-4" strokeWidth={1.75} />
          </div>
          <h3 className="font-display text-[14.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
            No {tab === 'active' ? 'active' : 'closed'} cases
          </h3>
          <p className="text-[13px] text-[#645d7d] dark:text-[#a8a0c2] mt-1 mb-4">
            {tab === 'active'
              ? 'Assigned cases and active citizen complaints will appear here.'
              : 'Resolved cases with verified evidence will appear here.'}
          </p>
          <button
            onClick={openNewComplaint}
            className="px-4 py-2 rounded-lg bg-[#5b32b8] text-white text-[13px] font-medium cursor-pointer"
          >
            {t('btn.register')}
          </button>
        </div>
      )}
    </div>
  );
}
