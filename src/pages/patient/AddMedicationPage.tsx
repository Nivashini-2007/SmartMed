import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { medicationService } from '../../services/medicationService';
import { extractApiError } from '../../utils/formatters';

const medSchema = z.object({
  medicationName: z.string().trim().min(2, 'Medication name is required'),
  genericName: z.string().trim().optional(),
  strength: z.string().trim().min(1, 'Strength is required (e.g. 500mg)'),
  dosageForm: z.string().trim().min(1, 'Dosage form is required'),
  instructions: z.string().trim().optional(),
});

type MedFormValues = z.infer<typeof medSchema>;

export function AddMedicationPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<MedFormValues>({
    resolver: zodResolver(medSchema),
    defaultValues: {
      dosageForm: 'Tablet',
    },
  });

  async function onSubmit(values: MedFormValues) {
    setError(null);
    try {
      await medicationService.create({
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
    <AppShellLayout title="Add Medication" breadcrumb="Patient / Medications / Add">
      <div className="max-w-xl rounded-xl border border-slate-200 bg-white p-6 md:p-8 space-y-5">
        {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="med-name" className="block text-sm font-medium text-slate-800">
              Medication name
            </label>
            <input
              id="med-name"
              type="text"
              placeholder="e.g. Metformin"
              {...register('medicationName')}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
            />
            {errors.medicationName && <p className="text-xs text-rose-600">{errors.medicationName.message}</p>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="med-generic" className="block text-sm font-medium text-slate-800">
              Generic name (optional)
            </label>
            <input
              id="med-generic"
              type="text"
              placeholder="e.g. Metformin hydrochloride"
              {...register('genericName')}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="med-strength" className="block text-sm font-medium text-slate-800">
                Strength
              </label>
              <input
                id="med-strength"
                type="text"
                placeholder="e.g. 500mg"
                {...register('strength')}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
              />
              {errors.strength && <p className="text-xs text-rose-600">{errors.strength.message}</p>}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="med-form" className="block text-sm font-medium text-slate-800">
                Dosage form
              </label>
              <select
                id="med-form"
                {...register('dosageForm')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
              >
                <option value="Tablet">Tablet</option>
                <option value="Capsule">Capsule</option>
                <option value="Liquid">Liquid</option>
                <option value="Injection">Injection</option>
                <option value="Inhaler">Inhaler</option>
                <option value="Drops">Drops</option>
                <option value="Patch">Patch</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="med-instructions" className="block text-sm font-medium text-slate-800">
              Instructions from prescriber (optional)
            </label>
            <textarea
              id="med-instructions"
              rows={3}
              placeholder="e.g. Take with meals"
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
              {isSubmitting ? 'Saving...' : 'Save Medication'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/patient/medications')}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </AppShellLayout>
  );
}
