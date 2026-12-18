import { Complaint, SLA_TARGET_DAYS } from '../types/civix';

export type SlaTone = 'ok' | 'warning' | 'overdue' | 'met' | 'missed' | 'closed';

export interface SlaInfo {
  tone: SlaTone;
  targetDays: number;
  deadlineMs: number;
  remainingMs: number;
  label: string;
  isOverdue: boolean;
}

function formatDuration(ms: number): string {
  const totalMinutes = Math.max(1, Math.floor(Math.abs(ms) / 60_000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;

  if (days > 0) return `${days}d ${String(hours).padStart(2, '0')}h`;
  if (hours > 0) return `${hours}h ${String(mins).padStart(2, '0')}m`;
  return `${mins}m`;
}

export function computeSlaStatus(complaint: Complaint, nowMs: number = Date.now()): SlaInfo {
  const targetDays = SLA_TARGET_DAYS[complaint.priority] ?? 3;
  const targetMs = targetDays * 24 * 60 * 60 * 1000;
  const deadlineMs = complaint.registeredAtMs + targetMs;

  if (complaint.status === 'Rejected') {
    return {
      tone: 'closed',
      targetDays,
      deadlineMs,
      remainingMs: 0,
      label: 'Closed',
      isOverdue: false,
    };
  }

  if (complaint.status === 'Resolved') {
    const elapsedDays =
      complaint.resolutionDays > 0
        ? complaint.resolutionDays
        : complaint.resolvedAtMs
          ? Math.max(0.1, (complaint.resolvedAtMs - complaint.registeredAtMs) / (24 * 60 * 60 * 1000))
          : 0.1;
    const met = elapsedDays <= targetDays;
    return {
      tone: met ? 'met' : 'missed',
      targetDays,
      deadlineMs,
      remainingMs: 0,
      label: met
        ? `Met SLA (${elapsedDays.toFixed(1)}d / ${targetDays}d)`
        : `SLA missed (${elapsedDays.toFixed(1)}d / ${targetDays}d)`,
      isOverdue: false,
    };
  }

  const remainingMs = deadlineMs - nowMs;
  if (remainingMs <= 0) {
    return {
      tone: 'overdue',
      targetDays,
      deadlineMs,
      remainingMs,
      label: `Overdue ${formatDuration(remainingMs)}`,
      isOverdue: true,
    };
  }

  const fractionLeft = remainingMs / targetMs;
  return {
    tone: fractionLeft <= 0.25 ? 'warning' : 'ok',
    targetDays,
    deadlineMs,
    remainingMs,
    label: `${formatDuration(remainingMs)} left`,
    isOverdue: false,
  };
}

export interface EscalationStep {
  key: string;
  label: string;
  state: 'done' | 'active' | 'pending' | 'alert';
  timestampMs?: number | null;
}

/**
 * Models the automatic escalation lifecycle:
 * Complaint registered -> Officer assigned -> Deadline approaching -> Reminder sent -> Deadline missed -> Escalated to higher authority
 */
export function computeEscalationPipeline(
  complaint: Complaint,
  nowMs: number = Date.now()
): {
  steps: EscalationStep[];
  needsReminder: boolean;
  needsAutoEscalation: boolean;
} {
  const sla = computeSlaStatus(complaint, nowMs);
  const isClosed = complaint.status === 'Resolved' || complaint.status === 'Rejected';
  const hasOfficer = Boolean(complaint.assignedOfficerId);
  const isApproaching = !isClosed && (sla.tone === 'warning' || sla.tone === 'overdue');
  const reminderSent = Boolean(complaint.reminderSentAtMs) || (complaint.escalationLevel ?? 0) >= 1;
  const deadlineMissed = !isClosed && sla.isOverdue;
  const isEscalated =
    complaint.status === 'Escalated' ||
    Boolean(complaint.autoEscalatedAtMs) ||
    (complaint.escalationLevel ?? 0) >= 2;

  const needsReminder =
    !isClosed &&
    sla.tone === 'warning' &&
    !complaint.reminderSentAtMs &&
    complaint.status !== 'Escalated';

  const needsAutoEscalation =
    !isClosed &&
    sla.isOverdue &&
    complaint.status !== 'Escalated' &&
    !complaint.autoEscalatedAtMs;

  const steps: EscalationStep[] = [
    {
      key: 'registered',
      label: 'Complaint registered',
      state: 'done',
      timestampMs: complaint.registeredAtMs,
    },
    {
      key: 'assigned',
      label: 'Officer assigned',
      state: hasOfficer ? 'done' : isClosed ? 'done' : 'active',
      timestampMs: complaint.reviewAcceptedAtMs,
    },
    {
      key: 'approaching',
      label: 'Deadline approaching',
      state: isClosed
        ? 'pending'
        : deadlineMissed || reminderSent
          ? 'done'
          : isApproaching
            ? 'active'
            : 'pending',
    },
    {
      key: 'reminder',
      label: 'Reminder sent',
      state: reminderSent ? 'done' : needsReminder ? 'active' : 'pending',
      timestampMs: complaint.reminderSentAtMs,
    },
    {
      key: 'missed',
      label: 'Deadline missed',
      state: isEscalated && deadlineMissed
        ? 'done'
        : deadlineMissed
          ? 'alert'
          : 'pending',
      timestampMs: deadlineMissed ? sla.deadlineMs : null,
    },
    {
      key: 'escalated',
      label: 'Escalated to higher authority',
      state: isEscalated ? 'alert' : 'pending',
      timestampMs: complaint.autoEscalatedAtMs || complaint.escalatedAtMs,
    },
  ];

  return { steps, needsReminder, needsAutoEscalation };
}
