"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  HeartPulse,
  LoaderCircle,
  Send,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ApiFetchError, apiFetch } from "@/lib/api-client";
import { storeAiTriageSummary } from "@/lib/ai-triage";
import { useSession } from "@/lib/auth-client";

const triageResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({
    severity: z.enum(["LOW", "MODERATE", "URGENT"]),
    summary: z.string(),
    recommendedDepartment: z.enum([
      "Cardiology",
      "Neurology",
      "Pediatrics",
      "Dermatology",
      "Orthopedics",
      "General Medicine",
    ]),
    immediateAdvice: z.string(),
    disclaimer: z.string(),
  }),
});

type TriageResult = z.infer<typeof triageResponseSchema>["data"];
type ChatMessage =
  | { id: string; kind: "welcome" | "error"; role: "assistant"; text: string }
  | { id: string; kind: "user"; role: "user"; text: string }
  | { id: string; kind: "triage"; role: "assistant"; result: TriageResult };

const quickPrompts = [
  "Chest discomfort & shortness of breath",
  "Skin rash & itching",
  "Fever & severe cough",
];

const severityStyles: Record<TriageResult["severity"], string> = {
  LOW: "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-200",
  MODERATE: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-200",
  URGENT: "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-200",
};

function getErrorMessage(error: unknown) {
  if (error instanceof ApiFetchError) return error.message;
  return error instanceof Error ? error.message : "Something went wrong.";
}

