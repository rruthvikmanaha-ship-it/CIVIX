import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  createContext,
  ReactNode,
} from 'react';
import {
  addComplaintRemark,
  AddRemarkOptions,
  adminAssignUserRole,
  assignStaffToComplaint,
  bulkTriageComplaints,
  BulkTriageInput,
  BulkTriageResult,
  createComplaint,
  CreateComplaintInput,
  createSupportTicket,
  deleteComplaintDoc,
  deleteComplaintUpdate,
  deleteNotificationDoc,
  ensureUserProfile,
  escalateComplaintByCitizen,
  fetchAllUsersForAdmin,
  markAllNotificationsRead,
  markNotificationRead,
  pinComplaintHome,
  reopenResolvedComplaint,
  runAutomaticEscalationCheck,
  sendOverdueEscalationAlerts,
  submitCitizenFeedback,
  subscribeActivitiesForRole,
  subscribeComplaintsForRole,
  subscribePublicIssuePoints,
  subscribeStaffDirectory,
  subscribeSupportTicketsForRole,
  subscribeUserNotifications,
  updateComplaintWorkflowStatus,
  updateSupportTicketStatus,
  updateUserProfileInfo,
  updateUserSettings,
  uploadResolutionEvidence,
  verifyResolvedComplaint,
} from '../lib/civixStore';
import { auth, googleProvider } from '../lib/firebase';
import {
  ActivityItem,
  Complaint,
  ComplaintEvidence,
  ComplaintStatus,
  NavSection,
  NotificationItem,
  PublicIssuePoint,
  StaffDirectoryEntry,
  SupportCategory,
  SupportTicket,
  UserProfile,
  UserRole,
} from '../types/civix';

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'info' | 'error';
}

interface CivixContextValue {
  user: User | null;
  authReady: boolean;
  loadingData: boolean;
  dataError: string | null;
  activeNav: NavSection;
  setActiveNav: (nav: NavSection) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  profile: UserProfile | null;
  complaints: Complaint[];
  publicIssuePoints: PublicIssuePoint[];
  notifications: NotificationItem[];
  activities: ActivityItem[];
  supportTickets: SupportTicket[];
  staffDirectory: StaffDirectoryEntry[];
  adminUsers: UserProfile[];
  refreshAdminUsers: () => Promise<void>;
  unreadCount: number;
  trackedComplaint: Complaint | null;
  selectedComplaintId: string | null;
  selectedComplaintTab: 'overview' | 'thread' | 'photos';
  setSelectedComplaintTab: (tab: 'overview' | 'thread' | 'photos') => void;
  openComplaintDetail: (id: string, tab?: 'overview' | 'thread' | 'photos') => void;
  closeComplaintDetail: () => void;
  isNewComplaintOpen: boolean;
  newComplaintPrefill: {
    title?: string;
    category?: Complaint['category'];
    priority?: Complaint['priority'];
    location?: string;
    ward?: string;
    latitude?: number | null;
    longitude?: number | null;
    isEmergency?: boolean;
  } | null;
  openNewComplaint: () => void;
  openNewComplaintWithPrefill: (prefill: {
    title?: string;
    category?: Complaint['category'];
    priority?: Complaint['priority'];
    location?: string;
    ward?: string;
    latitude?: number | null;
    longitude?: number | null;
    isEmergency?: boolean;
  }) => void;
  closeNewComplaint: () => void;
  isSupportOpen: boolean;
  supportPrefillRef: string;
  openSupportModal: (complaintRef?: string) => void;
  closeSupportModal: () => void;
  complaintsFilterStatus: 'All' | ComplaintStatus;
  setComplaintsFilterStatus: (s: 'All' | ComplaintStatus) => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  submitComplaint: (input: CreateComplaintInput) => Promise<void>;
  assignStaff: (
    complaint: Complaint,
    opts: {
      department?: string;
      officer?: StaffDirectoryEntry | null;
      fieldWorker?: StaffDirectoryEntry | null;
    }
  ) => Promise<void>;
  changeWorkflowStatus: (
    complaint: Complaint,
    opts: { status: ComplaintStatus; stageProgress?: number; remarks?: string }
  ) => Promise<void>;
  uploadEvidence: (
    complaint: Complaint,
    file: File,
    caption: string,
    onProgress?: (pct: number) => void
  ) => Promise<ComplaintEvidence>;
  pinComplaintToHome: (complaintId: string) => Promise<void>;
  deleteComplaint: (complaintId: string) => Promise<void>;
  postComplaintRemark: (
    complaint: Complaint,
    note: string,
    photoFile?: File | null,
    opts?: AddRemarkOptions
  ) => Promise<void>;
  removeComplaintUpdate: (complaintId: string, updateId: string) => Promise<void>;
  bulkTriage: (
    selectedComplaints: Complaint[],
    opts: BulkTriageInput
  ) => Promise<BulkTriageResult>;
  sendOverdueAlerts: (overdueComplaints: Complaint[]) => Promise<number>;
  triggerAutoEscalation: () => Promise<{ remindersSent: number; escalatedCount: number }>;
  verifyResolution: (complaint: Complaint, note: string) => Promise<void>;
  reopenComplaint: (complaint: Complaint, reason: string) => Promise<void>;
  escalateComplaint: (complaint: Complaint, reason: string) => Promise<void>;
  postCitizenFeedback: (complaint: Complaint, rating: number, comment: string) => Promise<void>;
  markNotificationRead: (id: string, read?: boolean) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  updateProfile: (
    payload: Pick<UserProfile, 'displayName' | 'email' | 'phone' | 'ward' | 'address' | 'bio'>
  ) => Promise<void>;
  updateSettings: (
    payload: Pick<
      UserProfile,
      'emailAlerts' | 'smsAlerts' | 'officerMessages' | 'resolutionUploads' | 'compactDensity'
    >
  ) => Promise<void>;
  assignUserRole: (
    targetUser: UserProfile,
    newRole: UserRole,
    department: string
  ) => Promise<void>;
  submitSupportTicket: (input: {
    subject: string;
    category: SupportCategory;
    complaintRef: string;
    message: string;
  }) => Promise<void>;
  setSupportTicketStatus: (
    ticket: SupportTicket,
    status: 'Open' | 'In Review' | 'Closed'
  ) => Promise<void>;
  toast: ToastState | null;
  dismissToast: () => void;
  showToast: (message: string, tone?: 'success' | 'info' | 'error') => void;
}

