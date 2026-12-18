import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AdminAuditLog,
  ApprovalRequest,
  AssetType,
  AttendanceRecord,
  ChecklistItem,
  CivicNotice,
  CommunityPoll,
  ComplaintCategory,
  DepartmentBudget,
  DepartmentMessage,
  FieldVisitRecord,
  InfrastructureAsset,
  MaterialUsageRecord,
  MunicipalWard,
  PublicResolutionItem,
  PublicSuggestion,
  SavedLocation,
  UserProfile,
  WorkOrder,
  WorkOrderStatus,
} from '../types/civix';
import { db, handleFirestoreError, OperationType } from './firebase';

function toMs(val: unknown): number | null {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object' && 'seconds' in val) {
    const s = (val as { seconds: number }).seconds;
    if (typeof s === 'number') return s * 1000;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Complaint Sharing (Authorized Family Tracking) & Update Subscriptions
// ---------------------------------------------------------------------------

export async function updateComplaintFamilyShares(
  complaintId: string,
  emails: string[],
  shareCode: string
): Promise<void> {
  const cleaned = Array.from(
    new Set(
      emails
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e.includes('@') && e.length <= 120)
    )
  ).slice(0, 10);
  await updateDoc(doc(db, 'complaints', complaintId), {
    sharedWithEmails: cleaned,
    shareCode: shareCode.slice(0, 32),
    updatedAt: serverTimestamp(),
  });
}

export async function toggleComplaintSubscription(
  complaintId: string,
  currentUids: string[],
  uid: string
): Promise<boolean> {
  const exists = currentUids.includes(uid);
  const next = exists
    ? currentUids.filter((u) => u !== uid)
    : [...currentUids, uid].slice(0, 20);
  await updateDoc(doc(db, 'complaints', complaintId), {
    subscribedUids: next,
    updatedAt: serverTimestamp(),
  });
  return !exists;
}

// ---------------------------------------------------------------------------
// Saved Complaint Locations (Citizen Private)
// ---------------------------------------------------------------------------

export function subscribeSavedLocations(
  uid: string,
  onData: (items: SavedLocation[]) => void
) {
  const q = query(
    collection(db, 'savedLocations'),
    where('ownerId', '==', uid),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: SavedLocation[] = snap.docs
        .map((d) => {
          const x = d.data();
          return {
            id: d.id,
            ownerId: String(x.ownerId ?? ''),
            label: String(x.label ?? ''),
            address: String(x.address ?? ''),
            ward: String(x.ward ?? ''),
            latitude: typeof x.latitude === 'number' ? x.latitude : null,
            longitude: typeof x.longitude === 'number' ? x.longitude : null,
            createdAtMs: toMs(x.createdAt) ?? Date.now(),
          };
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'savedLocations')
  );
}

export async function addSavedLocation(
  uid: string,
  input: { label: string; address: string; ward: string; latitude?: number | null; longitude?: number | null }
): Promise<void> {
  await addDoc(collection(db, 'savedLocations'), {
    ownerId: uid,
    label: input.label.trim().slice(0, 60),
    address: input.address.trim().slice(0, 180),
    ward: input.ward.trim().slice(0, 80),
    ...(typeof input.latitude === 'number' ? { latitude: input.latitude } : {}),
    ...(typeof input.longitude === 'number' ? { longitude: input.longitude } : {}),
    createdAt: serverTimestamp(),
  });
}

export async function deleteSavedLocation(id: string): Promise<void> {
  await deleteDoc(doc(db, 'savedLocations', id));
}

// ---------------------------------------------------------------------------
// Community Polls & Per-User Voting
// ---------------------------------------------------------------------------

export function subscribeCommunityPolls(onData: (items: CommunityPoll[]) => void) {
  const q = query(collection(db, 'communityPolls'), orderBy('createdAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            title: String(x.title ?? ''),
            description: String(x.description ?? ''),
            category: String(x.category ?? 'General'),
            ward: String(x.ward ?? 'All Wards'),
            status: x.status === 'Closed' ? 'Closed' : 'Active',
            options: Array.isArray(x.options) ? x.options : [],
            totalVotes: Number(x.totalVotes ?? 0),
            createdByUid: String(x.createdByUid ?? ''),
            createdByName: String(x.createdByName ?? 'Staff'),
            closesAtMs: toMs(x.closesAt),
            createdAtMs: toMs(x.createdAt) ?? Date.now(),
          };
        })
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'communityPolls')
  );
}

