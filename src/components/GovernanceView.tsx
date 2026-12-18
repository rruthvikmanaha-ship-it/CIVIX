import {
  BarChart3,
  CheckCircle2,
  FileSpreadsheet,
  History,
  Landmark,
  Map as MapIcon,
  Plus,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCog,
  XCircle,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useCivix } from '../context/CivixContext';
import {
  decideApprovalRequest,
  deleteWard,
  saveDepartmentBudget,
  saveWard,
  subscribeApprovalRequests,
  subscribeAuditLogs,
  subscribeDepartmentBudgets,
  subscribeMaterialLogs,
  subscribeWards,
  writeAuditLog,
} from '../lib/expansionStore';
import { printGovernanceReport } from '../lib/printReport';
import {
  AdminAuditLog,
  ApprovalRequest,
  DepartmentBudget,
  MaterialUsageRecord,
  MUNICIPAL_DEPARTMENTS,
  MunicipalWard,
  SLA_TARGET_DAYS,
} from '../types/civix';

type GovTab = 'budgets' | 'performance' | 'wards' | 'authority' | 'approvals' | 'audit';

export function GovernanceView() {
  const { profile, complaints, staffDirectory, assignStaff, showToast } = useCivix();
  const [activeTab, setActiveTab] = useState<GovTab>('budgets');

  const isAdmin = profile?.role === 'super_admin';

  const [budgets, setBudgets] = useState<DepartmentBudget[]>([]);
  const [materials, setMaterials] = useState<MaterialUsageRecord[]>([]);
  const [wards, setWards] = useState<MunicipalWard[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);

  // Budget form
  const [budDept, setBudDept] = useState(MUNICIPAL_DEPARTMENTS[0]);
  const [budYear, setBudYear] = useState('2026-27');
  const [budAlloc, setBudAlloc] = useState('');
  const [budSpent, setBudSpent] = useState('');
  const [budNotes, setBudNotes] = useState('');

  // Performance month selector
  const [reportMonth, setReportMonth] = useState(() => new Date().toISOString().slice(0, 7));

  // Ward form
  const [wardNum, setWardNum] = useState('');
  const [wardName, setWardName] = useState('');
  const [wardZone, setWardZone] = useState('');
  const [wardOfficerUid, setWardOfficerUid] = useState('');
  const [wardPop, setWardPop] = useState('');

  // Reassignment form
  const [reassignCompId, setReassignCompId] = useState('');
  const [reassignOfficerUid, setReassignOfficerUid] = useState('');
  const [reassignDept, setReassignDept] = useState(MUNICIPAL_DEPARTMENTS[0]);

  // Approval notes
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});

  // Audit search
  const [auditFilter, setAuditFilter] = useState('');

  useEffect(() => {
    if (!isAdmin || !profile) return;
    const unsubs = [
      subscribeDepartmentBudgets(setBudgets),
      subscribeMaterialLogs(setMaterials),
      subscribeWards(setWards),
      subscribeApprovalRequests(profile, setApprovals),
      subscribeAuditLogs(setAuditLogs),
    ];
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [isAdmin, profile]);

  const officers = useMemo(
    () => staffDirectory.filter((s) => s.active && (s.role === 'officer' || s.role === 'super_admin')),
    [staffDirectory]
  );

  const materialSpentByDept = useMemo(() => {
    const m = new Map<string, number>();
    for (const row of materials) {
      m.set(row.department, (m.get(row.department) ?? 0) + row.totalCost);
    }
    return m;
  }, [materials]);

  const periodComplaints = useMemo(() => {
    if (!reportMonth) return complaints;
    return complaints.filter((c) => {
      const ym = new Date(c.registeredAtMs).toISOString().slice(0, 7);
      return ym === reportMonth;
    });
  }, [complaints, reportMonth]);

  const performanceSummary = useMemo(() => {
    const map = new Map<
      string,
      { department: string; total: number; resolved: number; escalated: number; metSla: number }
    >();
    for (const c of periodComplaints) {
      const entry = map.get(c.department) || {
        department: c.department,
        total: 0,
        resolved: 0,
        escalated: 0,
        metSla: 0,
      };
      entry.total += 1;
      if (c.status === 'Escalated') entry.escalated += 1;
      if (c.status === 'Resolved') {
        entry.resolved += 1;
        const target = SLA_TARGET_DAYS[c.priority] ?? 3;
        const elapsed =
          c.resolutionDays > 0
            ? c.resolutionDays
            : c.resolvedAtMs
              ? Math.max(0.1, (c.resolvedAtMs - c.registeredAtMs) / (1000 * 60 * 60 * 24))
              : target;
        if (elapsed <= target) entry.metSla += 1;
      }
      map.set(c.department, entry);
    }
    const deptRows = Array.from(map.values())
      .map((r) => ({
        ...r,
        slaPct: r.resolved > 0 ? `${Math.round((r.metSla / r.resolved) * 100)}%` : '—',
      }))
      .sort((a, b) => b.total - a.total);

    const total = periodComplaints.length;
    const resolved = periodComplaints.filter((c) => c.status === 'Resolved').length;
    const escalated = periodComplaints.filter((c) => c.status === 'Escalated').length;
    const metSlaAll = deptRows.reduce((s, r) => s + r.metSla, 0);
    const slaPct = resolved > 0 ? `${Math.round((metSlaAll / resolved) * 100)}%` : '—';

    return { total, resolved, escalated, slaPct, deptRows };
  }, [periodComplaints]);

  const filteredAudit = useMemo(() => {
    const q = auditFilter.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (a) =>
        a.action.toLowerCase().includes(q) ||
        a.actorName.toLowerCase().includes(q) ||
        a.targetLabel.toLowerCase().includes(q) ||
        a.details.toLowerCase().includes(q)
    );
  }, [auditLogs, auditFilter]);

  if (!isAdmin) {
    return (
      <section className="civix-card rounded-xl p-8 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-rose-600 mx-auto" strokeWidth={1.75} />
        <h2 className="font-display text-[16px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
          Super Admin Authorization Required
        </h2>
        <p className="text-[13px] text-[#5c5477] dark:text-[#b4acd0]">
          Financial budgets, audit trails, ward registries, and administrative approvals are strictly restricted to Super Admin accounts.
        </p>
      </section>
    );
  }

  const handleSaveBudget = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    await saveDepartmentBudget(profile, {
      department: budDept,
      fiscalYear: budYear,
      allocatedAmount: Number(budAlloc) || 0,
      spentAmount: Number(budSpent) || 0,
      notes: budNotes,
    });
    setBudAlloc('');
    setBudSpent('');
    setBudNotes('');
    showToast(`Budget updated for ${budDept}.`);
  };

  const handleSaveWard = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !wardNum.trim() || !wardName.trim()) return;
    const off = officers.find((o) => o.uid === wardOfficerUid);
    await saveWard(profile, {
      wardNumber: wardNum,
      name: wardName,
      zone: wardZone || 'Central',
      officerUid: off?.uid || '',
      officerName: off?.displayName || 'Unassigned',
      populationEstimate: Number(wardPop) || 0,
      active: true,
    });
    setWardNum('');
    setWardName('');
    setWardZone('');
    setWardPop('');
    showToast('Ward saved.');
  };

  const handleReassign = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const comp = complaints.find((c) => c.id === reassignCompId);
    const off = officers.find((o) => o.uid === reassignOfficerUid) || null;
    if (!comp) return;
    await assignStaff(comp, { department: reassignDept, officer: off });
    await writeAuditLog(
      profile,
      'Complaint Reassigned',
      'Complaint',
      comp.referenceCode,
      `Dept: ${reassignDept}, Officer: ${off?.displayName || 'Unchanged'}`
    );
    showToast(`Reassigned ${comp.referenceCode}.`);
  };

  const tabs: Array<{ id: GovTab; label: string; icon: typeof Landmark }> = [
    { id: 'budgets', label: 'Budgets', icon: Landmark },
    { id: 'performance', label: 'Performance & SLA', icon: BarChart3 },
    { id: 'wards', label: 'Wards', icon: MapIcon },
    { id: 'authority', label: 'Authority & Reassign', icon: UserCog },
    { id: 'approvals', label: 'Approvals', icon: ShieldCheck },
    { id: 'audit', label: 'Audit Trail', icon: History },
  ];

  const inputCls =
    'w-full rounded-lg border border-[#dfd8ef] dark:border-[#393259] bg-white dark:bg-[#19152b] px-3 py-2 text-[13px] text-[#1b1734] dark:text-[#f2effa] placeholder:text-[#8b84a4] focus:outline-none focus:ring-2 focus:ring-[#5b32b8]/40';

  return (
    <div className="space-y-4">
      <section className="civix-card rounded-xl p-5">
        <p className="text-[11.5px] font-semibold text-[#5b32b8] dark:text-[#c4b5fd]">
          Executive Governance Console
        </p>
        <h1 className="font-display text-[20px] font-semibold text-[#1b1734] dark:text-[#f2effa] mt-0.5">
          Super Admin Oversight, Budgets &amp; Audit Controls
        </h1>
        <p className="text-[13px] text-[#5c5477] dark:text-[#b4acd0] mt-1">
          Monitor department budgets, SLA compliance, ward assignments, administrative approvals, and immutable audit logs.
        </p>
        <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[#efebf7] dark:border-[#2e2849] pt-3.5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12.5px] font-medium cursor-pointer ${
                  activeTab === tab.id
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

      {/* 1. DEPARTMENT BUDGET ALLOCATION & MONITORING */}
      {activeTab === 'budgets' && (
        <div className="space-y-4">
          <form onSubmit={(e) => void handleSaveBudget(e)} className="civix-card rounded-xl p-5 space-y-3">
            <h2 className="font-display text-[14.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
              Allocate / Update Department Budget
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
              <select value={budDept} onChange={(e) => setBudDept(e.target.value)} className={inputCls}>
                {MUNICIPAL_DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <input value={budYear} onChange={(e) => setBudYear(e.target.value)} placeholder="FY 2026-27" className={inputCls} />
              <input
                type="number"
                min="0"
                value={budAlloc}
                onChange={(e) => setBudAlloc(e.target.value)}
                placeholder="Allocated amount"
                className={inputCls}
                required
              />
              <input
                type="number"
                min="0"
                value={budSpent}
                onChange={(e) => setBudSpent(e.target.value)}
                placeholder="Recorded spent"
                className={inputCls}
              />
              <input
                value={budNotes}
                onChange={(e) => setBudNotes(e.target.value)}
                placeholder="Allocation notes"
                className={inputCls}
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[12.5px] font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
              Save Budget
            </button>
          </form>

          {budgets.length === 0 ? (
            <div className="civix-card rounded-xl p-10 text-center text-[13px] text-[#756e8f] dark:text-[#a8a0c2]">
              No department budget allocations recorded yet.
            </div>
          ) : (
            <div className="civix-card rounded-xl overflow-x-auto">
              <table className="w-full text-[12.5px]">
                <thead className="bg-[#f7f5fc] dark:bg-[#221e38] text-[#4c4566] dark:text-[#b4acd0]">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-semibold">Department</th>
                    <th className="text-left px-4 py-2.5 font-semibold">FY</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Allocated</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Recorded Spent</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Material Log Spend</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Remaining</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efebf7] dark:divide-[#2e2849]">
                  {budgets.map((b) => {
                    const matSpend = materialSpentByDept.get(b.department) ?? 0;
                    const effectiveSpent = Math.max(b.spentAmount, matSpend);
                    const remaining = b.allocatedAmount - effectiveSpent;
                    return (
                      <tr key={b.id}>
                        <td className="px-4 py-2.5 font-medium">{b.department}</td>
                        <td className="px-4 py-2.5 tabular-nums">{b.fiscalYear}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {b.allocatedAmount.toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {b.spentAmount.toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-[#5b32b8] dark:text-[#c4b5fd]">
                          {matSpend.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-semibold tabular-nums ${
                            remaining < 0 ? 'text-rose-600' : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {remaining.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 2. PERFORMANCE COMPARISON, SLA & MONTHLY GOVERNANCE REPORT */}
      {activeTab === 'performance' && (
        <div className="space-y-4">
          <section className="civix-card rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <FileSpreadsheet className="w-4 h-4 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
              <div>
                <h2 className="font-display text-[15px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
                  Monthly Governance &amp; SLA Report
                </h2>
                <p className="text-[12px] text-[#6d6687] dark:text-[#a8a0c2]">
                  Real database aggregates filtered by registration month.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="month"
                value={reportMonth}
                onChange={(e) => setReportMonth(e.target.value)}
                className="rounded-lg border border-[#dfd8ef] dark:border-[#393259] bg-white dark:bg-[#19152b] px-3 py-1.5 text-[12.5px]"
              />
              <button
                type="button"
                onClick={() =>
                  printGovernanceReport({
                    monthLabel: reportMonth || 'All Time',
                    total: performanceSummary.total,
                    resolved: performanceSummary.resolved,
                    escalated: performanceSummary.escalated,
                    slaPct: performanceSummary.slaPct,
                    deptRows: performanceSummary.deptRows.map((r) => ({
                      department: r.department,
                      total: r.total,
                      resolved: r.resolved,
                      escalated: r.escalated,
                      slaPct: r.slaPct,
                    })),
                    budgetRows: budgets.map((b) => ({
                      department: b.department,
                      allocated: b.allocatedAmount,
                      spent: Math.max(b.spentAmount, materialSpentByDept.get(b.department) ?? 0),
                    })),
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[12.5px] font-medium cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" strokeWidth={1.75} />
                Print PDF Report
              </button>
            </div>
          </section>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'Total Registered', value: performanceSummary.total },
              { label: 'Resolved', value: performanceSummary.resolved },
              { label: 'Escalated', value: performanceSummary.escalated },
              { label: 'SLA Compliance', value: performanceSummary.slaPct },
            ].map((k) => (
              <div key={k.label} className="civix-card rounded-xl p-4">
                <p className="text-[11.5px] text-[#6d6687] dark:text-[#a8a0c2]">{k.label}</p>
                <p className="font-display text-[20px] font-semibold text-[#1b1734] dark:text-[#f2effa] tabular-nums mt-0.5">
                  {k.value}
                </p>
              </div>
            ))}
          </div>

          {performanceSummary.deptRows.length === 0 ? (
            <div className="civix-card rounded-xl p-10 text-center text-[13px] text-[#756e8f] dark:text-[#a8a0c2]">
              No complaints recorded for {reportMonth}.
            </div>
          ) : (
            <div className="civix-card rounded-xl overflow-x-auto">
              <table className="w-full text-[12.5px]">
                <thead className="bg-[#f7f5fc] dark:bg-[#221e38] text-[#4c4566] dark:text-[#b4acd0]">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-semibold">Department</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Total</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Resolved</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Escalated</th>
                    <th className="text-right px-4 py-2.5 font-semibold">SLA %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efebf7] dark:divide-[#2e2849]">
                  {performanceSummary.deptRows.map((r) => (
                    <tr key={r.department}>
                      <td className="px-4 py-2.5 font-medium">{r.department}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{r.total}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{r.resolved}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{r.escalated}</td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-[#5b32b8] dark:text-[#c4b5fd]">
                        {r.slaPct}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 3. WARD MANAGEMENT */}
      {activeTab === 'wards' && (
        <div className="space-y-4">
          <form onSubmit={(e) => void handleSaveWard(e)} className="civix-card rounded-xl p-5 space-y-3">
            <h2 className="font-display text-[14.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
              Add Municipal Ward
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
              <input value={wardNum} onChange={(e) => setWardNum(e.target.value)} placeholder="Ward #" className={inputCls} required />
              <input value={wardName} onChange={(e) => setWardName(e.target.value)} placeholder="Ward name" className={inputCls} required />
              <input value={wardZone} onChange={(e) => setWardZone(e.target.value)} placeholder="Zone" className={inputCls} />
              <select value={wardOfficerUid} onChange={(e) => setWardOfficerUid(e.target.value)} className={inputCls}>
                <option value="">Assign Ward Officer</option>
                {officers.map((o) => (
                  <option key={o.uid} value={o.uid}>
                    {o.displayName}
                  </option>
                ))}
              </select>
              <input type="number" min="0" value={wardPop} onChange={(e) => setWardPop(e.target.value)} placeholder="Est. Population" className={inputCls} />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[12.5px] font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
              Save Ward
            </button>
          </form>

          {wards.length === 0 ? (
            <div className="civix-card rounded-xl p-10 text-center text-[13px] text-[#756e8f] dark:text-[#a8a0c2]">
              No municipal wards configured yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {wards.map((w) => (
                <article key={w.id} className="civix-card rounded-xl p-4 flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold text-[#5b32b8] dark:text-[#c4b5fd]">
                      Ward {w.wardNumber} · {w.zone}
                    </p>
                    <h3 className="text-[14.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
                      {w.name}
                    </h3>
                    <p className="text-[12px] text-[#5c5477] dark:text-[#b4acd0] mt-1">
                      Officer: {w.officerName}
                    </p>
                    {w.populationEstimate > 0 && (
                      <p className="text-[11px] text-[#756e8f] tabular-nums">
                        Est. Population: {w.populationEstimate.toLocaleString()}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label="Delete ward"
                    onClick={() => profile && void deleteWard(profile, w)}
                    className="p-1.5 rounded-md text-[#756e8f] hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. OFFICER AUTHORITY HIERARCHY & COMPLAINT REASSIGNMENT */}
      {activeTab === 'authority' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-5 civix-card rounded-xl p-5 space-y-3">
            <h2 className="font-display text-[15px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
              Quick Complaint Reassignment
            </h2>
            <form onSubmit={(e) => void handleReassign(e)} className="space-y-2.5">
              <select value={reassignCompId} onChange={(e) => setReassignCompId(e.target.value)} className={inputCls} required>
                <option value="">Select Complaint</option>
                {complaints.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.referenceCode} — {c.assignedOfficerName}
                  </option>
                ))}
              </select>
              <select value={reassignDept} onChange={(e) => setReassignDept(e.target.value)} className={inputCls}>
                {MUNICIPAL_DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <select value={reassignOfficerUid} onChange={(e) => setReassignOfficerUid(e.target.value)} className={inputCls}>
                <option value="">Select Target Officer</option>
                {officers.map((o) => (
                  <option key={o.uid} value={o.uid}>
                    {o.displayName} ({o.department})
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[12.5px] font-medium cursor-pointer"
              >
                Reassign &amp; Log Audit Entry
              </button>
            </form>
          </section>

          <section className="lg:col-span-7 civix-card rounded-xl p-5 space-y-3">
            <h2 className="font-display text-[15px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
              Officer Authority Hierarchy
            </h2>
            {(['super_admin', 'officer', 'field_worker'] as const).map((tier) => {
              const members = staffDirectory.filter((s) => s.active && s.role === tier);
              const label =
                tier === 'super_admin'
                  ? 'Tier 1 — Super Admin Authority'
                  : tier === 'officer'
                    ? 'Tier 2 — Department Officers'
                    : 'Tier 3 — Field Workers';
              return (
                <div key={tier} className="rounded-lg border border-[#e6e1f1] dark:border-[#342e52] p-3">
                  <p className="text-[12px] font-semibold text-[#5b32b8] dark:text-[#c4b5fd] mb-1.5">
                    {label} ({members.length})
                  </p>
                  {members.length === 0 ? (
                    <p className="text-[12px] text-[#756e8f]">No staff assigned to this tier yet.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {members.map((m) => (
                        <span
                          key={m.uid}
                          className="px-2.5 py-1 rounded-md bg-[#f4f1fa] dark:bg-[#2b2548] text-[12px] text-[#1b1734] dark:text-[#f2effa]"
                        >
                          {m.displayName} <span className="text-[#6d6687] dark:text-[#a8a0c2]">· {m.department}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        </div>
      )}

      {/* 5. ADMINISTRATIVE APPROVAL WORKFLOW */}
      {activeTab === 'approvals' && (
        <section className="space-y-3">
          {approvals.length === 0 ? (
            <div className="civix-card rounded-xl p-10 text-center text-[13px] text-[#756e8f] dark:text-[#a8a0c2]">
              No pending administrative approval requests.
            </div>
          ) : (
            approvals.map((req) => (
              <article key={req.id} className="civix-card rounded-xl p-4 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold text-[#5b32b8] dark:text-[#c4b5fd]">
                      {req.requestType} · {req.department} {req.complaintRef ? `· ${req.complaintRef}` : ''}
                    </p>
                    <h3 className="text-[14.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
                      {req.title}
                    </h3>
                    <p className="text-[12.5px] text-[#544c6e] dark:text-[#c2b9da] mt-0.5">{req.details}</p>
                    <p className="text-[11px] text-[#756e8f] mt-1 tabular-nums">
                      Requested by {req.requestedByName} {req.amount > 0 ? `· Amount: ${req.amount.toLocaleString()}` : ''}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-md text-[11.5px] font-medium ${
                      req.status === 'Approved'
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700'
                        : req.status === 'Rejected'
                          ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700'
                          : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800'
                    }`}
                  >
                    {req.status}
                  </span>
                </div>
                {req.status === 'Pending' && profile && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-[#efebf7] dark:border-[#2e2849]">
                    <input
                      value={decisionNotes[req.id] || ''}
                      onChange={(e) =>
                        setDecisionNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                      }
                      placeholder="Decision rationale (optional)"
                      className={`flex-1 ${inputCls}`}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        void decideApprovalRequest(
                          profile,
                          req,
                          'Approved',
                          decisionNotes[req.id] || ''
                        ).then(() => showToast('Request approved.'))
                      }
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-emerald-600 text-white text-[12px] font-medium cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void decideApprovalRequest(
                          profile,
                          req,
                          'Rejected',
                          decisionNotes[req.id] || ''
                        ).then(() => showToast('Request rejected.', 'info'))
                      }
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-rose-600 text-white text-[12px] font-medium cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" strokeWidth={1.75} />
                      Reject
                    </button>
                  </div>
                )}
              </article>
            ))
          )}
        </section>
      )}

      {/* 6. IMMUTABLE ADMINISTRATIVE AUDIT TRAIL */}
      {activeTab === 'audit' && (
        <section className="civix-card rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-[15px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
              Administrative Audit Trail
            </h2>
            <input
              value={auditFilter}
              onChange={(e) => setAuditFilter(e.target.value)}
              placeholder="Filter logs..."
              className="rounded-lg border border-[#dfd8ef] dark:border-[#393259] bg-white dark:bg-[#19152b] px-3 py-1.5 text-[12.5px] w-60"
            />
          </div>
          {filteredAudit.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-[#756e8f] dark:text-[#a8a0c2]">
              No audit log entries recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px]">
                <thead className="bg-[#f7f5fc] dark:bg-[#221e38] text-[#4c4566] dark:text-[#b4acd0]">
                  <tr>
                    <th className="text-left px-3 py-2 font-semibold">Timestamp</th>
                    <th className="text-left px-3 py-2 font-semibold">Actor</th>
                    <th className="text-left px-3 py-2 font-semibold">Action</th>
                    <th className="text-left px-3 py-2 font-semibold">Target</th>
                    <th className="text-left px-3 py-2 font-semibold">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efebf7] dark:divide-[#2e2849]">
                  {filteredAudit.map((log) => (
                    <tr key={log.id}>
                      <td className="px-3 py-2 tabular-nums whitespace-nowrap">
                        {new Date(log.createdAtMs).toLocaleString()}
                      </td>
                      <td className="px-3 py-2 font-medium">{log.actorName}</td>
                      <td className="px-3 py-2 text-[#5b32b8] dark:text-[#c4b5fd] font-medium">
                        {log.action}
                      </td>
                      <td className="px-3 py-2">{log.targetLabel}</td>
                      <td className="px-3 py-2 text-[#5c5477] dark:text-[#b4acd0]">{log.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
