"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  CalendarDays,
  CreditCard,
  Search,
  Sparkles,
  Video,
  type LucideIcon,
} from "lucide-react";

const steps: {
  number: string;
  title: string;
  description: string;
  Icon: LucideIcon;
}[] = [
  {
    number: "01",
    title: "Search Specialist",
    description:
      "Browse verified specialists by their specialty, location, and care options.",
    Icon: Search,
  },
  {
    number: "02",
    title: "Select Time Slot",
    description:
      "Choose an available time that fits your schedule and consultation needs.",
    Icon: CalendarDays,
  },
  {
    number: "03",
    title: "Complete Payment",
    description:
      "Securely complete the appointment payment to confirm your booking.",
    Icon: CreditCard,
  },
  {
    number: "04",
    title: "Join Consultation / Telehealth",
    description:
      "Meet your specialist in person or join your scheduled telehealth consultation.",
    Icon: Video,
  },
];

export function HowItWorks() {
  const prefersReducedMotion = useReducedMotion();

  return (
    <section
      aria-labelledby="how-it-works-heading"
      className="relative isolate overflow-hidden bg-slate-50 py-20 dark:bg-slate-950 sm:py-24"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 opacity-40 dark:opacity-30"
        style={{
          backgroundImage:
            "radial-gradient(rgba(15,118,110,.18) 1px, transparent 1px)",
          backgroundSize: "22px 22px",
          maskImage:
            "linear-gradient(to bottom, transparent, black 18%, black 82%, transparent)",
        }}
      />
      <div
        aria-hidden="true"
        className="absolute -left-40 top-20 -z-10 size-[28rem] rounded-full bg-teal-500/5 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="absolute -right-40 bottom-0 -z-10 size-[28rem] rounded-full bg-cyan-500/10 blur-3xl"
      />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.header
          initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ duration: 0.55, ease: "easeOut" }}
          className="mx-auto max-w-2xl text-center"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-200/80 bg-white/70 px-4 py-2 text-xs font-semibold tracking-[0.14em] text-teal-800 shadow-sm backdrop-blur-md dark:border-teal-500/20 dark:bg-slate-900/70 dark:text-teal-200">
            <Sparkles className="size-3.5" aria-hidden="true" />
            4-STEP CARE WORKFLOW
          </div>
          <h2
            id="how-it-works-heading"
            className="mt-5 bg-gradient-to-r from-slate-950 via-teal-800 to-cyan-700 bg-clip-text text-3xl font-bold tracking-tight text-transparent sm:text-4xl lg:text-5xl dark:from-white dark:via-teal-200 dark:to-cyan-300"
          >
            How HealthGrid 360 Works
          </h2>
          <p className="mt-4 text-base leading-7 text-slate-600 dark:text-slate-400">
            From finding the right doctor to getting expert care, your next
            health step is simple.
          </p>
        </motion.header>

        <div className="relative mt-14 lg:mt-20">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-[12.5%] right-[12.5%] top-5 hidden h-px bg-gradient-to-r from-teal-300/20 via-teal-500 to-cyan-400/20 lg:block"
          >
            <motion.div
              initial={{ scaleX: prefersReducedMotion ? 1 : 0 }}
              whileInView={{ scaleX: 1 }}
              viewport={{ once: true, amount: 0.7 }}
              transition={{ duration: 1.15, delay: 0.2, ease: "easeOut" }}
              className="h-full origin-left bg-gradient-to-r from-teal-400 via-cyan-400 to-teal-500 shadow-[0_0_12px_rgba(6,182,212,0.65)]"
            />
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-[12.5%] right-[12.5%] top-[13px] hidden items-center justify-between lg:flex"
          >
            {steps.map((step) => (
              <span
                key={step.number}
                className="size-4 rounded-full border-[3px] border-white bg-teal-500 shadow-[0_0_15px_rgba(15,118,110,0.45)] dark:border-slate-950 dark:bg-cyan-300"
              />
            ))}
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map(({ number, title, description, Icon }, index) => (
              <motion.article
                key={number}
                initial={
                  prefersReducedMotion ? false : { opacity: 0, y: 22 }
                }
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{
                  duration: 0.5,
                  delay: index * 0.1,
                  ease: "easeOut",
                }}
                whileHover={prefersReducedMotion ? undefined : { y: -8 }}
                className="group relative rounded-3xl border border-slate-200/80 bg-white/70 p-6 shadow-xl shadow-slate-900/[0.04] backdrop-blur-xl transition-[border-color,box-shadow] duration-300 hover:border-teal-500/60 hover:shadow-teal-500/10 dark:border-teal-500/20 dark:bg-slate-900/70 dark:shadow-black/20 dark:hover:border-teal-400/60 sm:p-7"
              >
                <div className="flex items-start justify-between">
                  <motion.div
                    whileHover={prefersReducedMotion ? undefined : { scale: 1.08 }}
                    transition={{ type: "spring", stiffness: 350, damping: 18 }}
                    className="flex size-14 items-center justify-center rounded-2xl border border-teal-100 bg-gradient-to-br from-teal-50 to-cyan-50 text-teal-700 shadow-inner shadow-white/80 dark:border-teal-500/20 dark:from-teal-950/70 dark:to-cyan-950/50 dark:text-teal-200 dark:shadow-black/10"
                  >
                    <Icon className="size-6" strokeWidth={1.8} aria-hidden="true" />
                  </motion.div>
                  <span className="inline-flex size-10 items-center justify-center rounded-full border border-teal-100/80 bg-white/80 text-sm font-bold text-teal-800 shadow-[0_0_15px_rgba(15,118,110,0.3)] dark:border-teal-500/20 dark:bg-slate-950/80 dark:text-teal-200">
                    {number}
                  </span>
                </div>

                <h3 className="mt-7 text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">
                  {description}
                </p>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-6 bottom-0 h-px bg-gradient-to-r from-transparent via-teal-400/0 to-transparent transition-colors duration-300 group-hover:via-teal-400/70"
                />
              </motion.article>
            ))}
          </div>
        </div>

        <motion.aside
          initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.55, delay: 0.15, ease: "easeOut" }}
          className="relative mt-14 overflow-hidden rounded-3xl border border-teal-200/70 bg-white/70 p-6 shadow-xl shadow-teal-950/[0.06] backdrop-blur-xl dark:border-teal-500/20 dark:bg-slate-900/70 sm:mt-16 sm:flex sm:items-center sm:justify-between sm:gap-8 sm:px-9 sm:py-8"
        >
          <div
            aria-hidden="true"
            className="absolute -right-10 -top-20 size-52 rounded-full bg-teal-400/10 blur-3xl"
          />
          <div className="relative">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-300">
              Not sure where to start?
            </p>
            <h3 className="mt-2 text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
              Unsure which specialist you need?
            </h3>
          </div>
          <Link
            href="/ai-assistant"
            className="relative mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-700 to-cyan-600 px-5 py-3 text-center text-sm font-semibold text-white shadow-lg shadow-teal-700/20 transition duration-200 hover:-translate-y-0.5 hover:from-teal-800 hover:to-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 sm:mt-0 sm:w-auto"
          >
            <Sparkles className="size-4" aria-hidden="true" />
            Try the AI Health Assistant
          </Link>
        </motion.aside>
      </div>
    </section>
  );
}
