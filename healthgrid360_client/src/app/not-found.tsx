"use client";

import Link from "next/link";
import {
  ArrowLeft,
  HeartPulse,
  Home,
  Search,
  Stethoscope,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Footer } from "@/components/shared/Footer";

export const dynamic = "force-dynamic";

export default function NotFound() {
  return (
    <>
      <main className="flex-1 bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <section className="relative isolate overflow-hidden border-b border-teal-100 bg-gradient-to-br from-teal-50 via-white to-cyan-50 dark:border-slate-800 dark:from-slate-950 dark:via-slate-900 dark:to-teal-950">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-32 size-96 rounded-full bg-teal-400/10 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-20 bottom-0 size-72 rounded-full bg-cyan-400/10 blur-3xl"
          />
          <div className="relative mx-auto max-w-4xl px-4 py-20 text-center sm:px-6 lg:px-8 lg:py-28">
            <Badge className="border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-200">
              <Stethoscope aria-hidden="true" />
              Page not found
            </Badge>
            <p className="mt-8 text-[7rem] font-bold leading-none tracking-tight text-teal-600/90 sm:text-[9rem] dark:text-teal-400/90">
              404
            </p>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-950 dark:text-white sm:text-4xl">
              This page seems to have taken a wrong turn.
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-slate-600 dark:text-slate-300">
              The page you are looking for does not exist, may have been moved,
              or the link you followed is no longer valid. Let us help you find
              the right place.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Button
                asChild
                className="gap-2 bg-teal-700 text-white hover:bg-teal-800"
              >
                <Link href="/">
                  <Home className="size-4" aria-hidden="true" />
                  Go home
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="gap-2 border-slate-300 bg-white/70 text-slate-800 hover:bg-white dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Link href="/doctors">
                  <Search className="size-4" aria-hidden="true" />
                  Find a specialist
                </Link>
              </Button>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
          <Card className="border-slate-200 bg-white/80 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
            <CardContent className="p-7 sm:p-9">
              <div className="flex items-start gap-4">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-400/10 dark:text-teal-300">
                  <HeartPulse className="size-6" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-xl font-semibold text-slate-950 dark:text-white">
                    Here are some helpful places to start
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">
                    Use the links below to get back on track, or head back to the
                    previous page.
                  </p>
                  <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                    {[
                      { href: "/", label: "Home", description: "Overview of HealthGrid 360" },
                      { href: "/doctors", label: "Find a specialist", description: "Browse verified doctors" },
                      { href: "/departments", label: "Departments", description: "Explore medical specialties" },
                      { href: "/about", label: "About us", description: "Learn about our mission" },
                      { href: "/contact", label: "Contact", description: "Reach our support team" },
                      { href: "/how-it-works", label: "How it works", description: "Understand the process" },
                    ].map((item) => (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white/60 px-4 py-3 transition hover:border-teal-300 hover:bg-teal-50/60 dark:border-slate-700 dark:bg-slate-950/40 dark:hover:border-teal-500/40 dark:hover:bg-teal-400/5"
                        >
                          <div>
                            <p className="text-sm font-medium text-slate-900 dark:text-white">
                              {item.label}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {item.description}
                            </p>
                          </div>
                          <ArrowLeft
                            className="size-4 rotate-180 text-teal-600 dark:text-teal-400"
                            aria-hidden="true"
                          />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
      <Footer />
    </>
  );
}