async function responseError(response: Response) {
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

export default function AiAssistantPage() {
  const { data: session, isPending: sessionPending } = useSession();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      kind: "welcome",
      role: "assistant",
      text: "Hello. Tell me what you are experiencing and I can offer preliminary triage guidance and a department suggestion. I am not a doctor, and this is not a diagnosis.",
    },
  ]);
  const [input, setInput] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const feedEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const requestInFlightRef = useRef(false);
  const nextMessageIdRef = useRef(0);

  const isPatient = session?.user.role === "PATIENT";
  const canSend = isPatient && !sessionPending;

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages, isSubmitting]);

  async function submitSymptoms(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const symptoms = input.trim();
    if (symptoms.length < 2 || requestInFlightRef.current) return;

    if (!session) {
      toast.error("Sign in with a patient account to use AI triage.");
      return;
    }
    if (session.user.role !== "PATIENT") {
      toast.error("AI triage is available to patient accounts.");
      return;
    }

    requestInFlightRef.current = true;
    setIsSubmitting(true);
    setInput("");
    setMessages((current) => [
      ...current,
      {
        id: `message-${nextMessageIdRef.current++}`,
        kind: "user",
        role: "user",
        text: symptoms,
      },
    ]);

    try {
      const response = await apiFetch("/api/ai/triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symptoms }),
      });
      if (!response.ok) throw new Error(await responseError(response));

      const payload: unknown = await response.json();
      const result = triageResponseSchema.safeParse(payload);
      if (!result.success) {
        throw new Error("The AI triage service returned an invalid response.");
      }

      setMessages((current) => [
        ...current,
        {
          id: `message-${nextMessageIdRef.current++}`,
          kind: "triage",
          role: "assistant",
          result: result.data.data,
        },
      ]);
    } catch (error) {
      const message = getErrorMessage(error);
      toast.error(message);
      setMessages((current) => [
        ...current,
        {
          id: `message-${nextMessageIdRef.current++}`,
          kind: "error",
          role: "assistant",
          text: `I couldn’t complete the triage request. ${message}`,
        },
      ]);
    } finally {
      requestInFlightRef.current = false;
      setIsSubmitting(false);
      inputRef.current?.focus();
    }
  }

  function choosePrompt(prompt: string) {
    setInput(prompt);
    inputRef.current?.focus();
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -left-32 top-20 size-96 rounded-full bg-teal-500/10 blur-3xl" />
        <div className="absolute -right-32 bottom-0 size-96 rounded-full bg-cyan-500/10 blur-3xl" />
      </div>

      <div className="relative mx-auto flex min-h-screen w-full max-w-5xl flex-col px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl border border-teal-500/20 bg-teal-50 text-teal-800 shadow-lg shadow-teal-950/10 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-200 dark:shadow-teal-950/30">
              <HeartPulse className="size-6" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
                  HealthGrid 360 AI Health Assistant
                </h1>
                <Badge className="border-teal-500/20 bg-teal-50 text-teal-800 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-200">
                  <Sparkles aria-hidden="true" />
                  Preliminary guidance
                </Badge>
              </div>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">
                Describe your symptoms for instant preliminary triage and
                specialist recommendation.
              </p>
            </div>
          </div>
          <p className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <ShieldAlert className="size-4 text-amber-700 dark:text-amber-300" aria-hidden="true" />
            Not a substitute for professional care
          </p>
        </header>

        <Card className="flex h-[min(72dvh,52rem)] min-h-[28rem] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white/90 py-0 text-slate-900 shadow-xl shadow-slate-900/10 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-100 dark:shadow-slate-950/40">
          <CardHeader className="flex flex-row items-center gap-3 border-b border-slate-200 bg-slate-50/90 px-5 py-4 dark:border-slate-800 dark:bg-slate-900/80">
            <Avatar className="size-10 border border-teal-500/20 bg-teal-50 dark:border-teal-300/20 dark:bg-teal-300/10">
              <AvatarFallback className="bg-transparent text-teal-800 dark:text-teal-200">
                <Bot className="size-5" aria-hidden="true" />
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <CardTitle className="text-sm font-semibold">
                HealthGrid 360 AI Assistant
              </CardTitle>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                <span className="size-1.5 rounded-full bg-emerald-400" />
                Online
              </p>
            </div>
            <Badge className="hidden border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-400 sm:inline-flex">
              <Activity aria-hidden="true" />
              Patient health chat
            </Badge>
          </CardHeader>

          <ScrollArea
            role="region"
            aria-label="Conversation"
            tabIndex={0}
            className="min-h-0 flex-1 px-4 py-5 sm:px-6"
          >
            <div
              aria-live="polite"
              aria-relevant="additions text"
              className="mx-auto flex w-full max-w-3xl flex-col gap-5"
            >
              {messages.map((message) => (
                <motion.div
                  key={message.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, ease: "easeOut" }}
                  className={
                    message.role === "user"
                      ? "ml-auto flex max-w-[90%] items-start gap-3 sm:max-w-[80%]"
                      : "mr-auto flex w-full max-w-[95%] items-start gap-3 sm:max-w-[90%]"
                  }
                >
                  {message.role === "assistant" && (
                    <Avatar className="mt-0.5 size-8 shrink-0 border border-teal-500/20 bg-teal-50 dark:border-teal-300/15 dark:bg-teal-300/10">
                      <AvatarFallback className="bg-transparent text-teal-800 dark:text-teal-200">
                        <Bot className="size-4" aria-hidden="true" />
                      </AvatarFallback>
                    </Avatar>
                  )}

                  {message.kind === "user" ? (
                    <>
                      <div className="rounded-2xl rounded-tr-md border border-teal-300/30 bg-gradient-to-br from-teal-100 to-cyan-50 px-4 py-3 text-sm leading-6 text-slate-900 shadow-lg shadow-teal-950/10 dark:border-teal-300/15 dark:from-teal-500/20 dark:to-cyan-500/10 dark:text-slate-100">
                        {message.text}
                      </div>
                      <Avatar className="mt-0.5 size-8 shrink-0 border border-slate-300 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
                        <AvatarFallback className="bg-transparent text-slate-700 dark:text-slate-300">
                          <UserRound className="size-4" aria-hidden="true" />
                        </AvatarFallback>
                      </Avatar>
                    </>
                  ) : message.kind === "triage" ? (
                    <TriageResponseCard result={message.result} />
                  ) : (
                    <div
                      className={`rounded-2xl rounded-tl-md border px-4 py-3 text-sm leading-6 ${
                        message.kind === "error"
                          ? "border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-400/20 dark:bg-rose-400/5 dark:text-rose-100"
                          : "border-slate-200 bg-slate-100 text-slate-800 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-200"
                      }`}
                    >
                      {message.kind === "error" && (
                        <AlertTriangle
                          className="mr-2 inline size-4 text-rose-300"
                          aria-hidden="true"
                        />
                      )}
                      {message.text}
                    </div>
                  )}
                </motion.div>
              ))}

              <AnimatePresence>
                {isSubmitting && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="mr-auto flex items-center gap-3"
                    role="status"
                    aria-label="Preparing preliminary triage"
                  >
                    <Avatar className="size-8 border border-teal-300/15 bg-teal-300/10">
                      <AvatarFallback className="bg-transparent text-teal-200">
                        <Bot className="size-4" aria-hidden="true" />
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex items-center gap-3 rounded-2xl border border-teal-300/30 bg-white px-4 py-3 text-sm text-slate-700 shadow-[0_0_24px_rgba(45,212,191,0.12)] dark:border-teal-300/20 dark:bg-slate-800/80 dark:text-slate-300">
                      <span className="flex items-center gap-1" aria-hidden="true">
                        {Array.from({ length: 3 }, (_, index) => (
                          <motion.span
                            key={index}
                            className="size-2 rounded-full bg-teal-300 shadow-[0_0_10px_rgba(94,234,212,0.8)]"
                            animate={{ opacity: [0.35, 1, 0.35], scale: [0.8, 1, 0.8] }}
                            transition={{
                              duration: 0.9,
                              repeat: Number.POSITIVE_INFINITY,
                              delay: index * 0.16,
                            }}
                          />
                        ))}
                      </span>
                      Preparing your preliminary triage…
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              <div ref={feedEndRef} aria-hidden="true" />
            </div>
          </ScrollArea>

          <CardContent className="border-t border-slate-200 bg-slate-50/80 p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-950/35">
            {!sessionPending && !isPatient && (
              <div className="mb-4 flex flex-col gap-3 rounded-xl border border-amber-300/20 bg-amber-300/5 p-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-amber-900 dark:text-amber-100">
                  {session
                    ? "AI triage is available to patient accounts."
                    : "Sign in with a patient account to receive personalized triage."}
                </p>
                {!session && (
                  <Button
                    type="button"
                    render={<Link href="/login" />}
                    size="sm"
                    className="bg-teal-600 text-white hover:bg-teal-500"
                  >
                    Sign in
                    <ArrowRight aria-hidden="true" />
                  </Button>
                )}
              </div>
            )}

            <form
              onSubmit={(event) => void submitSymptoms(event)}
              className="flex items-center gap-2 rounded-2xl border border-slate-300 bg-white p-2 shadow-inner shadow-slate-900/5 transition focus-within:border-teal-500/60 focus-within:ring-2 focus-within:ring-teal-500/10 dark:border-slate-700 dark:bg-slate-900/80 dark:shadow-black/20 dark:focus-within:border-teal-400/50 dark:focus-within:ring-teal-400/10"
            >
              <label htmlFor="symptom-input" className="sr-only">
                Describe your symptoms
              </label>
              <Input
                ref={inputRef}
                id="symptom-input"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                maxLength={2000}
                placeholder="Describe what you’re feeling…"
                autoComplete="off"
                disabled={!canSend || isSubmitting}
                className="h-11 min-w-0 border-0 bg-transparent px-3 text-slate-900 shadow-none placeholder:text-slate-500 focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent dark:text-slate-100 dark:placeholder:text-slate-400"
              />
              <Button
                type="submit"
                aria-label="Send symptoms"
                disabled={
                  !canSend || isSubmitting || input.trim().length < 2
                }
                className="size-11 shrink-0 rounded-xl bg-teal-500 text-white shadow-lg shadow-teal-950/30 hover:bg-teal-400"
              >
                {isSubmitting ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="size-4" aria-hidden="true" />
                )}
              </Button>
            </form>

            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-600 dark:text-slate-400">Try:</span>
                {quickPrompts.map((prompt) => (
                  <Button
                    key={prompt}
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!canSend || isSubmitting}
                    onClick={() => choosePrompt(prompt)}
                    className="h-7 rounded-full border-slate-300 bg-white text-xs text-slate-700 hover:border-teal-500/40 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:border-teal-400/30 dark:hover:bg-teal-400/5 dark:hover:text-teal-100"
                  >
                    {prompt}
                  </Button>
                ))}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {input.length}/2000 · Avoid sharing identifying information.
              </p>
            </div>
          </CardContent>
        </Card>

        <p className="mx-auto mt-4 max-w-3xl text-center text-xs leading-5 text-slate-600 dark:text-slate-400">
          AI guidance is preliminary and may be incorrect. It is not a medical
          diagnosis, and it does not replace a qualified healthcare
          professional. If symptoms are severe or rapidly worsening, seek
          emergency care now.
        </p>
      </div>
    </main>
  );
}

