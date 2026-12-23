"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import {
  BotMessageSquare,
  CalendarCheck,
  Clock3,
  MapPin,
  MessageSquareText,
  Search,
  ShieldCheck,
  Smartphone,
  Stethoscope,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function HeroSection() {
  const [doctorOrSpecialty, setDoctorOrSpecialty] = useState("");
  const [city, setCity] = useState("");
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    const query = doctorOrSpecialty.trim();
    const selectedCity = city.trim();
    if (query) params.set("search", query);
    if (selectedCity) params.set("location", selectedCity);
    const queryString = params.toString();
    router.push(queryString ? `/doctors?${queryString}` : "/doctors");
  }

  return (
    <section
      aria-labelledby="hero-heading"
      className="relative isolate overflow-hidden bg-linear-to-br from-teal-50 via-white to-cyan-50 text-slate-900 dark:from-[#0F766E] dark:via-teal-700 dark:to-cyan-500 dark:text-white"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-[0.05] dark:opacity-[0.14]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.5) 1px, transparent 1px)",
          backgroundSize: "44px 44px",
        }}
      />
      <div
        aria-hidden="true"
        className="absolute -left-24 top-20 size-72 rounded-full bg-cyan-300/30 blur-3xl dark:bg-cyan-300/20"
      />
      <div
        aria-hidden="true"
        className="absolute -right-20 bottom-0 size-96 rounded-full bg-teal-400/10 blur-3xl dark:bg-teal-950/25"
      />

      <div className="relative mx-auto grid min-h-[680px] max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.08fr_0.92fr] lg:px-8 lg:py-20">
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: "easeOut" }}
          className="max-w-2xl"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-white/80 px-4 py-2 text-sm font-medium text-teal-900 shadow-lg shadow-teal-950/5 backdrop-blur-md dark:border-white/25 dark:bg-white/10 dark:text-white dark:shadow-teal-950/10">
            <Smartphone className="size-4 text-cyan-700 dark:text-cyan-200" aria-hidden="true" />
            <span>Next-Gen Telehealth &amp; AI-Powered Care</span>
          </div>

          <h1
            id="hero-heading"
            className="mt-6 text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl"
          >
            Bridging Patients &amp; Verified Specialists with Telehealth AI
          </h1>
          <p           className="mt-6 max-w-xl text-base leading-7 text-teal-900 sm:text-lg dark:text-teal-50">
            Find verified specialists, book a time that works for you, and get
            AI-assisted preliminary guidance in one connected care experience.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/doctors"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-teal-700 px-6 py-3 font-semibold text-white shadow-xl shadow-teal-950/15 transition hover:-translate-y-0.5 hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:bg-white dark:text-teal-800 dark:shadow-teal-950/20 dark:hover:bg-cyan-50 dark:focus-visible:ring-white dark:focus-visible:ring-offset-teal-700"
            >
              <CalendarCheck className="size-5" aria-hidden="true" />
              Find A Doctor
            </Link>
            <Link
              href="/ai-assistant"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-teal-700/25 bg-white/70 px-6 py-3 font-semibold text-teal-900 backdrop-blur-sm transition hover:-translate-y-0.5 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:border-white/35 dark:bg-teal-950/15 dark:text-white dark:hover:bg-white/10 dark:focus-visible:ring-white dark:focus-visible:ring-offset-teal-700"
            >
              <MessageSquareText className="size-5" aria-hidden="true" />
              AI Health Assistant
            </Link>
          </div>

          <form
            onSubmit={handleSubmit}
            aria-label="Search doctors by name, specialty, or city"
            className="mt-10 grid gap-3 rounded-2xl border border-teal-200 bg-white p-3 shadow-2xl shadow-teal-950/10 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)_auto] dark:border-white/20 dark:bg-slate-900 dark:shadow-teal-950/20"
          >
            <label className="relative block">
              <span className="sr-only">
                Search doctor, specialty, or city
              </span>
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-teal-700"
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label="Doctor, specialty, or city"
                value={doctorOrSpecialty}
                onChange={(event) => setDoctorOrSpecialty(event.target.value)}
                placeholder="Doctor, specialty, condition, or city"
                className="h-12 w-full rounded-xl border-slate-200 bg-slate-50 pl-11 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:border-teal-500 focus-visible:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </label>

            <label className="relative block">
              <span className="sr-only">City</span>
              <MapPin
                className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-teal-700"
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label="City"
                value={city}
                onChange={(event) => setCity(event.target.value)}
                placeholder="City"
                className="h-12 w-full rounded-xl border-slate-200 bg-slate-50 pl-11 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:border-teal-500 focus-visible:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </label>

            <Button
              type="submit"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 font-semibold text-white shadow-md transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2"
            >
              <Search className="size-4" aria-hidden="true" />
              Search doctors
            </Button>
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
                      Booking preview
                    </p>
                    <h2 className="mt-1 text-xl font-bold text-slate-900">
                      Find care that fits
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
                    <p className="font-bold text-slate-900">Verified specialist</p>
                    <p className="mt-1 text-sm text-slate-500">
                      Choose a specialty
                    </p>
                    <div className="mt-2 flex items-center gap-2 text-xs font-medium text-teal-700">
                      <span className="inline-flex items-center gap-1">
                        <Clock3 className="size-3.5" aria-hidden="true" />
                        Select a time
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
                    <p className="mt-3 text-xs text-slate-500">Visit type</p>
                    <p className="mt-1 font-semibold text-slate-900">Video or clinic</p>
                  </div>
                  <div className="rounded-2xl border border-slate-100 bg-white p-4">
                    <CalendarCheck className="size-5 text-cyan-600" aria-hidden="true" />
                    <p className="mt-3 text-xs text-slate-500">Next step</p>
                    <p className="mt-1 font-semibold text-slate-900">Choose a slot</p>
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
              ✓ Verified specialists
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
              ◷ Flexible appointments
            </motion.div>
            <motion.div
              animate={prefersReducedMotion ? undefined : { y: [0, -5, 0] }}
              transition={{
                duration: 3.5,
                repeat: Number.POSITIVE_INFINITY,
                ease: "easeInOut",
              }}
              className="absolute bottom-3 left-8 inline-flex items-center gap-1.5 rounded-full border border-white/60 bg-white px-3 py-2 text-xs font-bold text-slate-800 shadow-xl sm:left-14 sm:px-4 sm:text-sm"
            >
              <BotMessageSquare className="size-4 text-teal-700" aria-hidden="true" />
              AI symptom guidance
            </motion.div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
