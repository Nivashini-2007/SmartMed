import React, { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { analyticsService } from '../../services/part2Service';
import { medicationService } from '../../services/medicationService';
import type { AdherenceMetrics, Medication } from '../../types';
import { extractApiError } from '../../utils/formatters';

type PeriodKey = 'today' | 'weekly' | 'monthly' | 'custom';

export function AdherenceAnalyticsPage() {
  const [period, setPeriod] = useState<PeriodKey>('weekly');
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 14);
    return d.toISOString().slice(0, 10);
  });
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedMedId, setSelectedMedId] = useState<string>('');
  const [medications, setMedications] = useState<Medication[]>([]);
  const [metrics, setMetrics] = useState<AdherenceMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    medicationService.list(true).then(setMedications).catch(() => {});
  }, []);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (selectedMedId && period !== 'custom') {
        const days = period === 'today' ? 1 : period === 'weekly' ? 7 : 30;
        setMetrics(await analyticsService.byMedication(Number(selectedMedId), days));
      } else if (period === 'today') {
        setMetrics(await analyticsService.today());
      } else if (period === 'weekly') {
        setMetrics(await analyticsService.weekly());
      } else if (period === 'monthly') {
        setMetrics(await analyticsService.monthly());
      } else {
        setMetrics(
          await analyticsService.custom({
            from: fromDate,
            to: toDate,
            medicationId: selectedMedId ? Number(selectedMedId) : undefined,
          })
        );
      }
    } catch (err) {
      setError(extractApiError(err, 'Unable to compute adherence metrics'));
    } finally {
      setLoading(false);
    }
  }, [period, fromDate, toDate, selectedMedId]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const seriesData = (metrics?.dailySeries ?? []).map((pt) => ({
    date: pt.date.slice(5),
    adherence: pt.adherencePercentage ?? 0,
    taken: pt.taken,
    missed: pt.missed,
    skipped: pt.skipped,
  }));

  return (
    <AppShellLayout
      title="Adherence Analytics"
      breadcrumb="Patient / Adherence Analytics"
    >
      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Controls */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {(['today', 'weekly', 'monthly', 'custom'] as PeriodKey[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setPeriod(key)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold capitalize cursor-pointer ${
                period === key ? 'bg-blue-700 text-white' : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {key}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="analytics-med" className="block text-xs font-medium text-slate-600 mb-1">
              Medication Filter
            </label>
            <select
              id="analytics-med"
              value={selectedMedId}
              onChange={(e) => setSelectedMedId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800"
            >
              <option value="">All Medications</option>
              {medications.map((m) => (
                <option key={m.medicationId} value={m.medicationId}>
                  {m.medicationName} {m.strength}
                </option>
              ))}
            </select>
          </div>

          {period === 'custom' && (
            <>
              <div>
                <label htmlFor="from-date" className="block text-xs font-medium text-slate-600 mb-1">
                  From
                </label>
                <input
                  id="from-date"
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono text-slate-800"
                />
              </div>
              <div>
                <label htmlFor="to-date" className="block text-xs font-medium text-slate-600 mb-1">
                  To
                </label>
                <input
                  id="to-date"
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono text-slate-800"
                />
              </div>
            </>
          )}
        </div>
      </div>

      {loading ? (
        <div className="h-64 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : metrics ? (
        <div className="space-y-6">
          {/* KPIs */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Adherence Rate</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-blue-700">
                {metrics.adherencePercentage !== null ? `${metrics.adherencePercentage}%` : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {metrics.takenDoses} / {metrics.eligibleDoses} eligible
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Taken (On-Time)</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-emerald-700">
                {metrics.onTimeTakenDoses}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Taken Late</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-teal-700">
                {metrics.lateDoses}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Missed</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-rose-700">
                {metrics.missedDoses}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Skipped</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-700">
                {metrics.skippedDoses}
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-500">
            Formula: (Taken + Late doses) / Eligible doses × 100. Future doses and pending doses within the active grace window are excluded from the denominator.
          </p>

          {/* Charts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="font-display text-base font-semibold text-slate-900">Daily Adherence Trend (%)</h2>
              {seriesData.length === 0 ? (
                <p className="text-sm text-slate-500 py-10 text-center">No eligible doses in this window.</p>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={seriesData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} width={34} />
                      <Tooltip />
                      <Line type="monotone" dataKey="adherence" name="Adherence %" stroke="#1d4ed8" strokeWidth={2.5} dot={{ r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="font-display text-base font-semibold text-slate-900">Daily Taken vs Missed Doses</h2>
              {seriesData.length === 0 ? (
                <p className="text-sm text-slate-500 py-10 text-center">No dose logs recorded in this period.</p>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={seriesData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} width={28} />
                      <Tooltip />
                      <Bar dataKey="taken" name="Taken" fill="#0d9488" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="missed" name="Missed" fill="#e11d48" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Per-medication table */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900">Medication-Specific Adherence</h2>
            {metrics.byMedication.length === 0 ? (
              <p className="text-sm text-slate-500">No eligible medication dose logs in this period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead>
                    <tr className="text-left text-xs font-semibold text-slate-500">
                      <th className="py-2.5 pr-4">Medication</th>
                      <th className="py-2.5 px-4">Eligible</th>
                      <th className="py-2.5 px-4">Taken</th>
                      <th className="py-2.5 px-4">Missed</th>
                      <th className="py-2.5 pl-4 text-right">Adherence</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {metrics.byMedication.map((m) => (
                      <tr key={m.medicationId}>
                        <td className="py-3 pr-4 font-medium text-slate-900">
                          {m.medicationName} <span className="text-slate-500">{m.strength}</span>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-700">{m.eligibleDoses}</td>
                        <td className="py-3 px-4 font-mono tabular-nums text-emerald-700">{m.takenDoses}</td>
                        <td className="py-3 px-4 font-mono tabular-nums text-rose-700">{m.missedDoses}</td>
                        <td className="py-3 pl-4 font-mono font-semibold tabular-nums text-right text-slate-900">
                          {m.adherencePercentage !== null ? `${m.adherencePercentage}%` : '—'}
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
