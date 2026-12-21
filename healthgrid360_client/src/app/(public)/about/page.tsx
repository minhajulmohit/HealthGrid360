"use client";

import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  BookOpenCheck,
  HeartHandshake,
  HeartPulse,
  LockKeyhole,
  Stethoscope,
  UsersRound,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Footer } from "@/components/shared/Footer";

const advisoryPerspectives = [
  {
    title: "Clinical practice",
    description:
      "Keep care pathways grounded in professional clinical judgment and current standards of practice.",
    Icon: Stethoscope,
  },
  {
    title: "Patient safety",
    description:
      "Make urgent-care guidance clear and ensure digital tools never replace emergency services.",
    Icon: HeartPulse,
  },
  {
    title: "Care coordination",
    description:
      "Support respectful communication between patients, specialists, and care teams.",
    Icon: UsersRound,
  },
];

const clinicalStandards = [
  {
    title: "Verified clinicians",
    description:
      "Professional credentials are reviewed before a doctor is marked as verified on the platform.",
    Icon: BadgeCheck,
  },
  {
    title: "Human-led care",
    description:
      "AI-assisted guidance is preliminary and does not diagnose, prescribe, or replace a clinician.",
    Icon: HeartHandshake,
  },
  {
    title: "Privacy by design",
    description:
      "Health information is handled with care and access is limited to the features needed to provide service.",
    Icon: LockKeyhole,
  },
  {
    title: "Clear information",
    description:
      "Patients should understand what a service can do, what it cannot do, and when to seek urgent help.",
    Icon: BookOpenCheck,
  },
];

const demoTeamProfiles = [
  {
    name: "Demo Clinical Advisor",
    role: "Clinical practice perspective",
    initials: "CA",
  },
  {
    name: "Demo Patient Safety Lead",
    role: "Patient safety perspective",
    initials: "PS",
  },
  {
    name: "Demo Care Coordinator",
    role: "Care coordination perspective",
    initials: "CC",
  },
];