export async function createCommunityPoll(
  actor: UserProfile,
  input: { title: string; description: string; category: string; ward: string; options: string[] }
): Promise<void> {
  const cleanOptions = input.options
    .map((o) => o.trim())
    .filter(Boolean)
    .slice(0, 6)
    .map((text, idx) => ({ id: `opt_${idx + 1}`, text, votes: 0 }));
  if (cleanOptions.length < 2) throw new Error('Please provide at least two poll options.');
  await addDoc(collection(db, 'communityPolls'), {
    title: input.title.trim().slice(0, 140),
    description: input.description.trim().slice(0, 600),
    category: input.category.trim().slice(0, 60) || 'General',
    ward: input.ward.trim().slice(0, 60) || 'All Wards',
    status: 'Active',
    options: cleanOptions,
    totalVotes: 0,
    createdByUid: actor.uid,
    createdByName: actor.displayName,
    createdAt: serverTimestamp(),
  });
}

export async function castPollVote(
  pollId: string,
  optionId: string,
  uid: string
): Promise<void> {
  const pollRef = doc(db, 'communityPolls', pollId);
  const voteRef = doc(db, 'communityPolls', pollId, 'votes', uid);
  await runTransaction(db, async (tx) => {
    const existingVote = await tx.get(voteRef);
    if (existingVote.exists()) {
      throw new Error('You have already voted in this poll.');
    }
    const pollSnap = await tx.get(pollRef);
    if (!pollSnap.exists()) throw new Error('Poll not found.');
    const data = pollSnap.data();
    if (data.status !== 'Active') throw new Error('This poll is closed.');
    const options = Array.isArray(data.options)
      ? data.options.map((opt: { id: string; text: string; votes: number }) =>
          opt.id === optionId ? { ...opt, votes: (opt.votes || 0) + 1 } : opt
        )
      : [];
    tx.set(voteRef, { uid, optionId, createdAt: serverTimestamp() });
    tx.update(pollRef, {
      options,
      totalVotes: Number(data.totalVotes ?? 0) + 1,
    });
  });
}

export async function getUserPollVote(pollId: string, uid: string): Promise<string | null> {
  const snap = await getDoc(doc(db, 'communityPolls', pollId, 'votes', uid));
  return snap.exists() ? String(snap.data().optionId || '') : null;
}

export async function togglePollStatus(pollId: string, status: 'Active' | 'Closed'): Promise<void> {
  await updateDoc(doc(db, 'communityPolls', pollId), { status });
}

// ---------------------------------------------------------------------------
// Public Suggestions & Community Issue Voting
// ---------------------------------------------------------------------------

export function subscribePublicSuggestions(onData: (items: PublicSuggestion[]) => void) {
  const q = query(collection(db, 'publicSuggestions'), orderBy('createdAt', 'desc'), limit(80));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            authorUid: String(x.authorUid ?? ''),
            authorName: String(x.authorName ?? 'Citizen'),
            title: String(x.title ?? ''),
            description: String(x.description ?? ''),
            category: (x.category as ComplaintCategory) || 'Other',
            ward: String(x.ward ?? ''),
            status: (x.status as PublicSuggestion['status']) || 'Open',
            voteCount: Number(x.voteCount ?? 0),
            createdAtMs: toMs(x.createdAt) ?? Date.now(),
          };
        })
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'publicSuggestions')
  );
}

