import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, Check, Download, FileSpreadsheet, Info } from 'lucide-react';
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
import { DoseActionCard } from '../../components/DoseActionCard';
import { DoseStatusIndicator } from '../../components/StatusIndicator';
import { caregiverService, type PatientOverviewResponse } from '../../services/caregiverService';
import { alertService, exportReportPdf, triggerTextDownload } from '../../services/part2Service';
import type {
  AdherenceMetrics,
  AlertRecord,
  DoseLog,
  InventoryItem,
  Medication,
  PatientReport,
  Prescription,
  RecommendationItem,
  RiskAssessment,
  ScheduleSlot,
} from '../../types';
import { extractApiError, formatDateShort, formatDateTimeInZone, formatFrequency } from '../../utils/formatters';

type SectionTab =
  | 'overview'
  | 'schedule'
  | 'medications'
  | 'history'
  | 'analytics'
  | 'risk'
  | 'alerts'
  | 'inventory'
  | 'reports';

const TABS: Array<{ key: SectionTab; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'schedule', label: 'Schedule' },
  { key: 'medications', label: 'Medications' },
  { key: 'history', label: 'Dose History' },
  { key: 'analytics', label: 'Adherence Analytics' },
  { key: 'risk', label: 'Risk & Insights' },
  { key: 'alerts', label: 'Alerts' },
  { key: 'inventory', label: 'Inventory' },
  { key: 'reports', label: 'Reports' },
];

