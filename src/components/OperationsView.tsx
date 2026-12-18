import {
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  MapPin,
  MessageSquare,
  Package,
  Plus,
  Printer,
  Send,
  ShieldAlert,
  Users,
  XCircle,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useCivix } from '../context/CivixContext';
import {
  checkInAttendance,
  checkOutAttendance,
  createWorkOrder,
  logFieldVisit,
  logMaterialUsage,
  postDepartmentMessage,
  subscribeAttendanceRecords,
  subscribeDepartmentMessages,
  subscribeFieldVisits,
  subscribeMaterialLogs,
  subscribeWorkOrders,
  updateWorkOrder,
} from '../lib/expansionStore';
import { printInspectionReport } from '../lib/printReport';
import {
  AttendanceRecord,
  ChecklistItem,
  DepartmentMessage,
  FieldVisitRecord,
  MaterialUsageRecord,
  MUNICIPAL_DEPARTMENTS,
  WorkOrder,
} from '../types/civix';

type OpsTab =
  | 'orders'
  | 'calendar'
  | 'visits'
  | 'materials'
  | 'comms'
  | 'attendance'
  | 'workload';

const DEFAULT_CHECKLIST: string[] = [
  'Site inspected and photo documented',
  'Safety hazard cleared / cordoned',
  'Repair or service completed',
  'Post-work verification photo uploaded',
];

