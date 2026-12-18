import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import { computeSlaStatus } from '../lib/sla';
import { Complaint } from '../types/civix';

interface SlaCountdownProps {
  complaint: Complaint;
  compact?: boolean;
}

export function SlaCountdown({ complaint, compact = false }: SlaCountdownProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (complaint.status === 'Resolved' || complaint.status === 'Rejected') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [complaint.status]);

  const info = computeSlaStatus(complaint, nowMs);

  const toneClass =
    info.tone === 'overdue'
      ? 'text-[#be123c] dark:text-[#fb7185]'
      : info.tone === 'warning'
        ? 'text-[#b45309] dark:text-[#fbbf24]'
        : info.tone === 'met'
          ? 'text-[#166534] dark:text-[#4ade80]'
          : info.tone === 'missed'
            ? 'text-[#9f1239] dark:text-[#fda4af]'
            : info.tone === 'closed'
              ? 'text-[#645d7d] dark:text-[#9c93c2]'
              : 'text-[#463087] dark:text-[#c4b5fd]';

  const Icon =
    info.tone === 'overdue' || info.tone === 'missed'
      ? AlertTriangle
      : info.tone === 'met'
        ? CheckCircle2
        : Clock;

  return (
    <span
      className={`inline-flex items-center gap-1 tabular-nums font-medium ${
        compact ? 'text-[11px]' : 'text-[12px]'
      } ${toneClass}`}
      title={`SLA target: ${info.targetDays} day(s)`}
    >
      <Icon className={compact ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0'} strokeWidth={1.75} />
      <span>{info.label}</span>
    </span>
  );
}