export function PatientOverviewPage() {
  const { patientId } = useParams<{ patientId: string }>();
  const pid = Number(patientId);
  const [activeTab, setActiveTab] = useState<SectionTab>('overview');
  const [overview, setOverview] = useState<PatientOverviewResponse | null>(null);
  const [medData, setMedData] = useState<{ medications: Medication[]; prescriptions: Prescription[] } | null>(null);
  const [schedData, setSchedData] = useState<{ schedules: ScheduleSlot[]; doses: DoseLog[] } | null>(null);
  const [adherence, setAdherence] = useState<{
    today: AdherenceMetrics;
    weekly: AdherenceMetrics;
    monthly: AdherenceMetrics;
  } | null>(null);
  const [riskData, setRiskData] = useState<{
    current: RiskAssessment;
    history: RiskAssessment[];
    recommendations: RecommendationItem[];
  } | null>(null);
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [report, setReport] = useState<PatientReport | null>(null);
  const [reportPeriod, setReportPeriod] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!patientId || Number.isNaN(pid)) return;
    setError(null);
    try {
      const [ov, meds, sched, adh, risk, al, inv, rep] = await Promise.all([
        caregiverService.getPatientOverview(pid),
        caregiverService.getPatientMedications(pid),
        caregiverService.getPatientSchedule(pid),
        caregiverService.getPatientAdherence(pid),
        caregiverService.getPatientRisk(pid),
        caregiverService.getPatientAlerts(pid),
        caregiverService.getPatientInventory(pid),
        caregiverService.getPatientReport(pid, { period: reportPeriod }),
      ]);
      setOverview(ov);
      setMedData(meds);
      setSchedData(sched);
      setAdherence(adh);
      setRiskData(risk);
      setAlerts(al);
      setInventory(inv);
      setReport(rep);
    } catch (err) {
      setError(extractApiError(err, 'Unable to access patient monitoring data'));
    } finally {
      setLoading(false);
    }
  }, [patientId, pid, reportPeriod]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleAcknowledge(alertId: number) {
    try {
      await alertService.acknowledge(alertId);
      setAlerts(await caregiverService.getPatientAlerts(pid));
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  async function handleResolve(alertId: number) {
    try {
      await alertService.resolve(alertId);
      setAlerts(await caregiverService.getPatientAlerts(pid));
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  async function handleExportCsv() {
    try {
      const csv = await caregiverService.downloadPatientReportCsv(pid, { period: reportPeriod });
      triggerTextDownload(`smartmed-patient-${pid}-${reportPeriod}.csv`, csv, 'text/csv;charset=utf-8');
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  const weeklyChartData = (adherence?.weekly.dailySeries ?? []).map((pt) => ({
    date: pt.date.slice(5),
    adherence: pt.adherencePercentage ?? 0,
    taken: pt.taken,
    missed: pt.missed,
  }));

  return (
    <AppShellLayout
      title={overview ? overview.patient.fullName : 'Patient Monitoring View'}
      breadcrumb="Caregiver / Patient 360° View"
      action={
        patientId ? (
          <div className="flex items-center gap-2">
            <Link
              to={`/caregiver/patients/${patientId}/medications`}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Medications Page
            </Link>
            <Link
              to={`/caregiver/patients/${patientId}/schedule`}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Schedule Page
            </Link>
          </div>
        ) : undefined
      }
    >
      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-56 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : overview ? (
        <div className="space-y-6">
          {/* 9-section tab navigation */}
          <div className="rounded-xl border border-slate-200 bg-white p-2 flex flex-wrap gap-1">
            {TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  activeTab === t.key
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {t.label}
                {t.key === 'alerts' && alerts.filter((a) => a.status === 'OPEN').length > 0
                  ? ` (${alerts.filter((a) => a.status === 'OPEN').length})`
                  : ''}
              </button>
            ))}
          </div>

          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Scheduled Today</p>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                    {overview.summary.totalScheduled}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Taken Today</p>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
                    {overview.summary.takenCount}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Weekly Adherence</p>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-blue-700">
                    {adherence?.weekly.adherencePercentage !== null && adherence?.weekly.adherencePercentage !== undefined
                      ? `${adherence.weekly.adherencePercentage}%`
                      : '—'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Adherence Risk</p>
                  <p className="mt-2 font-mono text-xl font-semibold tabular-nums text-slate-900">
                    {riskData?.current.riskLevel ?? '—'}
                    {riskData?.current.score !== null && riskData?.current.score !== undefined
                      ? ` (${riskData.current.score})`
                      : ''}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 text-xs text-slate-600 flex flex-wrap gap-6">
                <span>Email: <strong className="text-slate-900">{overview.patient.email}</strong></span>
                <span>Phone: <strong className="text-slate-900">{overview.patient.phoneNumber}</strong></span>
                <span>Timezone: <strong className="text-slate-900">{overview.patient.timezone}</strong></span>
                {overview.patient.emergencyContactName && (
                  <span>
                    Emergency Contact:{' '}
                    <strong className="text-slate-900">
                      {overview.patient.emergencyContactName} ({overview.patient.emergencyContactPhone || 'N/A'})
                    </strong>
                  </span>
                )}
              </div>

              <div className="space-y-3">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Today&apos;s Medication Status ({overview.localDate})
                </h2>
                {overview.todayDoses.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
                    No doses scheduled for today.
                  </div>
                ) : (
                  overview.todayDoses.map((d) => (
                    <DoseActionCard
                      key={d.doseId}
                      dose={d}
                      timezone={overview.patient.timezone}
                      readOnly
                      onTaken={async () => {}}
                      onSkipped={async () => {}}
                      onSnooze={async () => {}}
                    />
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'schedule' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="font-display text-base font-semibold text-slate-900">Active Schedule Slots</h2>
              {!schedData || schedData.schedules.length === 0 ? (
                <p className="text-sm text-slate-500">No active schedules configured.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {schedData.schedules.map((s) => (
                    <div key={s.scheduleId} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {s.medicationName} {s.strength}
                        </p>
                        <p className="text-xs text-slate-500">
                          {s.dosageAmount} {s.dosageUnit} · {s.daysOfWeek.join(', ')}
                        </p>
                      </div>
                      <span className="font-mono text-sm font-semibold tabular-nums text-blue-700">
                        {s.scheduledTime} ({s.timezone})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'medications' && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
                <h2 className="font-display text-base font-semibold text-slate-900">Patient Medications (Read-Only)</h2>
                {!medData || medData.medications.length === 0 ? (
                  <p className="text-sm text-slate-500">No medications recorded.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {medData.medications.map((m) => (
                      <div key={m.medicationId} className="py-3 flex items-center justify-between">
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {m.medicationName} {m.strength}
                          </p>
                          <p className="text-xs text-slate-500">
                            {m.dosageForm}{m.instructions ? ` · ${m.instructions}` : ''}
                          </p>
                        </div>
                        <span className={`text-xs font-semibold ${m.active ? 'text-emerald-700' : 'text-slate-500'}`}>
                          {m.active ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
                <h2 className="font-display text-base font-semibold text-slate-900">Prescriptions</h2>
                {!medData || medData.prescriptions.length === 0 ? (
                  <p className="text-sm text-slate-500">No prescriptions recorded.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {medData.prescriptions.map((rx) => (
                      <div key={rx.prescriptionId} className="py-3 space-y-1">
                        <p className="text-sm font-semibold text-slate-900">
                          {rx.medicationName} {rx.strength}
                        </p>
                        <p className="text-xs text-slate-600 tabular-nums">
                          {rx.dosageAmount} {rx.dosageUnit} · {formatFrequency(rx.frequency)} · {formatDateShort(rx.startDate)} – {formatDateShort(rx.endDate)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'history' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="font-display text-base font-semibold text-slate-900">Dose Intake History</h2>
              {!schedData || schedData.doses.length === 0 ? (
                <p className="text-sm text-slate-500">No dose logs recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {schedData.doses.map((d) => (
                    <div key={d.doseId} className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-slate-900">
                          {d.medicationName} {d.strength}
                        </p>
                        <p className="font-mono text-xs tabular-nums text-slate-500">
                          {formatDateTimeInZone(d.scheduledTimestamp, d.timezone)}
                        </p>
                      </div>
                      <DoseStatusIndicator status={d.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'analytics' && adherence && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Today</p>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                    {adherence.today.adherencePercentage !== null ? `${adherence.today.adherencePercentage}%` : '—'}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {adherence.today.takenDoses}/{adherence.today.eligibleDoses} eligible
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Last 7 Days</p>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-blue-700">
                    {adherence.weekly.adherencePercentage !== null ? `${adherence.weekly.adherencePercentage}%` : '—'}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {adherence.weekly.takenDoses}/{adherence.weekly.eligibleDoses} eligible ({adherence.weekly.missedDoses} missed)
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Last 30 Days</p>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-teal-700">
                    {adherence.monthly.adherencePercentage !== null ? `${adherence.monthly.adherencePercentage}%` : '—'}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {adherence.monthly.takenDoses}/{adherence.monthly.eligibleDoses} eligible ({adherence.monthly.lateDoses} late)
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
                  <h3 className="font-display text-base font-semibold text-slate-900">7-Day Adherence Trend (%)</h3>
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={weeklyChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#475569' }} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} width={32} />
                        <Tooltip />
                        <Line type="monotone" dataKey="adherence" stroke="#1d4ed8" strokeWidth={2} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
                  <h3 className="font-display text-base font-semibold text-slate-900">7-Day Taken vs Missed</h3>
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={weeklyChartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#475569' }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} width={28} />
                        <Tooltip />
                        <Bar dataKey="taken" fill="#0d9488" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="missed" fill="#e11d48" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'risk' && riskData && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex items-start gap-2.5 text-xs text-slate-700">
                <Info className="h-4 w-4 text-blue-700 shrink-0 mt-0.5" />
                <span>
                  Explainable adherence indicator only. Never recommends changing prescribed dosages or stopping medication.
                </span>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-slate-500">Current Risk Classification</p>
                    <h3 className="font-display text-xl font-bold text-slate-900">{riskData.current.riskLevel}</h3>
                  </div>
                  <p className="font-mono text-2xl font-bold tabular-nums text-slate-900">
                    {riskData.current.score !== null ? `${riskData.current.score} / 100` : 'Insufficient data'}
                  </p>
                </div>
                <ul className="list-disc pl-5 text-sm text-slate-700 space-y-1">
                  {riskData.current.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
              {riskData.recommendations.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
                  <h3 className="font-display text-base font-semibold text-slate-900">Active Routine Recommendations</h3>
                  <div className="divide-y divide-slate-100">
                    {riskData.recommendations.map((rec) => (
                      <div key={rec.id} className="py-3 space-y-1">
                        <p className="text-sm font-semibold text-slate-900">{rec.title}</p>
                        <p className="text-xs text-slate-600">{rec.reason}</p>
                        <p className="text-xs font-medium text-teal-800">{rec.suggestedAction}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'alerts' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="font-display text-base font-semibold text-slate-900">Patient Adherence Alerts</h2>
              {alerts.length === 0 ? (
                <p className="text-sm text-slate-500">No adherence alerts recorded for this patient.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {alerts.map((a) => (
                    <div key={a.id} className="py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="space-y-1">
                        <div className="flex items-center gap-3 text-xs font-semibold">
                          <span className={a.severity === 'HIGH' ? 'text-rose-700' : a.severity === 'MEDIUM' ? 'text-amber-700' : 'text-blue-700'}>
                            {a.severity}
                          </span>
                          <span className="text-slate-600">{a.status}</span>
                        </div>
                        <p className="text-sm text-slate-800">{a.message}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {a.status === 'OPEN' && (
                          <button
                            type="button"
                            onClick={() => void handleAcknowledge(a.id)}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            Acknowledge
                          </button>
                        )}
                        {a.status !== 'RESOLVED' && (
                          <button
                            type="button"
                            onClick={() => void handleResolve(a.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Resolve</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'inventory' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="font-display text-base font-semibold text-slate-900">Medication Stock &amp; Refill Estimates (Read-Only)</h2>
              {inventory.length === 0 ? (
                <p className="text-sm text-slate-500">Patient has not configured inventory tracking yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {inventory.map((inv) => (
                    <div key={inv.id} className="py-3 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {inv.medicationName} {inv.strength}
                        </p>
                        <p className="text-xs text-slate-500 font-mono tabular-nums">
                          {inv.quantityRemaining} {inv.unit} remaining · Daily consumption: {inv.dailyConsumption}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        {inv.lowStock && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            <span>Refill Needed</span>
                          </span>
                        )}
                        <span className="font-mono text-sm font-semibold tabular-nums text-slate-800">
                          {inv.estimatedDaysRemaining !== null ? `${inv.estimatedDaysRemaining} days` : '—'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'reports' && report && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  {(['daily', 'weekly', 'monthly'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setReportPeriod(p)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                        reportPeriod === p ? 'bg-blue-700 text-white' : 'border border-slate-300 text-slate-700'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleExportCsv()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    <span>Export CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => exportReportPdf(report, `smartmed-patient-${pid}-${reportPeriod}.pdf`)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export PDF</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 border-t border-slate-100 pt-4">
                <div>
                  <p className="text-xs text-slate-500">Adherence</p>
                  <p className="font-mono text-xl font-bold tabular-nums text-blue-700">
                    {report.adherence.adherencePercentage !== null ? `${report.adherence.adherencePercentage}%` : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Taken / Eligible</p>
                  <p className="font-mono text-xl font-bold tabular-nums text-emerald-700">
                    {report.adherence.takenDoses} / {report.adherence.eligibleDoses}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Missed</p>
                  <p className="font-mono text-xl font-bold tabular-nums text-rose-700">
                    {report.adherence.missedDoses}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Risk Indicator</p>
                  <p className="font-mono text-lg font-bold text-slate-900">
                    {report.riskAssessment.riskLevel}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </AppShellLayout>
  );
}