export async function createPublicSuggestion(
  actor: UserProfile,
  input: { title: string; description: string; category: ComplaintCategory; ward: string }
): Promise<void> {
  await addDoc(collection(db, 'publicSuggestions'), {
    authorUid: actor.uid,
    authorName: actor.displayName,
    title: input.title.trim().slice(0, 140),
    description: input.description.trim().slice(0, 1000),
    category: input.category,
    ward: input.ward.trim().slice(0, 80) || 'All Wards',
    status: 'Open',
    voteCount: 0,
    createdAt: serverTimestamp(),
  });
}

export async function toggleSuggestionVote(sugId: string, uid: string): Promise<boolean> {
  const sugRef = doc(db, 'publicSuggestions', sugId);
  const voteRef = doc(db, 'publicSuggestions', sugId, 'votes', uid);
  return runTransaction(db, async (tx) => {
    const sugSnap = await tx.get(sugRef);
    if (!sugSnap.exists()) throw new Error('Suggestion not found.');
    const voteSnap = await tx.get(voteRef);
    const current = Number(sugSnap.data().voteCount ?? 0);
    if (voteSnap.exists()) {
      tx.delete(voteRef);
      tx.update(sugRef, { voteCount: Math.max(0, current - 1) });
      return false;
    } else {
      tx.set(voteRef, { uid, createdAt: serverTimestamp() });
      tx.update(sugRef, { voteCount: current + 1 });
      return true;
    }
  });
}

export async function updateSuggestionStatus(
  sugId: string,
  status: PublicSuggestion['status']
): Promise<void> {
  await updateDoc(doc(db, 'publicSuggestions', sugId), { status });
}

// ---------------------------------------------------------------------------
// Digital Civic Notice Board
// ---------------------------------------------------------------------------

export function subscribeCivicNotices(onData: (items: CivicNotice[]) => void) {
  const q = query(collection(db, 'civicNotices'), orderBy('createdAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs
          .map((d) => {
            const x = d.data();
            return {
              id: d.id,
              title: String(x.title ?? ''),
              body: String(x.body ?? ''),
              department: String(x.department ?? ''),
              ward: String(x.ward ?? 'All Wards'),
              severity: (x.severity as CivicNotice['severity']) || 'Info',
              pinned: Boolean(x.pinned),
              publishedByUid: String(x.publishedByUid ?? ''),
              publishedByName: String(x.publishedByName ?? 'CIVIX Office'),
              createdAtMs: toMs(x.createdAt) ?? Date.now(),
            };
          })
          .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAtMs - a.createdAtMs)
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'civicNotices')
  );
}

export async function publishCivicNotice(
  actor: UserProfile,
  input: { title: string; body: string; department: string; ward: string; severity: CivicNotice['severity']; pinned: boolean }
): Promise<void> {
  await addDoc(collection(db, 'civicNotices'), {
    title: input.title.trim().slice(0, 140),
    body: input.body.trim().slice(0, 1600),
    department: input.department.trim().slice(0, 80) || actor.department || 'General Civic Desk',
    ward: input.ward.trim().slice(0, 80) || 'All Wards',
    severity: input.severity,
    pinned: input.pinned,
    publishedByUid: actor.uid,
    publishedByName: actor.displayName,
    createdAt: serverTimestamp(),
  });
}

export async function deleteCivicNotice(id: string): Promise<void> {
  await deleteDoc(doc(db, 'civicNotices', id));
}

// ---------------------------------------------------------------------------
// Public Infrastructure Registry
// ---------------------------------------------------------------------------

export function subscribeInfrastructureAssets(onData: (items: InfrastructureAsset[]) => void) {
  const q = query(collection(db, 'infrastructureAssets'), orderBy('updatedAt', 'desc'), limit(120));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            assetCode: String(x.assetCode ?? ''),
            name: String(x.name ?? ''),
            assetType: (x.assetType as AssetType) || 'Public Facility',
            department: String(x.department ?? ''),
            ward: String(x.ward ?? ''),
            location: String(x.location ?? ''),
            condition: (x.condition as InfrastructureAsset['condition']) || 'Operational',
            lastInspectedDate: String(x.lastInspectedDate ?? ''),
            notes: String(x.notes ?? ''),
            updatedByUid: String(x.updatedByUid ?? ''),
            updatedByName: String(x.updatedByName ?? ''),
            updatedAtMs: toMs(x.updatedAt) ?? Date.now(),
          };
        })
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'infrastructureAssets')
  );
}