export default function AboutPage() {
  return (
    <>
      <main className="flex-1 bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <section className="relative isolate overflow-hidden border-b border-teal-100 bg-gradient-to-br from-teal-50 via-white to-cyan-50 dark:border-slate-800 dark:from-slate-950 dark:via-slate-900 dark:to-teal-950">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-32 size-96 rounded-full bg-teal-400/10 blur-3xl"
          />
          <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
            <Badge className="border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-400/20 dark:bg-teal-400/10 dark:text-teal-200">
              About HealthGrid 360
            </Badge>
            <h1 className="mt-6 max-w-4xl text-4xl font-semibold tracking-tight text-slate-950 dark:text-white sm:text-5xl lg:text-6xl">
              Better connected care, centered on people.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-600 dark:text-slate-300">
              HealthGrid 360 brings patients and verified specialists together
              through accessible appointments, telehealth, and carefully
              bounded AI-assisted guidance.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button
                asChild
                className="bg-teal-700 text-white hover:bg-teal-800"
              >
                <Link href="/doctors">
                  Find a specialist
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="border-slate-300 bg-white/70 text-slate-800 hover:bg-white dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Link href="/contact">Contact our team</Link>
              </Button>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-7xl space-y-20 px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <section className="grid gap-6 lg:grid-cols-2">
            <Card className="border-slate-200 bg-white/80 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
              <CardContent className="p-7 sm:p-9">
                <p className="text-sm font-semibold uppercase tracking-[0.14em] text-teal-700 dark:text-teal-300">
                  Our vision
                </p>
                <h2 className="mt-3 text-2xl font-semibold text-slate-950 dark:text-white">
                  Care that is easier to reach and easier to understand.
                </h2>
                <p className="mt-4 leading-7 text-slate-600 dark:text-slate-400">
                  We envision a connected health experience where people can
                  find appropriate specialists, understand their next steps,
                  and stay engaged with care without unnecessary friction.
                </p>
              </CardContent>
            </Card>
            <Card className="border-slate-200 bg-white/80 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
              <CardContent className="p-7 sm:p-9">
                <p className="text-sm font-semibold uppercase tracking-[0.14em] text-teal-700 dark:text-teal-300">
                  Our mission
                </p>
                <h2 className="mt-3 text-2xl font-semibold text-slate-950 dark:text-white">
                  Make the care journey more connected.
                </h2>
                <p className="mt-4 leading-7 text-slate-600 dark:text-slate-400">
                  We build practical tools for discovering verified doctors,
                  booking consultations, and coordinating follow-up—while
                  keeping clinical decisions with qualified professionals.
                </p>
              </CardContent>
            </Card>
          </section>

          <section aria-labelledby="advisory-heading">
            <div className="mb-8">
              <Badge
                variant="outline"
                className="border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-200"
              >
                Demo team profiles
              </Badge>
              <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-400">
                These fictional profiles demonstrate the team layout only. They
                do not represent real people, medical credentials, or confirmed
                advisors.
              </p>
              <div className="mt-5 grid gap-4 md:grid-cols-3">
                {demoTeamProfiles.map((profile) => (
                  <Card
                    key={profile.name}
                    className="border-slate-200 bg-white/80 dark:border-slate-800 dark:bg-slate-900/60"
                  >
                    <CardContent className="flex items-center gap-4 p-5">
                      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-teal-50 text-sm font-semibold text-teal-800 dark:bg-teal-400/10 dark:text-teal-200">
                        {profile.initials}
                      </span>
                      <div>
                        <h3 className="font-semibold text-slate-950 dark:text-white">
                          {profile.name}
                        </h3>
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                          {profile.role}
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
            <div className="max-w-3xl">
              <Badge
                variant="outline"
                className="border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-300"
              >
                Role-based advisory framework
              </Badge>
              <h2
                id="advisory-heading"
                className="mt-4 text-3xl font-semibold tracking-tight text-slate-950 dark:text-white"
              >
                Healthcare perspectives guide our standards.
              </h2>
              <p className="mt-3 leading-7 text-slate-600 dark:text-slate-400">
                We do not publish individual advisor names until their
                participation and credentials are confirmed. These are the
                professional perspectives our clinical guidance and product
                reviews are designed to account for.
              </p>
            </div>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {advisoryPerspectives.map(({ title, description, Icon }) => (
                <Card
                  key={title}
                  className="border-slate-200 bg-white/80 dark:border-slate-800 dark:bg-slate-900/60"
                >
                  <CardContent className="p-6">
                    <span className="flex size-11 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-400/10 dark:text-teal-300">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <h3 className="mt-5 text-lg font-semibold text-slate-950 dark:text-white">
                      {title}
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">
                      {description}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>

          <section
            aria-labelledby="partners-heading"
            className="overflow-hidden rounded-3xl border border-slate-200 bg-white/80 p-7 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 sm:p-10"
          >
            <div className="grid gap-8 lg:grid-cols-[1fr_auto] lg:items-center">
              <div className="max-w-3xl">
                <Badge className="border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-400/20 dark:bg-indigo-400/10 dark:text-indigo-200">
                  Medical center network
                </Badge>
                <h2
                  id="partners-heading"
                  className="mt-4 text-3xl font-semibold tracking-tight text-slate-950 dark:text-white"
                >
                  Partner centers are listed only after confirmation.
                </h2>
                <p className="mt-3 leading-7 text-slate-600 dark:text-slate-400">
                  We are not listing unconfirmed hospitals or clinics as
                  partners. Verified medical centers will be added here when
                  their participation is established.
                </p>
              </div>
              <Button
                asChild
                variant="outline"
                className="w-fit border-slate-300 text-slate-800 dark:border-slate-700 dark:text-slate-200"
              >
                <Link href="/contact">Discuss a partnership</Link>
              </Button>
            </div>
          </section>

          <section aria-labelledby="standards-heading">
            <div className="max-w-3xl">
              <p className="text-sm font-semibold uppercase tracking-[0.14em] text-teal-700 dark:text-teal-300">
                Core clinical standards
              </p>
              <h2
                id="standards-heading"
                className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 dark:text-white"
              >
                Safety, transparency, and professional judgment.
              </h2>
            </div>
            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              {clinicalStandards.map(({ title, description, Icon }) => (
                <div
                  key={title}
                  className="flex gap-4 rounded-2xl border border-slate-200 bg-white/70 p-5 dark:border-slate-800 dark:bg-slate-900/50"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-400/10 dark:text-teal-300">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-semibold text-slate-950 dark:text-white">
                      {title}
                    </h3>
                    <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">
                      {description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
