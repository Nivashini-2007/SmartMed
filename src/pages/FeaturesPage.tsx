import React from 'react';
import { Link } from 'react-router-dom';
import { PublicLayout } from '../layouts/PublicLayout';

const CORE_FEATURES = [
  {
    num: '01',
    title: 'Patient & Caregiver Accounts',
    detail: 'BCrypt-secured registration, JWT authentication, and strict role-based isolation between patient, caregiver, and admin routes.',
  },
  {
    num: '02',
    title: 'Medication & Prescription Catalog',
    detail: 'Maintain active medications with strength and dosage form alongside validated prescriptions, start/end dates, and clinician instructions.',
  },
  {
    num: '03',
    title: 'Timezone-Aware Schedule Engine',
    detail: 'Supports once-daily, twice-daily, three-times-daily, weekday-specific, and custom timings with duplicate-safe upcoming dose generation.',
  },
  {
    num: '04',
    title: 'Dose Tracking & Grace Rules',
    detail: 'Record TAKEN, LATE, SKIPPED, SNOOZED, and MISSED statuses with duplicate confirmation protection and original timestamp preservation.',
  },
  {
    num: '05',
    title: 'Consent-Driven Caregiver Linking',
    detail: 'Patients invite caregivers by email; caregivers accept or decline. Patients can revoke access at any time with immediate enforcement.',
  },
  {
    num: '06',
    title: 'Interactive Calendar & History',
    detail: 'Inspect upcoming doses by day, filter historical intake records by medication or status, and review daily adherence counts.',
  },
];

export function FeaturesPage() {
  return (
    <PublicLayout>
      <section className="mx-auto max-w-7xl px-6 py-16 space-y-12">
        <div className="max-w-2xl space-y-3">
          <p className="text-sm font-semibold text-teal-700">Platform Capabilities</p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Core adherence management built for patients and caregivers
          </h1>
          <p className="text-base text-slate-600">
            Part 1 delivers the complete end-to-end medication, prescription, scheduling, dose tracking, and caregiver authorization foundation.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {CORE_FEATURES.map((f) => (
            <div key={f.num} className="rounded-xl border border-slate-200 bg-white p-6 space-y-2.5">
              <p className="font-mono text-xs font-semibold text-blue-700">{f.num}</p>
              <h2 className="font-display text-lg font-semibold text-slate-900">{f.title}</h2>
              <p className="text-sm leading-relaxed text-slate-600">{f.detail}</p>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Scheduled for Part 2
            </h3>
            <p className="text-sm text-slate-600">
              Adherence risk prediction scoring, reminder delivery channels, refill inventory tracking, and administrative reporting will be added in Part 2.
            </p>
          </div>
          <Link
            to="/register"
            className="rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 whitespace-nowrap shrink-0"
          >
            Start Using SmartMed
          </Link>
        </div>
      </section>
    </PublicLayout>
  );
}
