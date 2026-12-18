import {
  AlertTriangle,
  BellRing,
  Check,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { computeEscalationPipeline } from '../lib/sla';
import { formatDateTimeLabel } from '../lib/validation';
import { Complaint } from '../types/civix';

interface EscalationPipelineProps {
  complaint: Complaint;
}

export function EscalationPipeline({ complaint }: EscalationPipelineProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const pipeline = useMemo(
    () => computeEscalationPipeline(complaint, nowMs),
    [complaint, nowMs]
  );

  const level = complaint.escalationLevel ?? 0;
  const isEscalated =
    complaint.status === 'Escalated' ||
    Boolean(complaint.autoEscalatedAtMs) ||
    level >= 2;

  return (
    <section className="rounded-lg bg-[#faf9fd] dark:bg-[#221e38] border border-[#e9e3f4] dark:border-[#342e52] p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <ShieldAlert
            className={`w-4 h-4 shrink-0 ${
              isEscalated
                ? 'text-[#be123c] dark:text-rose-400'
                : 'text-[#5b32b8] dark:text-[#c4b5fd]'
            }`}
            strokeWidth={1.75}
          />
          <p className="text-[12px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
            Automatic Escalation Lifecycle
          </p>
        </div>

        {isEscalated ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-[#fff1f2] dark:bg-rose-950/60 text-[#9f1239] dark:text-rose-300 border border-[#fecdd3] dark:border-rose-800/60">
            <AlertTriangle className="w-3 h-3" strokeWidth={2} />
            Escalated to Higher Authority
          </span>
        ) : pipeline.needsReminder || complaint.reminderSentAtMs ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-[#fff8eb] dark:bg-amber-950/60 text-[#92400e] dark:text-amber-300 border border-[#f3dcb3] dark:border-amber-800/60">
            <BellRing className="w-3 h-3" strokeWidth={2} />
            {complaint.reminderSentAtMs ? 'SLA Reminder Sent' : 'Deadline Approaching'}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-medium bg-[#f3effc] dark:bg-[#2b2548] text-[#4c289f] dark:text-[#d6c9ff] border border-[#e3daf1] dark:border-[#3c3463]">
            <Clock className="w-3 h-3" strokeWidth={2} />
            SLA Monitored
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {pipeline.steps.map((step, index) => {
          const cardClass =
            step.state === 'alert'
              ? 'bg-[#fff1f2] dark:bg-rose-950/50 border-[#fecdd3] dark:border-rose-800/70'
              : step.state === 'active'
                ? 'bg-[#fff8eb] dark:bg-amber-950/40 border-[#f3dcb3] dark:border-amber-800/60'
                : step.state === 'done'
                  ? 'bg-white dark:bg-[#1a162b] border-[#dcd3f2] dark:border-[#3e3566]'
                  : 'bg-white/60 dark:bg-[#1a162b]/50 border-[#efebf7] dark:border-[#2e2849]';

          const dotClass =
            step.state === 'alert'
              ? 'bg-[#be123c] text-white'
              : step.state === 'active'
                ? 'bg-[#d97706] text-white'
                : step.state === 'done'
                  ? 'bg-[#5b32b8] dark:bg-[#7c4dff] text-white'
                  : 'bg-[#efebf7] dark:bg-[#2a2444] text-[#756e8f] dark:text-[#9c94b8]';

          return (
            <div
              key={step.key}
              className={`rounded-lg border px-2.5 py-2 flex items-start gap-2 ${cardClass}`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 text-[10px] font-semibold ${dotClass}`}
              >
                {step.state === 'done' ? (
                  <Check className="w-3 h-3" strokeWidth={2.5} />
                ) : step.state === 'alert' ? (
                  <AlertTriangle className="w-3 h-3" strokeWidth={2.2} />
                ) : (
                  index + 1
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p
                  className={`text-[11.5px] font-medium leading-tight flex items-center gap-1 ${
                    step.state === 'alert'
                      ? 'text-[#9f1239] dark:text-rose-200'
                      : step.state === 'active'
                        ? 'text-[#92400e] dark:text-amber-200'
                        : step.state === 'done'
                          ? 'text-[#1b1734] dark:text-[#f2effa]'
                          : 'text-[#756e8f] dark:text-[#9c94b8]'
                  }`}
                >
                  <span className="truncate">{step.label}</span>
                </p>
                <p className="text-[10px] text-[#736c8c] dark:text-[#9c94b8] mt-0.5 tabular-nums truncate">
                  {step.timestampMs
                    ? formatDateTimeLabel(step.timestampMs)
                    : step.state === 'active'
                      ? 'Active now'
                      : step.state === 'done'
                        ? 'Completed'
                        : 'Pending'}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
