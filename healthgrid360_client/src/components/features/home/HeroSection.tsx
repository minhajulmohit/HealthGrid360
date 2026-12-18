"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";
import {
  CalendarCheck,
  Clock3,
  MapPin,
  MessageSquareText,
  Search,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Video,
} from "lucide-react";

export function HeroSection() {
  const [doctorOrSpecialty, setDoctorOrSpecialty] = useState("");
  const [city, setCity] = useState("");
  const prefersReducedMotion = useReducedMotion();

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
  }

  return (
    <section
      aria-labelledby="hero-heading"
      className="relative isolate overflow-hidden bg-linear-to-br from-[#0F766E] via-teal-700 to-cyan-500 text-white"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.5) 1px, transparent 1px)",
          backgroundSize: "44px 44px",
        }}
      />
      <div
        aria-hidden="true"
        className="absolute -left-24 top-20 size-72 rounded-full bg-cyan-300/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="absolute -right-20 bottom-0 size-96 rounded-full bg-teal-950/25 blur-3xl"
      />

      <div className="relative mx-auto grid min-h-[680px] max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.08fr_0.92fr] lg:px-8 lg:py-20">
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: "easeOut" }}
          className="max-w-2xl"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-sm font-medium text-white shadow-lg shadow-teal-950/10 backdrop-blur-md">
            <Sparkles className="size-4 text-cyan-200" aria-hidden="true" />
            <span>Next-Gen Telehealth &amp; AI-Powered Care</span>
          </div>

          <h1
            id="hero-heading"
            className="mt-6 text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl"
          >
            Instant Specialist Care &amp; AI Health Triage at Your Fingertips
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-teal-50 sm:text-lg">
            Book trusted doctors in minutes and get AI-assisted preliminary
            health triage before choosing the right care.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/doctors"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 font-semibold text-teal-800 shadow-xl shadow-teal-950/20 transition hover:-translate-y-0.5 hover:bg-cyan-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-teal-700"
            >
              <CalendarCheck className="size-5" aria-hidden="true" />
              Book Appointment
            </Link>
            <Link
              href="/ai-assistant"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/35 bg-teal-950/15 px-6 py-3 font-semibold text-white backdrop-blur-sm transition hover:-translate-y-0.5 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-teal-700"
            >
              <MessageSquareText className="size-5" aria-hidden="true" />
              Try AI Triage
            </Link>
          </div>

          <form
            onSubmit={handleSubmit}
            aria-label="Find a specialist"
            className="mt-10 grid gap-3 rounded-2xl border border-white/20 bg-white p-3 shadow-2xl shadow-teal-950/20 sm:grid-cols-[1fr_0.75fr_auto]"
          >
            <label className="relative block">
              <span className="sr-only">Doctor or specialty</span>
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-teal-700"
                aria-hidden="true"
              />
              <input
                type="search"
                value={doctorOrSpecialty}
                onChange={(event) => setDoctorOrSpecialty(event.target.value)}
                placeholder="Doctor or specialty"
                className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
              />
            </label>

            <label className="relative block">
              <span className="sr-only">City</span>
              <MapPin
                className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-teal-700"
                aria-hidden="true"
              />
              <select
                value={city}
                onChange={(event) => setCity(event.target.value)}
                className="h-12 w-full appearance-none rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-3 text-sm text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
              >
                <option value="">Select city</option>
                <option value="dhaka">Dhaka</option>
                <option value="chattogram">Chattogram</option>
                <option value="sylhet">Sylhet</option>
                <option value="rajshahi">Rajshahi</option>
              </select>
            </label>

            <button
              type="submit"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 font-semibold text-white shadow-md transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
            >
              <Search className="size-4" aria-hidden="true" />
              Find Specialists
            </button>
          </form>
        </motion.div>

        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.75, delay: 0.12, ease: "easeOut" }}
          className="relative mx-auto w-full max-w-[510px]"
          aria-label="HealthGrid appointment preview"
        >
          <motion.div
            animate={
              prefersReducedMotion
                ? undefined
                : { y: [0, -12, 0], rotate: [0, 0.5, 0] }
            }
            transition={{
              duration: 5,
              repeat: Number.POSITIVE_INFINITY,
              ease: "easeInOut",
            }}
            className="relative"
          >
            <div className="rounded-[2rem] border border-white/40 bg-white/95 p-4 shadow-[0_30px_80px_-20px_rgba(8,47,73,0.55)] backdrop-blur-xl sm:p-6">
              <div className="rounded-[1.35rem] border border-slate-100 bg-slate-50 p-5 sm:p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700">
                      Upcoming consultation
                    </p>
                    <h2 className="mt-1 text-xl font-bold text-slate-900">
                      Your health, in control
                    </h2>
                  </div>
                  <div className="flex size-11 items-center justify-center rounded-full bg-teal-100 text-teal-700">
                    <ShieldCheck className="size-6" aria-hidden="true" />
                  </div>
                </div>

                <div className="mt-6 flex items-center gap-4 rounded-2xl bg-white p-4 shadow-sm">
                  <div className="relative size-16 shrink-0 overflow-hidden rounded-2xl bg-teal-100">
                    <Image
                      src="/humberto-chavez-FVh_yqLR9eA-unsplash.jpg"
                      alt="Doctor in a white coat"
                      fill
                      sizes="510px"
                      className="object-cover object-[center_30%]"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-slate-900">Dr. Ayesha Rahman</p>
                    <p className="mt-1 text-sm text-slate-500">
                      Cardiologist
                    </p>
                    <div className="mt-2 flex items-center gap-2 text-xs font-medium text-teal-700">
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="size-3.5" aria-hidden="true" />
                        10:30 AM
                      </span>
                      <span className="text-slate-300">|</span>
                      <span className="inline-flex items-center gap-1">
                        <Video className="size-3.5" aria-hidden="true" />
                        Video call
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-slate-100 bg-white p-4">
                    <Stethoscope className="size-5 text-teal-700" aria-hidden="true" />
                    <p className="mt-3 text-xs text-slate-500">Care plan</p>
                    <p className="mt-1 font-semibold text-slate-900">Heart health</p>
                  </div>
                  <div className="rounded-2xl border border-slate-100 bg-white p-4">
                    <CalendarCheck className="size-5 text-cyan-600" aria-hidden="true" />
                    <p className="mt-3 text-xs text-slate-500">Next check-in</p>
                    <p className="mt-1 font-semibold text-slate-900">In 7 days</p>
                  </div>
                </div>
              </div>
            </div>

            <motion.div
              animate={prefersReducedMotion ? undefined : { y: [0, -6, 0] }}
              transition={{
                duration: 3.2,
                repeat: Number.POSITIVE_INFINITY,
                ease: "easeInOut",
              }}
              className="absolute -left-3 -top-5 rounded-full border border-white/60 bg-white px-3 py-2 text-xs font-bold text-slate-800 shadow-xl sm:-left-10 sm:px-4 sm:text-sm"
            >
              ⭐ 4.9/5 Rating
            </motion.div>
            <motion.div
              animate={prefersReducedMotion ? undefined : { y: [0, 7, 0] }}
              transition={{
                duration: 3.8,
                repeat: Number.POSITIVE_INFINITY,
                ease: "easeInOut",
              }}
              className="absolute -right-2 bottom-28 rounded-full border border-white/60 bg-white px-3 py-2 text-xs font-bold text-slate-800 shadow-xl sm:-right-12 sm:px-4 sm:text-sm"
            >
              👨‍⚕️ 100+ Specialists
            </motion.div>
            <motion.div
              animate={prefersReducedMotion ? undefined : { y: [0, -5, 0] }}
              transition={{
                duration: 3.5,
                repeat: Number.POSITIVE_INFINITY,
                ease: "easeInOut",
              }}
              className="absolute bottom-3 left-8 rounded-full border border-white/60 bg-white px-3 py-2 text-xs font-bold text-slate-800 shadow-xl sm:left-14 sm:px-4 sm:text-sm"
            >
              🤖 24/7 AI Health
            </motion.div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
