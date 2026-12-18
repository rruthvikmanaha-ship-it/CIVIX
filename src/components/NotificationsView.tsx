import { ArrowRight, Bell, CheckCheck, CheckCircle2, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useCivix } from '../context/CivixContext';
import { useI18n } from '../context/I18nContext';
import { formatDateTimeLabel, formatRelativeTime } from '../lib/validation';

export function NotificationsView() {
  const {
    notifications,
    complaints,
    loadingData,
    unreadCount,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    openComplaintDetail,
  } = useCivix();
  const { t } = useI18n();

  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const items =
    filter === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  return (
    <div className="civix-card rounded-xl p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="font-display text-[19px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
            {t('nav.notifications')}
          </h1>
          <p className="text-[13px] text-[#645d7d] dark:text-[#a8a0c2] mt-0.5">
            {unreadCount > 0
              ? `${unreadCount} unread update${unreadCount === 1 ? '' : 's'} assigned to your account.`
              : 'All notifications are read.'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex items-center p-0.5 rounded-lg bg-[#f4f1fa] dark:bg-[#231f3b] border border-[#e6e1f1] dark:border-[#342e52]">
            <button
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 rounded-md text-[12px] font-medium cursor-pointer ${
                filter === 'all'
                  ? 'bg-white dark:bg-[#342c57] text-[#1b1734] dark:text-[#f2effa] shadow-xs border border-[#e2dced] dark:border-[#4b4078]'
                  : 'text-[#5e5878] dark:text-[#a8a0c2]'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              onClick={() => setFilter('unread')}
              className={`px-3 py-1.5 rounded-md text-[12px] font-medium cursor-pointer ${
                filter === 'unread'
                  ? 'bg-white dark:bg-[#342c57] text-[#1b1734] dark:text-[#f2effa] shadow-xs border border-[#e2dced] dark:border-[#4b4078]'
                  : 'text-[#5e5878] dark:text-[#a8a0c2]'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {unreadCount > 0 && (
            <button
              onClick={() => void markAllNotificationsRead()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#ded8eb] dark:border-[#39335c] hover:bg-[#f4f1fa] dark:hover:bg-[#2a2444] text-[#3c3657] dark:text-[#e4def4] text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <CheckCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Mark all read</span>
            </button>
          )}
        </div>
      </div>

      {loadingData ? (
        <div className="space-y-2.5 py-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-14 rounded-lg bg-[#f6f4fa] dark:bg-[#25203d] animate-pulse" />
          ))}
        </div>
      ) : items.length > 0 ? (
        <div className="divide-y divide-[#efebf7] dark:divide-[#2e2849] rounded-lg border border-[#e6e1f1] dark:border-[#342e52] bg-white dark:bg-[#1a162b] overflow-hidden">
          {items.map((n) => {
            const linked =
              n.complaintId && complaints.some((c) => c.id === n.complaintId);
            return (
              <div
                key={n.id}
                className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                  n.read ? 'bg-white dark:bg-[#1a162b]' : 'bg-[#f8f6fc] dark:bg-[#231e3c]'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                      n.read ? 'bg-[#d0c8e2] dark:bg-[#49426c]' : 'bg-[#5b32b8] dark:bg-[#a78bfa]'
                    }`}
                  />
                  <div className="min-w-0">
                    <p
                      className={`text-[13.5px] leading-snug ${
                        n.read
                          ? 'text-[#423b5e] dark:text-[#b7afcf]'
                          : 'text-[#1b1734] dark:text-[#f2effa] font-medium'
                      }`}
                    >
                      {n.message}
                    </p>
                    <p className="text-[11.5px] text-[#736c8c] dark:text-[#9c94b8] mt-1 tabular-nums">
                      {n.complaintRef ? `${n.complaintRef} · ` : ''}
                      {n.senderLabel}
                      {n.department ? ` (${n.department})` : ''} ·{' '}
                      {formatDateTimeLabel(n.createdAtMs)} ({formatRelativeTime(n.createdAtMs)})
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 pl-5 sm:pl-0 shrink-0">
                  {linked && (
                    <button
                      onClick={() => {
                        void markNotificationRead(n.id, true);
                        openComplaintDetail(n.complaintId);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#f2eef9] dark:bg-[#2d254b] hover:bg-[#e6dff5] dark:hover:bg-[#382f5e] text-[#463087] dark:text-[#d6c9ff] text-[12px] font-medium cursor-pointer whitespace-nowrap"
                    >
                      <span>Open Complaint</span>
                      <ArrowRight className="w-3 h-3" strokeWidth={1.75} />
                    </button>
                  )}
                  <button
                    onClick={() => void markNotificationRead(n.id, !n.read)}
                    title={n.read ? 'Mark unread' : 'Mark read'}
                    className="p-1.5 rounded-md text-[#645d7d] dark:text-[#a8a0c2] hover:bg-[#f2eef9] dark:hover:bg-[#2a2444] transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                  <button
                    onClick={() => void deleteNotification(n.id)}
                    title="Delete notification"
                    className="p-1.5 rounded-md text-[#756e8f] dark:text-[#a8a0c2] hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="py-10 text-center rounded-lg bg-[#f8f6fc] dark:bg-[#221e38] border border-dashed border-[#dad3eb] dark:border-[#3a335c]">
          <div className="w-10 h-10 rounded-lg bg-[#efeaf9] dark:bg-[#2d2450] text-[#5b32b8] dark:text-[#c4b5fd] flex items-center justify-center mx-auto mb-2.5">
            <Bell className="w-4 h-4" strokeWidth={1.75} />
          </div>
          <h3 className="font-display text-[14.5px] font-semibold text-[#1b1734] dark:text-[#f2effa]">
            No notifications
          </h3>
          <p className="text-[13px] text-[#645d7d] dark:text-[#a8a0c2] mt-1">
            Notifications sent specifically to your account will appear here.
          </p>
        </div>
      )}
    </div>
  );
}
