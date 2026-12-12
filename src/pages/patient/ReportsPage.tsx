import React, { useCallback, useEffect, useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { exportReportPdf, reportService, triggerTextDownload } from '../../services/part2Service';
import type { PatientReport } from '../../types';
import { extractApiError } from '../../utils/formatters';

type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'custom';

export function ReportsPage() {
  const [period, setPeriod] = useState<ReportPeriod>('weekly');
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 14);
    return d.toISOString().slice(0, 10);
  });
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [report, setReport] = useState<PatientReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await reportService.fetchSummary(
        period === 'custom' ? { period, from, to } : { period }
      );
      setReport(data);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load adherence report'));
    } finally {
      setLoading(false);
    }
  }, [period, from, to]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  async function handleExportCsv() {
    setExportingCsv(true);
    setError(null);
    try {
      const csv = await reportService.downloadCsv(
        period === 'custom' ? { period, from, to } : { period }
      );
      triggerTextDownload(`smartmed-report-${period}.csv`, csv, 'text/csv;charset=utf-8');
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setExportingCsv(false);
    }
  }

  function handleExportPdf() {
    if (!report) return;
    exportReportPdf(report, `smartmed-report-${period}.pdf`);
  }

  return (
    <AppShellLayout
      title="Adherence Reports & Exports"
      breadcrumb="Patient / Reports"
      action={
        report ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={exportingCsv}
              onClick={() => void handleExportCsv()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export PDF</span>
            </button>
          </div>
        ) : undefined
      }
    >
      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {(['daily', 'weekly', 'monthly', 'custom'] as ReportPeriod[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold capitalize cursor-pointer ${
                period === p ? 'bg-blue-700 text-white' : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {p}
            </button>
          ))}
        </div>

        {period === 'custom' && (
          <div className="flex items-end gap-3">
            <div>
              <label htmlFor="rep-from" className="block text-xs font-medium text-slate-600 mb-1">From</label>
              <input
                id="rep-from"
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
              />
            </div>
            <div>
              <label htmlFor="rep-to" className="block text-xs font-medium text-slate-600 mb-1">To</label>
              <input
                id="rep-to"
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
              />
            </div>
          </div>
        )}
      </div>

      {loading ? (
        <div className="h-64 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : report ? (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <FileText className="h-4 w-4 text-blue-700" />
                  <span>Generated Adherence Summary Preview</span>
                </div>
                <h2 className="font-display text-lg font-bold text-slate-900 mt-1">
                  {report.patient.fullName}
                </h2>
                <p className="text-xs text-slate-500">
                  {report.patient.email} · Timezone: {report.patient.timezone} · Period: {report.period}
                </p>
              </div>
              <p className="font-mono text-xs text-slate-500 tabular-nums">
                {new Date(report.generatedAt).toLocaleString()}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <p className="text-xs text-slate-500">Adherence Rate</p>
                <p className="font-mono text-2xl font-bold tabular-nums text-blue-700">
                  {report.adherence.adherencePercentage !== null ? `${report.adherence.adherencePercentage}%` : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Taken / Eligible</p>
                <p className="font-mono text-2xl font-bold tabular-nums text-emerald-700">
                  {report.adherence.takenDoses} / {report.adherence.eligibleDoses}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Missed / Skipped</p>
                <p className="font-mono text-2xl font-bold tabular-nums text-rose-700">
                  {report.adherence.missedDoses} / {report.adherence.skippedDoses}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Risk Indicator</p>
                <p className="font-mono text-lg font-bold tabular-nums text-slate-900">
                  {report.riskAssessment.riskLevel}
                  {report.riskAssessment.score !== null ? ` (${report.riskAssessment.score})` : ''}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
              <h3 className="font-display text-base font-semibold text-slate-900">Medication Adherence Breakdown</h3>
              {report.adherence.byMedication.length === 0 ? (
                <p className="text-sm text-slate-500">No eligible dose logs recorded for this report period.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {report.adherence.byMedication.map((m) => (
                    <div key={m.medicationId} className="py-2.5 flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-900">
                        {m.medicationName} {m.strength}
                      </span>
                      <span className="font-mono text-xs tabular-nums text-slate-700">
                        {m.adherencePercentage !== null ? `${m.adherencePercentage}%` : 'N/A'} ({m.takenDoses}/{m.eligibleDoses})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
              <h3 className="font-display text-base font-semibold text-slate-900">Inventory &amp; Recent Alerts</h3>
              {report.inventory.length === 0 ? (
                <p className="text-sm text-slate-500">No inventory items tracked.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {report.inventory.map((inv) => (
                    <div key={inv.id} className="py-2.5 flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-900">{inv.medicationName}</span>
                      <span className={`font-mono text-xs tabular-nums ${inv.lowStock ? 'text-amber-700 font-semibold' : 'text-slate-700'}`}>
                        {inv.quantityRemaining} {inv.unit} ({inv.estimatedDaysRemaining ?? '—'}d)
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <p className="pt-2 text-xs text-slate-500">
                Alerts in system: <span className="font-mono tabular-nums">{report.alerts.length}</span> · SmartMed does not issue medical diagnoses or dosage instructions.
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </AppShellLayout>
  );
}
