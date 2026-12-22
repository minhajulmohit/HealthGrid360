"use client";

import { ShieldCheck } from "lucide-react";

export default function PrivacyPage() {
  return (
    <main className="mx-auto min-h-[70vh] max-w-4xl px-4 py-16 sm:px-6">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-10">
        <ShieldCheck className="size-10 text-teal-600 dark:text-teal-300" aria-hidden="true" />
        <h1 className="mt-5 text-3xl font-bold text-slate-950 dark:text-white">Privacy Policy</h1>
        <p className="mt-4 text-sm leading-7 text-slate-600 dark:text-slate-300">
          HealthGrid 360 protects account information, appointment records, and payment
          references. We use this information only to operate bookings, telehealth
          consultations, support, and required platform security functions.
        </p>
        <p className="mt-4 text-sm leading-7 text-slate-600 dark:text-slate-300">
          Please do not submit sensitive medical details through public search or
          support forms. For privacy questions, contact{" "}
          <a className="font-semibold text-teal-700 dark:text-teal-300" href="mailto:support@healthgrid360.com">
            support@healthgrid360.com
          </a>
          .
        </p>
      </div>
    </main>
  );
}
