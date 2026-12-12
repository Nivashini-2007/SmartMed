import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { medicationService } from '../../services/medicationService';
import { prescriptionService } from '../../services/prescriptionService';
import type { FrequencyType, Medication } from '../../types';
import { extractApiError } from '../../utils/formatters';

const rxSchema = z
  .object({
    medicationId: z.coerce.number().int().positive('Please select a medication'),
    dosageAmount: z.coerce.number().positive('Dosage amount must be positive'),
    dosageUnit: z.string().trim().min(1, 'Dosage unit is required'),
    frequency: z.enum(['ONCE_DAILY', 'TWICE_DAILY', 'THREE_TIMES_DAILY', 'CUSTOM']),
    startDate: z.string().min(10, 'Start date is required'),
    endDate: z.string().optional(),
    instructions: z.string().trim().optional(),
  })
  .refine((d) => !d.endDate || d.endDate >= d.startDate, {
    message: 'End date must be on or after start date',
    path: ['endDate'],
  });

type RxFormValues = z.infer<typeof rxSchema>;
const ALL_DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;

export function AddPrescriptionPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialMedId = searchParams.get('medicationId') || '';

  const [medications, setMedications] = useState<Medication[]>([]);
  const [loadingMeds, setLoadingMeds] = useState(true);
  const [customTimes, setCustomTimes] = useState<string[]>(['08:00', '20:00']);
  const [selectedDays, setSelectedDays] = useState<Array<(typeof ALL_DAYS)[number]>>([...ALL_DAYS]);
  const [error, setError] = useState<string | null>(null);

  const todayStr = new Date().toISOString().slice(0, 10);

  const {
    register,
    watch,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RxFormValues>({
    resolver: zodResolver(rxSchema) as never,
    defaultValues: {
      medicationId: initialMedId ? Number(initialMedId) : 0,
      dosageAmount: 1,
      dosageUnit: 'tablet',
      frequency: 'TWICE_DAILY',
      startDate: todayStr,
    },
  });

  const freq = watch('frequency') as FrequencyType;

  useEffect(() => {
    medicationService
      .list(false)
      .then((list) => setMedications(list))
      .catch((err) => setError(extractApiError(err)))
      .finally(() => setLoadingMeds(false));
  }, []);

  useEffect(() => {
    if (freq === 'ONCE_DAILY') setCustomTimes(['08:00']);
    else if (freq === 'TWICE_DAILY') setCustomTimes(['08:00', '20:00']);
    else if (freq === 'THREE_TIMES_DAILY') setCustomTimes(['08:00', '14:00', '20:00']);
  }, [freq]);

  function toggleDay(day: (typeof ALL_DAYS)[number]) {
    setSelectedDays((prev) =>
      prev.includes(day) ? (prev.length > 1 ? prev.filter((d) => d !== day) : prev) : [...prev, day]
    );
  }

  async function onSubmit(values: RxFormValues) {
    setError(null);
    try {
      await prescriptionService.create({
        medicationId: values.medicationId,
        dosageAmount: values.dosageAmount,
        dosageUnit: values.dosageUnit,
        frequency: values.frequency,
        startDate: values.startDate,
        endDate: values.endDate || null,
        instructions: values.instructions || null,
        customTimes: customTimes.filter(Boolean),
        daysOfWeek: selectedDays,
      });
      navigate('/patient/prescriptions');
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  return (
    <AppShellLayout title="Add Prescription" breadcrumb="Patient / Prescriptions / Add">
      <div className="max-w-2xl rounded-xl border border-slate-200 bg-white p-6 md:p-8 space-y-5">
        {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}

        {loadingMeds ? (
          <p className="text-sm text-slate-500">Loading your medications...</p>
        ) : medications.length === 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              You need at least one active medication before creating a prescription.
            </p>
            <Link
              to="/patient/medications/new"
              className="inline-block rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              Add Medication First
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <div className="space-y-1.5">
              <label htmlFor="rx-medication" className="block text-sm font-medium text-slate-800">
                Medication
              </label>
              <select
                id="rx-medication"
                {...register('medicationId')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
              >
                <option value={0}>Select a medication...</option>
                {medications.map((m) => (
                  <option key={m.medicationId} value={m.medicationId}>
                    {m.medicationName} ({m.strength} {m.dosageForm})
                  </option>
                ))}
              </select>
              {errors.medicationId && <p className="text-xs text-rose-600">{errors.medicationId.message}</p>}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="rx-amount" className="block text-sm font-medium text-slate-800">
                  Dosage amount
                </label>
                <input
                  id="rx-amount"
                  type="number"
                  step="0.25"
                  {...register('dosageAmount')}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                />
                {errors.dosageAmount && <p className="text-xs text-rose-600">{errors.dosageAmount.message}</p>}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="rx-unit" className="block text-sm font-medium text-slate-800">
                  Dosage unit
                </label>
                <input
                  id="rx-unit"
                  type="text"
                  placeholder="tablet, capsule, mL..."
                  {...register('dosageUnit')}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                />
                {errors.dosageUnit && <p className="text-xs text-rose-600">{errors.dosageUnit.message}</p>}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label htmlFor="rx-frequency" className="block text-sm font-medium text-slate-800">
                  Frequency
                </label>
                <select
                  id="rx-frequency"
                  {...register('frequency')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                >
                  <option value="ONCE_DAILY">Once daily</option>
                  <option value="TWICE_DAILY">Twice daily</option>
                  <option value="THREE_TIMES_DAILY">Three times daily</option>
                  <option value="CUSTOM">Custom timings</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="rx-start" className="block text-sm font-medium text-slate-800">
                  Start date
                </label>
                <input
                  id="rx-start"
                  type="date"
                  {...register('startDate')}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                />
                {errors.startDate && <p className="text-xs text-rose-600">{errors.startDate.message}</p>}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="rx-end" className="block text-sm font-medium text-slate-800">
                  End date (optional)
                </label>
                <input
                  id="rx-end"
                  type="date"
                  {...register('endDate')}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                />
                {errors.endDate && <p className="text-xs text-rose-600">{errors.endDate.message}</p>}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-sm font-medium text-slate-800">Scheduled times</label>
                {freq === 'CUSTOM' && (
                  <button
                    type="button"
                    onClick={() => setCustomTimes((prev) => [...prev, '12:00'])}
                    className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    + Add time slot
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-3">
                {customTimes.map((t, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <input
                      type="time"
                      value={t}
                      onChange={(e) => {
                        const next = [...customTimes];
                        next[idx] = e.target.value;
                        setCustomTimes(next);
                      }}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
                    />
                    {freq === 'CUSTOM' && customTimes.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setCustomTimes((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-xs text-rose-600 hover:underline px-1 cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-800">Weekdays</label>
              <div className="flex flex-wrap gap-2">
                {ALL_DAYS.map((day) => {
                  const active = selectedDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(day)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                        active
                          ? 'border-blue-700 bg-blue-50 text-blue-800'
                          : 'border-slate-200 bg-white text-slate-500'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="rx-instructions" className="block text-sm font-medium text-slate-800">
                Prescription instructions (optional)
              </label>
              <textarea
                id="rx-instructions"
                rows={3}
                placeholder="Enter exact instructions provided by your healthcare professional"
                {...register('instructions')}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
              >
                {isSubmitting ? 'Creating & Generating Schedule...' : 'Save Prescription'}
              </button>
              <button
                type="button"
                onClick={() => navigate('/patient/prescriptions')}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </AppShellLayout>
  );
}
