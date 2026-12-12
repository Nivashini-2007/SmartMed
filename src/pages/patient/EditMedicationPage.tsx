import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { DoseStatusIndicator } from '../../components/StatusIndicator';
import { medicationService } from '../../services/medicationService';
import type { MedicationDetail } from '../../types';
import { extractApiError, formatDateTimeInZone } from '../../utils/formatters';

const medSchema = z.object({
  medicationName: z.string().trim().min(2, 'Medication name is required'),
  genericName: z.string().trim().optional(),
  strength: z.string().trim().min(1, 'Strength is required'),
  dosageForm: z.string().trim().min(1, 'Dosage form is required'),
  instructions: z.string().trim().optional(),
});

type MedFormValues = z.infer<typeof medSchema>;

export function EditMedicationPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<MedicationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<MedFormValues>({
    resolver: zodResolver(medSchema),
  });

  useEffect(() => {
    if (!id) return;
    medicationService
      .getById(Number(id))
      .then((d) => {
        setDetail(d);
        reset({
          medicationName: d.medicationName,
          genericName: d.genericName || '',
          strength: d.strength,
          dosageForm: d.dosageForm,
          instructions: d.instructions || '',
        });
      })
      .catch((err) => setError(extractApiError(err)))
      .finally(() => setLoading(false));
  }, [id, reset]);

  async function onSubmit(values: MedFormValues) {
    if (!id) return;
    setError(null);
    try {
      await medicationService.update(Number(id), {
        medicationName: values.medicationName,
        genericName: values.genericName || null,
        strength: values.strength,
        dosageForm: values.dosageForm,
        instructions: values.instructions || null,
      });
      navigate('/patient/medications');
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  return (
    <AppShellLayout title="Medication Details & Edit" breadcrumb="Patient / Medications / Edit">
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}

      {loading ? (
        <div className="h-48 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900">Edit Medication</h2>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-800">Medication name</label>
                <input
                  type="text"
                  {...register('medicationName')}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                />
                {errors.medicationName && <p className="text-xs text-rose-600">{errors.medicationName.message}</p>}
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-800">Generic name</label>
                <input
                  type="text"
                  {...register('genericName')}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-800">Strength</label>
                  <input
                    type="text"
                    {...register('strength')}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-800">Dosage form</label>
                  <input
                    type="text"
                    {...register('dosageForm')}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-800">Instructions</label>
                <textarea
                  rows={3}
                  {...register('instructions')}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  {isSubmitting ? 'Saving...' : 'Update Medication'}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/patient/medications')}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Back
                </button>
              </div>
            </form>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900">Medication Dose History</h2>
            {!detail?.doseHistory || detail.doseHistory.length === 0 ? (
              <p className="text-sm text-slate-500">No dose records recorded for this medication yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {detail.doseHistory.map((d) => (
                  <div key={d.doseId} className="flex items-center justify-between py-3 gap-4">
                    <span className="font-mono text-xs tabular-nums text-slate-700">
                      {formatDateTimeInZone(d.scheduledTimestamp, d.timezone)}
                    </span>
                    <DoseStatusIndicator status={d.status} />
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
