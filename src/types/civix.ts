export type NavSection =
  | 'dashboard'
  | 'complaints'
  | 'cases'
  | 'community'
  | 'operations'
  | 'governance'
  | 'notifications'
  | 'profile'
  | 'settings';

export type UserRole =
  | 'citizen'
  | 'officer'
  | 'field_worker'
  | 'super_admin';

export type ComplaintCategory =
  | 'Roads & Infrastructure'
  | 'Street Lighting'
  | 'Water & Drainage'
  | 'Sanitation & Waste'
  | 'Public Safety'
  | 'Revenue & Land'
  | 'Parks & Trees'
  | 'Other';

export type ComplaintPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export type ComplaintStatus =
  | 'Registered'
  | 'Under Review'
  | 'In Progress'
  | 'Evidence Uploaded'
  | 'Escalated'
  | 'Resolved'
  | 'Rejected'
  | 'Info Requested';

export type NotificationType =
  | 'registered'
  | 'assigned'
  | 'review'
  | 'in_progress'
  | 'evidence'
  | 'resolved'
  | 'rejected'
  | 'info_requested'
  | 'info_submitted'
  | 'escalated'
  | 'task_assigned'
  | 'deadline';

export type ActivityActionType =
  | 'registered'
  | 'assigned'
  | 'status_changed'
  | 'evidence_uploaded'
  | 'resolved'
  | 'info_requested'
  | 'rejected'
  | 'remark'
  | 'support';

export type SupportCategory =
  | 'Complaint Delay'
  | 'Technical Issue'
  | 'Officer Escalation'
  | 'Document Upload'
  | 'General Inquiry';

export interface StaffDirectoryEntry {
  uid: string;
  displayName: string;
  role: 'officer' | 'field_worker' | 'super_admin';
  department: string;
  active: boolean;
  updatedAtMs: number;
}

export type CivicAiCategory =
  | 'Road damage and potholes'
  | 'Broken streetlights'
  | 'Garbage accumulation'
  | 'Drainage and sewage problems'
  | 'Water leakage'
  | 'Damaged footpaths'
  | 'Public infrastructure damage'
  | 'Public safety concerns'
  | 'Other issues';

export const AI_CIVIC_CATEGORIES: CivicAiCategory[] = [
  'Road damage and potholes',
  'Broken streetlights',
  'Garbage accumulation',
  'Drainage and sewage problems',
  'Water leakage',
  'Damaged footpaths',
  'Public infrastructure damage',
  'Public safety concerns',
  'Other issues',
];

export const AI_CATEGORY_TO_COMPLAINT_CATEGORY: Record<CivicAiCategory, ComplaintCategory> = {
  'Road damage and potholes': 'Roads & Infrastructure',
  'Broken streetlights': 'Street Lighting',
  'Garbage accumulation': 'Sanitation & Waste',
  'Drainage and sewage problems': 'Water & Drainage',
  'Water leakage': 'Water & Drainage',
  'Damaged footpaths': 'Roads & Infrastructure',
  'Public infrastructure damage': 'Roads & Infrastructure',
  'Public safety concerns': 'Public Safety',
  'Other issues': 'Other',
};

export interface AiImageAnalysis {
  provider: 'cloudflare-workers-ai';
  model: string;
  fallbackUsed: boolean;
  status: 'completed' | 'failed';
  analyzedAt: string;
  issueIdentified: string;
  category: CivicAiCategory;
  correctedCategory?: CivicAiCategory;
  severity: 'Low' | 'Medium' | 'High' | 'Unclear' | null;
  description: string;
  recommendedAction: string;
  confirmedObservations: string[];
  possibleInterpretations: string[];
  isUnclear: boolean;
  imageQualityNote: string;
  confidence: number | null;
}

export interface Complaint {
  id: string;
  ownerId: string;
  ownerName: string;
  referenceCode: string;
  title: string;
  description: string;
  category: ComplaintCategory;
  department: string;
  location: string;
  latitude?: number | null;
  longitude?: number | null;
  placeId?: string;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  stageIndex: number;
  stageProgress: number;
  assignedOfficerId: string;
  assignedOfficerName: string;
  assignedFieldWorkerId: string;
  assignedFieldWorkerName: string;
  statusSummary: string;
  resolutionRemarks: string;
  evidenceCount: number;
  expectedResolutionDate: string;
  resolutionDays: number;
  isTrackedOnHome: boolean;
  citizenRating: number | null;
  citizenFeedback: string;
  feedbackAtMs: number | null;
  escalatedAtMs: number | null;
  originalPhotoURL?: string;
  originalPhotoName?: string;
  citizenVerificationStatus?: 'pending' | 'verified' | 'reopen_requested';
  citizenVerificationNote?: string;
  citizenVerifiedAtMs?: number | null;
  reopenCount?: number;
  reminderSentAtMs?: number | null;
  autoEscalatedAtMs?: number | null;
  escalationLevel?: number;
  isEmergency?: boolean;
  ward?: string;
  subscribedUids?: string[];
  sharedWithEmails?: string[];
  shareCode?: string;
  aiAnalysis?: AiImageAnalysis | null;
  registeredAtMs: number;
  reviewAcceptedAtMs: number | null;
  inProgressAtMs: number | null;
  evidenceUploadedAtMs: number | null;
  resolvedAtMs: number | null;
  createdAtMs: number;
  updatedAtMs: number;
  createdLabel: string;
  updatedLabel: string;
}