export async function saveInfrastructureAsset(
  actor: UserProfile,
  input: Omit<InfrastructureAsset, 'id' | 'updatedByUid' | 'updatedByName' | 'updatedAtMs'>,
  existingId?: string
): Promise<void> {
  const payload = {
    assetCode: input.assetCode.trim().slice(0, 40),
    name: input.name.trim().slice(0, 120),
    assetType: input.assetType,
    department: input.department.trim().slice(0, 80),
    ward: input.ward.trim().slice(0, 80),
    location: input.location.trim().slice(0, 160),
    condition: input.condition,
    lastInspectedDate: input.lastInspectedDate,
    notes: input.notes.trim().slice(0, 400),
    updatedByUid: actor.uid,
    updatedByName: actor.displayName,
    updatedAt: serverTimestamp(),
  };
  if (existingId) {
    await updateDoc(doc(db, 'infrastructureAssets', existingId), payload);
  } else {
    await addDoc(collection(db, 'infrastructureAssets'), payload);
  }
}

// ---------------------------------------------------------------------------
// Privacy-Safe Public Resolution Gallery
// ---------------------------------------------------------------------------

export function subscribePublicResolutions(onData: (items: PublicResolutionItem[]) => void) {
  const q = query(collection(db, 'publicResolutions'), orderBy('resolvedAt', 'desc'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            complaintRef: String(x.complaintRef ?? ''),
            category: (x.category as ComplaintCategory) || 'Other',
            department: String(x.department ?? ''),
            ward: String(x.ward ?? ''),
            beforePhotoURL: String(x.beforePhotoURL ?? ''),
            afterPhotoURL: String(x.afterPhotoURL ?? ''),
            remarks: String(x.remarks ?? ''),
            resolvedAtMs: toMs(x.resolvedAt) ?? Date.now(),
          };
        })
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'publicResolutions')
  );
}

export async function publishToResolutionGallery(input: {
  id: string;
  complaintRef: string;
  category: ComplaintCategory;
  department: string;
  ward: string;
  beforePhotoURL: string;
  afterPhotoURL: string;
  remarks: string;
}): Promise<void> {
  await setDoc(doc(db, 'publicResolutions', input.id), {
    complaintRef: input.complaintRef,
    category: input.category,
    department: input.department,
    ward: input.ward || 'General',
    beforePhotoURL: input.beforePhotoURL,
    afterPhotoURL: input.afterPhotoURL,
    remarks: input.remarks.trim().slice(0, 600),
    resolvedAt: serverTimestamp(),
  });
}

// ---------------------------------------------------------------------------
// Digital Work Orders (Staff & Admin)
// ---------------------------------------------------------------------------

export function subscribeWorkOrders(onData: (items: WorkOrder[]) => void) {
  const q = query(collection(db, 'workOrders'), orderBy('updatedAt', 'desc'), limit(120));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            complaintId: String(x.complaintId ?? ''),
            complaintRef: String(x.complaintRef ?? ''),
            title: String(x.title ?? ''),
            instructions: String(x.instructions ?? ''),
            department: String(x.department ?? ''),
            assignedOfficerId: String(x.assignedOfficerId ?? ''),
            assignedOfficerName: String(x.assignedOfficerName ?? ''),
            assignedFieldWorkerId: String(x.assignedFieldWorkerId ?? ''),
            assignedFieldWorkerName: String(x.assignedFieldWorkerName ?? 'Unassigned'),
            dueDate: String(x.dueDate ?? ''),
            status: (x.status as WorkOrderStatus) || 'Open',
            checklist: Array.isArray(x.checklist) ? x.checklist : [],
            inspectionSummary: String(x.inspectionSummary ?? ''),
            approvedByUid: x.approvedByUid ? String(x.approvedByUid) : undefined,
            approvedByName: x.approvedByName ? String(x.approvedByName) : undefined,
            createdAtMs: toMs(x.createdAt) ?? Date.now(),
            updatedAtMs: toMs(x.updatedAt) ?? Date.now(),
          };
        })
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'workOrders')
  );
}

