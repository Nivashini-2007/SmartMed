import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Check, CheckCheck, Mail, MessageSquare, Play, Settings } from 'lucide-react';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { notificationService } from '../../services/part2Service';
import { useAuth } from '../../context/AuthContext';
import type { NotificationChannel, NotificationRecord } from '../../types';
import { extractApiError } from '../../utils/formatters';

function ChannelLabel({ channel }: { channel: NotificationChannel }) {
  if (channel === 'EMAIL') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
        <Mail className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
        <span>Email</span>
      </span>
    );
  }
  if (channel === 'SMS') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
        <MessageSquare className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
        <span>SMS</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
      <Bell className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
      <span>In-App</span>
    </span>
  );
}

function DeliveryStatusText({ status }: { status: NotificationRecord['status'] }) {
  switch (status) {
    case 'SENT':
      return <span className="text-xs font-semibold text-emerald-700">Delivered</span>;
    case 'MOCK_DELIVERY':
      return <span className="text-xs font-semibold text-amber-700">Mock delivery (provider not configured)</span>;
    case 'FAILED':
      return <span className="text-xs font-semibold text-rose-700">Delivery failed</span>;
    default:
      return <span className="text-xs font-semibold text-slate-600">Scheduled</span>;
  }
}

export function NotificationsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    setError(null);
    try {
      const data = await notificationService.list(unreadOnly);
      setItems(data);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load notifications'));
    } finally {
      setLoading(false);
    }
  }, [unreadOnly]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  async function handleMarkRead(id: number) {
    setError(null);
    try {
      await notificationService.markRead(id);
      await loadNotifications();
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  async function handleMarkAllRead() {
    setBusy(true);
    setError(null);
    try {
      await notificationService.markAllRead();
      await loadNotifications();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleRunScheduler() {
    setBusy(true);
    setError(null);
    setInfoMessage(null);
    try {
      const res = await notificationService.runScheduler();
      const created = Number(res.remindersCreated ?? 0);
      const missed = Number(res.dosesMarkedMissed ?? 0);
      setInfoMessage(
        `Reminder check completed: ${created} reminder(s) queued, ${missed} overdue dose(s) evaluated.`
      );
      await loadNotifications();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setBusy(false);
    }
  }

  const unreadCount = items.filter((n) => !n.isRead).length;
  const isPatient = user?.role === 'PATIENT';

  return (
    <AppShellLayout
      title="Notification Center"
      breadcrumb={isPatient ? 'Patient / Notifications' : 'Caregiver / Notifications'}
      action={
        <div className="flex flex-wrap items-center gap-2">
          {isPatient && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRunScheduler()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Run Reminder Check</span>
              </button>
              <Link
                to="/patient/settings"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>Preferences</span>
              </Link>
            </>
          )}
          <button
            type="button"
            disabled={busy || unreadCount === 0}
            onClick={() => void handleMarkAllRead()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            <span>Mark All Read</span>
          </button>
        </div>
      }
    >
      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}
      {infoMessage && (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800">
          {infoMessage}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setUnreadOnly(false)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              !unreadOnly ? 'bg-blue-50 text-blue-800' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            All Notifications
          </button>
          <button
            type="button"
            onClick={() => setUnreadOnly(true)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              unreadOnly ? 'bg-blue-50 text-blue-800' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Unread Only
          </button>
        </div>
        <p className="font-mono text-xs text-slate-600 tabular-nums">
          {unreadCount} unread in view · {items.length} total
        </p>
      </div>

      {loading ? (
        <div className="h-48 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-2">
          <p className="text-sm font-medium text-slate-800">
            {unreadOnly ? 'No unread notifications right now.' : 'No notifications recorded yet.'}
          </p>
          <p className="text-xs text-slate-500">
            Medication reminders, missed-dose alerts, and refill notices appear here automatically.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
          {items.map((n) => (
            <div
              key={n.id}
              className={`p-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between ${
                n.isRead ? 'bg-white' : 'bg-blue-50/30'
              }`}
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-sm font-semibold text-slate-900">{n.title}</span>
                  {!n.isRead && (
                    <span className="text-xs font-semibold text-blue-700">Unread</span>
                  )}
                  <ChannelLabel channel={n.channel} />
                  <DeliveryStatusText status={n.status} />
                </div>
                <p className="text-sm text-slate-700">{n.message}</p>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                  <span className="font-mono tabular-nums">
                    {new Date(n.createdAt).toLocaleString()}
                  </span>
                  <span>Type: {n.notificationType.replace(/_/g, ' ')}</span>
                  {n.providerResponse && (
                    <span className="font-mono text-[11px] text-slate-500">
                      Provider log: {n.providerResponse}
                    </span>
                  )}
                </div>
              </div>
              {!n.isRead && (
                <button
                  type="button"
                  onClick={() => void handleMarkRead(n.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Mark Read</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </AppShellLayout>
  );
}
