import React, { useEffect, useState } from 'react';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { adminService } from '../../services/part2Service';
import type { AdminAuditLog, AdminNotificationLog } from '../../types';
import { extractApiError } from '../../utils/formatters';

export function AdminAuditPage() {
  const [tab, setTab] = useState<'audit' | 'notifications'>('audit');
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [notifLogs, setNotifLogs] = useState<AdminNotificationLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([adminService.auditLogs(150), adminService.notifications()])
      .then(([aud, notif]) => {
        setAuditLogs(aud);
        setNotifLogs(notif);
      })
      .catch((err) => setError(extractApiError(err, 'Unable to load system logs')))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShellLayout title="Audit & Notification Delivery Logs" breadcrumb="Admin / Logs">
      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-3 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setTab('audit')}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
            tab === 'audit' ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Audit Logs ({auditLogs.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('notifications')}
          className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
            tab === 'notifications' ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Notification Delivery Logs ({notifLogs.length})
        </button>
      </div>

      {loading ? (
        <div className="h-56 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : tab === 'audit' ? (
        <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead>
              <tr className="text-left text-xs font-semibold text-slate-500 bg-slate-50">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Entity</th>
                <th className="py-3 px-4">Metadata</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-slate-600">
                    {new Date(log.timestamp).toLocaleString()}
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-800">
                    {log.userEmail || 'System'} ({log.userRole || 'SYSTEM'})
                  </td>
                  <td className="py-2.5 px-4 font-mono text-xs font-semibold text-slate-900">{log.action}</td>
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-700">
                    {log.entityType} {log.entityId ? `#${log.entityId}` : ''}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 max-w-xs truncate">
                    {log.metadata ? JSON.stringify(log.metadata) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead>
              <tr className="text-left text-xs font-semibold text-slate-500 bg-slate-50">
                <th className="py-3 px-4">Created</th>
                <th className="py-3 px-4">Recipient</th>
                <th className="py-3 px-4">Channel</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Provider Response</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {notifLogs.map((n) => (
                <tr key={n.id}>
                  <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-slate-600">
                    {new Date(n.createdAt).toLocaleString()}
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-800">
                    {n.userName} ({n.userEmail})
                  </td>
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-700">{n.channel}</td>
                  <td className="py-2.5 px-4 font-mono text-xs font-semibold">
                    <span
                      className={
                        n.status === 'SENT'
                          ? 'text-emerald-700'
                          : n.status === 'MOCK_DELIVERY'
                          ? 'text-amber-700'
                          : n.status === 'FAILED'
                          ? 'text-rose-700'
                          : 'text-slate-600'
                      }
                    >
                      {n.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 max-w-xs truncate">
                    {n.providerResponse || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AppShellLayout>
  );
}