export async function createWorkOrder(input: {
  complaintId: string;
  complaintRef: string;
  title: string;
  instructions: string;
  department: string;
  assignedOfficerId: string;
  assignedOfficerName: string;
  assignedFieldWorkerId: string;
  assignedFieldWorkerName: string;
  dueDate: string;
  checklist: ChecklistItem[];
}): Promise<void> {
  await addDoc(collection(db, 'workOrders'), {
    ...input,
    title: input.title.trim().slice(0, 140),
    instructions: input.instructions.trim().slice(0, 1000),
    status: 'Open',
    checklist: input.checklist.slice(0, 25),
    inspectionSummary: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function updateWorkOrder(
  orderId: string,
  patch: Partial<
    Pick<
      WorkOrder,
      'status' | 'checklist' | 'inspectionSummary' | 'dueDate' | 'instructions' | 'approvedByUid' | 'approvedByName'
    >
  >
): Promise<void> {
  await updateDoc(doc(db, 'workOrders', orderId), {
    ...patch,
    updatedAt: serverTimestamp(),
  });
}

// ---------------------------------------------------------------------------
// Field Visits, Material Logs, Internal Department Comms, Attendance
// ---------------------------------------------------------------------------

export function subscribeFieldVisits(onData: (items: FieldVisitRecord[]) => void) {
  const q = query(collection(db, 'fieldVisits'), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            complaintId: String(x.complaintId ?? ''),
            complaintRef: String(x.complaintRef ?? ''),
            department: String(x.department ?? ''),
            officerUid: String(x.officerUid ?? ''),
            officerName: String(x.officerName ?? ''),
            visitDate: String(x.visitDate ?? ''),
            locationNote: String(x.locationNote ?? ''),
            findings: String(x.findings ?? ''),
            statusAfterVisit: (x.statusAfterVisit as FieldVisitRecord['statusAfterVisit']) || 'Work Ongoing',
            createdAtMs: toMs(x.createdAt) ?? Date.now(),
          };
        })
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'fieldVisits')
  );
}

export async function logFieldVisit(
  actor: UserProfile,
  input: Omit<FieldVisitRecord, 'id' | 'officerUid' | 'officerName' | 'createdAtMs'>
): Promise<void> {
  await addDoc(collection(db, 'fieldVisits'), {
    ...input,
    officerUid: actor.uid,
    officerName: actor.displayName,
    findings: input.findings.trim().slice(0, 1000),
    createdAt: serverTimestamp(),
  });
}

export function subscribeMaterialLogs(onData: (items: MaterialUsageRecord[]) => void) {
  const q = query(collection(db, 'materialLogs'), orderBy('createdAt', 'desc'), limit(120));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            complaintId: String(x.complaintId ?? ''),
            complaintRef: String(x.complaintRef ?? ''),
            workOrderId: String(x.workOrderId ?? ''),
            department: String(x.department ?? ''),
            itemName: String(x.itemName ?? ''),
            quantity: Number(x.quantity ?? 0),
            unit: String(x.unit ?? 'pcs'),
            unitCost: Number(x.unitCost ?? 0),
            totalCost: Number(x.totalCost ?? 0),
            loggedByUid: String(x.loggedByUid ?? ''),
            loggedByName: String(x.loggedByName ?? ''),
            createdAtMs: toMs(x.createdAt) ?? Date.now(),
          };
        })
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'materialLogs')
  );
}

