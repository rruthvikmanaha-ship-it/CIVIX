import { CheckSquare, FilePlus2, MapPin, MessageSquare, Pin, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useCivix } from '../context/CivixContext';
import { useI18n } from '../context/I18nContext';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_PRIORITIES,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
} from '../types/civix';
import { SlaCountdown } from './SlaCountdown';

const STATUS_TABS: ('All' | ComplaintStatus)[] = [
  'All',
  'Registered',
  'Under Review',
  'In Progress',
  'Evidence Uploaded',
  'Escalated',
  'Info Requested',
  'Resolved',
  'Rejected',
];

const BULK_STATUS_OPTIONS: ComplaintStatus[] = [
  'Under Review',
  'In Progress',
  'Info Requested',
  'Escalated',
  'Rejected',
];

function statusColor(status: ComplaintStatus): string {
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

export function ComplaintsView() {
  const {
    profile,
    loadingData,
    complaints,
    staffDirectory,
    searchQuery,
    setSearchQuery,
    complaintsFilterStatus,
    setComplaintsFilterStatus,
    openComplaintDetail,
    openNewComplaint,
    pinComplaintToHome,
    deleteComplaint,
    bulkTriage,
    showToast,
  } = useCivix();
  const { t } = useI18n();

  const [categoryFilter, setCategoryFilter] = useState<'All' | ComplaintCategory>('All');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState<ComplaintStatus | ''>('');
  const [bulkPriority, setBulkPriority] = useState<ComplaintPriority | ''>('');
  const [bulkOfficerId, setBulkOfficerId] = useState('');
  const [bulkWorkerId, setBulkWorkerId] = useState('');
  const [applyingBulk, setApplyingBulk] = useState(false);

  const canBulkTriage = profile?.role === 'officer' || profile?.role === 'super_admin';
  const isAdmin = profile?.role === 'super_admin';

  const officers = useMemo(
    () => staffDirectory.filter((s) => s.active && s.role === 'officer'),
    [staffDirectory]
  );
  const fieldWorkers = useMemo(
    () => staffDirectory.filter((s) => s.active && s.role === 'field_worker'),
    [staffDirectory]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return complaints.filter((c) => {
      const matchStatus =
        complaintsFilterStatus === 'All' || c.status === complaintsFilterStatus;
      const matchCategory =
        categoryFilter === 'All' || c.category === categoryFilter;
      const matchQuery =
        !q ||
        c.referenceCode.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.department.toLowerCase().includes(q) ||
        c.location.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.assignedOfficerName.toLowerCase().includes(q);
      return matchStatus && matchCategory && matchQuery;
    });
  }, [complaints, searchQuery, complaintsFilterStatus, categoryFilter]);

  const selectableIds = useMemo(
    () =>
      filtered
        .filter((c) => c.status !== 'Resolved' && (isAdmin || c.assignedOfficerId === profile?.uid))
        .map((c) => c.id),
    [filtered, isAdmin, profile?.uid]
  );

  const allSelected =
    selectableIds.length > 0 && selectableIds.every((id) => selectedIds.includes(id));

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(selectableIds);
    }
  };

  const handleApplyBulk = async () => {
    if (!bulkStatus && !bulkPriority && !bulkOfficerId && !bulkWorkerId) {
      showToast('Choose at least one triage change to apply.', 'info');
      return;
    }
    const targetComplaints = complaints.filter((c) => selectedIds.includes(c.id));
    if (targetComplaints.length === 0) return;

    setApplyingBulk(true);
    try {
      await bulkTriage(targetComplaints, {
        status: bulkStatus || undefined,
        priority: bulkPriority || undefined,
        officer: isAdmin && bulkOfficerId ? officers.find((o) => o.uid === bulkOfficerId) || null : undefined,
        fieldWorker: bulkWorkerId ? fieldWorkers.find((w) => w.uid === bulkWorkerId) || null : undefined,
      });
      setSelectedIds([]);
      setBulkStatus('');
      setBulkPriority('');
      setBulkOfficerId('');
      setBulkWorkerId('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Bulk triage failed.', 'error');
    } finally {
      setApplyingBulk(false);
    }
  };

  const rowPadding = profile?.compactDensity ? 'py-2 px-3.5' : 'py-3 px-3.5';

  return (
    <div className="civix-card rounded-xl p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="font-display text-[19px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
            {t('nav.complaints')}
          </h1>
          <p className="text-[13px] text-[#645d7d] dark:text-[#a8a0c2] mt-0.5">
            {profile?.role === 'super_admin'
              ? 'All citizen complaints across municipal departments.'
              : profile?.role === 'officer'
                ? 'Complaints filed by you or assigned for officer review.'
                : profile?.role === 'field_worker'
                  ? 'Complaints filed by you or assigned as field tasks.'
                  : 'Register civic issues, filter by stage, and track resolution evidence.'}
          </p>
        </div>
        <button
          onClick={openNewComplaint}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[13px] font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors"
        >
          <FilePlus2 className="w-4 h-4" strokeWidth={1.75} />
          <span>{t('btn.register')}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-1 overflow-x-auto pb-1">
          {STATUS_TABS.map((tab) => {
            const active = complaintsFilterStatus === tab;
            const count =
              tab === 'All'
                ? complaints.length
                : complaints.filter((c) => c.status === tab).length;
            return (
              <button
                key={tab}
                onClick={() => setComplaintsFilterStatus(tab)}
                className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                  active
                    ? 'bg-[#5b32b8] text-white border-[#5b32b8]'
                    : 'bg-[#f7f5fc] dark:bg-[#231f3b] text-[#423b5e] dark:text-[#d6cfe9] border-[#e6e1f1] dark:border-[#342e52] hover:bg-[#efeaf7] dark:hover:bg-[#2e284c]'
                }`}
              >
                {tab} <span className="tabular-nums opacity-75 ml-1">{count}</span>
              </button>
            );
          })}
        </div>

        <select
          value={categoryFilter}
          onChange={(e) =>
            setCategoryFilter(e.target.value as 'All' | ComplaintCategory)
          }
          aria-label="Filter by category"
          className="h-[34px] px-3 rounded-md bg-white dark:bg-[#231f3b] border border-[#ded8eb] dark:border-[#39335c] text-[12.5px] font-medium text-[#2d2549] dark:text-[#f2effa] focus:outline-none focus:border-[#7c56d4] cursor-pointer shrink-0"
        >
          <option value="All">All Categories</option>
          {COMPLAINT_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </div>

      {/* Bulk Triage Toolbar (Officers & Super Admin) */}
      {canBulkTriage && selectedIds.length > 0 && (
        <div className="mb-3.5 rounded-lg bg-[#f3effc] dark:bg-[#2a214a] border border-[#d8cef2] dark:border-[#493c7a] p-3 flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#4c289f] dark:text-[#ddd2ff] mr-1 tabular-nums">
            <CheckSquare className="w-4 h-4" strokeWidth={1.75} />
            {selectedIds.length} selected
          </span>

          <select
            value={bulkStatus}
            onChange={(e) => setBulkStatus(e.target.value as ComplaintStatus | '')}
            aria-label="Bulk status"
            className="h-[32px] px-2.5 rounded-md bg-white dark:bg-[#1e1933] border border-[#d8cef2] dark:border-[#493c7a] text-[12px] text-[#1b1734] dark:text-[#f2effa]"
          >
            <option value="">Status...</option>
            {BULK_STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={bulkPriority}
            onChange={(e) => setBulkPriority(e.target.value as ComplaintPriority | '')}
            aria-label="Bulk priority"
            className="h-[32px] px-2.5 rounded-md bg-white dark:bg-[#1e1933] border border-[#d8cef2] dark:border-[#493c7a] text-[12px] text-[#1b1734] dark:text-[#f2effa]"
          >
            <option value="">Priority...</option>
            {COMPLAINT_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          {isAdmin && (
            <select
              value={bulkOfficerId}
              onChange={(e) => setBulkOfficerId(e.target.value)}
              aria-label="Bulk assign officer"
              className="h-[32px] px-2.5 rounded-md bg-white dark:bg-[#1e1933] border border-[#d8cef2] dark:border-[#493c7a] text-[12px] text-[#1b1734] dark:text-[#f2effa]"
            >
              <option value="">Assign officer...</option>
              {officers.map((o) => (
                <option key={o.uid} value={o.uid}>
                  {o.displayName}
                </option>
              ))}
            </select>
          )}

          <select
            value={bulkWorkerId}
            onChange={(e) => setBulkWorkerId(e.target.value)}
            aria-label="Bulk assign field worker"
            className="h-[32px] px-2.5 rounded-md bg-white dark:bg-[#1e1933] border border-[#d8cef2] dark:border-[#493c7a] text-[12px] text-[#1b1734] dark:text-[#f2effa]"
          >
            <option value="">Assign field worker...</option>
            {fieldWorkers.map((w) => (
              <option key={w.uid} value={w.uid}>
                {w.displayName}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5 ml-auto">
            <button
              type="button"
              disabled={applyingBulk}
              onClick={() => void handleApplyBulk()}
              className="h-[32px] px-3 rounded-md bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[12px] font-medium cursor-pointer disabled:opacity-60"
            >
              {applyingBulk ? 'Applying...' : t('btn.applyBulk')}
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="h-[32px] px-2.5 rounded-md bg-white dark:bg-[#1e1933] border border-[#d8cef2] dark:border-[#493c7a] text-[#4c289f] dark:text-[#d6c9ff] text-[12px] font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.75} />
              Clear
            </button>
          </div>
        </div>
      )}

      {loadingData ? (
        <div className="space-y-2.5 py-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-12 rounded-lg bg-[#f6f4fa] dark:bg-[#25203d] animate-pulse" />
          ))}
        </div>
      ) : filtered.length > 0 ? (
        <div className="overflow-x-auto rounded-lg border border-[#e6e1f1] dark:border-[#342e52]">
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead>
              <tr className="bg-[#f7f5fc] dark:bg-[#231f3b] text-[11.5px] font-semibold text-[#5e5878] dark:text-[#b4acd0] border-b border-[#e6e1f1] dark:border-[#342e52]">
                {canBulkTriage && (
                  <th className="py-2.5 px-3 w-9">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleSelectAll}
                      aria-label="Select all eligible complaints"
                      className="rounded border-[#cfc6e6] accent-[#5b32b8] cursor-pointer"
                    />
                  </th>
                )}
                <th className="py-2.5 px-3.5">Reference</th>
                <th className="py-2.5 px-3.5">Issue &amp; Location</th>
                <th className="py-2.5 px-3.5">Department &amp; Officer</th>
                <th className="py-2.5 px-3.5">Priority</th>
                <th className="py-2.5 px-3.5">SLA</th>
                <th className="py-2.5 px-3.5">Status</th>
                <th className="py-2.5 px-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efebf7] dark:divide-[#2e2849] bg-white dark:bg-[#1a162b]">
              {filtered.map((c) => {
                const canDelete =
                  profile?.role === 'super_admin' ||
                  (c.ownerId === profile?.uid && c.status === 'Registered');
                const canPin = c.ownerId === profile?.uid;
                const canSelect =
                  canBulkTriage &&
                  c.status !== 'Resolved' &&
                  (isAdmin || c.assignedOfficerId === profile?.uid);
                const checked = selectedIds.includes(c.id);

                return (
                  <tr
                    key={c.id}
                    onClick={() => openComplaintDetail(c.id)}
                    className={`hover:bg-[#faf8fd] dark:hover:bg-[#241f3d] transition-colors cursor-pointer ${
                      checked ? 'bg-[#f4f0fc] dark:bg-[#261f44]' : ''
                    }`}
                  >
                    {canBulkTriage && (
                      <td
                        className="py-2.5 px-3 align-middle"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          disabled={!canSelect}
                          checked={checked}
                          onChange={() => toggleSelect(c.id)}
                          aria-label={`Select ${c.referenceCode}`}
                          className="rounded border-[#cfc6e6] accent-[#5b32b8] cursor-pointer disabled:opacity-35"
                        />
                      </td>
                    )}
                    <td className={`${rowPadding} align-middle`}>
                      <span className="font-display text-[13px] font-semibold text-[#5b32b8] dark:text-[#c4b5fd] tabular-nums whitespace-nowrap">
                        {c.referenceCode}
                      </span>
                      <p className="text-[11px] text-[#736c8c] dark:text-[#9c94b8] tabular-nums mt-0.5 whitespace-nowrap">
                        {c.createdLabel.split('•')[0].trim()}
                      </p>
                    </td>
                    <td className={`${rowPadding} align-middle max-w-[250px]`}>
                      <p className="text-[13.5px] font-medium text-[#1b1734] dark:text-[#f2effa] truncate">
                        {c.title}
                      </p>
                      <p className="text-[11.5px] text-[#6d6687] dark:text-[#a8a0c2] flex items-center gap-1 mt-0.5 truncate">
                        <MapPin className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                        <span className="truncate">{c.location}</span>
                      </p>
                    </td>
                    <td className={`${rowPadding} align-middle`}>
                      <p className="text-[12.5px] font-medium text-[#2d2549] dark:text-[#e6e0f5]">
                        {c.department}
                      </p>
                      <p className="text-[11.5px] text-[#736c8c] dark:text-[#9c94b8]">
                        {c.assignedOfficerName}
                      </p>
                    </td>
                    <td className={`${rowPadding} align-middle`}>
                      <span
                        className={`text-[12px] font-medium ${
                          c.priority === 'Urgent'
                            ? 'text-rose-700 dark:text-rose-400'
                            : c.priority === 'High'
                              ? 'text-[#b45309] dark:text-amber-400'
                              : c.priority === 'Medium'
                                ? 'text-[#5b32b8] dark:text-[#c4b5fd]'
                                : 'text-[#5e5878] dark:text-[#b4acd0]'
                        }`}
                      >
                        {c.priority}
                      </span>
                    </td>
                    <td className={`${rowPadding} align-middle`}>
                      <SlaCountdown complaint={c} compact />
                    </td>
                    <td className={`${rowPadding} align-middle`}>
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-md text-[11.5px] font-medium whitespace-nowrap ${statusColor(
                          c.status
                        )}`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td
                      className={`${rowPadding} align-middle text-right`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <button
                          title="Open live comments & photo thread"
                          aria-label={`Open live thread for ${c.referenceCode}`}
                          onClick={() => openComplaintDetail(c.id, 'thread')}
                          className="p-1.5 rounded-md text-[#5b32b8] dark:text-[#c4b5fd] hover:bg-[#efeaf9] dark:hover:bg-[#2f2654] transition-colors cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" strokeWidth={1.75} />
                        </button>
                        {canPin && (
                          <button
                            title={
                              c.isTrackedOnHome
                                ? 'Pinned on Dashboard'
                                : 'Pin to Dashboard tracker'
                            }
                            onClick={() => void pinComplaintToHome(c.id)}
                            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                              c.isTrackedOnHome
                                ? 'bg-[#efeaf9] dark:bg-[#2f2654] text-[#5b32b8] dark:text-[#c4b5fd]'
                                : 'text-[#756e8f] dark:text-[#a8a0c2] hover:bg-[#f2eef9] dark:hover:bg-[#2a2444]'
                            }`}
                          >
                            <Pin className="w-3.5 h-3.5" strokeWidth={1.75} />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            title="Delete complaint"
                            onClick={() => void deleteComplaint(c.id)}
                            className="p-1.5 rounded-md text-[#756e8f] dark:text-[#a8a0c2] hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="py-10 px-4 text-center rounded-lg bg-[#f8f6fc] dark:bg-[#221e38] border border-dashed border-[#dad3eb] dark:border-[#3a335c]">
          <div className="w-10 h-10 rounded-lg bg-[#efeaf9] dark:bg-[#2d2450] text-[#5b32b8] dark:text-[#c4b5fd] flex items-center justify-center mx-auto mb-2.5">
            <Search className="w-4 h-4" strokeWidth={1.75} />
          </div>
          <h3 className="font-display text-[14.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
            {complaints.length === 0
              ? t('empty.noComplaints')
              : 'No matching complaints'}
          </h3>
          <p className="text-[13px] text-[#645d7d] dark:text-[#a8a0c2] mt-1 mb-4">
            {complaints.length === 0
              ? t('empty.noComplaintsSub')
              : 'Adjust your search query or status filter.'}
          </p>
          {complaints.length > 0 ? (
            <button
              onClick={() => {
                setSearchQuery('');
                setComplaintsFilterStatus('All');
                setCategoryFilter('All');
              }}
              className="px-4 py-2 rounded-lg bg-[#5b32b8] text-white text-[13px] font-medium cursor-pointer"
            >
              {t('btn.clearFilters')}
            </button>
          ) : (
            <button
              onClick={openNewComplaint}
              className="px-4 py-2 rounded-lg bg-[#5b32b8] text-white text-[13px] font-medium cursor-pointer"
            >
              {t('btn.register')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
