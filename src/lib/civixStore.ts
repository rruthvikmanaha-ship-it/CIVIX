import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import {
  ActivityActionType,
  ActivityItem,
  AiImageAnalysis,
  Complaint,
  ComplaintCategory,
  ComplaintEvidence,
  ComplaintPriority,
  ComplaintStatus,
  ComplaintUpdate,
  ComplaintUpdateType,
  DEPARTMENT_BY_CATEGORY,
  NotificationType,
  NotificationItem,
  PublicIssuePoint,
  ROLE_LABELS,
  SLA_TARGET_DAYS,
  StaffDirectoryEntry,
  SUPER_ADMIN_EMAIL,
  SupportCategory,
  SupportTicket,
  UserProfile,
  UserRole,
} from '../types/civix';
import { computeEscalationPipeline } from './sla';
import { db, handleFirestoreError, OperationType, storage } from './firebase';
import {
  ALLOWED_EVIDENCE_MIME_TYPES,
  clampText,
  formatDateTimeLabel,
  makeSafeId,
  MAX_EVIDENCE_BYTES,
} from './validation';

function toMs(val: unknown): number | null {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object' && 'seconds' in val) {
    const s = (val as { seconds: number }).seconds;
    if (typeof s === 'number') return s * 1000;
  }
  return null;
}

function mapComplaint(id: string, d: Record<string, unknown>): Complaint {
  const createdAtMs = toMs(d.createdAt) ?? Date.now();
  const updatedAtMs = toMs(d.updatedAt) ?? createdAtMs;
  const registeredAtMs = toMs(d.registeredAt) ?? createdAtMs;
  return {
    id,
    ownerId: String(d.ownerId ?? ''),
    ownerName: String(d.ownerName ?? 'Citizen'),
    referenceCode: String(d.referenceCode ?? ''),
    title: String(d.title ?? ''),
    description: String(d.description ?? ''),
    category: d.category as ComplaintCategory,
    department: String(d.department ?? ''),
    location: String(d.location ?? ''),
    latitude:
      typeof d.latitude === 'number' && Number.isFinite(d.latitude) ? d.latitude : null,
    longitude:
      typeof d.longitude === 'number' && Number.isFinite(d.longitude) ? d.longitude : null,
    placeId: typeof d.placeId === 'string' && d.placeId ? d.placeId : undefined,
    priority: d.priority as ComplaintPriority,
    status: d.status as ComplaintStatus,
    stageIndex: Number(d.stageIndex ?? 0),
    stageProgress: Number(d.stageProgress ?? 0),
    assignedOfficerId: String(d.assignedOfficerId ?? ''),
    assignedOfficerName: String(d.assignedOfficerName ?? 'Unassigned'),
    assignedFieldWorkerId: String(d.assignedFieldWorkerId ?? ''),
    assignedFieldWorkerName: String(d.assignedFieldWorkerName ?? 'Unassigned'),
    statusSummary: String(d.statusSummary ?? ''),
    resolutionRemarks: String(d.resolutionRemarks ?? ''),
    evidenceCount: Number(d.evidenceCount ?? 0),
    expectedResolutionDate: String(d.expectedResolutionDate ?? ''),
    resolutionDays: Number(d.resolutionDays ?? 0),
    isTrackedOnHome: Boolean(d.isTrackedOnHome),
    citizenRating:
      typeof d.citizenRating === 'number' && d.citizenRating >= 1 && d.citizenRating <= 5
        ? Math.round(d.citizenRating)
        : null,
    citizenFeedback: String(d.citizenFeedback ?? ''),
    feedbackAtMs: toMs(d.feedbackAt),
    escalatedAtMs: toMs(d.escalatedAt),
    originalPhotoURL:
      typeof d.originalPhotoURL === 'string' && d.originalPhotoURL
        ? d.originalPhotoURL
        : undefined,
    originalPhotoName:
      typeof d.originalPhotoName === 'string' && d.originalPhotoName
        ? d.originalPhotoName
        : undefined,
    citizenVerificationStatus:
      d.citizenVerificationStatus === 'verified' ||
      d.citizenVerificationStatus === 'reopen_requested' ||
      d.citizenVerificationStatus === 'pending'
        ? d.citizenVerificationStatus
        : undefined,
    citizenVerificationNote:
      typeof d.citizenVerificationNote === 'string' ? d.citizenVerificationNote : '',
    citizenVerifiedAtMs: toMs(d.citizenVerifiedAt),
    reopenCount:
      typeof d.reopenCount === 'number' && Number.isFinite(d.reopenCount)
        ? Math.max(0, Math.round(d.reopenCount))
        : 0,
    reminderSentAtMs: toMs(d.reminderSentAt),
    autoEscalatedAtMs: toMs(d.autoEscalatedAt),
    escalationLevel:
      typeof d.escalationLevel === 'number' && Number.isFinite(d.escalationLevel)
        ? Math.max(0, Math.min(2, Math.round(d.escalationLevel)))
        : 0,
    isEmergency: Boolean(d.isEmergency),
    ward: typeof d.ward === 'string' && d.ward ? d.ward : undefined,
    subscribedUids: Array.isArray(d.subscribedUids)
      ? d.subscribedUids.filter((u): u is string => typeof u === 'string')
      : [],
    sharedWithEmails: Array.isArray(d.sharedWithEmails)
      ? d.sharedWithEmails.filter((e): e is string => typeof e === 'string')
      : [],
    shareCode: typeof d.shareCode === 'string' && d.shareCode ? d.shareCode : undefined,
    aiAnalysis:
      d.aiAnalysis && typeof d.aiAnalysis === 'object'
        ? (d.aiAnalysis as AiImageAnalysis)
        : null,
    registeredAtMs,
    reviewAcceptedAtMs: toMs(d.reviewAcceptedAt),
    inProgressAtMs: toMs(d.inProgressAt),
    evidenceUploadedAtMs: toMs(d.evidenceUploadedAt),
    resolvedAtMs: toMs(d.resolvedAt),
    createdAtMs,
    updatedAtMs,
    createdLabel: formatDateTimeLabel(registeredAtMs),
    updatedLabel: formatDateTimeLabel(updatedAtMs),
  };
}

function buildVisibleUids(complaint: Pick<Complaint, 'ownerId' | 'assignedOfficerId' | 'assignedFieldWorkerId'>, actorUid: string): string[] {
  const unique = new Set<string>([complaint.ownerId, actorUid]);
  if (complaint.assignedOfficerId) unique.add(complaint.assignedOfficerId);
  if (complaint.assignedFieldWorkerId) unique.add(complaint.assignedFieldWorkerId);
  return Array.from(unique).slice(0, 6);
}

function toPublicStatusBucket(status: ComplaintStatus): 'active' | 'escalated' | 'resolved' {
  if (status === 'Resolved' || status === 'Rejected') return 'resolved';
  if (status === 'Escalated') return 'escalated';
  return 'active';
}

function fuzzCoord(val: number): number {
  // Round to 3 decimal places (~110m zone) to protect exact citizen home/address privacy
  return Number(val.toFixed(3));
}

function hasValidCoords(
  lat: number | null | undefined,
  lng: number | null | undefined
): boolean {
  return (
    typeof lat === 'number' &&
    Number.isFinite(lat) &&
    lat >= -90 &&
    lat <= 90 &&
    typeof lng === 'number' &&
    Number.isFinite(lng) &&
    lng >= -180 &&
    lng <= 180
  );
}

function addPublicIssuePointWrite(
  batch: ReturnType<typeof writeBatch>,
  complaintId: string,
  data: {
    category: ComplaintCategory;
    status: ComplaintStatus;
    priority: ComplaintPriority;
    latitude?: number | null;
    longitude?: number | null;
  }
) {
  if (!hasValidCoords(data.latitude, data.longitude)) return;
  batch.set(doc(db, 'publicIssuePoints', complaintId), {
    category: data.category,
    statusBucket: toPublicStatusBucket(data.status),
    priority: data.priority,
    latRounded: fuzzCoord(data.latitude!),
    lngRounded: fuzzCoord(data.longitude!),
    updatedAt: serverTimestamp(),
  });
}

// ---------------------------------------------------------------------------
// User Profiles & Staff Directory
// ---------------------------------------------------------------------------