export async function logMaterialUsage(
  actor: UserProfile,
  input: {
    complaintId: string;
    complaintRef: string;
    workOrderId: string;
    department: string;
    itemName: string;
    quantity: number;
    unit: string;
    unitCost: number;
  }
): Promise<void> {
  const qty = Math.max(0.01, Number(input.quantity) || 1);
  const unitCost = Math.max(0, Number(input.unitCost) || 0);
  await addDoc(collection(db, 'materialLogs'), {
    complaintId: input.complaintId,
    complaintRef: input.complaintRef,
    workOrderId: input.workOrderId,
    department: input.department,
    itemName: input.itemName.trim().slice(0, 120),
    quantity: qty,
    unit: input.unit.trim().slice(0, 24) || 'units',
    unitCost,
    totalCost: Math.round(qty * unitCost * 100) / 100,
    loggedByUid: actor.uid,
    loggedByName: actor.displayName,
    createdAt: serverTimestamp(),
  });
}

export function subscribeDepartmentMessages(onData: (items: DepartmentMessage[]) => void) {
  const q = query(collection(db, 'departmentMessages'), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs
          .map((d) => {
            const x = d.data();
            return {
              id: d.id,
              department: String(x.department ?? ''),
              complaintRef: String(x.complaintRef ?? ''),
              authorUid: String(x.authorUid ?? ''),
              authorName: String(x.authorName ?? ''),
              authorRole: (x.authorRole as DepartmentMessage['authorRole']) || 'officer',
              message: String(x.message ?? ''),
              createdAtMs: toMs(x.createdAt) ?? Date.now(),
            };
          })
          .reverse()
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'departmentMessages')
  );
}

export async function postDepartmentMessage(
  actor: UserProfile,
  input: { department: string; complaintRef: string; message: string }
): Promise<void> {
  await addDoc(collection(db, 'departmentMessages'), {
    department: input.department || actor.department || 'General Civic Desk',
    complaintRef: input.complaintRef.trim().slice(0, 24),
    authorUid: actor.uid,
    authorName: actor.displayName,
    authorRole: actor.role,
    message: input.message.trim().slice(0, 1000),
    createdAt: serverTimestamp(),
  });
}

export function subscribeAttendanceRecords(
  actor: UserProfile,
  onData: (items: AttendanceRecord[]) => void
) {
  const q =
    actor.role === 'super_admin'
      ? query(collection(db, 'attendanceRecords'), orderBy('checkIn', 'desc'), limit(100))
      : query(
          collection(db, 'attendanceRecords'),
          where('staffUid', '==', actor.uid),
          limit(40)
        );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs
          .map((d) => {
            const x = d.data();
            return {
              id: d.id,
              staffUid: String(x.staffUid ?? ''),
              staffName: String(x.staffName ?? ''),
              department: String(x.department ?? ''),
              dateKey: String(x.dateKey ?? ''),
              status: (x.status as AttendanceRecord['status']) || 'Checked In',
              checkInMs: toMs(x.checkIn) ?? Date.now(),
              checkOutMs: toMs(x.checkOut),
              note: String(x.note ?? ''),
            };
          })
          .sort((a, b) => b.checkInMs - a.checkInMs)
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'attendanceRecords')
  );
}

export async function checkInAttendance(
  actor: UserProfile,
  status: 'Checked In' | 'On Field Duty',
  note: string
): Promise<void> {
  const dateKey = new Date().toISOString().slice(0, 10);
  await addDoc(collection(db, 'attendanceRecords'), {
    staffUid: actor.uid,
    staffName: actor.displayName,
    department: actor.department || 'General Civic Desk',
    dateKey,
    status,
    checkIn: serverTimestamp(),
    note: note.trim().slice(0, 200),
  });
}

export async function checkOutAttendance(recordId: string, note: string): Promise<void> {
  await updateDoc(doc(db, 'attendanceRecords', recordId), {
    status: 'Checked Out',
    checkOut: serverTimestamp(),
    note: note.trim().slice(0, 200),
  });
}

