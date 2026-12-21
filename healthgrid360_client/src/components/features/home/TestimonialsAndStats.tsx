"use client";

import { useCallback, useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  BadgeCheck,
  Bot,
  CreditCard,
  LockKeyhole,
  Pause,
  Play,
  ShieldCheck,
  Star,
  Stethoscope,
  Users,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import {
  Carousel,
  CarouselApi,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";

const platformStats = [
  {
    value: "10,000+",
    label: "Satisfied Patients Consulted",
    Icon: Users,
  },
  {
    value: "100+",
    label: "Verified Specialist Doctors",
    Icon: ShieldCheck,
  },
  {
    value: "99.4%",
    label: "Positive Consultation Rating",
    Icon: Star,
  },
  {
    value: "24/7",
    label: "AI Health Triage Availability",
    Icon: Bot,
  },
];

const testimonials = [
  {
    quote:
      "Booking a cardiology appointment was quick and easy. I found a time that worked for me without calling around.",
    name: "Nusrat Jahan",
    initials: "NJ",
    location: "Dhaka, BD",
    category: "Cardiology Care",
  },
  {
    quote:
      "The AI assistant helped me organize my symptoms and understand what kind of doctor I should speak with.",
    name: "Tanvir Hossain",
    initials: "TH",
    location: "Chattogram, BD",
    category: "AI Health Triage",
  },
  {
    quote:
      "My online consultation felt personal and clear. The doctor explained my next steps and answered all my questions.",
    name: "Farhana Akter",
    initials: "FA",
    location: "Sylhet, BD",
    category: "Video Consultation",
  },
  {
    quote:
      "I could compare specialists and book a follow-up in just a few minutes. The whole process felt straightforward.",
    name: "Rafi Ahmed",
    initials: "RA",
    location: "Rajshahi, BD",
    category: "Follow-up Care",
  },
  {
    quote:
      "Getting help from home made it much easier to fit an appointment into my busy week.",
    name: "Samia Rahman",
    initials: "SR",
    location: "Khulna, BD",
    category: "Primary Care",
  },
];

const trustItems = [
  {
    title: "256-Bit Encrypted Data",
    subtitle: "HIPAA-aligned privacy",
    Icon: LockKeyhole,
  },
  {
    title: "SSLCommerz & Stripe",
    subtitle: "Verified payments",
    Icon: CreditCard,
  },
  {
    title: "BMDC Licensed Doctors",
    subtitle: "100% verified specialists",
    Icon: Stethoscope,
  },
];

export function TestimonialsAndStats() {
  const [carouselApi, setCarouselApi] = useState<CarouselApi>();
  const [manuallyPaused, setManuallyPaused] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [hasFocus, setHasFocus] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const isPaused = manuallyPaused || isHovered || hasFocus;
  const handleCarouselApi = useCallback((api: CarouselApi) => {
    setCarouselApi(api);
  }, []);

  useEffect(() => {
    if (!carouselApi || isPaused || prefersReducedMotion) return;

    const intervalId = window.setInterval(() => {
      carouselApi.scrollNext();
    }, 5500);

    return () => window.clearInterval(intervalId);
  }, [carouselApi, isPaused, prefersReducedMotion]);

  return (
    <section
      aria-labelledby="testimonials-heading"
      className="relative isolate overflow-hidden bg-white py-20 dark:bg-slate-950 sm:py-24"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 opacity-40 dark:opacity-30"
        style={{
          backgroundImage:
            "radial-gradient(rgba(15,118,110,.16) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
          maskImage:
            "linear-gradient(to bottom, transparent, black 15%, black 85%, transparent)",
        }}
      />
      <div
        aria-hidden="true"
        className="absolute -left-40 top-16 -z-10 size-[30rem] rounded-full bg-teal-500/5 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="absolute -right-40 top-[42%] -z-10 size-[30rem] rounded-full bg-cyan-500/10 blur-3xl"
      />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-3 flex justify-end">
          <Badge
            variant="outline"
            className="border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-200"
          >
            Illustrative demo metrics · not live platform totals
          </Badge>
        </div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-5">
          {platformStats.map(({ value, label, Icon }, index) => (
            <motion.div
              key={label}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.45, delay: index * 0.08 }}
            >
              <Card className="group h-full gap-4 rounded-2xl border border-slate-200/80 bg-white/70 py-5 text-base shadow-lg backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 hover:border-teal-500/60 hover:shadow-teal-500/10 dark:border-teal-500/20 dark:bg-slate-900/70 sm:gap-5 sm:py-6">
                <CardHeader className="flex flex-row items-center justify-between gap-3 px-4 sm:px-6">
                  <span className="min-w-0 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white">
                    {value}
                  </span>
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-teal-100 bg-teal-50 text-teal-700 transition-colors duration-300 group-hover:border-teal-300 group-hover:bg-teal-100 dark:border-teal-500/20 dark:bg-teal-950/60 dark:text-teal-200 dark:group-hover:bg-teal-900/70">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                </CardHeader>
                <CardContent className="px-4 sm:px-6">
                  <p className="text-sm leading-5 text-slate-600 dark:text-slate-400">
                    {label}
                  </p>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>

        <header className="mx-auto mt-20 max-w-2xl text-center sm:mt-24">
          <Badge
            variant="outline"
            className="h-auto gap-2 rounded-full border-teal-200/80 bg-white/70 px-4 py-2 text-xs font-semibold tracking-[0.14em] text-teal-800 shadow-sm backdrop-blur-md dark:border-teal-500/20 dark:bg-slate-900/70 dark:text-teal-200"
          >
            <span aria-hidden="true">💬</span>
            SAMPLE PATIENT STORIES
          </Badge>
          <h2
            id="testimonials-heading"
            className="mt-5 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl dark:text-white"
          >
            Sample Patient Stories
          </h2>
          <p className="mt-4 text-base leading-7 text-slate-600 dark:text-slate-400">
            These illustrative stories are demo content and are not verified
            patient submissions.
          </p>
        </header>

        <div className="mx-auto mt-10 max-w-6xl px-7 sm:px-12">
          <Carousel
            setApi={handleCarouselApi}
            opts={{ align: "start", loop: true }}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
            onFocusCapture={() => setHasFocus(true)}
            onBlurCapture={(event) => {
              const nextFocusedElement = event.relatedTarget;
              if (
                !(nextFocusedElement instanceof Node) ||
                !event.currentTarget.contains(nextFocusedElement)
              ) {
                setHasFocus(false);
              }
            }}
            aria-label="Patient testimonials"
          >
            <CarouselContent className="-ml-4 py-3">
              {testimonials.map((testimonial) => (
                <CarouselItem
                  key={testimonial.name}
                  className="pl-4 md:basis-1/2 xl:basis-1/3"
                >
                  <Card className="h-full min-h-[310px] gap-0 rounded-3xl border border-slate-200/80 bg-white/70 py-0 text-base shadow-xl shadow-slate-900/[0.04] backdrop-blur-xl transition-all duration-300 hover:border-teal-500/60 hover:shadow-teal-500/10 dark:border-teal-500/20 dark:bg-slate-900/70 dark:shadow-black/20">
                    <CardHeader className="gap-4 px-5 pt-5 sm:px-6 sm:pt-6">
                      <div className="flex items-center justify-between gap-3">
                        <div
                          role="img"
                          aria-label="5 out of 5 stars"
                          className="flex items-center gap-0.5 text-amber-400"
                        >
                          {Array.from({ length: 5 }, (_, index) => (
                            <Star
                              key={index}
                              className="size-4 fill-current"
                              aria-hidden="true"
                            />
                          ))}
                        </div>
                        <Badge className="h-6 rounded-full border border-amber-200 bg-amber-50 px-2 text-[11px] font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                          Sample story
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="flex-1 px-5 pt-5 sm:px-6">
                      <blockquote className="text-sm leading-6 text-slate-700 dark:text-slate-300">
                        “{testimonial.quote}”
                      </blockquote>
                    </CardContent>
                    <CardFooter className="mt-5 gap-3 border-t border-slate-100 bg-transparent px-5 py-5 dark:border-slate-800 dark:bg-transparent sm:px-6">
                      <Avatar className="size-11 ring-2 ring-teal-100 dark:ring-teal-900">
                        <AvatarFallback className="bg-gradient-to-br from-teal-100 to-cyan-100 text-sm font-semibold text-teal-800 dark:from-teal-900 dark:to-cyan-950 dark:text-teal-100">
                          {testimonial.initials}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {testimonial.name}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {testimonial.location}
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        className="h-auto max-w-[42%] whitespace-normal rounded-lg border-teal-200 bg-teal-50 px-2 py-1 text-center text-[10px] leading-4 text-teal-800 dark:border-teal-800 dark:bg-teal-950/70 dark:text-teal-200"
                      >
                        {testimonial.category}
                      </Badge>
                    </CardFooter>
                  </Card>
                </CarouselItem>
              ))}
            </CarouselContent>
            <CarouselPrevious
              aria-label="Previous testimonial"
              className="size-9 border-slate-200 bg-white/90 text-slate-700 shadow-md hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-200 dark:hover:bg-slate-800"
            />
            <CarouselNext
              aria-label="Next testimonial"
              className="size-9 border-slate-200 bg-white/90 text-slate-700 shadow-md hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-200 dark:hover:bg-slate-800"
            />
          </Carousel>

          <div className="mt-5 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setManuallyPaused((paused) => !paused)}
              className="inline-flex min-h-9 items-center gap-2 rounded-full border border-slate-200 bg-white/80 px-3 text-xs font-medium text-slate-600 transition hover:border-teal-400 hover:text-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:text-teal-200"
              aria-label={
                manuallyPaused
                  ? "Resume testimonial autoplay"
                  : "Pause testimonial autoplay"
              }
            >
              {manuallyPaused ? (
                <Play className="size-3.5" aria-hidden="true" />
              ) : (
                <Pause className="size-3.5" aria-hidden="true" />
              )}
              {manuallyPaused ? "Resume autoplay" : "Pause autoplay"}
            </button>
            <span className="sr-only" aria-live="polite">
              Testimonial autoplay {isPaused ? "paused" : "playing"}
            </span>
          </div>
        </div>

        <div className="mt-16 rounded-3xl border border-slate-200/80 bg-white/70 p-5 shadow-lg shadow-slate-900/[0.04] backdrop-blur-xl dark:border-teal-500/20 dark:bg-slate-900/70 sm:mt-20 sm:p-7">
          <h3 className="sr-only">Care you can trust</h3>
          <div className="grid gap-5 sm:grid-cols-3 sm:gap-4">
            {trustItems.map(({ title, subtitle, Icon }, index) => (
              <div
                key={title}
                className={`flex items-center gap-3 ${
                  index > 0
                    ? "border-t border-slate-200 pt-5 dark:border-slate-800 sm:border-l sm:border-t-0 sm:pt-0 sm:pl-5"
                    : ""
                }`}
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/70 dark:text-teal-200">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {title}
                    <BadgeCheck
                      className="size-4 shrink-0 text-teal-600 dark:text-teal-300"
                      aria-hidden="true"
                    />
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {subtitle}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
