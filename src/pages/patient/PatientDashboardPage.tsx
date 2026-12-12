import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Plus, RefreshCw } from 'lucide-react';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { DoseActionCard } from '../../components/DoseActionCard';
import { DoseStatusIndicator } from '../../components/StatusIndicator';
import { patientService } from '../../services/patientService';
import { doseService } from '../../services/doseService';
import { analyticsService, inventoryService, notificationService, riskService } from '../../services/part2Service';
import type { PatientDashboardData, RiskLevel } from '../../types';
import { extractApiError, formatDateTimeInZone, formatTimeInZone } from '../../utils/formatters';

export function PatientDashboardPage() {
  const [data, setData] = useState<PatientDashboardData | null>(null);
  const [weeklyPct, setWeeklyPct] = useState<number | null>(null);
  const [riskLevel, setRiskLevel] = useState<RiskLevel | null>(null);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setError(null);
    try {
      const res = await patientService.getDashboard();
      setData(res);
      const [weeklyRes, riskRes, invRes, unreadRes] = await Promise.allSettled([
        analyticsService.weekly(),
        riskService.current(),
        inventoryService.list(),
        notificationService.getUnreadCount(),
      ]);
      if (weeklyRes.status === 'fulfilled') setWeeklyPct(weeklyRes.value.adherencePercentage);
      if (riskRes.status === 'fulfilled') setRiskLevel(riskRes.value.riskLevel);
      if (invRes.status === 'fulfilled') setLowStockCount(invRes.value.filter((i) => i.lowStock).length);
      if (unreadRes.status === 'fulfilled') setUnreadCount(unreadRes.value);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load dashboard'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  async function handleTaken(doseId: number) {
    setError(null);
    try {
      await doseService.markTaken(doseId);
      await loadDashboard();
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  async function handleSkipped(doseId: number) {
    setError(null);
    try {
      await doseService.markSkipped(doseId);
      await loadDashboard();
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  async function handleSnooze(doseId: number, minutes = 15) {
    setError(null);
    try {
      await doseService.snooze(doseId, minutes);
      await loadDashboard();
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  const chartData = data
    ? [
        { name: 'Taken', count: data.summary.takenCount },
        { name: 'Pending', count: data.summary.pendingCount },
        { name: 'Missed', count: data.summary.missedCount },
        { name: 'Skipped', count: data.summary.skippedCount },
      ]
    : [];

  return (
    <AppShellLayout
      title="Patient Dashboard"
      breadcrumb={data ? `Timezone: ${data.timezone} · ${data.localDate}` : 'Medication Overview'}
      action={
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
          <Link
            to="/patient/prescriptions/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Prescription</span>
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
        <div className="space-y-4">
          <div className="h-24 rounded-xl border border-slate-200 bg-white animate-pulse" />
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[1, 2, 3, 4].map((k) => (
              <div key={k} className="h-24 rounded-xl border border-slate-200 bg-white animate-pulse" />
            ))}
          </div>
        </div>
      ) : data ? (
        <>
          {/* Welcome + Next Upcoming Dose */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7 flex flex-col justify-between space-y-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-teal-700">Daily Medication Summary</p>
                <h2 className="font-display text-2xl font-bold text-slate-900">
                  Welcome back, {data.patientName}
                </h2>
                <p className="text-sm text-slate-600">
                  Review your scheduled doses for today and log intake as you follow your prescribed plan.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/patient/medications/new"
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Add Medication
                </Link>
                <Link
                  to="/patient/today"
                  className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                >
                  Open Today&apos;s Checklist
                </Link>
                <Link
                  to="/patient/caregivers"
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Manage Caregivers
                </Link>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5 space-y-3">
              <p className="text-xs font-semibold text-blue-700">Next Upcoming Dose</p>
              {data.nextUpcomingDose ? (
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      {data.nextUpcomingDose.medicationName} {data.nextUpcomingDose.strength}
                    </h3>
                    <span className="font-mono text-sm font-semibold tabular-nums text-blue-700">
                      {formatTimeInZone(data.nextUpcomingDose.effectiveDueTimestamp, data.timezone)}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 tabular-nums">
                    {data.nextUpcomingDose.dosageAmount} {data.nextUpcomingDose.dosageUnit} · {data.nextUpcomingDose.dosageForm}
                  </p>
                  {data.nextUpcomingDose.instructions && (
                    <p className="text-xs text-slate-500">{data.nextUpcomingDose.instructions}</p>
                  )}
                </div>
              ) : (
                <p className="text-sm text-slate-500">
                  No pending upcoming doses scheduled right now. Add a medication and prescription to generate your schedule.
                </p>
              )}
            </div>
          </div>

          {/* 4 KPI Strip */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Total Scheduled Today</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900">
                {data.summary.totalScheduled}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Taken Today</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-emerald-700">
                {data.summary.takenCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Pending / Snoozed</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-blue-700">
                {data.summary.pendingCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Missed Today</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-rose-700">
                {data.summary.missedCount}
              </p>
            </div>
          </div>

          {/* Part 2 Insights Strip */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Link to="/patient/analytics" className="rounded-xl border border-slate-200 bg-white p-4 hover:border-blue-300 transition-colors">
              <p className="text-xs font-medium text-slate-500">7-Day Adherence</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-blue-700">
                {weeklyPct !== null ? `${weeklyPct}%` : '—'}
              </p>
            </Link>
            <Link to="/patient/risk" className="rounded-xl border border-slate-200 bg-white p-4 hover:border-blue-300 transition-colors">
              <p className="text-xs font-medium text-slate-500">Risk Indicator</p>
              <p className="mt-1 font-mono text-base font-semibold text-slate-900">
                {riskLevel ?? 'INSUFFICIENT_DATA'}
              </p>
            </Link>
            <Link to="/patient/inventory" className="rounded-xl border border-slate-200 bg-white p-4 hover:border-blue-300 transition-colors">
              <p className="text-xs font-medium text-slate-500">Low-Stock Refills</p>
              <p className={`mt-1 font-mono text-xl font-semibold tabular-nums ${lowStockCount > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                {lowStockCount}
              </p>
            </Link>
            <Link to="/patient/notifications" className="rounded-xl border border-slate-200 bg-white p-4 hover:border-blue-300 transition-colors">
              <p className="text-xs font-medium text-slate-500">Unread Notifications</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900">
                {unreadCount}
              </p>
            </Link>
          </div>

          {/* Today's Medications + Breakdown Chart */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-8">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-slate-900">Today&apos;s Medications</h2>
                <Link to="/patient/today" className="text-xs font-semibold text-blue-700 hover:underline">
                  View all today
                </Link>
              </div>

              {data.todayDoses.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-3">
                  <p className="text-sm text-slate-600">
                    No doses are scheduled for today yet. Add a medication and create a prescription to start tracking.
                  </p>
                  <div className="flex justify-center gap-3">
                    <Link
                      to="/patient/medications/new"
                      className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                    >
                      Add First Medication
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {data.todayDoses.map((dose) => (
                    <DoseActionCard
                      key={dose.doseId}
                      dose={dose}
                      timezone={data.timezone}
                      onTaken={handleTaken}
                      onSkipped={handleSkipped}
                      onSnooze={handleSnooze}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-4 lg:col-span-4">
              <h2 className="font-display text-lg font-semibold text-slate-900">Today&apos;s Dose Breakdown</h2>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} width={28} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#0d9488" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>

          {/* Upcoming Schedule + Recent History */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-slate-900">Upcoming Schedule</h2>
                <Link to="/patient/upcoming" className="text-xs font-semibold text-blue-700 hover:underline">
                  Full list
                </Link>
              </div>
              {data.upcomingSchedule.length === 0 ? (
                <p className="text-sm text-slate-500">No upcoming doses scheduled in the current window.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.upcomingSchedule.slice(0, 5).map((d) => (
                    <div key={d.doseId} className="flex items-center justify-between py-3 gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {d.medicationName} {d.strength}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {d.dosageAmount} {d.dosageUnit}
                        </p>
                      </div>
                      <span className="font-mono text-xs font-medium tabular-nums text-slate-700 shrink-0">
                        {formatDateTimeInZone(d.effectiveDueTimestamp, data.timezone)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-slate-900">Recent Medication History</h2>
                <Link to="/patient/history" className="text-xs font-semibold text-blue-700 hover:underline">
                  Full history
                </Link>
              </div>
              {data.recentHistory.length === 0 ? (
                <p className="text-sm text-slate-500">Completed, skipped, or missed doses will appear here.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.recentHistory.slice(0, 5).map((d) => (
                    <div key={d.doseId} className="flex items-center justify-between py-3 gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {d.medicationName} {d.strength}
                        </p>
                        <p className="text-xs tabular-nums text-slate-500">
                          {formatDateTimeInZone(d.scheduledTimestamp, data.timezone)}
                        </p>
                      </div>
                      <DoseStatusIndicator status={d.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      ) : null}
    </AppShellLayout>
  );
}