function TriageResponseCard({ result }: { result: TriageResult }) {
  const urgent = result.severity === "URGENT";

  return (
    <Card
      className={`w-full rounded-2xl py-0 text-slate-900 dark:text-slate-100 ${
        urgent
          ? "border-rose-300 bg-gradient-to-br from-rose-50 to-white shadow-lg shadow-rose-950/10 dark:border-rose-400/30 dark:from-rose-950/50 dark:to-slate-900/90 dark:shadow-rose-950/20"
          : "border-slate-200 bg-gradient-to-br from-white to-slate-50 shadow-lg shadow-slate-950/5 dark:border-teal-300/15 dark:from-slate-800/90 dark:to-slate-900/90 dark:shadow-slate-950/20"
      }`}
    >
      <CardHeader className="flex flex-row items-start justify-between gap-3 px-4 pt-4 sm:px-5 sm:pt-5">
        <div className="flex items-center gap-2">
          <div           className="flex size-9 items-center justify-center rounded-xl border border-teal-500/20 bg-teal-50 text-teal-800 dark:border-teal-300/15 dark:bg-teal-300/10 dark:text-teal-200">
            <Stethoscope className="size-4" aria-hidden="true" />
          </div>
          <div>
            <CardTitle className="text-sm font-semibold">
              Preliminary triage
            </CardTitle>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              AI-generated guidance · Not a diagnosis
            </p>
          </div>
        </div>
        <Badge
          className={`shrink-0 ${severityStyles[result.severity]} ${
            urgent ? "animate-pulse motion-reduce:animate-none" : ""
          }`}
          aria-label={`Preliminary severity: ${result.severity.toLowerCase()}`}
        >
          {urgent && <AlertTriangle aria-hidden="true" />}
          {result.severity}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-4 px-4 pb-4 sm:px-5 sm:pb-5">
        {urgent && (
          <div
            role="alert"
            className="flex gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm leading-6 text-rose-900 dark:border-rose-300/25 dark:bg-rose-400/10 dark:text-rose-100"
          >
            <AlertTriangle
              className="mt-1 size-4 shrink-0 text-rose-700 dark:text-rose-300"
              aria-hidden="true"
            />
            <p>
              This preliminary result marks your symptoms as urgent. Follow the
              emergency guidance below and do not delay seeking care.
            </p>
          </div>
        )}

        <section className="flex flex-wrap items-center gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
            Recommended specialty
          </h3>
          <Badge className="border-teal-600/20 bg-teal-50 text-teal-800 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">
            {result.recommendedDepartment}
          </Badge>
        </section>

        <section>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
            Triage summary
          </h3>
          <p className="mt-1 text-sm leading-6 text-slate-800 dark:text-slate-200">
            {result.summary}
          </p>
        </section>

        <section className="rounded-xl border border-amber-300/50 bg-amber-50 p-3 dark:border-amber-300/15 dark:bg-amber-300/5">
          <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-amber-900 dark:text-amber-200">
            <ShieldAlert className="size-4" aria-hidden="true" />
            Precautionary advice
          </h3>
          <p className="mt-1.5 text-sm leading-6 text-slate-800 dark:text-slate-200">
            {result.immediateAdvice}
          </p>
        </section>

        <p className="text-xs leading-5 text-slate-600 dark:text-slate-400">{result.disclaimer}</p>

        <Button
          type="button"
          render={
            <Link
              href={`/doctors?department=${encodeURIComponent(result.recommendedDepartment)}`}
            />
          }
          onClick={(event: MouseEvent<HTMLButtonElement>) => {
            try {
              storeAiTriageSummary(result.summary);
            } catch {
              event.preventDefault();
              toast.error(
                "Could not securely carry the AI summary into booking. Please try again.",
              );
            }
          }}
          className={`w-full justify-between ${
            urgent
              ? "border border-rose-300 bg-rose-50 text-rose-900 hover:bg-rose-100 dark:border-rose-300/25 dark:bg-rose-400/10 dark:text-rose-100 dark:hover:bg-rose-400/15"
              : "bg-teal-600 text-white hover:bg-teal-500"
          }`}
        >
          <span>
            + Find &amp; Book {result.recommendedDepartment} Specialists
          </span>
          <ArrowRight aria-hidden="true" />
        </Button>
      </CardContent>
    </Card>
  );
}