const CivixContext = createContext<CivixContextValue | null>(null);

export function CivixProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [publicIssuePoints, setPublicIssuePoints] = useState<PublicIssuePoint[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [staffDirectory, setStaffDirectory] = useState<StaffDirectoryEntry[]>([]);
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);

  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [complaintsFilterStatus, setComplaintsFilterStatus] = useState<'All' | ComplaintStatus>('All');
  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(null);
  const [selectedComplaintTab, setSelectedComplaintTab] = useState<'overview' | 'thread' | 'photos'>('overview');
  const [isNewComplaintOpen, setIsNewComplaintOpen] = useState(false);
  const [newComplaintPrefill, setNewComplaintPrefill] =
    useState<CivixContextValue['newComplaintPrefill']>(null);
  const [isSupportOpen, setIsSupportOpen] = useState(false);
  const [supportPrefillRef, setSupportPrefillRef] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);
  const autoEscalationProcessedRef = useRef<Set<string>>(new Set());

  const showToast = useCallback(
    (message: string, tone: 'success' | 'info' | 'error' = 'success') => {
      setToast({ id: Date.now(), message, tone });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;

  // Step 1: Load profile
  useEffect(() => {
    if (!authReady || !uid || !user) {
      setProfile(null);
      setComplaints([]);
      setPublicIssuePoints([]);
      setNotifications([]);
      setActivities([]);
      setSupportTickets([]);
      setStaffDirectory([]);
      setAdminUsers([]);
      setDataError(null);
      return;
    }

    let cancelled = false;
    setLoadingData(true);
    setDataError(null);

    ensureUserProfile(
      uid,
      user.displayName || 'Citizen',
      user.email || '',
      user.photoURL || ''
    )
      .then((prof) => {
        if (!cancelled) setProfile(prof);
      })
      .catch((err) => {
        console.error('Failed to load user profile:', err);
        if (!cancelled) {
          setDataError('Could not load your account profile from Firestore.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingData(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, uid, user]);

  // Step 2: Role-scoped real-time subscriptions
  const role = profile?.role ?? null;
  useEffect(() => {
    if (!uid || !role) return;

    const handleErr = (msg: string) => {
      console.error('Subscription error:', msg);
      setDataError(msg);
    };

    const unsubComplaints = subscribeComplaintsForRole(
      uid,
      role,
      setComplaints,
      handleErr,
      profile?.email || user?.email || undefined
    );
    const unsubNotifications = subscribeUserNotifications(
      uid,
      setNotifications,
      handleErr
    );
    const unsubActivities = subscribeActivitiesForRole(
      uid,
      role,
      setActivities,
      handleErr
    );
    const unsubSupport = subscribeSupportTicketsForRole(
      uid,
      role,
      setSupportTickets,
      handleErr
    );
    const unsubStaff = subscribeStaffDirectory(setStaffDirectory, (err) =>
      console.error('Staff directory error:', err)
    );
    const unsubHeatmap = subscribePublicIssuePoints(setPublicIssuePoints, (err) =>
      console.warn('Public heatmap subscription skipped:', err)
    );

    return () => {
      unsubComplaints();
      unsubNotifications();
      unsubActivities();
      unsubSupport();
      unsubStaff();
      unsubHeatmap();
    };
  }, [uid, role]);

  const refreshAdminUsers = useCallback(async () => {
    if (profile?.role !== 'super_admin') return;
    try {
      const users = await fetchAllUsersForAdmin();
      setAdminUsers(users);
    } catch (err) {
      console.error(err);
      showToast('Failed to load user directory.', 'error');
    }
  }, [profile?.role, showToast]);

  useEffect(() => {
    if (profile?.role === 'super_admin') {
      void refreshAdminUsers();
    }
  }, [profile?.role, refreshAdminUsers]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const trackedComplaint = useMemo(() => {
    if (complaints.length === 0) return null;
    return (
      complaints.find((c) => c.isTrackedOnHome && c.ownerId === uid) ||
      complaints.find((c) => c.isTrackedOnHome) ||
      complaints.find((c) => c.status !== 'Resolved' && c.status !== 'Rejected') ||
      complaints[0]
    );
  }, [complaints, uid]);

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in successfully.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      if (!msg.includes('popup-closed-by-user')) {
        showToast('Unable to sign in with Google. Please try again.', 'error');
      }
    }
  }, [showToast]);

  const signOutUser = useCallback(async () => {
    try {
      await signOut(auth);
      setActiveNav('dashboard');
      setSelectedComplaintId(null);
      showToast('Signed out.', 'info');
    } catch {
      showToast('Could not sign out.', 'error');
    }
  }, [showToast]);

  const submitComplaint = useCallback(
    async (input: CreateComplaintInput) => {
      if (!profile) {
        showToast('Please sign in to submit a complaint.', 'error');
        return;
      }
      await createComplaint(profile, input, staffDirectory);
      showToast('Complaint registered and saved.');
    },
    [profile, staffDirectory, showToast]
  );

  const assignStaff = useCallback(
    async (
      complaint: Complaint,
      opts: {
        department?: string;
        officer?: StaffDirectoryEntry | null;
        fieldWorker?: StaffDirectoryEntry | null;
      }
    ) => {
      if (!profile) return;
      await assignStaffToComplaint(profile, complaint, opts);
      showToast('Assignment updated and notification sent.');
    },
    [profile, showToast]
  );

  const changeWorkflowStatus = useCallback(
    async (
      complaint: Complaint,
      opts: { status: ComplaintStatus; stageProgress?: number; remarks?: string }
    ) => {
      if (!profile) return;
      await updateComplaintWorkflowStatus(profile, complaint, opts);
      showToast(`Status updated to ${opts.status}.`);
    },
    [profile, showToast]
  );

  const uploadEvidence = useCallback(
    async (
      complaint: Complaint,
      file: File,
      caption: string,
      onProgress?: (pct: number) => void
    ) => {
      if (!profile) throw new Error('Please sign in first.');
      const result = await uploadResolutionEvidence(
        profile,
        complaint,
        file,
        caption,
        onProgress
      );
      showToast('Resolution evidence uploaded.');
      return result;
    },
    [profile, showToast]
  );

  const pinComplaintToHome = useCallback(
    async (complaintId: string) => {
      if (!uid) return;
      const ownComplaints = complaints.filter((c) => c.ownerId === uid);
      if (!ownComplaints.some((c) => c.id === complaintId)) {
        showToast('Only the filing citizen can pin a complaint to their home tracker.', 'info');
        return;
      }
      await pinComplaintHome(complaintId, ownComplaints);
      showToast('Updated Dashboard tracked complaint.');
    },
    [uid, complaints, showToast]
  );

  const deleteComplaint = useCallback(
    async (complaintId: string) => {
      await deleteComplaintDoc(complaintId);
      if (selectedComplaintId === complaintId) setSelectedComplaintId(null);
      showToast('Complaint removed.', 'info');
    },
    [selectedComplaintId, showToast]
  );

  const postComplaintRemark = useCallback(
    async (
      complaint: Complaint,
      note: string,
      photoFile?: File | null,
      opts?: AddRemarkOptions
    ) => {
      if (!profile) return;
      await addComplaintRemark(profile, complaint, note, photoFile, opts);
      showToast(photoFile ? 'Photo update posted.' : 'Comment posted.');
    },
    [profile, showToast]
  );

  const removeComplaintUpdate = useCallback(
    async (complaintId: string, updateId: string) => {
      await deleteComplaintUpdate(complaintId, updateId);
      showToast('Thread entry removed.', 'info');
    },
    [showToast]
  );

  const bulkTriage = useCallback(
    async (selectedComplaints: Complaint[], opts: BulkTriageInput): Promise<BulkTriageResult> => {
      if (!profile) return { updatedCount: 0, skippedCount: selectedComplaints.length };
      const result = await bulkTriageComplaints(profile, selectedComplaints, opts);
      if (result.updatedCount > 0) {
        showToast(
          `Updated ${result.updatedCount} complaint${result.updatedCount === 1 ? '' : 's'}${
            result.skippedCount > 0 ? ` (${result.skippedCount} skipped)` : ''
          }.`
        );
      } else {
        showToast('No eligible complaints were updated.', 'info');
      }
      return result;
    },
    [profile, showToast]
  );

  const sendOverdueAlerts = useCallback(
    async (overdueComplaints: Complaint[]): Promise<number> => {
      if (!profile) return 0;
      const count = await sendOverdueEscalationAlerts(profile, overdueComplaints, notifications);
      if (count > 0) {
        showToast(`Sent ${count} overdue SLA alert${count === 1 ? '' : 's'}.`);
      } else {
        showToast('Overdue complaints already received an alert recently.', 'info');
      }
      return count;
    },
    [profile, notifications, showToast]
  );

  const triggerAutoEscalation = useCallback(async () => {
    if (!profile) return { remindersSent: 0, escalatedCount: 0 };
    const result = await runAutomaticEscalationCheck(
      profile,
      complaints,
      staffDirectory,
      autoEscalationProcessedRef.current
    );
    if (result.remindersSent > 0 || result.escalatedCount > 0) {
      showToast(
        `Auto-escalation check: ${result.remindersSent} reminder(s) sent, ${result.escalatedCount} escalated.`
      );
    } else {
      showToast('All active complaints are within SLA or already escalated.', 'info');
    }
    return result;
  }, [profile, complaints, staffDirectory, showToast]);

  // Background automatic escalation monitor for Officers & Super Admins (guarded against duplicate writes)
  useEffect(() => {
    if (!profile || (profile.role !== 'officer' && profile.role !== 'super_admin')) return;
    if (complaints.length === 0) return;

    const runCheck = () => {
      void runAutomaticEscalationCheck(
        profile,
        complaints,
        staffDirectory,
        autoEscalationProcessedRef.current
      );
    };

    const initialTimer = window.setTimeout(runCheck, 2500);
    const intervalId = window.setInterval(runCheck, 60_000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
    };
  }, [profile, complaints, staffDirectory]);

  const verifyResolution = useCallback(
    async (complaint: Complaint, note: string) => {
      if (!profile) return;
      await verifyResolvedComplaint(profile, complaint, note);
      showToast('Resolution verified. Thank you for confirming.');
    },
    [profile, showToast]
  );

  const reopenComplaint = useCallback(
    async (complaint: Complaint, reason: string) => {
      if (!profile) return;
      await reopenResolvedComplaint(profile, complaint, reason);
      showToast('Complaint reopened and escalated for review.', 'info');
    },
    [profile, showToast]
  );

  const escalateComplaint = useCallback(
    async (complaint: Complaint, reason: string) => {
      if (!profile) return;
      await escalateComplaintByCitizen(profile, complaint, reason);
      showToast('Complaint escalated for priority review.');
    },
    [profile, showToast]
  );

  const postCitizenFeedback = useCallback(
    async (complaint: Complaint, rating: number, comment: string) => {
      if (!profile) return;
      await submitCitizenFeedback(profile, complaint, rating, comment);
      showToast('Thank you for your feedback.');
    },
    [profile, showToast]
  );

  const handleMarkRead = useCallback(async (id: string, read = true) => {
    await markNotificationRead(id, read);
  }, []);

  const handleMarkAllRead = useCallback(async () => {
    await markAllNotificationsRead(notifications);
    showToast('All notifications marked as read.', 'info');
  }, [notifications, showToast]);

  const handleDeleteNotification = useCallback(async (id: string) => {
    await deleteNotificationDoc(id);
  }, []);

  const updateProfile = useCallback(
    async (
      payload: Pick<UserProfile, 'displayName' | 'email' | 'phone' | 'ward' | 'address' | 'bio'>
    ) => {
      if (!uid) return;
      await updateUserProfileInfo(uid, payload);
      setProfile((prev) =>
        prev ? { ...prev, ...payload, updatedAtMs: Date.now() } : prev
      );
      showToast('Profile saved.');
    },
    [uid, showToast]
  );

  const updateSettings = useCallback(
    async (
      payload: Pick<
        UserProfile,
        'emailAlerts' | 'smsAlerts' | 'officerMessages' | 'resolutionUploads' | 'compactDensity'
      >
    ) => {
      if (!uid) return;
      await updateUserSettings(uid, payload);
      setProfile((prev) =>
        prev ? { ...prev, ...payload, updatedAtMs: Date.now() } : prev
      );
      showToast('Preferences saved.');
    },
    [uid, showToast]
  );

  const assignUserRole = useCallback(
    async (targetUser: UserProfile, newRole: UserRole, department: string) => {
      await adminAssignUserRole(targetUser, newRole, department);
      await refreshAdminUsers();
      showToast(`Updated ${targetUser.displayName} role.`);
    },
    [refreshAdminUsers, showToast]
  );

  const submitSupportTicket = useCallback(
    async (input: {
      subject: string;
      category: SupportCategory;
      complaintRef: string;
      message: string;
    }) => {
      if (!profile) return;
      await createSupportTicket(profile, input);
      showToast('Support ticket submitted.');
    },
    [profile, showToast]
  );

  const setSupportTicketStatus = useCallback(
    async (ticket: SupportTicket, status: 'Open' | 'In Review' | 'Closed') => {
      await updateSupportTicketStatus(ticket, status);
      showToast(`Support ticket marked ${status}.`);
    },
    [showToast]
  );

  const value: CivixContextValue = {
    user,
    authReady,
    loadingData,
    dataError,
    activeNav,
    setActiveNav,
    searchQuery,
    setSearchQuery,
    profile,
    complaints,
    publicIssuePoints,
    notifications,
    activities,
    supportTickets,
    staffDirectory,
    adminUsers,
    refreshAdminUsers,
    unreadCount,
    trackedComplaint,
    selectedComplaintId,
    selectedComplaintTab,
    setSelectedComplaintTab,
    openComplaintDetail: (id: string, tab: 'overview' | 'thread' | 'photos' = 'overview') => {
      setSelectedComplaintTab(tab);
      setSelectedComplaintId(id);
    },
    closeComplaintDetail: () => {
      setSelectedComplaintId(null);
      setSelectedComplaintTab('overview');
    },
    isNewComplaintOpen,
    newComplaintPrefill,
    openNewComplaint: () => {
      setNewComplaintPrefill(null);
      setIsNewComplaintOpen(true);
    },
    openNewComplaintWithPrefill: (prefill) => {
      setNewComplaintPrefill(prefill);
      setIsNewComplaintOpen(true);
    },
    closeNewComplaint: () => {
      setIsNewComplaintOpen(false);
      setNewComplaintPrefill(null);
    },
    isSupportOpen,
    supportPrefillRef,
    openSupportModal: (ref?: string) => {
      setSupportPrefillRef(ref || '');
      setIsSupportOpen(true);
    },
    closeSupportModal: () => setIsSupportOpen(false),
    complaintsFilterStatus,
    setComplaintsFilterStatus,
    signInWithGoogle,
    signOutUser,
    submitComplaint,
    assignStaff,
    changeWorkflowStatus,
    uploadEvidence,
    pinComplaintToHome,
    deleteComplaint,
    postComplaintRemark,
    removeComplaintUpdate,
    bulkTriage,
    sendOverdueAlerts,
    triggerAutoEscalation,
    verifyResolution,
    reopenComplaint,
    escalateComplaint,
    postCitizenFeedback,
    markNotificationRead: handleMarkRead,
    markAllNotificationsRead: handleMarkAllRead,
    deleteNotification: handleDeleteNotification,
    updateProfile,
    updateSettings,
    assignUserRole,
    submitSupportTicket,
    setSupportTicketStatus,
    toast,
    dismissToast: () => setToast(null),
    showToast,
  };

  return <CivixContext.Provider value={value}>{children}</CivixContext.Provider>;
}

export function useCivix(): CivixContextValue {
  const ctx = useContext(CivixContext);
  if (!ctx) throw new Error('useCivix must be used within a CivixProvider');
  return ctx;
}
