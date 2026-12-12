import React from 'react';
import { Link } from 'react-router-dom';
import { PublicLayout } from '../layouts/PublicLayout';

export function AboutPage() {
  return (
    <PublicLayout>
      <section className="mx-auto max-w-7xl px-6 py-16 space-y-12">
        <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
          <div className="flex flex-col justify-center space-y-5 lg:col-span-6">
            <p className="text-sm font-semibold text-teal-700">About SmartMed</p>
            <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl text-balance">
              Built to remove daily guesswork from complex medication routines.
            </h1>
            <p className="text-base leading-relaxed text-slate-600">
              Patients managing multiple prescriptions often face overlapping timings, unclear intake history, and anxiety over whether a dose was already taken. Families and caregivers frequently lack visibility until a dose is missed.
            </p>
            <p className="text-base leading-relaxed text-slate-600">
              SmartMed centralizes prescriptions, daily schedules, and caregiver coordination into a single, structured record while keeping patients firmly in control of who can view their information.
            </p>
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-1.5">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Clinical Responsibility Notice
              </h2>
              <p className="text-sm text-slate-600">
                SmartMed is a medication adherence management platform, not a medical diagnosis or treatment application. The platform never recommends changing prescribed dosages or stopping medication.
              </p>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
              <img
                src="/src/assets/images/about_caregiver_support_1797055978684.jpg"
                alt="Caregiver and older family member reviewing daily medication schedule together at a dining table"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover min-h-[280px]"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-6">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">Ready to organize your daily schedule?</h2>
            <p className="text-sm text-slate-600">Register as a patient or caregiver in under a minute.</p>
          </div>
          <Link
            to="/register"
            className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            Create Account
          </Link>
        </div>
      </section>
    </PublicLayout>
  );
}