export function OperationsView() {
  const { profile, complaints, staffDirectory, openComplaintDetail, showToast } = useCivix();
  const [activeTab, setActiveTab] = useState<OpsTab>('orders');

  const isStaff =
    profile?.role === 'officer' ||
    profile?.role === 'field_worker' ||
    profile?.role === 'super_admin';
  const isOfficerOrAdmin =
    profile?.role === 'officer' || profile?.role === 'super_admin';

  const [orders, setOrders] = useState<WorkOrder[]>([]);
  const [visits, setVisits] = useState<FieldVisitRecord[]>([]);
  const [materials, setMaterials] = useState<MaterialUsageRecord[]>([]);
  const [messages, setMessages] = useState<DepartmentMessage[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);

  // Work order form
  const [woComplaintId, setWoComplaintId] = useState('');
  const [woTitle, setWoTitle] = useState('');
  const [woInstructions, setWoInstructions] = useState('');
  const [woWorkerUid, setWoWorkerUid] = useState('');
  const [woDueDate, setWoDueDate] = useState('');
  const [summaryDrafts, setSummaryDrafts] = useState<Record<string, string>>({});

  // Field visit form
  const [fvComplaintId, setFvComplaintId] = useState('');
  const [fvDate, setFvDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [fvLocNote, setFvLocNote] = useState('');
  const [fvFindings, setFvFindings] = useState('');
  const [fvStatus, setFvStatus] =
    useState<FieldVisitRecord['statusAfterVisit']>('Work Ongoing');

  // Material usage form
  const [matComplaintId, setMatComplaintId] = useState('');
  const [matOrderId, setMatOrderId] = useState('');
  const [matItem, setMatItem] = useState('');
  const [matQty, setMatQty] = useState('1');
  const [matUnit, setMatUnit] = useState('units');
  const [matUnitCost, setMatUnitCost] = useState('0');

  // Internal comms form
  const [msgDept, setMsgDept] = useState(profile?.department || MUNICIPAL_DEPARTMENTS[0]);
  const [msgRef, setMsgRef] = useState('');
  const [msgBody, setMsgBody] = useState('');

  // Attendance note
  const [attNote, setAttNote] = useState('');

  // Calendar month cursor
  const [calCursor, setCalCursor] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  useEffect(() => {
    if (!isStaff || !profile) return;
    const unsubs = [
      subscribeWorkOrders(setOrders),
      subscribeFieldVisits(setVisits),
      subscribeMaterialLogs(setMaterials),
      subscribeDepartmentMessages(setMessages),
      subscribeAttendanceRecords(profile, setAttendance),
    ];
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [isStaff, profile]);

  const fieldWorkers = useMemo(
    () => staffDirectory.filter((s) => s.active && s.role === 'field_worker'),
    [staffDirectory]
  );

  const calendarDays = useMemo(() => {
    const first = new Date(calCursor.year, calCursor.month, 1);
    const daysInMonth = new Date(calCursor.year, calCursor.month + 1, 0).getDate();
    const startPad = first.getDay();
    const cells: Array<{ day: number | null; dateKey: string }> = [];
    for (let i = 0; i < startPad; i++) cells.push({ day: null, dateKey: `pad-${i}` });
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(calCursor.month + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      cells.push({ day: d, dateKey: `${calCursor.year}-${mm}-${dd}` });
    }
    return cells;
  }, [calCursor]);

  const workloadRows = useMemo(() => {
    const map = new Map<
      string,
      {
        uid: string;
        name: string;
        role: string;
        department: string;
        openComplaints: number;
        openOrders: number;
        resolvedComplaints: number;
      }
    >();
    for (const s of staffDirectory) {
      if (!s.active) continue;
      map.set(s.uid, {
        uid: s.uid,
        name: s.displayName,
        role: s.role,
        department: s.department,
        openComplaints: 0,
        openOrders: 0,
        resolvedComplaints: 0,
      });
    }
    for (const c of complaints) {
      const addTo = (uid: string) => {
        if (!uid) return;
        const row = map.get(uid);
        if (!row) return;
        if (c.status === 'Resolved') row.resolvedComplaints += 1;
        else if (c.status !== 'Rejected') row.openComplaints += 1;
      };
      addTo(c.assignedOfficerId);
      addTo(c.assignedFieldWorkerId);
    }
    for (const o of orders) {
      if (o.status === 'Approved') continue;
      if (o.assignedFieldWorkerId && map.has(o.assignedFieldWorkerId)) {
        map.get(o.assignedFieldWorkerId)!.openOrders += 1;
      }
      if (o.assignedOfficerId && map.has(o.assignedOfficerId)) {
        map.get(o.assignedOfficerId)!.openOrders += 1;
      }
    }
    return Array.from(map.values()).sort(
      (a, b) =>
        b.openComplaints + b.openOrders - (a.openComplaints + a.openOrders)
    );
  }, [staffDirectory, complaints, orders]);

  const materialTotalsByDept = useMemo(() => {
    const totals = new Map<string, number>();
    for (const m of materials) {
      totals.set(m.department, (totals.get(m.department) ?? 0) + m.totalCost);
    }
    return Array.from(totals.entries()).sort((a, b) => b[1] - a[1]);
  }, [materials]);

  const todayKey = new Date().toISOString().slice(0, 10);
  const myActiveShift = attendance.find(
    (a) => a.staffUid === profile?.uid && a.dateKey === todayKey && a.status !== 'Checked Out'
  );

  if (!isStaff) {
    return (
      <section className="civix-card rounded-xl p-8 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto" strokeWidth={1.75} />
        <h2 className="font-display text-[16px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
          Staff Access Required
        </h2>
        <p className="text-[13px] text-[#5c5477] dark:text-[#b4acd0]">
          The Operations portal is restricted to assigned Officers, Field Workers, and Super Admins.
        </p>
      </section>
    );
  }

  const handleCreateWorkOrder = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const comp = complaints.find((c) => c.id === woComplaintId);
    if (!comp || !woTitle.trim()) return;
    const worker = fieldWorkers.find((w) => w.uid === woWorkerUid);
    const checklist: ChecklistItem[] = DEFAULT_CHECKLIST.map((label, i) => ({
      id: `chk_${i + 1}`,
      label,
      done: false,
    }));
    await createWorkOrder({
      complaintId: comp.id,
      complaintRef: comp.referenceCode,
      title: woTitle,
      instructions: woInstructions,
      department: comp.department,
      assignedOfficerId: comp.assignedOfficerId || profile.uid,
      assignedOfficerName: comp.assignedOfficerName || profile.displayName,
      assignedFieldWorkerId: worker?.uid || comp.assignedFieldWorkerId || '',
      assignedFieldWorkerName: worker?.displayName || comp.assignedFieldWorkerName || 'Unassigned',
      dueDate: woDueDate,
      checklist,
    });
    setWoTitle('');
    setWoInstructions('');
    setWoDueDate('');
    showToast(`Work order created for ${comp.referenceCode}.`);
  };

  const handleToggleChecklist = async (order: WorkOrder, itemId: string) => {
    const next = order.checklist.map((c) =>
      c.id === itemId ? { ...c, done: !c.done } : c
    );
    await updateWorkOrder(order.id, { checklist: next });
  };

  const handleLogVisit = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const comp = complaints.find((c) => c.id === fvComplaintId);
    if (!comp || !fvFindings.trim()) return;
    await logFieldVisit(profile, {
      complaintId: comp.id,
      complaintRef: comp.referenceCode,
      department: comp.department,
      visitDate: fvDate,
      locationNote: fvLocNote || comp.location,
      findings: fvFindings,
      statusAfterVisit: fvStatus,
    });
    setFvFindings('');
    setFvLocNote('');
    showToast('Field visit logged.');
  };

  const handleLogMaterial = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const comp = complaints.find((c) => c.id === matComplaintId);
    if (!comp || !matItem.trim()) return;
    await logMaterialUsage(profile, {
      complaintId: comp.id,
      complaintRef: comp.referenceCode,
      workOrderId: matOrderId,
      department: comp.department,
      itemName: matItem,
      quantity: Number(matQty) || 1,
      unit: matUnit,
      unitCost: Number(matUnitCost) || 0,
    });
    setMatItem('');
    setMatQty('1');
    setMatUnitCost('0');
    showToast('Material usage recorded.');
  };

  const handleSendDeptMsg = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !msgBody.trim()) return;
    await postDepartmentMessage(profile, {
      department: msgDept,
      complaintRef: msgRef,
      message: msgBody,
    });
    setMsgBody('');
    setMsgRef('');
  };

  const tabs: Array<{ id: OpsTab; label: string; icon: typeof ClipboardCheck }> = [
    { id: 'orders', label: 'Work Orders', icon: ClipboardCheck },
    { id: 'calendar', label: 'Task Calendar', icon: CalendarDays },
    { id: 'visits', label: 'Field Visits', icon: MapPin },
    { id: 'materials', label: 'Materials', icon: Package },
    { id: 'comms', label: 'Dept Comms', icon: MessageSquare },
    { id: 'attendance', label: 'Attendance', icon: Clock },
    { id: 'workload', label: 'Workload', icon: Users },
  ];

  const inputCls =
    'w-full rounded-lg border border-[#dfd8ef] dark:border-[#393259] bg-white dark:bg-[#19152b] px-3 py-2 text-[13px] text-[#1b1734] dark:text-[#f2effa] placeholder:text-[#8b84a4] focus:outline-none focus:ring-2 focus:ring-[#5b32b8]/40';

  const monthLabel = new Date(calCursor.year, calCursor.month, 1).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="space-y-4">
      <section className="civix-card rounded-xl p-5">
        <p className="text-[11.5px] font-semibold text-[#5b32b8] dark:text-[#c4b5fd]">
          Officer &amp; Field Worker Operations
        </p>
        <h1 className="font-display text-[20px] font-semibold text-[#1b1734] dark:text-[#f2effa] mt-0.5">
          Field Dispatch, Work Orders &amp; Inspection Console
        </h1>
        <p className="text-[13px] text-[#5c5477] dark:text-[#b4acd0] mt-1">
          Coordinate complaint work orders, checklists, inspections, materials, staff attendance, and internal department updates.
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

      {/* 1. WORK ORDERS, CHECKLISTS & RESOLUTION APPROVAL */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          {isOfficerOrAdmin && (
            <form onSubmit={(e) => void handleCreateWorkOrder(e)} className="civix-card rounded-xl p-5 space-y-3">
              <h2 className="font-display text-[14.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
                Issue Digital Work Order
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={woComplaintId}
                  onChange={(e) => setWoComplaintId(e.target.value)}
                  className={inputCls}
                  required
                >
                  <option value="">Select Complaint</option>
                  {complaints.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.referenceCode} — {c.title.slice(0, 38)}
                    </option>
                  ))}
                </select>
                <input
                  value={woTitle}
                  onChange={(e) => setWoTitle(e.target.value)}
                  placeholder="Work order title"
                  className={inputCls}
                  required
                />
                <input
                  type="date"
                  value={woDueDate}
                  onChange={(e) => setWoDueDate(e.target.value)}
                  className={inputCls}
                />
                <select
                  value={woWorkerUid}
                  onChange={(e) => setWoWorkerUid(e.target.value)}
                  className={inputCls}
                >
                  <option value="">Assign Field Worker (optional)</option>
                  {fieldWorkers.map((w) => (
                    <option key={w.uid} value={w.uid}>
                      {w.displayName} ({w.department})
                    </option>
                  ))}
                </select>
                <input
                  value={woInstructions}
                  onChange={(e) => setWoInstructions(e.target.value)}
                  placeholder="Field instructions & safety notes"
                  className={`sm:col-span-2 ${inputCls}`}
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[12.5px] font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                Create Work Order
              </button>
            </form>
          )}

          {orders.length === 0 ? (
            <div className="civix-card rounded-xl p-10 text-center text-[13px] text-[#756e8f] dark:text-[#a8a0c2]">
              No work orders issued yet. Create a work order linked to an active complaint to track checklists and inspections.
            </div>
          ) : (
            <div className="space-y-3.5">
              {orders.map((order) => {
                const doneCount = order.checklist.filter((c) => c.done).length;
                const linkedVisits = visits.filter((v) => v.complaintId === order.complaintId);
                return (
                  <article key={order.id} className="civix-card rounded-xl p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-medium">
                          <button
                            type="button"
                            onClick={() => openComplaintDetail(order.complaintId)}
                            className="text-[#5b32b8] dark:text-[#c4b5fd] font-semibold hover:underline cursor-pointer tabular-nums"
                          >
                            {order.complaintRef}
                          </button>
                          <span className="text-[#8b84a4]">·</span>
                          <span className="text-[#5c5477] dark:text-[#b4acd0]">{order.department}</span>
                          {order.dueDate && (
                            <>
                              <span className="text-[#8b84a4]">·</span>
                              <span className="text-[#5c5477] dark:text-[#b4acd0] tabular-nums">Due {order.dueDate}</span>
                            </>
                          )}
                        </div>
                        <h3 className="text-[14.5px] font-semibold text-[#1b1734] dark:text-[#f2effa] mt-0.5">
                          {order.title}
                        </h3>
                        <p className="text-[12px] text-[#5c5477] dark:text-[#b4acd0] mt-0.5">
                          Officer: {order.assignedOfficerName} · Field Worker: {order.assignedFieldWorkerName}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-1 rounded-md text-[11.5px] font-medium ${
                            order.status === 'Approved'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              : order.status === 'Rejected'
                                ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                                : order.status === 'Awaiting Approval'
                                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                                  : 'bg-[#f4f1fa] dark:bg-[#2b2548] text-[#463087] dark:text-[#d6c9ff]'
                          }`}
                        >
                          {order.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => printInspectionReport(order, linkedVisits)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#dfd8ef] dark:border-[#393259] text-[11.5px] font-medium text-[#3c3558] dark:text-[#d0c8ea] hover:bg-[#f4f1fa] dark:hover:bg-[#2b2548] cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" strokeWidth={1.75} />
                          Inspection PDF
                        </button>
                      </div>
                    </div>

                    {order.instructions && (
                      <p className="text-[12.5px] text-[#4c4566] dark:text-[#c2b9da] bg-[#f8f6fc] dark:bg-[#221e38] rounded-lg px-3 py-2 border border-[#efebf7] dark:border-[#342e52]">
                        {order.instructions}
                      </p>
                    )}

                    {/* Work completion checklist */}
                    <div className="space-y-1.5">
                      <p className="text-[11.5px] font-semibold text-[#5c5477] dark:text-[#b4acd0] tabular-nums">
                        Completion Checklist ({doneCount}/{order.checklist.length})
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {order.checklist.map((item) => (
                          <label
                            key={item.id}
                            className="flex items-center gap-2 rounded-lg border border-[#e6e1f1] dark:border-[#342e52] px-3 py-1.5 text-[12.5px] cursor-pointer hover:bg-[#faf9fd] dark:hover:bg-[#25203e]"
                          >
                            <input
                              type="checkbox"
                              checked={item.done}
                              onChange={() => void handleToggleChecklist(order, item.id)}
                            />
                            <span
                              className={
                                item.done
                                  ? 'line-through text-[#8b84a4]'
                                  : 'text-[#1b1734] dark:text-[#f2effa]'
                              }
                            >
                              {item.label}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>

                    {/* Inspection summary & Approval workflow */}
                    <div className="pt-2 border-t border-[#efebf7] dark:border-[#2e2849] flex flex-col sm:flex-row gap-2">
                      <input
                        value={summaryDrafts[order.id] ?? order.inspectionSummary}
                        onChange={(e) =>
                          setSummaryDrafts((prev) => ({ ...prev, [order.id]: e.target.value }))
                        }
                        placeholder="Add digital inspection summary before sign-off..."
                        className={`flex-1 ${inputCls}`}
                      />
                      <div className="flex flex-wrap gap-1.5 shrink-0">
                        {order.status !== 'Approved' && (
                          <button
                            type="button"
                            onClick={() =>
                              void updateWorkOrder(order.id, {
                                status: 'Awaiting Approval',
                                inspectionSummary:
                                  summaryDrafts[order.id] ?? order.inspectionSummary,
                              }).then(() => showToast('Submitted for resolution approval.'))
                            }
                            className="px-3 py-2 rounded-lg bg-[#5b32b8] text-white text-[12px] font-medium cursor-pointer"
                          >
                            Submit Approval
                          </button>
                        )}
                        {isOfficerOrAdmin && order.status === 'Awaiting Approval' && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                void updateWorkOrder(order.id, {
                                  status: 'Approved',
                                  approvedByUid: profile?.uid,
                                  approvedByName: profile?.displayName,
                                }).then(() => showToast('Work order resolution approved.'))
                              }
                              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-emerald-600 text-white text-[12px] font-medium cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void updateWorkOrder(order.id, {
                                  status: 'Rejected',
                                }).then(() => showToast('Sent back for rework.', 'info'))
                              }
                              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-rose-600 text-white text-[12px] font-medium cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" strokeWidth={1.75} />
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 2. TASK CALENDAR */}
      {activeTab === 'calendar' && (
        <section className="civix-card rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[15px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
              {monthLabel}
            </h2>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setCalCursor((p) =>
                    p.month === 0 ? { year: p.year - 1, month: 11 } : { ...p, month: p.month - 1 }
                  )
                }
                className="px-3 py-1 rounded-md border border-[#dfd8ef] dark:border-[#393259] text-[12px] cursor-pointer"
              >
                Prev
              </button>
              <button
                type="button"
                onClick={() =>
                  setCalCursor((p) =>
                    p.month === 11 ? { year: p.year + 1, month: 0 } : { ...p, month: p.month + 1 }
                  )
                }
                className="px-3 py-1 rounded-md border border-[#dfd8ef] dark:border-[#393259] text-[12px] cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-[11px] font-semibold text-[#6d6687] dark:text-[#a8a0c2]">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="text-center py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {calendarDays.map((cell) => {
              if (!cell.day) {
                return <div key={cell.dateKey} className="min-h-[76px] rounded-lg bg-[#faf9fd]/40 dark:bg-[#19152b]/40" />;
              }
              const dayOrders = orders.filter((o) => o.dueDate === cell.dateKey);
              const dayVisits = visits.filter((v) => v.visitDate === cell.dateKey);
              const daySlas = complaints.filter(
                (c) =>
                  c.status !== 'Resolved' &&
                  c.status !== 'Rejected' &&
                  c.expectedResolutionDate &&
                  c.expectedResolutionDate.slice(0, 10) === cell.dateKey
              );
              const isToday = cell.dateKey === todayKey;
              return (
                <div
                  key={cell.dateKey}
                  className={`min-h-[82px] rounded-lg border p-1.5 text-[10.5px] space-y-1 ${
                    isToday
                      ? 'border-[#5b32b8] bg-[#f4effc] dark:bg-violet-950/35'
                      : 'border-[#e6e1f1] dark:border-[#342e52] bg-white dark:bg-[#1e1a33]'
                  }`}
                >
                  <div className="font-semibold text-[#1b1734] dark:text-[#f2effa] tabular-nums">
                    {cell.day}
                  </div>
                  {dayOrders.map((o) => (
                    <div
                      key={o.id}
                      className="truncate rounded px-1 py-0.5 bg-violet-100 dark:bg-violet-900/50 text-violet-800 dark:text-violet-200"
                    >
                      WO: {o.complaintRef}
                    </div>
                  ))}
                  {dayVisits.map((v) => (
                    <div
                      key={v.id}
                      className="truncate rounded px-1 py-0.5 bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200"
                    >
                      Visit: {v.complaintRef}
                    </div>
                  ))}
                  {daySlas.slice(0, 2).map((c) => (
                    <div
                      key={c.id}
                      className="truncate rounded px-1 py-0.5 bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200"
                    >
                      SLA: {c.referenceCode}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. FIELD VISITS */}
      {activeTab === 'visits' && (
        <div className="space-y-4">
          <form onSubmit={(e) => void handleLogVisit(e)} className="civix-card rounded-xl p-5 space-y-3">
            <h2 className="font-display text-[14.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
              Log Field Visit Record
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <select
                value={fvComplaintId}
                onChange={(e) => setFvComplaintId(e.target.value)}
                className={inputCls}
                required
              >
                <option value="">Select Complaint</option>
                {complaints.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.referenceCode} — {c.title.slice(0, 30)}
                  </option>
                ))}
              </select>
              <input type="date" value={fvDate} onChange={(e) => setFvDate(e.target.value)} className={inputCls} />
              <select
                value={fvStatus}
                onChange={(e) => setFvStatus(e.target.value as FieldVisitRecord['statusAfterVisit'])}
                className={inputCls}
              >
                <option value="Inspection Pending">Inspection Pending</option>
                <option value="Action Required">Action Required</option>
                <option value="Work Ongoing">Work Ongoing</option>
                <option value="Ready for Verification">Ready for Verification</option>
              </select>
              <input
                value={fvLocNote}
                onChange={(e) => setFvLocNote(e.target.value)}
                placeholder="Site landmark note"
                className={inputCls}
              />
            </div>
            <textarea
              value={fvFindings}
              onChange={(e) => setFvFindings(e.target.value)}
              rows={2}
              placeholder="On-site findings and actions taken..."
              className={inputCls}
              required
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[12.5px] font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
              Save Visit Record
            </button>
          </form>

          {visits.length === 0 ? (
            <div className="civix-card rounded-xl p-10 text-center text-[13px] text-[#756e8f] dark:text-[#a8a0c2]">
              No field visits logged yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {visits.map((v) => (
                <div key={v.id} className="civix-card rounded-xl p-4 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-[11.5px] font-semibold text-[#5b32b8] dark:text-[#c4b5fd] tabular-nums">
                      {v.complaintRef} · {v.visitDate} · {v.statusAfterVisit}
                    </p>
                    <p className="text-[13px] text-[#1b1734] dark:text-[#f2effa] mt-1">{v.findings}</p>
                    <p className="text-[11.5px] text-[#756e8f] dark:text-[#9c94b8] mt-1">
                      {v.officerName} · {v.department} · {v.locationNote}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. MATERIAL USAGE RECORDS */}
      {activeTab === 'materials' && (
        <div className="space-y-4">
          <form onSubmit={(e) => void handleLogMaterial(e)} className="civix-card rounded-xl p-5 space-y-3">
            <h2 className="font-display text-[14.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
              Record Material Usage
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={matComplaintId}
                onChange={(e) => setMatComplaintId(e.target.value)}
                className={inputCls}
                required
              >
                <option value="">Select Complaint</option>
                {complaints.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.referenceCode} — {c.department}
                  </option>
                ))}
              </select>
              <select
                value={matOrderId}
                onChange={(e) => setMatOrderId(e.target.value)}
                className={inputCls}
              >
                <option value="">Link Work Order (optional)</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.complaintRef} — {o.title.slice(0, 28)}
                  </option>
                ))}
              </select>
              <input
                value={matItem}
                onChange={(e) => setMatItem(e.target.value)}
                placeholder="Material (e.g. LED Bulb, Asphalt Bag)"
                className={inputCls}
                required
              />
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={matQty}
                onChange={(e) => setMatQty(e.target.value)}
                placeholder="Quantity"
                className={inputCls}
              />
              <input
                value={matUnit}
                onChange={(e) => setMatUnit(e.target.value)}
                placeholder="Unit (pcs, bags, m)"
                className={inputCls}
              />
              <input
                type="number"
                step="0.01"
                min="0"
                value={matUnitCost}
                onChange={(e) => setMatUnitCost(e.target.value)}
                placeholder="Unit Cost"
                className={inputCls}
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[12.5px] font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
              Log Material
            </button>
          </form>

          {materialTotalsByDept.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {materialTotalsByDept.map(([dept, total]) => (
                <div key={dept} className="civix-card rounded-xl p-4">
                  <p className="text-[11.5px] text-[#6d6687] dark:text-[#a8a0c2]">{dept}</p>
                  <p className="font-display text-[18px] font-semibold text-[#1b1734] dark:text-[#f2effa] tabular-nums mt-0.5">
                    {total.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                  </p>
                </div>
              ))}
            </div>
          )}

          {materials.length === 0 ? (
            <div className="civix-card rounded-xl p-10 text-center text-[13px] text-[#756e8f] dark:text-[#a8a0c2]">
              No material usage entries logged yet.
            </div>
          ) : (
            <div className="civix-card rounded-xl overflow-x-auto">
              <table className="w-full text-[12.5px]">
                <thead className="bg-[#f7f5fc] dark:bg-[#221e38] text-[#4c4566] dark:text-[#b4acd0]">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-semibold">Ref</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Item</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Department</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Qty</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Total Cost</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Logged By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efebf7] dark:divide-[#2e2849]">
                  {materials.map((m) => (
                    <tr key={m.id}>
                      <td className="px-4 py-2.5 font-medium text-[#5b32b8] dark:text-[#c4b5fd] tabular-nums">
                        {m.complaintRef}
                      </td>
                      <td className="px-4 py-2.5 text-[#1b1734] dark:text-[#f2effa]">{m.itemName}</td>
                      <td className="px-4 py-2.5 text-[#5c5477] dark:text-[#b4acd0]">{m.department}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {m.quantity} {m.unit}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                        {m.totalCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-2.5 text-[#5c5477] dark:text-[#b4acd0]">{m.loggedByName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 5. INTERNAL DEPARTMENT COMMUNICATION */}
      {activeTab === 'comms' && (
        <section className="civix-card rounded-xl p-5 space-y-4">
          <div>
            <h2 className="font-display text-[15px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
              Internal Department Channel (Staff Only)
            </h2>
            <p className="text-[12px] text-[#756e8f] dark:text-[#a8a0c2]">
              Private coordination messages for Officers, Field Workers, and Super Admins. Citizens cannot view this channel.
            </p>
          </div>
          <div className="min-h-[180px] max-h-[340px] overflow-y-auto space-y-2.5 rounded-lg bg-[#f8f6fc] dark:bg-[#19152b] border border-[#e6e1f1] dark:border-[#342e52] p-3.5">
            {messages.length === 0 ? (
              <p className="text-[12.5px] text-[#756e8f] dark:text-[#a8a0c2]">
                No internal department messages yet.
              </p>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className="rounded-lg bg-white dark:bg-[#231f3a] border border-[#e6e1f1] dark:border-[#342e52] px-3.5 py-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-[#1b1734] dark:text-[#f2effa]">
                      {m.authorName}{' '}
                      <span className="font-normal text-[#5b32b8] dark:text-[#c4b5fd]">
                        · {m.department}
                      </span>
                      {m.complaintRef ? (
                        <span className="font-normal text-[#756e8f]"> · {m.complaintRef}</span>
                      ) : null}
                    </span>
                    <span className="text-[#8b84a4] tabular-nums">
                      {new Date(m.createdAtMs).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-[12.5px] text-[#3c3558] dark:text-[#d0c8ea] mt-1 whitespace-pre-wrap">
                    {m.message}
                  </p>
                </div>
              ))
            )}
          </div>
          <form onSubmit={(e) => void handleSendDeptMsg(e)} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <select value={msgDept} onChange={(e) => setMsgDept(e.target.value)} className={inputCls}>
              {MUNICIPAL_DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <input
              value={msgRef}
              onChange={(e) => setMsgRef(e.target.value)}
              placeholder="Complaint Ref (optional)"
              className={inputCls}
            />
            <input
              value={msgBody}
              onChange={(e) => setMsgBody(e.target.value)}
              placeholder="Post internal update..."
              className={inputCls}
              required
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-white text-[12.5px] font-medium cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" strokeWidth={1.75} />
              Post
            </button>
          </form>
        </section>
      )}

      {/* 6. OFFICER & FIELD WORKER ATTENDANCE */}
      {activeTab === 'attendance' && (
        <div className="space-y-4">
          <section className="civix-card rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-[15px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
                Daily Shift Attendance ({todayKey})
              </h2>
              <p className="text-[12.5px] text-[#5c5477] dark:text-[#b4acd0] mt-0.5">
                {myActiveShift
                  ? `Active status: ${myActiveShift.status} since ${new Date(myActiveShift.checkInMs).toLocaleTimeString()}`
                  : 'Not checked in for today yet.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={attNote}
                onChange={(e) => setAttNote(e.target.value)}
                placeholder="Shift / zone note"
                className="rounded-lg border border-[#dfd8ef] dark:border-[#393259] bg-white dark:bg-[#19152b] px-3 py-1.5 text-[12.5px]"
              />
              {!myActiveShift ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      profile &&
                      void checkInAttendance(profile, 'Checked In', attNote).then(() => {
                        setAttNote('');
                        showToast('Checked in for shift.');
                      })
                    }
                    className="px-3.5 py-1.5 rounded-lg bg-[#5b32b8] text-white text-[12.5px] font-medium cursor-pointer"
                  >
                    Check In
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      profile &&
                      void checkInAttendance(profile, 'On Field Duty', attNote).then(() => {
                        setAttNote('');
                        showToast('Marked on field duty.');
                      })
                    }
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[12.5px] font-medium cursor-pointer"
                  >
                    Start Field Duty
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    void checkOutAttendance(myActiveShift.id, attNote || myActiveShift.note).then(
                      () => {
                        setAttNote('');
                        showToast('Checked out.');
                      }
                    )
                  }
                  className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white text-[12.5px] font-medium cursor-pointer"
                >
                  Check Out
                </button>
              )}
            </div>
          </section>

          {attendance.length === 0 ? (
            <div className="civix-card rounded-xl p-10 text-center text-[13px] text-[#756e8f] dark:text-[#a8a0c2]">
              No attendance logs recorded yet.
            </div>
          ) : (
            <div className="civix-card rounded-xl overflow-x-auto">
              <table className="w-full text-[12.5px]">
                <thead className="bg-[#f7f5fc] dark:bg-[#221e38] text-[#4c4566] dark:text-[#b4acd0]">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-semibold">Date</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Staff</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Status</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Check In</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Check Out</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efebf7] dark:divide-[#2e2849]">
                  {attendance.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-2.5 tabular-nums">{a.dateKey}</td>
                      <td className="px-4 py-2.5 font-medium">{a.staffName}</td>
                      <td className="px-4 py-2.5">{a.status}</td>
                      <td className="px-4 py-2.5 tabular-nums">
                        {new Date(a.checkInMs).toLocaleTimeString()}
                      </td>
                      <td className="px-4 py-2.5 tabular-nums">
                        {a.checkOutMs ? new Date(a.checkOutMs).toLocaleTimeString() : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-[#5c5477] dark:text-[#b4acd0]">{a.note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 7. WORKLOAD DISTRIBUTION */}
      {activeTab === 'workload' && (
        <section className="civix-card rounded-xl p-5 space-y-3">
          <h2 className="font-display text-[15px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
            Live Staff Workload Distribution
          </h2>
          {workloadRows.length === 0 ? (
            <p className="text-[13px] text-[#756e8f] dark:text-[#a8a0c2] py-6 text-center">
              No active staff members registered in the directory yet.
            </p>
          ) : (
            <div className="space-y-3">
              {workloadRows.map((row) => {
                const load = row.openComplaints + row.openOrders;
                const max = Math.max(1, workloadRows[0].openComplaints + workloadRows[0].openOrders);
                return (
                  <div key={row.uid} className="space-y-1">
                    <div className="flex items-center justify-between text-[12.5px]">
                      <span>
                        <strong className="text-[#1b1734] dark:text-[#f2effa]">{row.name}</strong>{' '}
                        <span className="text-[#6d6687] dark:text-[#a8a0c2]">
                          · {row.role.replace('_', ' ')} · {row.department}
                        </span>
                      </span>
                      <span className="tabular-nums text-[#5b32b8] dark:text-[#c4b5fd] font-semibold">
                        {row.openComplaints} cases · {row.openOrders} orders · {row.resolvedComplaints} resolved
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#efeaf7] dark:bg-[#2c2648] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#5b32b8] dark:bg-[#8b5cf6]"
                        style={{ width: `${Math.max(4, Math.round((load / max) * 100))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
