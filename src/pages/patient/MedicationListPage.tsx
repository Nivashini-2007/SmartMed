import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Edit2, Plus, PowerOff, Search } from 'lucide-react';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { medicationService } from '../../services/medicationService';
import type { Medication } from '../../types';
import { extractApiError } from '../../utils/formatters';

export function MedicationListPage() {
  const [meds, setMeds] = useState<Medication[]>([]);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadMeds = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const list = await medicationService.list(includeInactive);
      setMeds(list);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [includeInactive]);

  useEffect(() => {
    void loadMeds();
  }, [loadMeds]);

  async function handleDeactivate(id: number) {
    setError(null);
    try {
      await medicationService.deactivate(id);
      await loadMeds();
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  const filtered = meds.filter((m) =>
    `${m.medicationName} ${m.genericName || ''} ${m.strength}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <AppShellLayout
      title="Medications"
      breadcrumb="Patient / Medications"
      action={
        <Link
          to="/patient/medications/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Medication</span>
        </Link>
      }
    >
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm w-full">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by medication or generic name..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setIncludeInactive(false)}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${!includeInactive ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
          >
            Active only
          </button>
          <button
            type="button"
            onClick={() => setIncludeInactive(true)}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${includeInactive ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
          >
            Include inactive
          </button>
        </div>
      </div>

      {loading ? (
        <div className="h-40 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-3">
          <p className="text-sm text-slate-600">No medications found matching your filter.</p>
          <Link
            to="/patient/medications/new"
            className="inline-block rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
          >
            Add Medication
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((m) => (
            <div key={m.medicationId} className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    {m.medicationName} <span className="font-normal text-slate-600">{m.strength}</span>
                  </h2>
                  <span className={`text-xs font-semibold ${m.active ? 'text-emerald-700' : 'text-slate-500'}`}>
                    {m.active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {m.dosageForm}
                  {m.genericName ? ` · Generic: ${m.genericName}` : ''}
                </p>
                {m.instructions && <p className="text-sm text-slate-600 pt-1">{m.instructions}</p>}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                <Link
                  to={`/patient/medications/${m.medicationId}/edit`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                  <span>Details &amp; Edit</span>
                </Link>
                {m.active && (
                  <>
                    <Link
                      to={`/patient/prescriptions/new?medicationId=${m.medicationId}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                    >
                      <span>Create Prescription</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleDeactivate(m.medicationId)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer ml-auto"
                    >
                      <PowerOff className="h-3.5 w-3.5" />
                      <span>Deactivate</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShellLayout>
  );
}
