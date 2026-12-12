import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarClock, CheckCircle2, ShieldCheck, Users } from 'lucide-react';
import { PublicLayout } from '../layouts/PublicLayout';

export function LandingPage() {
  return (
    <PublicLayout>
      {/* Hero Split */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-stretch gap-10 px-6 py-14 lg:grid-cols-12 lg:py-20">
          <div className="flex flex-col justify-center space-y-6 lg:col-span-6">
            <p className="text-sm font-semibold text-teal-700">
              Medication Adherence &amp; Caregiver Coordination
            </p>
            <h1 className="font-display text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl text-balance leading-[1.12]">
              Stay on schedule with every prescribed dose, together.
            </h1>
            <p className="text-base leading-relaxed text-slate-600 max-w-xl">
              SmartMed organizes active prescriptions into timezone-accurate daily schedules, records every taken, snoozed, or skipped dose, and keeps authorized family caregivers informed in real time.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
              >
                <span>Create Patient or Caregiver Account</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </Link>
              <Link
                to="/features"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                <span>Explore Capabilities</span>
              </Link>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-2 text-xs text-slate-500">
              <span>Role-based access control</span>
              <span aria-hidden="true">·</span>
              <span>Timezone-aware scheduling</span>
              <span aria-hidden="true">·</span>
              <span>Consent-driven caregiver linking</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
              <img
                src="/src/assets/images/hero_smartmed_care_1797055978605.jpg"
                alt="Weekly medication organizer, glass of water, and tablet displaying a daily checklist on a sunlit kitchen counter"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover min-h-[280px] lg:min-h-[400px]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Core Workflow Strip */}
      <section className="mx-auto max-w-7xl px-6 py-16 space-y-10">
        <div className="max-w-2xl space-y-2">
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            From prescription entry to verified dose history
          </h2>
          <p className="text-sm text-slate-600">
            Every step connects your healthcare professional&apos;s instructions directly to daily dose tracking without manual spreadsheets.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <CalendarClock className="h-5 w-5" />
            </div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              01. Structured Prescriptions
            </h3>
            <p className="text-sm leading-relaxed text-slate-600">
              Enter medications, dosage amounts, start and end dates, and daily frequencies exactly as prescribed.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              02. Automatic Schedules
            </h3>
            <p className="text-sm leading-relaxed text-slate-600">
              Generate upcoming dose windows automatically across weekdays and custom timings in your local timezone.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              03. Accurate Dose Logging
            </h3>
            <p className="text-sm leading-relaxed text-slate-600">
              Confirm taken doses, snooze reminders without losing original timestamps, and track late or missed doses.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
              <Users className="h-5 w-5" />
            </div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              04. Authorized Caregivers
            </h3>
            <p className="text-sm leading-relaxed text-slate-600">
              Invite trusted caregivers to view adherence status remotely, with instant revocation control at any time.
            </p>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
