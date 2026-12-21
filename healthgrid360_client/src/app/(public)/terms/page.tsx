"use client";

import { Scale } from "lucide-react";

export default function TermsPage() {
  return (
    <main className="mx-auto min-h-[70vh] max-w-4xl px-4 py-16 sm:px-6">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-10">
        <Scale className="size-10 text-teal-600 dark:text-teal-300" aria-hidden="true" />
        <h1 className="mt-5 text-3xl font-bold text-slate-950 dark:text-white">Terms of Service</h1>
        <p className="mt-4 text-sm leading-7 text-slate-600 dark:text-slate-300">
          HealthGrid 360 is a demonstration healthcare coordination platform. Users must
          provide accurate information, follow specialist instructions, and use the
          service only for lawful healthcare appointment purposes.
        </p>
        <p className="mt-4 text-sm leading-7 text-slate-600 dark:text-slate-300">
          AI assistance and demo medical content do not replace diagnosis or emergency
          care. For urgent danger, call the applicable local emergency service.
        </p>
      </div>
    </main>
  );
}