export async function ensureUserProfile(
  uid: string,
  displayName: string,
  email: string,
  photoURL: string
): Promise<UserProfile> {
  const path = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    const isBootstrapAdmin = email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();

    if (snap.exists()) {
      const d = snap.data();
      return {
        uid,
        displayName: String(d.displayName || displayName || 'User'),
        email: String(d.email || email || ''),
        photoURL: String(d.photoURL || photoURL || ''),
        role: (d.role as UserRole) || 'citizen',
        department: String(d.department || ''),
        phone: String(d.phone || ''),
        ward: String(d.ward || ''),
        address: String(d.address || ''),
        bio: String(d.bio || ''),
        emailAlerts: Boolean(d.emailAlerts),
        smsAlerts: Boolean(d.smsAlerts),
        officerMessages: Boolean(d.officerMessages),
        resolutionUploads: Boolean(d.resolutionUploads),
        compactDensity: Boolean(d.compactDensity),
        createdAtMs: toMs(d.createdAt) ?? Date.now(),
        updatedAtMs: toMs(d.updatedAt) ?? Date.now(),
      };
    }

    const initialRole: UserRole = isBootstrapAdmin ? 'super_admin' : 'citizen';
    const initialDept = isBootstrapAdmin ? 'General Civic Desk' : '';

    const payload = {
      uid,
      displayName: clampText(displayName || 'Citizen', 80),
      email: clampText(email || '', 120),
      photoURL: clampText(photoURL || '', 500),
      role: initialRole,
      department: initialDept,
      phone: '',
      ward: '',
      address: '',
      bio: '',
      emailAlerts: true,
      smsAlerts: true,
      officerMessages: true,
      resolutionUploads: true,
      compactDensity: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(userRef, payload);

    const now = Date.now();
    return {
      uid,
      displayName: payload.displayName,
      email: payload.email,
      photoURL: payload.photoURL,
      role: initialRole,
      department: initialDept,
      phone: '',
      ward: '',
      address: '',
      bio: '',
      emailAlerts: true,
      smsAlerts: true,
      officerMessages: true,
      resolutionUploads: true,
      compactDensity: false,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfileInfo(
  uid: string,
  payload: Pick<UserProfile, 'displayName' | 'email' | 'phone' | 'ward' | 'address' | 'bio'>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: clampText(payload.displayName || 'User', 80),
      email: clampText(payload.email || '', 120),
      phone: clampText(payload.phone || '', 30),
      ward: clampText(payload.ward || '', 80),
      address: clampText(payload.address || '', 200),
      bio: clampText(payload.bio || '', 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserSettings(
  uid: string,
  payload: Pick<
    UserProfile,
    'emailAlerts' | 'smsAlerts' | 'officerMessages' | 'resolutionUploads' | 'compactDensity'
  >
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      emailAlerts: Boolean(payload.emailAlerts),
      smsAlerts: Boolean(payload.smsAlerts),
      officerMessages: Boolean(payload.officerMessages),
      resolutionUploads: Boolean(payload.resolutionUploads),
      compactDensity: Boolean(payload.compactDensity),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeStaffDirectory(
  onData: (items: StaffDirectoryEntry[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = 'staffDirectory';
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items: StaffDirectoryEntry[] = snap.docs
        .map((docSnap) => {
          const d = docSnap.data();
          return {
            uid: String(d.uid || docSnap.id),
            displayName: String(d.displayName || 'Staff Member'),
            role: d.role as 'officer' | 'field_worker' | 'super_admin',
            department: String(d.department || 'General Civic Desk'),
            active: Boolean(d.active),
            updatedAtMs: toMs(d.updatedAt) ?? Date.now(),
          };
        })
        .sort((a, b) => a.displayName.localeCompare(b.displayName));
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function fetchAllUsersForAdmin(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        displayName: String(data.displayName || 'User'),
        email: String(data.email || ''),
        photoURL: String(data.photoURL || ''),
        role: (data.role as UserRole) || 'citizen',
        department: String(data.department || ''),
        phone: String(data.phone || ''),
        ward: String(data.ward || ''),
        address: String(data.address || ''),
        bio: String(data.bio || ''),
        emailAlerts: Boolean(data.emailAlerts),
        smsAlerts: Boolean(data.smsAlerts),
        officerMessages: Boolean(data.officerMessages),
        resolutionUploads: Boolean(data.resolutionUploads),
        compactDensity: Boolean(data.compactDensity),
        createdAtMs: toMs(data.createdAt) ?? Date.now(),
        updatedAtMs: toMs(data.updatedAt) ?? Date.now(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminAssignUserRole(
  targetUser: UserProfile,
  newRole: UserRole,
  department: string
): Promise<void> {
  const path = `users/${targetUser.uid}`;
  try {
    const batch = writeBatch(db);
    const cleanDept = clampText(department || 'General Civic Desk', 80);

    batch.update(doc(db, 'users', targetUser.uid), {
      role: newRole,
      department: newRole === 'citizen' ? '' : cleanDept,
      updatedAt: serverTimestamp(),
    });

    if (newRole === 'citizen') {
      batch.delete(doc(db, 'staffDirectory', targetUser.uid));
      batch.delete(doc(db, 'admins', targetUser.uid));
    } else {
      batch.set(doc(db, 'staffDirectory', targetUser.uid), {
        uid: targetUser.uid,
        displayName: clampText(targetUser.displayName, 80),
        role: newRole,
        department: cleanDept,
        active: true,
        updatedAt: serverTimestamp(),
      });
      if (newRole === 'super_admin') {
        batch.set(doc(db, 'admins', targetUser.uid), {
          uid: targetUser.uid,
          grantedAt: serverTimestamp(),
        });
      } else {
        batch.delete(doc(db, 'admins', targetUser.uid));
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// Real-Time Subscriptions (Role-Scoped Queries)
// ---------------------------------------------------------------------------

export function subscribeComplaintsForRole(
  uid: string,
  role: UserRole,
  onData: (items: Complaint[]) => void,
  onError: (err: string) => void,
  userEmail?: string
): () => void {
  const path = 'complaints';
  const mergeMap = new Map<string, Complaint[]>();

  const emitMerged = () => {
    const byId = new Map<string, Complaint>();
    for (const list of mergeMap.values()) {
      for (const c of list) {
        byId.set(c.id, c);
      }
    }
    const sorted = Array.from(byId.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    onData(sorted);
  };

  const unsubs: (() => void)[] = [];

  if (role === 'super_admin') {
    const q = query(collection(db, path), limit(100));
    unsubs.push(
      onSnapshot(
        q,
        (snap) => {
          mergeMap.set('all', snap.docs.map((d) => mapComplaint(d.id, d.data())));
          emitMerged();
        },
        (error) => onError(error.message)
      )
    );
  } else {
    // Always subscribe to complaints filed by this user
    const ownerQ = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    unsubs.push(
      onSnapshot(
        ownerQ,
        (snap) => {
          mergeMap.set('owner', snap.docs.map((d) => mapComplaint(d.id, d.data())));
          emitMerged();
        },
        (error) => onError(error.message)
      )
    );

    if (role === 'officer') {
      const officerQ = query(
        collection(db, path),
        where('assignedOfficerId', '==', uid),
        limit(50)
      );
      unsubs.push(
        onSnapshot(
          officerQ,
          (snap) => {
            mergeMap.set('officer', snap.docs.map((d) => mapComplaint(d.id, d.data())));
            emitMerged();
          },
          (error) => onError(error.message)
        )
      );
    }

    if (role === 'field_worker') {
      const fwQ = query(
        collection(db, path),
        where('assignedFieldWorkerId', '==', uid),
        limit(50)
      );
      unsubs.push(
        onSnapshot(
          fwQ,
          (snap) => {
            mergeMap.set('worker', snap.docs.map((d) => mapComplaint(d.id, d.data())));
            emitMerged();
          },
          (error) => onError(error.message)
        )
      );
    }

    const normalizedEmail = (userEmail || '').trim().toLowerCase();
    if (normalizedEmail && normalizedEmail.includes('@')) {
      const sharedQ = query(
        collection(db, path),
        where('sharedWithEmails', 'array-contains', normalizedEmail),
        limit(30)
      );
      unsubs.push(
        onSnapshot(
          sharedQ,
          (snap) => {
            mergeMap.set('shared', snap.docs.map((d) => mapComplaint(d.id, d.data())));
            emitMerged();
          },
          () => {
            // Silently ignore if family sharing index isn't ready or user lacks verified email
          }
        )
      );
    }
  }

  return () => {
    for (const u of unsubs) u();
  };
}

export function subscribeUserNotifications(
  uid: string,
  onData: (items: NotificationItem[]) => void,
  onError: (err: string) => void
): () => void {
  const path = 'notifications';
  const q = query(collection(db, path), where('recipientId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const items: NotificationItem[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            recipientId: String(data.recipientId),
            senderUid: String(data.senderUid),
            senderLabel: String(data.senderLabel || 'CIVIX'),
            department: String(data.department || ''),
            complaintId: String(data.complaintId || ''),
            complaintRef: String(data.complaintRef || ''),
            message: String(data.message || ''),
            type: data.type as NotificationType,
            read: Boolean(data.read),
            createdAtMs: toMs(data.createdAt) ?? Date.now(),
            updatedAtMs: toMs(data.updatedAt) ?? Date.now(),
          };
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (error) => onError(error.message)
  );
}

export function subscribeActivitiesForRole(
  uid: string,
  role: UserRole,
  onData: (items: ActivityItem[]) => void,
  onError: (err: string) => void
): () => void {
  const path = 'activities';
  const q =
    role === 'super_admin'
      ? query(collection(db, path), limit(40))
      : query(collection(db, path), where('visibleToUids', 'array-contains', uid), limit(40));

  return onSnapshot(
    q,
    (snap) => {
      const items: ActivityItem[] = snap.docs
        .map((d) => {
          const data = d.data();
          const createdAtMs = toMs(data.createdAt) ?? Date.now();
          return {
            id: d.id,
            complaintId: String(data.complaintId || ''),
            complaintRef: String(data.complaintRef || ''),
            actorUid: String(data.actorUid || ''),
            actorName: String(data.actorName || 'User'),
            label: String(data.label || ''),
            actionType: data.actionType as ActivityActionType,
            visibleToUids: Array.isArray(data.visibleToUids)
              ? data.visibleToUids.map(String)
              : [],
            createdAtMs,
            dateLabel: formatDateTimeLabel(createdAtMs),
          };
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (error) => onError(error.message)
  );
}

export function subscribeSupportTicketsForRole(
  uid: string,
  role: UserRole,
  onData: (items: SupportTicket[]) => void,
  onError: (err: string) => void
): () => void {
  const path = 'supportTickets';
  const q =
    role === 'super_admin'
      ? query(collection(db, path), limit(50))
      : query(collection(db, path), where('ownerId', '==', uid), limit(30));

  return onSnapshot(
    q,
    (snap) => {
      const items: SupportTicket[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId),
            ownerName: String(data.ownerName || 'Citizen'),
            subject: String(data.subject || ''),
            category: data.category as SupportCategory,
            complaintRef: String(data.complaintRef || ''),
            message: String(data.message || ''),
            status: data.status as 'Open' | 'In Review' | 'Closed',
            createdAtMs: toMs(data.createdAt) ?? Date.now(),
            updatedAtMs: toMs(data.updatedAt) ?? Date.now(),
          };
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (error) => onError(error.message)
  );
}

export function subscribeComplaintEvidence(
  complaintId: string,
  onData: (items: ComplaintEvidence[]) => void,
  onError?: (err: string) => void
): () => void {
  const path = `complaints/${complaintId}/evidence`;
  const q = query(collection(db, path), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const items: ComplaintEvidence[] = snap.docs
        .map((d) => {
          const data = d.data();
          const createdAtMs = toMs(data.createdAt) ?? Date.now();
          return {
            id: d.id,
            complaintId: String(data.complaintId),
            complaintRef: String(data.complaintRef || ''),
            fileName: String(data.fileName || ''),
            mimeType: String(data.mimeType || ''),
            fileSizeBytes: Number(data.fileSizeBytes ?? 0),
            storagePath: String(data.storagePath || ''),
            downloadURL: String(data.downloadURL || ''),
            caption: String(data.caption || ''),
            uploadedByUid: String(data.uploadedByUid || ''),
            uploadedByName: String(data.uploadedByName || ''),
            uploadedByRole: data.uploadedByRole as UserRole,
            createdAtMs,
            createdLabel: formatDateTimeLabel(createdAtMs),
          };
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (error) => {
      if (onError) onError(error.message);
    }
  );
}

export function subscribeComplaintUpdates(
  complaintId: string,
  onData: (items: ComplaintUpdate[]) => void,
  onError?: (err: string) => void
): () => void {
  const path = `complaints/${complaintId}/updates`;
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items: ComplaintUpdate[] = snap.docs
        .map((d) => {
          const data = d.data();
          const createdAtMs = toMs(data.createdAt) ?? Date.now();
          const validEntryTypes: ComplaintUpdateType[] = [
            'comment',
            'status_change',
            'evidence',
            'assignment',
            'system',
          ];
          const rawEntryType = String(data.entryType || '');
          const entryType = validEntryTypes.includes(rawEntryType as ComplaintUpdateType)
            ? (rawEntryType as ComplaintUpdateType)
            : undefined;
          return {
            id: d.id,
            complaintId: String(data.complaintId),
            authorUid: String(data.authorUid || ''),
            authorName: String(data.authorName || ''),
            authorRole: data.authorRole as ComplaintUpdate['authorRole'],
            note: String(data.note || ''),
            entryType,
            statusTag:
              typeof data.statusTag === 'string' && data.statusTag
                ? (data.statusTag as ComplaintStatus)
                : undefined,
            storagePath:
              typeof data.storagePath === 'string' && data.storagePath
                ? data.storagePath
                : undefined,
            attachmentURL:
              typeof data.attachmentURL === 'string' && data.attachmentURL
                ? data.attachmentURL
                : undefined,
            attachmentName:
              typeof data.attachmentName === 'string' && data.attachmentName
                ? data.attachmentName
                : undefined,
            attachmentMimeType:
              typeof data.attachmentMimeType === 'string' && data.attachmentMimeType
                ? data.attachmentMimeType
                : undefined,
            attachmentSizeBytes:
              typeof data.attachmentSizeBytes === 'number' && data.attachmentSizeBytes > 0
                ? data.attachmentSizeBytes
                : undefined,
            createdAtMs,
            createdLabel: formatDateTimeLabel(createdAtMs),
          };
        })
        .sort((a, b) => a.createdAtMs - b.createdAtMs);
      onData(items);
    },
    (error) => {
      if (onError) onError(error.message);
    }
  );
}

export function subscribePublicIssuePoints(
  onData: (items: PublicIssuePoint[]) => void,
  onError?: (err: string) => void
): () => void {
  const path = 'publicIssuePoints';
  const q = query(collection(db, path), limit(300));
  return onSnapshot(
    q,
    (snap) => {
      const items: PublicIssuePoint[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            category: data.category as ComplaintCategory,
            statusBucket: (data.statusBucket as PublicIssuePoint['statusBucket']) || 'active',
            priority: (data.priority as ComplaintPriority) || 'Medium',
            latRounded: Number(data.latRounded ?? 0),
            lngRounded: Number(data.lngRounded ?? 0),
            updatedAtMs: toMs(data.updatedAt) ?? Date.now(),
          };
        })
        .filter(
          (p) =>
            Number.isFinite(p.latRounded) &&
            Number.isFinite(p.lngRounded) &&
            p.latRounded >= -90 &&
            p.latRounded <= 90 &&
            p.lngRounded >= -180 &&
            p.lngRounded <= 180
        );
      onData(items);
    },
    (error) => {
      if (onError) onError(error.message);
    }
  );
}

// ---------------------------------------------------------------------------
// Atomic Complaint Reference Code Generator
// ---------------------------------------------------------------------------

async function allocateReferenceCode(): Promise<string> {
  const counterRef = doc(db, 'meta', 'counters');
  const nextNum = await runTransaction(db, async (tx) => {
    const snap = await tx.get(counterRef);
    if (!snap.exists()) {
      tx.set(counterRef, {
        lastNumber: 1001,
        updatedAt: serverTimestamp(),
      });
      return 1001;
    }
    const current = Number(snap.data().lastNumber ?? 1000);
    const incremented = current + 1;
    tx.update(counterRef, {
      lastNumber: incremented,
      updatedAt: serverTimestamp(),
    });
    return incremented;
  });
  const year = new Date().getFullYear();
  return `#CIVX${year}-${nextNum}`;
}

// ---------------------------------------------------------------------------
// Write Helpers (Targeted Notifications + Scoped Activities)
// ---------------------------------------------------------------------------

function addTargetedNotification(
  batch: ReturnType<typeof writeBatch>,
  opts: {
    recipientId: string;
    senderUid: string;
    senderLabel: string;
    department: string;
    complaintId: string;
    complaintRef: string;
    message: string;
    type: NotificationType;
  }
) {
  if (!opts.recipientId) return;
  const notifId = makeSafeId('notif');
  batch.set(doc(db, 'notifications', notifId), {
    recipientId: opts.recipientId,
    senderUid: opts.senderUid,
    senderLabel: clampText(opts.senderLabel, 80),
    department: clampText(opts.department, 80),
    complaintId: clampText(opts.complaintId, 128),
    complaintRef: clampText(opts.complaintRef, 24),
    message: clampText(opts.message, 280),
    type: opts.type,
    read: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

function addScopedActivity(
  batch: ReturnType<typeof writeBatch>,
  opts: {
    complaintId: string;
    complaintRef: string;
    actorUid: string;
    actorName: string;
    label: string;
    actionType: ActivityActionType;
    visibleToUids: string[];
  }
) {
  const actId = makeSafeId('act');
  batch.set(doc(db, 'activities', actId), {
    complaintId: clampText(opts.complaintId, 128),
    complaintRef: clampText(opts.complaintRef, 24),
    actorUid: opts.actorUid,
    actorName: clampText(opts.actorName, 80),
    label: clampText(opts.label, 240),
    actionType: opts.actionType,
    visibleToUids: opts.visibleToUids.slice(0, 6),
    createdAt: serverTimestamp(),
  });
}

export interface CreateComplaintInput {
  title: string;
  description: string;
  category: ComplaintCategory;
  location: string;
  latitude?: number | null;
  longitude?: number | null;
  placeId?: string;
  priority: ComplaintPriority;
  department?: string;
  isEmergency?: boolean;
  ward?: string;
  aiAnalysis?: AiImageAnalysis | null;
  originalPhotoFile?: File | null;
}

function sanitizeAiAnalysisForStore(ai: AiImageAnalysis | null | undefined): AiImageAnalysis | null {
  if (!ai || ai.provider !== 'cloudflare-workers-ai') return null;
  const cleaned: AiImageAnalysis = {
    provider: 'cloudflare-workers-ai',
    model: clampText(ai.model || '@cf/qwen/qwen3.8-27b', 120),
    fallbackUsed: Boolean(ai.fallbackUsed),
    status: ai.status === 'failed' ? 'failed' : 'completed',
    analyzedAt: clampText(ai.analyzedAt || new Date().toISOString(), 60),
    issueIdentified: clampText(ai.issueIdentified || 'Visual inspection', 100),
    category: ai.category,
    severity: ai.severity ?? null,
    description: clampText(ai.description || 'See attached complaint description.', 500),
    recommendedAction: clampText(ai.recommendedAction || 'Manual inspection required.', 250),
    confirmedObservations: (ai.confirmedObservations || [])
      .slice(0, 6)
      .map((s) => clampText(s, 180)),
    possibleInterpretations: (ai.possibleInterpretations || [])
      .slice(0, 6)
      .map((s) => clampText(s, 180)),
    isUnclear: Boolean(ai.isUnclear),
    imageQualityNote: clampText(ai.imageQualityNote || '', 250),
    confidence:
      typeof ai.confidence === 'number' && Number.isFinite(ai.confidence)
        ? Math.max(0, Math.min(100, Math.round(ai.confidence)))
        : null,
  };
  if (ai.correctedCategory) {
    cleaned.correctedCategory = ai.correctedCategory;
  }
  return cleaned;
}

export async function createComplaint(
  actor: UserProfile,
  input: CreateComplaintInput,
  staffDirectory: StaffDirectoryEntry[]
): Promise<string> {
  const complaintId = makeSafeId('civx');
  const department = clampText(input.department || DEPARTMENT_BY_CATEGORY[input.category], 80);
  const path = `complaints/${complaintId}`;

  // Auto-route to an active officer in the same department if one exists in real staffDirectory
  const matchedOfficer =
    staffDirectory.find(
      (s) => s.active && s.role === 'officer' && s.department === department
    ) ||
    staffDirectory.find((s) => s.active && s.role === 'officer') ||
    null;

  try {
    const referenceCode = await allocateReferenceCode();
    const slaDays = SLA_TARGET_DAYS[input.priority] ?? 3;
    const etaDate = new Date(Date.now() + slaDays * 24 * 60 * 60 * 1000).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

    const sanitizedAi = sanitizeAiAnalysisForStore(input.aiAnalysis);

    // Optional: upload citizen's original photograph for Before-and-After verification
    let originalPhotoURL: string | undefined;
    let originalPhotoName: string | undefined;
    if (input.originalPhotoFile) {
      const f = input.originalPhotoFile;
      if (
        ['image/jpeg', 'image/png', 'image/webp'].includes(f.type) &&
        f.size > 0 &&
        f.size <= MAX_EVIDENCE_BYTES
      ) {
        const safeName = f.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
        const storagePath = `complaints/${complaintId}/original/${safeName}`;
        const storageRef = ref(storage, storagePath);
        try {
          originalPhotoURL = await new Promise<string>((resolve, reject) => {
            const task = uploadBytesResumable(storageRef, f, { contentType: f.type });
            task.on(
              'state_changed',
              undefined,
              (err) => reject(err),
              async () => {
                try {
                  resolve(await getDownloadURL(task.snapshot.ref));
                } catch (e) {
                  reject(e);
                }
              }
            );
          });
          originalPhotoName = clampText(f.name, 160);
        } catch (err) {
          // Do not block complaint submission if Storage denies original photo upload
          console.warn('Could not store original complaint photo:', err);
        }
      }
    }

    const batch = writeBatch(db);
    const complaintData: Record<string, unknown> = {
      ownerId: actor.uid,
      ownerName: clampText(actor.displayName, 80),
      referenceCode,
      title: clampText(input.title, 120),
      description: clampText(input.description, 1500),
      category: input.category,
      department,
      location: clampText(input.location, 160),
      priority: input.isEmergency ? 'Urgent' : input.priority,
      status: 'Registered',
      stageIndex: 0,
      stageProgress: 100,
      assignedOfficerId: matchedOfficer ? matchedOfficer.uid : '',
      assignedOfficerName: matchedOfficer ? clampText(matchedOfficer.displayName, 80) : 'Pending Assignment',
      assignedFieldWorkerId: '',
      assignedFieldWorkerName: 'Unassigned',
      statusSummary: matchedOfficer
        ? clampText(`Registered and assigned to ${matchedOfficer.displayName} (${department}).`, 280)
        : clampText(`Registered with ${department}. Awaiting officer assignment.`, 280),
      resolutionRemarks: '',
      evidenceCount: 0,
      expectedResolutionDate: etaDate,
      resolutionDays: 0,
      isTrackedOnHome: true,
      reopenCount: 0,
      escalationLevel: 0,
      isEmergency: Boolean(input.isEmergency),
      ...(input.ward?.trim() ? { ward: clampText(input.ward, 80) } : {}),
      subscribedUids: [actor.uid],
      sharedWithEmails: [],
      registeredAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (originalPhotoURL && originalPhotoName) {
      complaintData.originalPhotoURL = originalPhotoURL;
      complaintData.originalPhotoName = originalPhotoName;
    }
    if (hasValidCoords(input.latitude, input.longitude)) {
      complaintData.latitude = Number(input.latitude!.toFixed(6));
      complaintData.longitude = Number(input.longitude!.toFixed(6));
      if (input.placeId) {
        complaintData.placeId = clampText(input.placeId, 160);
      }
    }
    if (sanitizedAi) {
      complaintData.aiAnalysis = sanitizedAi;
    }
    batch.set(doc(db, 'complaints', complaintId), complaintData);

    // Zero-PII fuzzed heatmap point (written AFTER complaint doc exists? Note: same batch evaluates against getAfter/get — commit separately for strict get() rules!)

    const visibleToUids = matchedOfficer
      ? [actor.uid, matchedOfficer.uid]
      : [actor.uid];

    // Citizen confirmation notification
    addTargetedNotification(batch, {
      recipientId: actor.uid,
      senderUid: actor.uid,
      senderLabel: department,
      department,
      complaintId,
      complaintRef: referenceCode,
      message: `Complaint ${referenceCode} registered successfully with ${department}.`,
      type: 'registered',
    });

    // Notify assigned officer (only that officer!)
    if (matchedOfficer) {
      addTargetedNotification(batch, {
        recipientId: matchedOfficer.uid,
        senderUid: actor.uid,
        senderLabel: actor.displayName,
        department,
        complaintId,
        complaintRef: referenceCode,
        message: `New complaint ${referenceCode} assigned to you: ${clampText(input.title, 90)}.`,
        type: 'assigned',
      });
    }

    addScopedActivity(batch, {
      complaintId,
      complaintRef: referenceCode,
      actorUid: actor.uid,
      actorName: actor.displayName,
      label: matchedOfficer
        ? `Complaint ${referenceCode} registered and assigned to ${matchedOfficer.displayName}`
        : `Complaint ${referenceCode} registered with ${department}`,
      actionType: 'registered',
      visibleToUids,
    });

    const updId = makeSafeId('upd');
    const firstUpd: Record<string, unknown> = {
      complaintId,
      authorUid: actor.uid,
      authorName: 'CIVIX Portal',
      authorRole: 'System',
      entryType: 'system',
      statusTag: 'Registered',
      note: clampText(
        matchedOfficer
          ? `Complaint ${referenceCode} registered and routed to ${matchedOfficer.displayName} (${department}).`
          : `Complaint ${referenceCode} registered and queued for officer assignment in ${department}.`,
        1000
      ),
      createdAt: serverTimestamp(),
    };
    if (originalPhotoURL && originalPhotoName) {
      firstUpd.attachmentURL = originalPhotoURL;
      firstUpd.attachmentName = originalPhotoName;
      firstUpd.attachmentMimeType = input.originalPhotoFile?.type || 'image/jpeg';
      firstUpd.attachmentSizeBytes = input.originalPhotoFile?.size || 1;
    }
    batch.set(doc(db, 'complaints', complaintId, 'updates', updId), firstUpd);

    await batch.commit();

    // Publish anonymized fuzzed heatmap point after complaint doc exists (satisfies Firestore get() rule)
    if (hasValidCoords(input.latitude, input.longitude)) {
      try {
        await setDoc(doc(db, 'publicIssuePoints', complaintId), {
          category: input.category,
          statusBucket: 'active',
          priority: input.priority,
          latRounded: fuzzCoord(input.latitude!),
          lngRounded: fuzzCoord(input.longitude!),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Could not sync anonymized heatmap point:', err);
      }
    }

    return complaintId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function assignStaffToComplaint(
  actor: UserProfile,
  complaint: Complaint,
  opts: {
    department?: string;
    officer?: StaffDirectoryEntry | null;
    fieldWorker?: StaffDirectoryEntry | null;
  }
): Promise<void> {
  const path = `complaints/${complaint.id}`;
  try {
    const batch = writeBatch(db);
    const updates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    const isAdminActor = actor.role === 'super_admin';

    const nextOfficerId =
      opts.officer !== undefined
        ? opts.officer?.uid ?? ''
        : complaint.assignedOfficerId;
    const nextOfficerName =
      opts.officer !== undefined
        ? opts.officer?.displayName ?? 'Pending Assignment'
        : complaint.assignedOfficerName;
    const nextWorkerId =
      opts.fieldWorker !== undefined
        ? opts.fieldWorker?.uid ?? ''
        : complaint.assignedFieldWorkerId;
    const nextWorkerName =
      opts.fieldWorker !== undefined
        ? opts.fieldWorker?.displayName ?? 'Unassigned'
        : complaint.assignedFieldWorkerName;
    const nextDept = opts.department || complaint.department;

    if (isAdminActor) {
      updates.department = nextDept;
      updates.assignedOfficerId = nextOfficerId;
      updates.assignedOfficerName = nextOfficerName;
    }
    updates.assignedFieldWorkerId = nextWorkerId;
    updates.assignedFieldWorkerName = nextWorkerName;

    const summaryParts: string[] = [];
    if (opts.officer) summaryParts.push(`Assigned to Officer ${opts.officer.displayName}`);
    if (opts.fieldWorker) summaryParts.push(`Field Worker ${opts.fieldWorker.displayName} assigned`);
    updates.statusSummary = clampText(
      summaryParts.length > 0 ? `${summaryParts.join(' · ')}.` : complaint.statusSummary,
      280
    );

    batch.update(doc(db, 'complaints', complaint.id), updates);

    const visibleToUids = buildVisibleUids(
      {
        ownerId: complaint.ownerId,
        assignedOfficerId: nextOfficerId,
        assignedFieldWorkerId: nextWorkerId,
      },
      actor.uid
    );

    if (opts.officer && opts.officer.uid !== complaint.assignedOfficerId) {
      addTargetedNotification(batch, {
        recipientId: opts.officer.uid,
        senderUid: actor.uid,
        senderLabel: actor.displayName,
        department: nextDept,
        complaintId: complaint.id,
        complaintRef: complaint.referenceCode,
        message: `Complaint ${complaint.referenceCode} has been assigned to you for review.`,
        type: 'assigned',
      });
      addTargetedNotification(batch, {
        recipientId: complaint.ownerId,
        senderUid: actor.uid,
        senderLabel: nextDept,
        department: nextDept,
        complaintId: complaint.id,
        complaintRef: complaint.referenceCode,
        message: `Officer ${opts.officer.displayName} has been assigned to ${complaint.referenceCode}.`,
        type: 'assigned',
      });
    }

    if (opts.fieldWorker && opts.fieldWorker.uid !== complaint.assignedFieldWorkerId) {
      addTargetedNotification(batch, {
        recipientId: opts.fieldWorker.uid,
        senderUid: actor.uid,
        senderLabel: actor.displayName,
        department: nextDept,
        complaintId: complaint.id,
        complaintRef: complaint.referenceCode,
        message: `New field task assigned: ${complaint.referenceCode} — ${clampText(complaint.title, 80)}.`,
        type: 'task_assigned',
      });
      if (complaint.ownerId && complaint.ownerId !== actor.uid) {
        addTargetedNotification(batch, {
          recipientId: complaint.ownerId,
          senderUid: actor.uid,
          senderLabel: nextDept,
          department: nextDept,
          complaintId: complaint.id,
          complaintRef: complaint.referenceCode,
          message: `Field worker ${opts.fieldWorker.displayName} assigned to ${complaint.referenceCode}.`,
          type: 'task_assigned',
        });
      }
    }

    addScopedActivity(batch, {
      complaintId: complaint.id,
      complaintRef: complaint.referenceCode,
      actorUid: actor.uid,
      actorName: actor.displayName,
      label: clampText(
        opts.fieldWorker
          ? `Field worker ${opts.fieldWorker.displayName} assigned to ${complaint.referenceCode}`
          : opts.officer
            ? `Officer ${opts.officer.displayName} assigned to ${complaint.referenceCode}`
            : `Assignment updated for ${complaint.referenceCode}`,
        240
      ),
      actionType: 'assigned',
      visibleToUids,
    });

    const updId = makeSafeId('upd');
    batch.set(doc(db, 'complaints', complaint.id, 'updates', updId), {
      complaintId: complaint.id,
      authorUid: actor.uid,
      authorName: clampText(actor.displayName, 80),
      authorRole: ROLE_LABELS[actor.role] as ComplaintUpdate['authorRole'],
      entryType: 'assignment',
      note: clampText(summaryParts.join('. ') || 'Updated complaint assignment.', 1000),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateComplaintWorkflowStatus(
  actor: UserProfile,
  complaint: Complaint,
  opts: {
    status: ComplaintStatus;
    stageProgress?: number;
    remarks?: string;
  }
): Promise<void> {
  const path = `complaints/${complaint.id}`;
  try {
    const batch = writeBatch(db);
    const updatePayload: Record<string, unknown> = {
      status: opts.status,
      updatedAt: serverTimestamp(),
    };

    let notifType: NotificationType = 'review';
    let activityType: ActivityActionType = 'status_changed';
    let defaultSummary = '';

    if (opts.status === 'Under Review') {
      updatePayload.stageIndex = 1;
      updatePayload.stageProgress = 100;
      updatePayload.reviewAcceptedAt = serverTimestamp();
      defaultSummary = `Accepted for review by ${actor.displayName}.`;
      notifType = 'review';
    } else if (opts.status === 'In Progress') {
      updatePayload.stageIndex = 2;
      updatePayload.stageProgress = Math.min(95, Math.max(25, opts.stageProgress ?? 50));
      updatePayload.inProgressAt = serverTimestamp();
      defaultSummary =
        opts.remarks?.trim() || `Resolution work actively in progress (${complaint.department}).`;
      notifType = 'in_progress';
    } else if (opts.status === 'Info Requested') {
      updatePayload.stageIndex = Math.max(1, complaint.stageIndex);
      updatePayload.stageProgress = complaint.stageProgress;
      defaultSummary =
        opts.remarks?.trim() || 'Additional information requested from citizen.';
      notifType = 'info_requested';
      activityType = 'info_requested';
    } else if (opts.status === 'Escalated') {
      updatePayload.stageIndex = Math.max(1, complaint.stageIndex);
      updatePayload.stageProgress = complaint.stageProgress;
      updatePayload.escalatedAt = serverTimestamp();
      defaultSummary = opts.remarks?.trim() || 'Complaint escalated for priority departmental attention.';
      notifType = 'escalated';
    } else if (opts.status === 'Rejected') {
      updatePayload.stageIndex = complaint.stageIndex;
      updatePayload.stageProgress = complaint.stageProgress;
      updatePayload.resolutionRemarks = clampText(opts.remarks || '', 1200);
      defaultSummary = opts.remarks?.trim() || 'Complaint closed after review.';
      notifType = 'rejected';
      activityType = 'rejected';
    } else if (opts.status === 'Resolved') {
      if (complaint.evidenceCount < 1) {
        throw new Error('Resolution evidence must be uploaded before resolving this complaint.');
      }
      const daysElapsed = Math.max(
        0.1,
        Number(((Date.now() - complaint.registeredAtMs) / (1000 * 60 * 60 * 24)).toFixed(1))
      );
      updatePayload.stageIndex = 3;
      updatePayload.stageProgress = 100;
      updatePayload.resolvedAt = serverTimestamp();
      updatePayload.resolutionDays = daysElapsed;
      updatePayload.resolutionRemarks = clampText(opts.remarks || complaint.resolutionRemarks, 1200);
      updatePayload.citizenVerificationStatus = 'pending';
      defaultSummary = 'Resolution evidence verified and complaint marked Resolved.';
      notifType = 'resolved';
      activityType = 'resolved';
    }

    updatePayload.statusSummary = clampText(opts.remarks?.trim() || defaultSummary, 280);
    batch.update(doc(db, 'complaints', complaint.id), updatePayload);

    const visibleToUids = buildVisibleUids(complaint, actor.uid);
    const notifiedUids = new Set<string>([actor.uid]);

    const notifyOnce = (recipientId: string, msg: string, type: NotificationType) => {
      if (!recipientId || notifiedUids.has(recipientId)) return;
      notifiedUids.add(recipientId);
      addTargetedNotification(batch, {
        recipientId,
        senderUid: actor.uid,
        senderLabel: actor.displayName,
        department: complaint.department,
        complaintId: complaint.id,
        complaintRef: complaint.referenceCode,
        message: msg,
        type,
      });
    };

    const statusMsg = `${complaint.referenceCode} status updated to ${opts.status}${
      opts.remarks?.trim() ? `: ${clampText(opts.remarks, 120)}` : '.'
    }`;

    // Notify Citizen
    notifyOnce(complaint.ownerId, statusMsg, notifType);

    // Notify Assigned Officer
    if (opts.status === 'Under Review' && actor.uid === complaint.ownerId) {
      notifyOnce(
        complaint.assignedOfficerId,
        `Citizen submitted additional information for ${complaint.referenceCode}.`,
        'info_submitted'
      );
    } else {
      notifyOnce(
        complaint.assignedOfficerId,
        actor.role === 'field_worker'
          ? `Field worker ${actor.displayName} updated ${complaint.referenceCode} to ${opts.status}.`
          : statusMsg,
        notifType
      );
    }

    // Notify Assigned Field Worker
    notifyOnce(complaint.assignedFieldWorkerId, statusMsg, notifType);

    addScopedActivity(batch, {
      complaintId: complaint.id,
      complaintRef: complaint.referenceCode,
      actorUid: actor.uid,
      actorName: actor.displayName,
      label: clampText(`${complaint.referenceCode} status changed to ${opts.status}`, 240),
      actionType: activityType,
      visibleToUids,
    });

    const updId = makeSafeId('upd');
    batch.set(doc(db, 'complaints', complaint.id, 'updates', updId), {
      complaintId: complaint.id,
      authorUid: actor.uid,
      authorName: clampText(actor.displayName, 80),
      authorRole: ROLE_LABELS[actor.role] as ComplaintUpdate['authorRole'],
      entryType: 'status_change',
      statusTag: opts.status,
      note: clampText(opts.remarks?.trim() || defaultSummary, 1000),
      createdAt: serverTimestamp(),
    });

    addPublicIssuePointWrite(batch, complaint.id, {
      category: complaint.category,
      status: opts.status,
      priority: complaint.priority,
      latitude: complaint.latitude,
      longitude: complaint.longitude,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function uploadResolutionEvidence(
  actor: UserProfile,
  complaint: Complaint,
  file: File,
  caption: string,
  onProgress?: (pct: number) => void
): Promise<ComplaintEvidence> {
  if (!ALLOWED_EVIDENCE_MIME_TYPES.includes(file.type)) {
    throw new Error('Only JPG, PNG, WebP images and PDF documents are allowed.');
  }
  if (file.size <= 0 || file.size > MAX_EVIDENCE_BYTES) {
    throw new Error('Evidence file must be smaller than 10 MB.');
  }

  const evidenceId = makeSafeId('ev');
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
  const storagePath = `complaints/${complaint.id}/evidence/${evidenceId}_${safeName}`;
  const storageRef = ref(storage, storagePath);

  const downloadURL = await new Promise<string>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, {
      contentType: file.type,
    });
    task.on(
      'state_changed',
      (snap) => {
        if (onProgress && snap.totalBytes > 0) {
          onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (err) => {
        reject(
          new Error(
            err.message.includes('storage/unauthorized')
              ? 'Firebase Storage rules denied this upload. Enable Storage access for authenticated users in the Firebase Console.'
              : err.message
          )
        );
      },
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      }
    );
  });

  const path = `complaints/${complaint.id}/evidence/${evidenceId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'complaints', complaint.id, 'evidence', evidenceId), {
      complaintId: complaint.id,
      complaintRef: complaint.referenceCode,
      fileName: clampText(file.name, 160),
      mimeType: file.type,
      fileSizeBytes: file.size,
      storagePath,
      downloadURL,
      caption: clampText(caption, 300),
      uploadedByUid: actor.uid,
      uploadedByName: clampText(actor.displayName, 80),
      uploadedByRole: actor.role,
      createdAt: serverTimestamp(),
    });

    const nextCount = complaint.evidenceCount + 1;
    const isStaffResolution = actor.role !== 'citizen';
    batch.update(doc(db, 'complaints', complaint.id), {
      evidenceCount: nextCount,
      evidenceUploadedAt: serverTimestamp(),
      status:
        isStaffResolution && complaint.status !== 'Resolved'
          ? 'Evidence Uploaded'
          : complaint.status,
      stageIndex:
        isStaffResolution && complaint.status !== 'Resolved'
          ? 2
          : complaint.stageIndex,
      stageProgress:
        isStaffResolution && complaint.status !== 'Resolved'
          ? 90
          : complaint.stageProgress,
      statusSummary: isStaffResolution
        ? `Resolution evidence uploaded (${safeName}). Ready for final verification.`
        : complaint.statusSummary,
      updatedAt: serverTimestamp(),
    });

    const visibleToUids = buildVisibleUids(complaint, actor.uid);

    // Targeted notifications
    if (complaint.ownerId !== actor.uid) {
      addTargetedNotification(batch, {
        recipientId: complaint.ownerId,
        senderUid: actor.uid,
        senderLabel: actor.displayName,
        department: complaint.department,
        complaintId: complaint.id,
        complaintRef: complaint.referenceCode,
        message: `Resolution evidence for ${complaint.referenceCode} has been uploaded.`,
        type: 'evidence',
      });
    }
    if (complaint.assignedOfficerId && complaint.assignedOfficerId !== actor.uid) {
      addTargetedNotification(batch, {
        recipientId: complaint.assignedOfficerId,
        senderUid: actor.uid,
        senderLabel: actor.displayName,
        department: complaint.department,
        complaintId: complaint.id,
        complaintRef: complaint.referenceCode,
        message: `New evidence (${safeName}) uploaded for ${complaint.referenceCode}.`,
        type: 'evidence',
      });
    }
    if (complaint.assignedFieldWorkerId && complaint.assignedFieldWorkerId !== actor.uid) {
      addTargetedNotification(batch, {
        recipientId: complaint.assignedFieldWorkerId,
        senderUid: actor.uid,
        senderLabel: actor.displayName,
        department: complaint.department,
        complaintId: complaint.id,
        complaintRef: complaint.referenceCode,
        message: `New evidence (${safeName}) attached to ${complaint.referenceCode}.`,
        type: 'evidence',
      });
    }

    addScopedActivity(batch, {
      complaintId: complaint.id,
      complaintRef: complaint.referenceCode,
      actorUid: actor.uid,
      actorName: actor.displayName,
      label: clampText(`Resolution evidence uploaded for ${complaint.referenceCode}`, 240),
      actionType: 'evidence_uploaded',
      visibleToUids,
    });

    const updId = makeSafeId('upd');
    const evidenceUpdateDoc: Record<string, unknown> = {
      complaintId: complaint.id,
      authorUid: actor.uid,
      authorName: clampText(actor.displayName, 80),
      authorRole: ROLE_LABELS[actor.role] as ComplaintUpdate['authorRole'],
      entryType: 'evidence',
      note: clampText(
        `Uploaded resolution evidence: ${file.name}${caption ? ` — ${caption}` : ''}`,
        1000
      ),
      createdAt: serverTimestamp(),
    };
    if (isStaffResolution && complaint.status !== 'Resolved') {
      evidenceUpdateDoc.statusTag = 'Evidence Uploaded';
    }
    if (file.type.startsWith('image/')) {
      evidenceUpdateDoc.attachmentURL = downloadURL;
      evidenceUpdateDoc.attachmentName = clampText(file.name, 160);
      evidenceUpdateDoc.attachmentMimeType = file.type;
      evidenceUpdateDoc.attachmentSizeBytes = file.size;
      evidenceUpdateDoc.storagePath = storagePath;
    }
    batch.set(doc(db, 'complaints', complaint.id, 'updates', updId), evidenceUpdateDoc);

    await batch.commit();

    const now = Date.now();
    return {
      id: evidenceId,
      complaintId: complaint.id,
      complaintRef: complaint.referenceCode,
      fileName: file.name,
      mimeType: file.type,
      fileSizeBytes: file.size,
      storagePath,
      downloadURL,
      caption,
      uploadedByUid: actor.uid,
      uploadedByName: actor.displayName,
      uploadedByRole: actor.role,
      createdAtMs: now,
      createdLabel: formatDateTimeLabel(now),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface AddRemarkOptions {
  statusTag?: ComplaintStatus | null;
  onProgress?: (pct: number) => void;
}

export async function addComplaintRemark(
  actor: UserProfile,
  complaint: Complaint,
  note: string,
  photoFile?: File | null,
  opts?: AddRemarkOptions
): Promise<void> {
  const clean =
    clampText(note, 1000) ||
    (photoFile
      ? opts?.statusTag
        ? `Attached photographic update tagged "${opts.statusTag}".`
        : 'Attached photographic update.'
      : '');
  if (!clean) return;
  const updId = makeSafeId('upd');
  const path = `complaints/${complaint.id}/updates/${updId}`;

  let attachmentMeta: {
    attachmentURL: string;
    attachmentName: string;
    attachmentMimeType: string;
    attachmentSizeBytes: number;
    storagePath: string;
  } | null = null;

  if (photoFile) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(photoFile.type)) {
      throw new Error('Only JPG, PNG, or WebP images can be attached to thread updates.');
    }
    if (photoFile.size <= 0 || photoFile.size > MAX_EVIDENCE_BYTES) {
      throw new Error('Attached image must be smaller than 10 MB.');
    }
    const safeName = photoFile.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
    const storagePath = `complaints/${complaint.id}/thread/${updId}_${safeName}`;
    const storageRef = ref(storage, storagePath);
    opts?.onProgress?.(5);
    const downloadURL = await new Promise<string>((resolve, reject) => {
      const task = uploadBytesResumable(storageRef, photoFile, {
        contentType: photoFile.type,
      });
      task.on(
        'state_changed',
        (snap) => {
          if (opts?.onProgress && snap.totalBytes > 0) {
            opts.onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
          }
        },
        (err) => {
          reject(
            new Error(
              err.message.includes('storage/unauthorized')
                ? 'Firebase Storage rules denied this upload. Please check Storage permissions.'
                : err.message
            )
          );
        },
        async () => {
          try {
            const url = await getDownloadURL(task.snapshot.ref);
            resolve(url);
          } catch (err) {
            reject(err);
          }
        }
      );
    });
    attachmentMeta = {
      attachmentURL: downloadURL,
      attachmentName: clampText(photoFile.name, 160),
      attachmentMimeType: photoFile.type,
      attachmentSizeBytes: photoFile.size,
      storagePath,
    };
  }

  try {
    const batch = writeBatch(db);
    const updateDocData: Record<string, unknown> = {
      complaintId: complaint.id,
      authorUid: actor.uid,
      authorName: clampText(actor.displayName, 80),
      authorRole: ROLE_LABELS[actor.role] as ComplaintUpdate['authorRole'],
      entryType: 'comment',
      note: clean,
      createdAt: serverTimestamp(),
    };
    if (opts?.statusTag) {
      updateDocData.statusTag = opts.statusTag;
    }
    if (attachmentMeta) {
      updateDocData.attachmentURL = attachmentMeta.attachmentURL;
      updateDocData.attachmentName = attachmentMeta.attachmentName;
      updateDocData.attachmentMimeType = attachmentMeta.attachmentMimeType;
      updateDocData.attachmentSizeBytes = attachmentMeta.attachmentSizeBytes;
      updateDocData.storagePath = attachmentMeta.storagePath;
    }
    batch.set(doc(db, 'complaints', complaint.id, 'updates', updId), updateDocData);

    const visibleToUids = buildVisibleUids(complaint, actor.uid);
    addScopedActivity(batch, {
      complaintId: complaint.id,
      complaintRef: complaint.referenceCode,
      actorUid: actor.uid,
      actorName: actor.displayName,
      label: clampText(
        photoFile
          ? `New photo update posted on ${complaint.referenceCode}`
          : `New comment posted on ${complaint.referenceCode}`,
        240
      ),
      actionType: 'remark',
      visibleToUids,
    });

    // Notify all other concerned parties (citizen, officer, field worker)
    const recipients = new Set<string>();
    if (complaint.ownerId && complaint.ownerId !== actor.uid) recipients.add(complaint.ownerId);
    if (complaint.assignedOfficerId && complaint.assignedOfficerId !== actor.uid) {
      recipients.add(complaint.assignedOfficerId);
    }
    if (complaint.assignedFieldWorkerId && complaint.assignedFieldWorkerId !== actor.uid) {
      recipients.add(complaint.assignedFieldWorkerId);
    }
    for (const recipientId of recipients) {
      addTargetedNotification(batch, {
        recipientId,
        senderUid: actor.uid,
        senderLabel: actor.displayName,
        department: complaint.department,
        complaintId: complaint.id,
        complaintRef: complaint.referenceCode,
        message: `${actor.displayName} posted ${photoFile ? 'a photo update' : 'a comment'}${
          opts?.statusTag ? ` [${opts.statusTag}]` : ''
        } on ${complaint.referenceCode}.`,
        type: actor.uid === complaint.ownerId ? 'info_submitted' : 'review',
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteComplaintUpdate(
  complaintId: string,
  updateId: string
): Promise<void> {
  const path = `complaints/${complaintId}/updates/${updateId}`;
  try {
    await deleteDoc(doc(db, 'complaints', complaintId, 'updates', updateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface BulkTriageInput {
  status?: ComplaintStatus | '';
  priority?: ComplaintPriority | '';
  officer?: StaffDirectoryEntry | null;
  fieldWorker?: StaffDirectoryEntry | null;
}

export interface BulkTriageResult {
  updatedCount: number;
  skippedCount: number;
}

export async function bulkTriageComplaints(
  actor: UserProfile,
  complaints: Complaint[],
  opts: BulkTriageInput
): Promise<BulkTriageResult> {
  if (actor.role !== 'officer' && actor.role !== 'super_admin') {
    throw new Error('Only officers and administrators can run bulk triage.');
  }

  const isAdminActor = actor.role === 'super_admin';
  const eligible = complaints.filter((c) => {
    if (c.status === 'Resolved') return false;
    if (isAdminActor) return true;
    return c.assignedOfficerId === actor.uid;
  });

  const skippedCount = complaints.length - eligible.length;
  if (eligible.length === 0) {
    return { updatedCount: 0, skippedCount };
  }

  const hasAssignment =
    (isAdminActor && opts.officer !== undefined && opts.officer !== null) ||
    (opts.fieldWorker !== undefined && opts.fieldWorker !== null);
  const hasWorkflowChange = Boolean(opts.status || opts.priority);

  let updatedCount = 0;

  // Firestore rules separate assignment keys from workflow keys, so run sequentially when both are requested
  for (const complaint of eligible) {
    // Reject setting Resolved in bulk when no resolution evidence exists
    if (opts.status === 'Resolved' && complaint.evidenceCount < 1) {
      continue;
    }

    if (hasAssignment) {
      await assignStaffToComplaint(actor, complaint, {
        officer: isAdminActor && opts.officer ? opts.officer : undefined,
        fieldWorker: opts.fieldWorker ? opts.fieldWorker : undefined,
      });
    }

    if (hasWorkflowChange) {
      const nextPriority = opts.priority || complaint.priority;
      const nextStatus = opts.status || complaint.status;
      const batch = writeBatch(db);
      const payload: Record<string, unknown> = {
        status: nextStatus,
        priority: nextPriority,
        updatedAt: serverTimestamp(),
      };

      const summaryParts: string[] = [];
      if (opts.priority && opts.priority !== complaint.priority) {
        const targetDays = SLA_TARGET_DAYS[nextPriority] ?? 3;
        payload.expectedResolutionDate = new Date(
          complaint.registeredAtMs + targetDays * 24 * 60 * 60 * 1000
        ).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        });
        summaryParts.push(`Priority set to ${nextPriority}`);
      }

      if (opts.status && opts.status !== complaint.status) {
        if (opts.status === 'Under Review') {
          payload.stageIndex = 1;
          payload.stageProgress = 100;
          payload.reviewAcceptedAt = serverTimestamp();
        } else if (opts.status === 'In Progress') {
          payload.stageIndex = 2;
          payload.stageProgress = Math.max(50, complaint.stageProgress);
          payload.inProgressAt = serverTimestamp();
        } else if (opts.status === 'Escalated') {
          payload.stageIndex = Math.max(1, complaint.stageIndex);
          payload.escalatedAt = serverTimestamp();
        }
        summaryParts.push(`Status updated to ${opts.status}`);
      }

      if (summaryParts.length > 0) {
        payload.statusSummary = clampText(
          `Bulk triage by ${actor.displayName}: ${summaryParts.join(', ')}.`,
          280
        );
      }

      batch.update(doc(db, 'complaints', complaint.id), payload);

      const visibleToUids = buildVisibleUids(complaint, actor.uid);
      addScopedActivity(batch, {
        complaintId: complaint.id,
        complaintRef: complaint.referenceCode,
        actorUid: actor.uid,
        actorName: actor.displayName,
        label: clampText(
          `Bulk triage on ${complaint.referenceCode}: ${summaryParts.join(', ') || 'Updated'}`,
          240
        ),
        actionType: 'status_changed',
        visibleToUids,
      });

      if (complaint.ownerId && complaint.ownerId !== actor.uid && summaryParts.length > 0) {
        addTargetedNotification(batch, {
          recipientId: complaint.ownerId,
          senderUid: actor.uid,
          senderLabel: actor.displayName,
          department: complaint.department,
          complaintId: complaint.id,
          complaintRef: complaint.referenceCode,
          message: `${complaint.referenceCode} updated: ${summaryParts.join(', ')}.`,
          type: opts.status === 'Escalated' ? 'escalated' : 'review',
        });
      }

      if (summaryParts.length > 0) {
        const bulkUpdId = makeSafeId('upd');
        batch.set(doc(db, 'complaints', complaint.id, 'updates', bulkUpdId), {
          complaintId: complaint.id,
          authorUid: actor.uid,
          authorName: clampText(actor.displayName, 80),
          authorRole: ROLE_LABELS[actor.role] as ComplaintUpdate['authorRole'],
          entryType: 'status_change',
          statusTag: nextStatus,
          note: clampText(`Bulk triage update: ${summaryParts.join(', ')}.`, 1000),
          createdAt: serverTimestamp(),
        });
      }

      addPublicIssuePointWrite(batch, complaint.id, {
        category: complaint.category,
        status: nextStatus,
        priority: nextPriority,
        latitude: complaint.latitude,
        longitude: complaint.longitude,
      });

      await batch.commit();
    }

    updatedCount += 1;
  }

  return { updatedCount, skippedCount: complaints.length - updatedCount };
}

export async function sendOverdueEscalationAlerts(
  actor: UserProfile,
  overdueComplaints: Complaint[],
  existingNotifications: NotificationItem[]
): Promise<number> {
  if (overdueComplaints.length === 0) return 0;

  const recentThresholdMs = Date.now() - 12 * 60 * 60 * 1000;
  const alreadyAlerted = new Set<string>(
    existingNotifications
      .filter((n) => n.type === 'deadline' && n.createdAtMs >= recentThresholdMs)
      .map((n) => n.complaintId)
  );

  const targets = overdueComplaints.filter((c) => !alreadyAlerted.has(c.id)).slice(0, 20);
  if (targets.length === 0) return 0;

  const batch = writeBatch(db);
  let sentCount = 0;

  for (const complaint of targets) {
    const recipients = new Set<string>();
    if (complaint.assignedOfficerId) recipients.add(complaint.assignedOfficerId);
    if (complaint.assignedFieldWorkerId) recipients.add(complaint.assignedFieldWorkerId);
    if (recipients.size === 0) recipients.add(actor.uid);

    for (const recipientId of recipients) {
      addTargetedNotification(batch, {
        recipientId,
        senderUid: actor.uid,
        senderLabel: 'CIVIX SLA Monitor',
        department: complaint.department,
        complaintId: complaint.id,
        complaintRef: complaint.referenceCode,
        message: `SLA overdue alert: ${complaint.referenceCode} (${complaint.priority}) requires immediate action.`,
        type: 'deadline',
      });
      sentCount += 1;
    }
  }

  await batch.commit();
  return sentCount;
}

export async function pinComplaintHome(
  complaintId: string,
  allCitizenComplaints: Complaint[]
): Promise<void> {
  const path = `complaints/${complaintId}`;
  try {
    const batch = writeBatch(db);
    for (const c of allCitizenComplaints) {
      const shouldPin = c.id === complaintId;
      if (c.isTrackedOnHome !== shouldPin) {
        batch.update(doc(db, 'complaints', c.id), {
          isTrackedOnHome: shouldPin,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteComplaintDoc(complaintId: string): Promise<void> {
  const path = `complaints/${complaintId}`;
  try {
    try {
      await deleteDoc(doc(db, 'publicIssuePoints', complaintId));
    } catch {
      // Ignore if no anonymized point exists
    }
    await deleteDoc(doc(db, 'complaints', complaintId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function markNotificationRead(id: string, read = true): Promise<void> {
  const path = `notifications/${id}`;
  try {
    await updateDoc(doc(db, 'notifications', id), {
      read,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(items: NotificationItem[]): Promise<void> {
  const unread = items.filter((n) => !n.read);
  if (unread.length === 0) return;
  const path = 'notifications';
  try {
    const batch = writeBatch(db);
    for (const n of unread) {
      batch.update(doc(db, 'notifications', n.id), {
        read: true,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteNotificationDoc(id: string): Promise<void> {
  const path = `notifications/${id}`;
  try {
    await deleteDoc(doc(db, 'notifications', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createSupportTicket(
  actor: UserProfile,
  input: {
    subject: string;
    category: SupportCategory;
    complaintRef: string;
    message: string;
  }
): Promise<void> {
  const ticketId = makeSafeId('sup');
  const path = `supportTickets/${ticketId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'supportTickets', ticketId), {
      ownerId: actor.uid,
      ownerName: clampText(actor.displayName, 80),
      subject: clampText(input.subject, 120),
      category: input.category,
      complaintRef: clampText(input.complaintRef || '', 24),
      message: clampText(input.message, 1200),
      status: 'Open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    addScopedActivity(batch, {
      complaintId: '',
      complaintRef: clampText(input.complaintRef || '', 24),
      actorUid: actor.uid,
      actorName: actor.displayName,
      label: clampText(`Support inquiry submitted: ${input.subject}`, 240),
      actionType: 'support',
      visibleToUids: [actor.uid],
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSupportTicketStatus(
  ticket: SupportTicket,
  status: 'Open' | 'In Review' | 'Closed'
): Promise<void> {
  const path = `supportTickets/${ticket.id}`;
  try {
    await updateDoc(doc(db, 'supportTickets', ticket.id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function escalateComplaintByCitizen(
  actor: UserProfile,
  complaint: Complaint,
  reason: string
): Promise<void> {
  const path = `complaints/${complaint.id}`;
  try {
    const cleanReason = clampText(
      reason || 'Escalated by citizen for priority review.',
      280
    );
    const batch = writeBatch(db);
    batch.update(doc(db, 'complaints', complaint.id), {
      status: 'Escalated',
      statusSummary: cleanReason,
      escalatedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const visibleToUids = buildVisibleUids(complaint, actor.uid);
    const targets = new Set<string>();
    if (complaint.assignedOfficerId && complaint.assignedOfficerId !== actor.uid) {
      targets.add(complaint.assignedOfficerId);
    }
    if (complaint.assignedFieldWorkerId && complaint.assignedFieldWorkerId !== actor.uid) {
      targets.add(complaint.assignedFieldWorkerId);
    }
    for (const recipientId of targets) {
      addTargetedNotification(batch, {
        recipientId,
        senderUid: actor.uid,
        senderLabel: actor.displayName,
        department: complaint.department,
        complaintId: complaint.id,
        complaintRef: complaint.referenceCode,
        message: `${complaint.referenceCode} was escalated by citizen: ${clampText(cleanReason, 120)}`,
        type: 'escalated',
      });
    }

    addScopedActivity(batch, {
      complaintId: complaint.id,
      complaintRef: complaint.referenceCode,
      actorUid: actor.uid,
      actorName: actor.displayName,
      label: clampText(`${complaint.referenceCode} escalated for priority review`, 240),
      actionType: 'status_changed',
      visibleToUids,
    });

    const updId = makeSafeId('upd');
    batch.set(doc(db, 'complaints', complaint.id, 'updates', updId), {
      complaintId: complaint.id,
      authorUid: actor.uid,
      authorName: clampText(actor.displayName, 80),
      authorRole: 'Citizen',
      entryType: 'status_change',
      statusTag: 'Escalated',
      note: clampText(`Escalated complaint: ${cleanReason}`, 1000),
      createdAt: serverTimestamp(),
    });

    addPublicIssuePointWrite(batch, complaint.id, {
      category: complaint.category,
      status: 'Escalated',
      priority: complaint.priority,
      latitude: complaint.latitude,
      longitude: complaint.longitude,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function verifyResolvedComplaint(
  actor: UserProfile,
  complaint: Complaint,
  note: string
): Promise<void> {
  const cleanNote = clampText(note || 'Resolution verified by citizen.', 600);
  const path = `complaints/${complaint.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'complaints', complaint.id), {
      citizenVerificationStatus: 'verified',
      citizenVerificationNote: cleanNote,
      citizenVerifiedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const visibleToUids = buildVisibleUids(complaint, actor.uid);
    const targets = new Set<string>();
    if (complaint.assignedOfficerId && complaint.assignedOfficerId !== actor.uid) {
      targets.add(complaint.assignedOfficerId);
    }
    if (complaint.assignedFieldWorkerId && complaint.assignedFieldWorkerId !== actor.uid) {
      targets.add(complaint.assignedFieldWorkerId);
    }
    for (const recipientId of targets) {
      addTargetedNotification(batch, {
        recipientId,
        senderUid: actor.uid,
        senderLabel: actor.displayName,
        department: complaint.department,
        complaintId: complaint.id,
        complaintRef: complaint.referenceCode,
        message: `Citizen verified resolution of ${complaint.referenceCode}.`,
        type: 'resolved',
      });
    }

    addScopedActivity(batch, {
      complaintId: complaint.id,
      complaintRef: complaint.referenceCode,
      actorUid: actor.uid,
      actorName: actor.displayName,
      label: clampText(`Citizen verified resolution of ${complaint.referenceCode}`, 240),
      actionType: 'resolved',
      visibleToUids,
    });

    const updId = makeSafeId('upd');
    batch.set(doc(db, 'complaints', complaint.id, 'updates', updId), {
      complaintId: complaint.id,
      authorUid: actor.uid,
      authorName: clampText(actor.displayName, 80),
      authorRole: 'Citizen',
      entryType: 'status_change',
      statusTag: 'Resolved',
      note: clampText(`Verified resolution: ${cleanNote}`, 1000),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reopenResolvedComplaint(
  actor: UserProfile,
  complaint: Complaint,
  reason: string
): Promise<void> {
  const cleanReason = clampText(
    reason || 'Citizen reported the issue remains unresolved and requested reopening.',
    280
  );
  const nextCount = (complaint.reopenCount ?? 0) + 1;
  const path = `complaints/${complaint.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'complaints', complaint.id), {
      status: 'Escalated',
      stageIndex: 1,
      stageProgress: 50,
      statusSummary: clampText(`Reopened by citizen: ${cleanReason}`, 280),
      citizenVerificationStatus: 'reopen_requested',
      citizenVerificationNote: clampText(cleanReason, 600),
      citizenVerifiedAt: serverTimestamp(),
      reopenCount: nextCount,
      escalatedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const visibleToUids = buildVisibleUids(complaint, actor.uid);
    const targets = new Set<string>();
    if (complaint.assignedOfficerId && complaint.assignedOfficerId !== actor.uid) {
      targets.add(complaint.assignedOfficerId);
    }
    if (complaint.assignedFieldWorkerId && complaint.assignedFieldWorkerId !== actor.uid) {
      targets.add(complaint.assignedFieldWorkerId);
    }
    for (const recipientId of targets) {
      addTargetedNotification(batch, {
        recipientId,
        senderUid: actor.uid,
        senderLabel: actor.displayName,
        department: complaint.department,
        complaintId: complaint.id,
        complaintRef: complaint.referenceCode,
        message: `${complaint.referenceCode} reopened by citizen: ${clampText(cleanReason, 110)}`,
        type: 'escalated',
      });
    }

    addScopedActivity(batch, {
      complaintId: complaint.id,
      complaintRef: complaint.referenceCode,
      actorUid: actor.uid,
      actorName: actor.displayName,
      label: clampText(`${complaint.referenceCode} reopened for verification review`, 240),
      actionType: 'status_changed',
      visibleToUids,
    });

    const updId = makeSafeId('upd');
    batch.set(doc(db, 'complaints', complaint.id, 'updates', updId), {
      complaintId: complaint.id,
      authorUid: actor.uid,
      authorName: clampText(actor.displayName, 80),
      authorRole: 'Citizen',
      entryType: 'status_change',
      statusTag: 'Escalated',
      note: clampText(`Requested reopening (#${nextCount}): ${cleanReason}`, 1000),
      createdAt: serverTimestamp(),
    });

    addPublicIssuePointWrite(batch, complaint.id, {
      category: complaint.category,
      status: 'Escalated',
      priority: complaint.priority,
      latitude: complaint.latitude,
      longitude: complaint.longitude,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function runAutomaticEscalationCheck(
  actor: UserProfile,
  complaints: Complaint[],
  staffDirectory: StaffDirectoryEntry[],
  alreadyProcessedIds?: Set<string>
): Promise<{ remindersSent: number; escalatedCount: number }> {
  if (actor.role !== 'officer' && actor.role !== 'super_admin') {
    return { remindersSent: 0, escalatedCount: 0 };
  }

  const isAdminActor = actor.role === 'super_admin';
  const adminRecipients = staffDirectory
    .filter((s) => s.active && s.role === 'super_admin')
    .map((s) => s.uid);

  let remindersSent = 0;
  let escalatedCount = 0;
  const nowMs = Date.now();

  for (const complaint of complaints) {
    if (!isAdminActor && complaint.assignedOfficerId !== actor.uid) continue;
    const { needsReminder, needsAutoEscalation } = computeEscalationPipeline(complaint, nowMs);
    if (!needsReminder && !needsAutoEscalation) continue;

    const opKey = `${complaint.id}:${needsAutoEscalation ? 'escalate' : 'remind'}`;
    if (alreadyProcessedIds?.has(opKey)) continue;
    alreadyProcessedIds?.add(opKey);

    try {
      const batch = writeBatch(db);
      const visibleToUids = buildVisibleUids(complaint, actor.uid);

      if (needsAutoEscalation) {
        batch.update(doc(db, 'complaints', complaint.id), {
          status: 'Escalated',
          stageIndex: Math.max(1, complaint.stageIndex),
          stageProgress: complaint.stageProgress,
          escalationLevel: 2,
          autoEscalatedAt: serverTimestamp(),
          escalatedAt: serverTimestamp(),
          statusSummary: clampText(
            `Deadline missed. Automatically escalated to higher authority (${complaint.department}).`,
            280
          ),
          updatedAt: serverTimestamp(),
        });

        const recipients = new Set<string>(adminRecipients);
        if (complaint.assignedOfficerId) recipients.add(complaint.assignedOfficerId);
        if (complaint.assignedFieldWorkerId) recipients.add(complaint.assignedFieldWorkerId);
        if (complaint.ownerId) recipients.add(complaint.ownerId);
        for (const recipientId of recipients) {
          addTargetedNotification(batch, {
            recipientId,
            senderUid: actor.uid,
            senderLabel: 'CIVIX Auto-Escalation',
            department: complaint.department,
            complaintId: complaint.id,
            complaintRef: complaint.referenceCode,
            message: `${complaint.referenceCode} missed its SLA deadline and was escalated to higher authority.`,
            type: 'escalated',
          });
        }

        addScopedActivity(batch, {
          complaintId: complaint.id,
          complaintRef: complaint.referenceCode,
          actorUid: actor.uid,
          actorName: 'CIVIX Auto-Escalation',
          label: clampText(
            `${complaint.referenceCode} auto-escalated after missing SLA deadline`,
            240
          ),
          actionType: 'status_changed',
          visibleToUids,
        });

        const updId = makeSafeId('upd');
        batch.set(doc(db, 'complaints', complaint.id, 'updates', updId), {
          complaintId: complaint.id,
          authorUid: actor.uid,
          authorName: 'CIVIX SLA Engine',
          authorRole: 'System',
          entryType: 'status_change',
          statusTag: 'Escalated',
          note: clampText(
            `Deadline missed for ${complaint.referenceCode} (${complaint.priority}). Automatically escalated to higher authority for immediate review.`,
            1000
          ),
          createdAt: serverTimestamp(),
        });

        addPublicIssuePointWrite(batch, complaint.id, {
          category: complaint.category,
          status: 'Escalated',
          priority: complaint.priority,
          latitude: complaint.latitude,
          longitude: complaint.longitude,
        });

        await batch.commit();
        escalatedCount += 1;
      } else if (needsReminder) {
        batch.update(doc(db, 'complaints', complaint.id), {
          reminderSentAt: serverTimestamp(),
          escalationLevel: 1,
          updatedAt: serverTimestamp(),
        });

        const recipients = new Set<string>();
        if (complaint.assignedOfficerId) recipients.add(complaint.assignedOfficerId);
        if (complaint.assignedFieldWorkerId) recipients.add(complaint.assignedFieldWorkerId);
        if (recipients.size === 0) recipients.add(actor.uid);
        for (const recipientId of recipients) {
          addTargetedNotification(batch, {
            recipientId,
            senderUid: actor.uid,
            senderLabel: 'CIVIX SLA Monitor',
            department: complaint.department,
            complaintId: complaint.id,
            complaintRef: complaint.referenceCode,
            message: `Deadline approaching for ${complaint.referenceCode} (${complaint.priority}). Less than 25% SLA time remaining.`,
            type: 'deadline',
          });
        }

        const updId = makeSafeId('upd');
        batch.set(doc(db, 'complaints', complaint.id, 'updates', updId), {
          complaintId: complaint.id,
          authorUid: actor.uid,
          authorName: 'CIVIX SLA Engine',
          authorRole: 'System',
          entryType: 'system',
          statusTag: complaint.status,
          note: clampText(
            `Automatic SLA reminder sent for ${complaint.referenceCode}. Resolution deadline is approaching.`,
            1000
          ),
          createdAt: serverTimestamp(),
        });

        await batch.commit();
        remindersSent += 1;
      }
    } catch (err) {
      alreadyProcessedIds?.delete(opKey);
      console.warn('Auto-escalation check skipped item:', complaint.id, err);
    }
  }

  return { remindersSent, escalatedCount };
}

export async function submitCitizenFeedback(
  actor: UserProfile,
  complaint: Complaint,
  rating: number,
  comment: string
): Promise<void> {
  const safeRating = Math.min(5, Math.max(1, Math.round(rating)));
  const cleanComment = clampText(comment, 600);
  const path = `complaints/${complaint.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'complaints', complaint.id), {
      citizenRating: safeRating,
      citizenFeedback: cleanComment,
      feedbackAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const visibleToUids = buildVisibleUids(complaint, actor.uid);
    const targets = new Set<string>();
    if (complaint.assignedOfficerId && complaint.assignedOfficerId !== actor.uid) {
      targets.add(complaint.assignedOfficerId);
    }
    if (complaint.assignedFieldWorkerId && complaint.assignedFieldWorkerId !== actor.uid) {
      targets.add(complaint.assignedFieldWorkerId);
    }
    for (const recipientId of targets) {
      addTargetedNotification(batch, {
        recipientId,
        senderUid: actor.uid,
        senderLabel: actor.displayName,
        department: complaint.department,
        complaintId: complaint.id,
        complaintRef: complaint.referenceCode,
        message: `Citizen rated resolution of ${complaint.referenceCode} (${safeRating}/5).`,
        type: 'resolved',
      });
    }

    addScopedActivity(batch, {
      complaintId: complaint.id,
      complaintRef: complaint.referenceCode,
      actorUid: actor.uid,
      actorName: actor.displayName,
      label: clampText(`Citizen feedback submitted (${safeRating}/5) for ${complaint.referenceCode}`, 240),
      actionType: 'remark',
      visibleToUids,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