export interface PublicIssuePoint {
  id: string;
  category: ComplaintCategory;
  statusBucket: 'active' | 'escalated' | 'resolved';
  priority: ComplaintPriority;
  latRounded: number;
  lngRounded: number;
  updatedAtMs: number;
}

export interface ComplaintEvidence {
  id: string;
  complaintId: string;
  complaintRef: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  storagePath: string;
  downloadURL: string;
  caption: string;
  uploadedByUid: string;
  uploadedByName: string;
  uploadedByRole: UserRole;
  createdAtMs: number;
  createdLabel: string;
}

export type ComplaintUpdateType =
  | 'comment'
  | 'status_change'
  | 'evidence'
  | 'assignment'
  | 'system';

export interface ComplaintUpdate {
  id: string;
  complaintId: string;
  authorUid: string;
  authorName: string;
  authorRole: 'Citizen' | 'Officer' | 'Field Worker' | 'Super Admin' | 'System';
  note: string;
  entryType?: ComplaintUpdateType;
  statusTag?: ComplaintStatus;
  storagePath?: string;
  attachmentURL?: string;
  attachmentName?: string;
  attachmentMimeType?: string;
  attachmentSizeBytes?: number;
  createdAtMs: number;
  createdLabel: string;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  senderUid: string;
  senderLabel: string;
  department: string;
  complaintId: string;
  complaintRef: string;
  message: string;
  type: NotificationType;
  read: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ActivityItem {
  id: string;
  complaintId: string;
  complaintRef: string;
  actorUid: string;
  actorName: string;
  label: string;
  actionType: ActivityActionType;
  visibleToUids: string[];
  createdAtMs: number;
  dateLabel: string;
}

export interface SupportTicket {
  id: string;
  ownerId: string;
  ownerName: string;
  subject: string;
  category: SupportCategory;
  complaintRef: string;
  message: string;
  status: 'Open' | 'In Review' | 'Closed';
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  role: UserRole;
  department: string;
  phone: string;
  ward: string;
  address: string;
  bio: string;
  emailAlerts: boolean;
  smsAlerts: boolean;
  officerMessages: boolean;
  resolutionUploads: boolean;
  compactDensity: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  citizen: 'Citizen',
  officer: 'Officer',
  field_worker: 'Field Worker',
  super_admin: 'Super Admin',
};

export const COMPLAINT_CATEGORIES: ComplaintCategory[] = [
  'Roads & Infrastructure',
  'Street Lighting',
  'Water & Drainage',
  'Sanitation & Waste',
  'Public Safety',
  'Revenue & Land',
  'Parks & Trees',
  'Other',
];

export const MUNICIPAL_DEPARTMENTS: string[] = [
  'Public Works Department',
  'Electrical & Lighting Wing',
  'Water Supply & Sewerage',
  'Municipal Sanitation Dept.',
  'Civic Safety Division',
  'Revenue Department',
  'Horticulture Department',
  'General Civic Desk',
];

export const COMPLAINT_PRIORITIES: ComplaintPriority[] = [
  'Low',
  'Medium',
  'High',
  'Urgent',
];

export const SUPPORT_CATEGORIES: SupportCategory[] = [
  'Complaint Delay',
  'Technical Issue',
  'Officer Escalation',
  'Document Upload',
  'General Inquiry',
];

export const WORKFLOW_STAGES = [
  {
    key: 'Registered',
    title: 'COMPLAINT\nREGISTERED',
    shortTitle: 'Registered',
  },
  {
    key: 'Under Review',
    title: 'UNDER REVIEW\n(OFFICER)',
    shortTitle: 'Under Review',
  },
  {
    key: 'In Progress',
    title: 'IN PROGRESS\n(RESOLUTION)',
    shortTitle: 'In Progress',
  },
  {
    key: 'Resolved',
    title: 'RESOLVED\n(ONLINE UPLOAD)',
    shortTitle: 'Resolved',
  },
] as const;

export const DEPARTMENT_BY_CATEGORY: Record<ComplaintCategory, string> = {
  'Roads & Infrastructure': 'Public Works Department',
  'Street Lighting': 'Electrical & Lighting Wing',
  'Water & Drainage': 'Water Supply & Sewerage',
  'Sanitation & Waste': 'Municipal Sanitation Dept.',
  'Public Safety': 'Civic Safety Division',
  'Revenue & Land': 'Revenue Department',
  'Parks & Trees': 'Horticulture Department',
  Other: 'General Civic Desk',
};

export const SLA_TARGET_DAYS: Record<ComplaintPriority, number> = {
  Urgent: 1,
  High: 2,
  Medium: 3,
  Low: 5,
};

export const SUPER_ADMIN_EMAIL = 'nnandinitn7@gmail.com';

// ---------------------------------------------------------------------------
// Expanded Platform Entities (Citizen, Community, Operations, Governance)
// ---------------------------------------------------------------------------

export interface SavedLocation {
  id: string;
  ownerId: string;
  label: string;
  address: string;
  ward: string;
  latitude?: number | null;
  longitude?: number | null;
  createdAtMs: number;
}

export interface CommunityPollOption {
  id: string;
  text: string;
  votes: number;
}

export interface CommunityPoll {
  id: string;
  title: string;
  description: string;
  category: string;
  ward: string;
  status: 'Active' | 'Closed';
  options: CommunityPollOption[];
  totalVotes: number;
  createdByUid: string;
  createdByName: string;
  closesAtMs: number | null;
  createdAtMs: number;
}

export interface PublicSuggestion {
  id: string;
  authorUid: string;
  authorName: string;
  title: string;
  description: string;
  category: ComplaintCategory;
  ward: string;
  status: 'Open' | 'Under Review' | 'Planned' | 'Completed';
  voteCount: number;
  createdAtMs: number;
}

export interface CivicNotice {
  id: string;
  title: string;
  body: string;
  department: string;
  ward: string;
  severity: 'Info' | 'Advisory' | 'Urgent';
  pinned: boolean;
  publishedByUid: string;
  publishedByName: string;
  createdAtMs: number;
}

export type AssetType =
  | 'Road Segment'
  | 'Streetlight Pole'
  | 'Water Pipeline / Valve'
  | 'Drainage Line'
  | 'Waste Collection Point'
  | 'Public Facility';

export interface InfrastructureAsset {
  id: string;
  assetCode: string;
  name: string;
  assetType: AssetType;
  department: string;
  ward: string;
  location: string;
  condition: 'Operational' | 'Needs Maintenance' | 'Critical' | 'Under Repair';
  lastInspectedDate: string;
  notes: string;
  updatedByUid: string;
  updatedByName: string;
  updatedAtMs: number;
}

export interface PublicResolutionItem {
  id: string;
  complaintRef: string;
  category: ComplaintCategory;
  department: string;
  ward: string;
  beforePhotoURL: string;
  afterPhotoURL: string;
  remarks: string;
  resolvedAtMs: number;
}

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export type WorkOrderStatus =
  | 'Open'
  | 'In Progress'
  | 'Awaiting Approval'
  | 'Approved'
  | 'Rejected';

export interface WorkOrder {
  id: string;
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
  status: WorkOrderStatus;
  checklist: ChecklistItem[];
  inspectionSummary: string;
  approvedByUid?: string;
  approvedByName?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface FieldVisitRecord {
  id: string;
  complaintId: string;
  complaintRef: string;
  department: string;
  officerUid: string;
  officerName: string;
  visitDate: string;
  locationNote: string;
  findings: string;
  statusAfterVisit: 'Inspection Pending' | 'Action Required' | 'Work Ongoing' | 'Ready for Verification';
  createdAtMs: number;
}

export interface MaterialUsageRecord {
  id: string;
  complaintId: string;
  complaintRef: string;
  workOrderId: string;
  department: string;
  itemName: string;
  quantity: number;
  unit: string;
  unitCost: number;
  totalCost: number;
  loggedByUid: string;
  loggedByName: string;
  createdAtMs: number;
}

export interface DepartmentMessage {
  id: string;
  department: string;
  complaintRef: string;
  authorUid: string;
  authorName: string;
  authorRole: UserRole;
  message: string;
  createdAtMs: number;
}

export interface AttendanceRecord {
  id: string;
  staffUid: string;
  staffName: string;
  department: string;
  dateKey: string;
  status: 'Checked In' | 'Checked Out' | 'On Field Duty';
  checkInMs: number;
  checkOutMs: number | null;
  note: string;
}

export interface MunicipalWard {
  id: string;
  wardNumber: string;
  name: string;
  zone: string;
  officerUid: string;
  officerName: string;
  populationEstimate: number;
  active: boolean;
  updatedAtMs: number;
}

export interface DepartmentBudget {
  id: string;
  department: string;
  fiscalYear: string;
  allocatedAmount: number;
  spentAmount: number;
  notes: string;
  updatedByUid: string;
  updatedByName: string;
  updatedAtMs: number;
}

export interface ApprovalRequest {
  id: string;
  requestType: 'Reassignment' | 'Budget Adjustment' | 'Resolution Sign-Off' | 'Material Procurement';
  title: string;
  department: string;
  complaintRef: string;
  amount: number;
  details: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  requestedByUid: string;
  requestedByName: string;
  decisionNote: string;
  decidedByName: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AdminAuditLog {
  id: string;
  actorUid: string;
  actorName: string;
  action: string;
  targetType: string;
  targetLabel: string;
  details: string;
  createdAtMs: number;
}

