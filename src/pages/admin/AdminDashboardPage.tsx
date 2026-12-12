import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { adminService } from '../../services/part2Service';
import type { AdminDashboardStats } from '../../types';
import { extractApiError } from '../../utils/formatters';

export function AdminDashboardPage() {
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminService
      .dashboard()
      .then(setStats)
      .catch((err) => setError(extractApiError(err, 'Unable to load admin dashboard')))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShellLayout
      title="Administrator Dashboard"
      breadcrumb="Admin / System Overview"
      action={
        <div className="flex items-center gap-2">
          <Link
            to="/admin/users"
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Manage Users
          </Link>
          <Link
            to="/admin/audit"
            className="rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
          >
            Audit &amp; Delivery Logs
          </Link>
        </div>
      }
    >
      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-56 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : stats ? (
        <div className="space-y-6">
          {/* User & Clinical KPIs */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Total Accounts</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900">
                {stats.users.total}
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {stats.users.active} active · {stats.users.patients} patients · {stats.users.caregivers} caregivers
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Active Meds / Rx</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-blue-700">
                {stats.clinical.activeMedications} / {stats.clinical.activePrescriptions}
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {stats.clinical.totalDosesTracked} doses tracked
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Notifications Dispatched</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-teal-700">
                {stats.notifications.total}
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {stats.notifications.sent} live · {stats.notifications.mockDelivery} mock · {stats.notifications.failed} failed
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Caregiver Alerts</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-rose-700">
                {stats.alerts.open}
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {stats.alerts.acknowledged} acknowledged · {stats.alerts.resolved} resolved
              </p>
            </div>
          </div>

          {/* Recent Audit Trail */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900">Recent Audit Activity</h2>
              <Link to="/admin/audit" className="text-xs font-semibold text-blue-700 hover:underline">
                Full audit trail
              </Link>
            </div>
            {stats.recentAuditLogs.length === 0 ? (
              <p className="text-sm text-slate-500">No audit entries recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead>
                    <tr className="text-left text-xs font-semibold text-slate-500">
                      <th className="py-2 pr-4">Timestamp</th>
                      <th className="py-2 px-4">Actor</th>
                      <th className="py-2 px-4">Action</th>
                      <th className="py-2 pl-4">Target</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {stats.recentAuditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2.5 pr-4 font-mono text-xs tabular-nums text-slate-600">
                          {new Date(log.timestamp).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-800">
                          {log.userEmail || 'System'} ({log.userRole || 'SYSTEM'})
                        </td>
                        <td className="py-2.5 px-4 font-mono text-xs font-semibold text-slate-900">
                          {log.action}
                        </td>
                        <td className="py-2.5 pl-4 font-mono text-xs text-slate-600">
                          {log.entityType} {log.entityId ? `#${log.entityId}` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </AppShellLayout>
  );
}
