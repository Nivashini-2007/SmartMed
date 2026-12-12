import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { caregiverService } from '../../services/caregiverService';
import type { Medication, Prescription } from '../../types';
import { extractApiError, formatDateShort, formatFrequency } from '../../utils/formatters';

export function PatientMedicationsPage() {
  const { patientId } = useParams<{ patientId: string }>();
  const [medications, setMedications] = useState<Medication[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!patientId) return;
    caregiverService
      .getPatientMedications(Number(patientId))
      .then((res) => {
        setMedications(res.medications);
        setPrescriptions(res.prescriptions);
      })
      .catch((err) => setError(extractApiError(err)))
      .finally(() => setLoading(false));
  }, [patientId]);

  return (
    <AppShellLayout
      title="Patient Medications"
      breadcrumb="Caregiver / Patient Medications"
      action={
        patientId ? (
          <Link
            to={`/caregiver/patients/${patientId}`}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Back to Overview
          </Link>
        ) : undefined
      }
    >
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}

      {loading ? (
        <div className="h-44 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900">Medications</h2>
            {medications.length === 0 ? (
              <p className="text-sm text-slate-500">No medications listed for this patient.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {medications.map((m) => (
                  <div key={m.medicationId} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {m.medicationName} {m.strength}
                      </p>
                      <p className="text-xs text-slate-500">
                        {m.dosageForm}
                        {m.instructions ? ` · ${m.instructions}` : ''}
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

          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900">Prescriptions</h2>
            {prescriptions.length === 0 ? (
              <p className="text-sm text-slate-500">No prescriptions recorded for this patient.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {prescriptions.map((rx) => (
                  <div key={rx.prescriptionId} className="py-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-slate-900">
                        {rx.medicationName} {rx.strength}
                      </p>
                      <span className={`text-xs font-semibold ${rx.active ? 'text-emerald-700' : 'text-slate-500'}`}>
                        {rx.active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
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
    </AppShellLayout>
  );
}
