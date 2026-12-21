"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowUpRight,
  Clock3,
  Headset,
  LoaderCircle,
  Mail,
  MapPin,
  Phone,
  ShieldAlert,
  TicketCheck,
} from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Footer } from "@/components/shared/Footer";
import { apiFetchPublic } from "@/lib/api-client";

const contactFormSchema = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(120),
  email: z.string().trim().email("Enter a valid email address.").max(254),
  subject: z.string().trim().min(3, "Add a short subject.").max(160),
  message: z.string().trim().min(10, "Message must be at least 10 characters.").max(5000),
});

const ticketResponseSchema = z.object({
  ticket: z.object({
    ticketId: z.string().min(1),
  }),
});

type ContactFormValues = z.infer<typeof contactFormSchema>;
type ContactField = keyof ContactFormValues;

const initialForm: ContactFormValues = {
  name: "",
  email: "",
  subject: "",
  message: "",
};

async function getResponseMessage(response: Response) {
  const body: unknown = await response.json().catch(() => null);
  if (
    typeof body === "object" &&
    body !== null &&
    "message" in body &&
    typeof body.message === "string"
  ) {
    return body.message;
  }
  return `Request failed (${response.status}). Please try again.`;
}

export default function ContactPage() {
  const [form, setForm] = useState<ContactFormValues>(initialForm);
  const [errors, setErrors] = useState<Partial<Record<ContactField, string>>>(
    {},
  );
  const [website, setWebsite] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [ticketId, setTicketId] = useState("");

  function updateField(field: ContactField, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setTicketId("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = contactFormSchema.safeParse(form);
    if (!result.success) {
      const fieldErrors: Partial<Record<ContactField, string>> = {};
      for (const issue of result.error.issues) {
        const field = issue.path[0];
        if (
          typeof field === "string" &&
          field in initialForm &&
          !fieldErrors[field as ContactField]
        ) {
          fieldErrors[field as ContactField] = issue.message;
        }
      }
      setErrors(fieldErrors);
      toast.error("Please review the highlighted form fields.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await apiFetchPublic("/api/support-tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...result.data, website }),
      });
      if (!response.ok) {
        throw new Error(await getResponseMessage(response));
      }

      const responseBody: unknown = await response.json();
      const ticketResult = ticketResponseSchema.safeParse(responseBody);
      if (!ticketResult.success) {
        throw new Error("The support service returned an invalid response.");
      }

      setTicketId(ticketResult.data.ticket.ticketId);
      setForm(initialForm);
      setWebsite("");
      setErrors({});
      toast.success("Your support ticket was submitted.");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to submit your support ticket.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <main className="flex-1 bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <section className="border-b border-teal-100 bg-gradient-to-br from-teal-50 via-white to-cyan-50 dark:border-slate-800 dark:from-slate-950 dark:via-slate-900 dark:to-teal-950">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
            <Badge className="border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-400/20 dark:bg-teal-400/10 dark:text-teal-200">
              <Headset className="size-3.5" aria-hidden="true" />
              Contact HealthGrid 360
            </Badge>
            <h1 className="mt-5 max-w-3xl text-4xl font-semibold tracking-tight text-slate-950 dark:text-white sm:text-5xl">
              How can we help?
            </h1>
            <p className="mt-4 max-w-2xl text-lg leading-8 text-slate-600 dark:text-slate-300">
              Send our support team a ticket, ask about the platform, or reach
              emergency services directly when urgent care is needed.
            </p>
          </div>
        </section>

        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(19rem,0.9fr)] lg:px-8 lg:py-16">
          <Card className="border-slate-200 bg-white/90 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/70">
            <CardHeader>
              <CardTitle className="text-2xl text-slate-950 dark:text-white">
                Submit a support ticket
              </CardTitle>
              <CardDescription className="text-slate-600 dark:text-slate-400">
                Provide an email address where the team can reach you. Do not
                include urgent symptoms or sensitive medical records.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {ticketId && (
                <div
                  role="status"
                  className="mb-6 flex gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-100"
                >
                  <TicketCheck
                    className="mt-0.5 size-5 shrink-0"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-semibold">Ticket submitted</p>
                    <p className="mt-1 text-sm">
                      Save this reference:{" "}
                      <span className="font-mono font-semibold">{ticketId}</span>
                    </p>
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="space-y-5">
                <div hidden aria-hidden="true">
                  <input
                    id="contact-validation-token"
                    name="contactValidationToken"
                    type="text"
                    tabIndex={-1}
                    autoComplete="new-password"
                    value={website}
                    onChange={(event) => setWebsite(event.target.value)}
                  />
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="contact-name">Name</Label>
                    <Input
                      id="contact-name"
                      autoComplete="name"
                      maxLength={120}
                      required
                      value={form.name}
                      aria-invalid={Boolean(errors.name)}
                      aria-describedby={
                        errors.name ? "contact-name-error" : undefined
                      }
                      onChange={(event) =>
                        updateField("name", event.target.value)
                      }
                      className="border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950/60"
                    />
                    {errors.name && (
                      <p
                        id="contact-name-error"
                        className="text-xs text-rose-600 dark:text-rose-300"
                      >
                        {errors.name}
                      </p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="contact-email">Email</Label>
                    <Input
                      id="contact-email"
                      type="email"
                      autoComplete="email"
                      maxLength={254}
                      required
                      value={form.email}
                      aria-invalid={Boolean(errors.email)}
                      aria-describedby={
                        errors.email ? "contact-email-error" : undefined
                      }
                      onChange={(event) =>
                        updateField("email", event.target.value)
                      }
                      className="border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950/60"
                    />
                    {errors.email && (
                      <p
                        id="contact-email-error"
                        className="text-xs text-rose-600 dark:text-rose-300"
                      >
                        {errors.email}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="contact-subject">Subject</Label>
                  <Input
                    id="contact-subject"
                    maxLength={160}
                    required
                    value={form.subject}
                    aria-invalid={Boolean(errors.subject)}
                    aria-describedby={
                      errors.subject ? "contact-subject-error" : undefined
                    }
                    onChange={(event) =>
                      updateField("subject", event.target.value)
                    }
                    className="border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950/60"
                  />
                  {errors.subject && (
                    <p
                      id="contact-subject-error"
                      className="text-xs text-rose-600 dark:text-rose-300"
                    >
                      {errors.subject}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="contact-message">Message</Label>
                  <Textarea
                    id="contact-message"
                    rows={6}
                    maxLength={5000}
                    required
                    value={form.message}
                    aria-invalid={Boolean(errors.message)}
                    aria-describedby={
                      errors.message ? "contact-message-error" : undefined
                    }
                    onChange={(event) =>
                      updateField("message", event.target.value)
                    }
                    className="resize-y border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-950/60"
                  />
                  <div className="flex items-start justify-between gap-3">
                    {errors.message ? (
                      <p
                        id="contact-message-error"
                        className="text-xs text-rose-600 dark:text-rose-300"
                      >
                        {errors.message}
                      </p>
                    ) : (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Please avoid sharing sensitive health information.
                      </p>
                    )}
                    <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
                      {form.message.length}/5000
                    </span>
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full bg-teal-700 text-white hover:bg-teal-800 sm:w-auto"
                >
                  {isSubmitting ? (
                    <LoaderCircle
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <TicketCheck className="size-4" aria-hidden="true" />
                  )}
                  {isSubmitting ? "Submitting..." : "Submit ticket"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-5">
            <Card className="border-slate-200 bg-white/90 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/70">
              <CardHeader>
                <CardTitle className="text-lg text-slate-950 dark:text-white">
                  Support channels
                </CardTitle>
                <CardDescription className="text-slate-600 dark:text-slate-400">
                  Direct support contacts are shown only when confirmed by
                  HealthGrid 360.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <ContactChannel
                  Icon={Headset}
                  title="Support requests"
                  detail="Submit a ticket using the form. Keep the reference number for follow-up."
                />
                <ContactChannel
                  Icon={Phone}
                  title="Support hotline"
                  detail={
                    <>
                      <a className="font-medium underline" href="tel:+880170000000">
                        +880 1700-000000
                      </a>{" "}
                      is the demo contact number; this line is not monitored.
                    </>
                  }
                />
                <ContactChannel
                  Icon={Mail}
                  title="Support email"
                  detail={
                    <>
                      <a
                        className="font-medium underline"
                        href="mailto:support@healthgrid360.com"
                      >
                        support@healthgrid360.com
                      </a>{" "}
                      is the demo contact address.
                    </>
                  }
                />
              </CardContent>
            </Card>

            <Card className="border-rose-200 bg-rose-50/80 dark:border-rose-500/25 dark:bg-rose-950/30">
              <CardContent className="flex gap-4 p-5">
                <ShieldAlert
                  className="mt-0.5 size-5 shrink-0 text-rose-700 dark:text-rose-300"
                  aria-hidden="true"
                />
                <div>
                  <h2 className="font-semibold text-rose-950 dark:text-rose-100">
                    Emergency help in Bangladesh
                  </h2>
                  <p className="mt-1 text-sm leading-6 text-rose-900/80 dark:text-rose-200/80">
                    For immediate danger or urgent medical assistance, call
                    Bangladesh emergency services at{" "}
                    <a
                      href="tel:999"
                      className="font-bold underline underline-offset-2"
                    >
                      999
                    </a>
                    . Do not wait for a website response.
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="overflow-hidden border-slate-200 bg-white/90 dark:border-slate-800 dark:bg-slate-900/70">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg text-slate-950 dark:text-white">
                  <MapPin
                    className="size-4 text-teal-700 dark:text-teal-300"
                    aria-hidden="true"
                  />
                  Bangladesh service area
                </CardTitle>
                <CardDescription className="text-slate-600 dark:text-slate-400">
                  This map shows the country area, not a HealthGrid 360 office
                  or medical center address.
                </CardDescription>
              </CardHeader>
              <div className="aspect-[4/3] overflow-hidden border-y border-slate-200 dark:border-slate-800">
                <iframe
                  title="Interactive map of Bangladesh"
                  src="https://www.openstreetmap.org/export/embed.html?bbox=88.0%2C20.6%2C92.8%2C26.7&layer=mapnik"
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="size-full border-0"
                />
              </div>
              <CardContent className="flex items-center justify-between gap-3 py-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Map data © OpenStreetMap contributors
                </p>
                <a
                  href="https://www.openstreetmap.org/#map=7/23.7/90.4"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 hover:underline dark:text-teal-300"
                >
                  Open map
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </a>
              </CardContent>
            </Card>
            <div className="flex items-start gap-3 px-1 text-sm text-slate-600 dark:text-slate-400">
              <Clock3
                className="mt-0.5 size-4 shrink-0 text-slate-500"
                aria-hidden="true"
              />
              Support tickets are not an emergency service and may not receive
              an immediate response.
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}

function ContactChannel({
  Icon,
  title,
  detail,
}: {
  Icon: typeof Headset;
  title: string;
  detail: ReactNode;
}) {
  return (
    <div className="flex gap-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-400/10 dark:text-teal-300">
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <div>
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {title}
        </h3>
        <p className="mt-1 text-sm leading-5 text-slate-600 dark:text-slate-400">
          {detail}
        </p>
      </div>
    </div>
  );
}