// ---------------------------------------------------------------------------
// Super Admin Governance: Wards, Budgets, Approvals, Audit Trail
// ---------------------------------------------------------------------------

export function subscribeWards(onData: (items: MunicipalWard[]) => void) {
  const q = query(collection(db, 'wards'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs
          .map((d) => {
            const x = d.data();
            return {
              id: d.id,
              wardNumber: String(x.wardNumber ?? ''),
              name: String(x.name ?? ''),
              zone: String(x.zone ?? ''),
              officerUid: String(x.officerUid ?? ''),
              officerName: String(x.officerName ?? 'Unassigned'),
              populationEstimate: Number(x.populationEstimate ?? 0),
              active: Boolean(x.active),
              updatedAtMs: toMs(x.updatedAt) ?? Date.now(),
            };
          })
          .sort((a, b) => a.wardNumber.localeCompare(b.wardNumber, undefined, { numeric: true }))
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'wards')
  );
}

export async function saveWard(
  actor: UserProfile,
  input: Omit<MunicipalWard, 'id' | 'updatedAtMs'>,
  existingId?: string
): Promise<void> {
  const payload = {
    wardNumber: input.wardNumber.trim().slice(0, 20),
    name: input.name.trim().slice(0, 100),
    zone: input.zone.trim().slice(0, 60),
    officerUid: input.officerUid,
    officerName: input.officerName,
    populationEstimate: Math.max(0, Math.round(Number(input.populationEstimate) || 0)),
    active: input.active,
    updatedAt: serverTimestamp(),
  };
  if (existingId) {
    await updateDoc(doc(db, 'wards', existingId), payload);
    await writeAuditLog(actor, 'Ward Updated', 'Ward', `${input.wardNumber} ${input.name}`, `Assigned: ${input.officerName}`);
  } else {
    await addDoc(collection(db, 'wards'), payload);
    await writeAuditLog(actor, 'Ward Created', 'Ward', `${input.wardNumber} ${input.name}`, `Zone: ${input.zone}`);
  }
}

export async function deleteWard(actor: UserProfile, ward: MunicipalWard): Promise<void> {
  await deleteDoc(doc(db, 'wards', ward.id));
  await writeAuditLog(actor, 'Ward Deleted', 'Ward', `${ward.wardNumber} ${ward.name}`, 'Removed from registry.');
}

export function subscribeDepartmentBudgets(onData: (items: DepartmentBudget[]) => void) {
  const q = query(collection(db, 'departmentBudgets'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            department: String(x.department ?? ''),
            fiscalYear: String(x.fiscalYear ?? '2026-27'),
            allocatedAmount: Number(x.allocatedAmount ?? 0),
            spentAmount: Number(x.spentAmount ?? 0),
            notes: String(x.notes ?? ''),
            updatedByUid: String(x.updatedByUid ?? ''),
            updatedByName: String(x.updatedByName ?? ''),
            updatedAtMs: toMs(x.updatedAt) ?? Date.now(),
          };
        })
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'departmentBudgets')
  );
}

