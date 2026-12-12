import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Info, Lightbulb, X } from 'lucide-react';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { riskService } from '../../services/part2Service';
import type { RecommendationItem, RiskAssessment, RiskLevel } from '../../types';
import { extractApiError } from '../../utils/formatters';

function RiskLevelText({ level }: { level: RiskLevel }) {
  switch (level) {
    case 'LOW':
      return <span className="font-semibold text-emerald-700">LOW RISK</span>;
    case 'MEDIUM':
      return <span className="font-semibold text-amber-700">MEDIUM RISK</span>;
    case 'HIGH':
      return <span className="font-semibold text-rose-700">HIGH RISK</span>;
    default:
      return <span className="font-semibold text-slate-600">INSUFFICIENT DATA</span>;
  }
}

export function RiskAndRecommendationsPage() {
  const [current, setCurrent] = useState<RiskAssessment | null>(null);
  const [history, setHistory] = useState<RiskAssessment[]>([]);
  const [recommendations, setRecommendations] = useState<RecommendationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [curr, hist, recs] = await Promise.all([
        riskService.current(),
        riskService.history(),
        riskService.recommendations(),
      ]);
      setCurrent(curr);
      setHistory(hist);
      setRecommendations(recs);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load risk assessment'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleDismiss(id: number) {
    setError(null);
    try {
      await riskService.dismissRecommendation(id);
      setRecommendations((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  return (
    <AppShellLayout title="Adherence Risk & Reminder Insights" breadcrumb="Patient / Risk & Insights">
      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex items-start gap-2.5 text-xs text-slate-700">
        <Info className="h-4 w-4 text-blue-700 shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          Software-defined adherence indicator only. SmartMed analyzes your logged dose timing to suggest reminder routine adjustments and never issues medical diagnoses or dosage changes.
        </span>
      </div>

      {loading ? (
        <div className="h-64 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : (
        <div className="space-y-6">
          {/* Current Risk Card */}
          {current && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Activity className="h-4 w-4 text-blue-700" />
                    <span>14-Day Explainable Adherence Risk Assessment</span>
                  </div>
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    <RiskLevelText level={current.riskLevel} />
                  </h2>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-xs text-slate-500">Risk Score (0–100)</p>
                  <p className="font-mono text-3xl font-bold tabular-nums text-slate-900">
                    {current.score !== null ? `${current.score} / 100` : 'Insufficient data'}
                  </p>
                </div>
              </div>

              {current.breakdown && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 border-t border-slate-100 pt-4">
                  <div>
                    <p className="text-xs text-slate-500">Adherence Deficit</p>
                    <p className="font-mono text-base font-semibold tabular-nums text-slate-900">
                      {current.breakdown.adherenceDeficitPoints} / 40 pts
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Missed Volume</p>
                    <p className="font-mono text-base font-semibold tabular-nums text-slate-900">
                      {current.breakdown.missedCountPoints} / 20 pts
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Consecutive Misses</p>
                    <p className="font-mono text-base font-semibold tabular-nums text-slate-900">
                      {current.breakdown.consecutiveMissedPoints} / 20 pts
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Late &amp; Skipped</p>
                    <p className="font-mono text-base font-semibold tabular-nums text-slate-900">
                      {current.breakdown.lateAndSkippedPoints} / 10 pts
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Regimen Complexity</p>
                    <p className="font-mono text-base font-semibold tabular-nums text-slate-900">
                      {current.breakdown.regimenComplexityPoints} / 10 pts
                    </p>
                  </div>
                </div>
              )}

              <div className="border-t border-slate-100 pt-4 space-y-2">
                <p className="text-xs font-semibold text-slate-700">Contributing Factors</p>
                <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700">
                  {current.reasons.map((r, idx) => (
                    <li key={idx}>{r}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Personalized Reminder Recommendations */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Lightbulb className="h-4 w-4 text-teal-700" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                Personalized Reminder &amp; Routine Suggestions
              </h2>
            </div>

            {recommendations.length === 0 ? (
              <p className="text-sm text-slate-500">
                No active routine adjustments suggested right now. Keep following your scheduled reminder plan.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {recommendations.map((rec) => (
                  <div key={rec.id} className="py-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <h3 className="text-sm font-semibold text-slate-900">{rec.title}</h3>
                      <p className="text-sm text-slate-700">{rec.reason}</p>
                      <p className="text-xs font-medium text-teal-800">{rec.suggestedAction}</p>
                      {rec.supportingMetric && (
                        <p className="font-mono text-xs text-slate-500">{rec.supportingMetric}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDismiss(rec.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Dismiss</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Risk History */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900">Recent Risk Assessment History</h2>
            {history.length === 0 ? (
              <p className="text-sm text-slate-500">No historical risk snapshots recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead>
                    <tr className="text-left text-xs font-semibold text-slate-500">
                      <th className="py-2 pr-4">Calculated</th>
                      <th className="py-2 px-4">Classification</th>
                      <th className="py-2 px-4">Score</th>
                      <th className="py-2 pl-4">Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {history.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2.5 pr-4 font-mono text-xs tabular-nums text-slate-600">
                          {new Date(item.calculatedTimestamp).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-xs">
                          <RiskLevelText level={item.riskLevel} />
                        </td>
                        <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-slate-900">
                          {item.score !== null ? `${item.score}/100` : '—'}
                        </td>
                        <td className="py-2.5 pl-4 text-xs text-slate-600">{item.explanation}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </AppShellLayout>
  );
}
