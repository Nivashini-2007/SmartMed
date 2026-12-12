import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { caregiverService } from '../../services/caregiverService';
import type { LinkedPatientSummary } from '../../types';
import { extractApiError } from '../../utils/formatters';

export function LinkedPatientsPage() {
  const [patients, setPatients] = useState<LinkedPatientSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    caregiverService
      .listLinkedPatients()
      .then((res) => setPatients(res))
      .catch((err) => setError(extractApiError(err)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShellLayout title="Linked Patients" breadcrumb="Caregiver / Patients">
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}

      {loading ? (
        <div className="h-44 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : patients.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          No active linked patients found.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {patients.map((p) => (
            <div key={p.patientId} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="space-y-1">
                <h2 className="font-display text-lg font-semibold text-slate-900">{p.fullName}</h2>
                <p className="text-xs text-slate-500">
                  {p.email} · {p.phoneNumber} · {p.timezone}
                </p>
                {p.emergencyContactName && (
                  <p className="text-xs text-slate-600 pt-1">
                    Emergency contact: {p.emergencyContactName} ({p.emergencyContactPhone || 'N/A'})
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                <Link
                  to={`/caregiver/patients/${p.patientId}`}
                  className="rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Overview
                </Link>
                <Link
                  to={`/caregiver/patients/${p.patientId}/medications`}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Medications
                </Link>
                <Link
                  to={`/caregiver/patients/${p.patientId}/schedule`}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Schedule
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShellLayout>
  );
}