export async function saveDepartmentBudget(
  actor: UserProfile,
  input: { department: string; fiscalYear: string; allocatedAmount: number; spentAmount: number; notes: string }
): Promise<void> {
  const safeId = `${input.department}_${input.fiscalYear}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  await setDoc(doc(db, 'departmentBudgets', safeId), {
    department: input.department,
    fiscalYear: input.fiscalYear,
    allocatedAmount: Math.max(0, Number(input.allocatedAmount) || 0),
    spentAmount: Math.max(0, Number(input.spentAmount) || 0),
    notes: input.notes.trim().slice(0, 300),
    updatedByUid: actor.uid,
    updatedByName: actor.displayName,
    updatedAt: serverTimestamp(),
  });
  await writeAuditLog(
    actor,
    'Budget Updated',
    'Budget',
    `${input.department} (${input.fiscalYear})`,
    `Allocated: ${input.allocatedAmount}, Spent: ${input.spentAmount}`
  );
}

export function subscribeApprovalRequests(
  actor: UserProfile,
  onData: (items: ApprovalRequest[]) => void
) {
  const q =
    actor.role === 'super_admin'
      ? query(collection(db, 'approvalRequests'), orderBy('createdAt', 'desc'), limit(100))
      : query(
          collection(db, 'approvalRequests'),
          where('requestedByUid', '==', actor.uid),
          limit(40)
        );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs
          .map((d) => {
            const x = d.data();
            return {
              id: d.id,
              requestType: (x.requestType as ApprovalRequest['requestType']) || 'Material Procurement',
              title: String(x.title ?? ''),
              department: String(x.department ?? ''),
              complaintRef: String(x.complaintRef ?? ''),
              amount: Number(x.amount ?? 0),
              details: String(x.details ?? ''),
              status: (x.status as ApprovalRequest['status']) || 'Pending',
              requestedByUid: String(x.requestedByUid ?? ''),
              requestedByName: String(x.requestedByName ?? ''),
              decisionNote: String(x.decisionNote ?? ''),
              decidedByName: String(x.decidedByName ?? ''),
              createdAtMs: toMs(x.createdAt) ?? Date.now(),
              updatedAtMs: toMs(x.updatedAt) ?? Date.now(),
            };
          })
          .sort((a, b) => b.createdAtMs - a.createdAtMs)
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'approvalRequests')
  );
}

export async function submitApprovalRequest(
  actor: UserProfile,
  input: {
    requestType: ApprovalRequest['requestType'];
    title: string;
    department: string;
    complaintRef: string;
    amount: number;
    details: string;
  }
): Promise<void> {
  await addDoc(collection(db, 'approvalRequests'), {
    requestType: input.requestType,
    title: input.title.trim().slice(0, 120),
    department: input.department || actor.department || 'General Civic Desk',
    complaintRef: input.complaintRef.trim().slice(0, 24),
    amount: Math.max(0, Number(input.amount) || 0),
    details: input.details.trim().slice(0, 800),
    status: 'Pending',
    requestedByUid: actor.uid,
    requestedByName: actor.displayName,
    decisionNote: '',
    decidedByName: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function decideApprovalRequest(
  actor: UserProfile,
  req: ApprovalRequest,
  decision: 'Approved' | 'Rejected',
  decisionNote: string
): Promise<void> {
  await updateDoc(doc(db, 'approvalRequests', req.id), {
    status: decision,
    decisionNote: decisionNote.trim().slice(0, 400),
    decidedByName: actor.displayName,
    updatedAt: serverTimestamp(),
  });
  await writeAuditLog(
    actor,
    `Approval ${decision}`,
    req.requestType,
    req.title,
    decisionNote.trim() || `Amount: ${req.amount}`
  );
}

export function subscribeAuditLogs(onData: (items: AdminAuditLog[]) => void) {
  const q = query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(120));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            actorUid: String(x.actorUid ?? ''),
            actorName: String(x.actorName ?? ''),
            action: String(x.action ?? ''),
            targetType: String(x.targetType ?? ''),
            targetLabel: String(x.targetLabel ?? ''),
            details: String(x.details ?? ''),
            createdAtMs: toMs(x.createdAt) ?? Date.now(),
          };
        })
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'auditLogs')
  );
}

export async function writeAuditLog(
  actor: UserProfile,
  action: string,
  targetType: string,
  targetLabel: string,
  details: string
): Promise<void> {
  if (actor.role !== 'super_admin') return;
  await addDoc(collection(db, 'auditLogs'), {
    actorUid: actor.uid,
    actorName: actor.displayName,
    action: action.slice(0, 80),
    targetType: targetType.slice(0, 60),
    targetLabel: targetLabel.slice(0, 120),
    details: details.slice(0, 500),
    createdAt: serverTimestamp(),
  });
}
