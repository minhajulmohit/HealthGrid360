"use client";

import {
  Suspense,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Info,
  LoaderCircle,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiFetchError } from "@/lib/api-client";
import { storeAiTriageSummary } from "@/lib/ai-triage";
import { getApiAccessToken, useSession } from "@/lib/auth-client";

const departmentEnum = z.enum([
  "Cardiology",
  "Neurology",
  "Pediatrics",
  "Dermatology",
  "Orthopedics",
  "General Medicine",
  "Obstetrics & Gynecology",
  "Ophthalmology",
  "Psychiatry",
  "Endocrinology",
]);

const triageDataSchema = z.object({
  responseType: z.literal("triage").optional(),
  userLanguage: z.enum(["bn", "en"]).optional(),
  conversationalMessage: z.string().optional(),
  recommendedDoctors: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        specialty: z.string().min(1),
        rating: z.number().optional(),
        location: z.string().optional(),
      }),
    )
    .max(2)
    .optional(),
  severity: z.enum(["LOW", "MODERATE", "URGENT"]),
  summary: z.string(),
  recommendedDepartment: departmentEnum,
  summaryAdvice: z.string().optional(),
  immediateAdvice: z.string(),
  disclaimer: z.string(),
});

const conversationalDataSchema = z.object({
  responseType: z.enum(["greeting", "off_topic"]),
  userLanguage: z.enum(["bn", "en"]),
  conversationalMessage: z.string(),
  disclaimer: z.string(),
});

const triageResponseSchema = z.object({
  success: z.literal(true),
  data: z.union([triageDataSchema, conversationalDataSchema]),
});

type TriageResult = z.infer<typeof triageDataSchema>;
type ConversationalResult = z.infer<typeof conversationalDataSchema>;
type TriageSeverity = TriageResult["severity"];

type ChatMessage =
  | {
      id: string;
      kind: "welcome" | "error" | "conversational";
      role: "assistant";
      text: string;
      userLanguage?: "bn" | "en";
      timestamp: string;
    }
  | {
      id: string;
      kind: "user";
      role: "user";
      text: string;
      timestamp: string;
    }
  | {
      id: string;
      kind: "triage";
      role: "assistant";
      result: TriageResult;
      timestamp: string;
    };

const QUICK_SYMPTOM_CHIPS = [
  "Fever & Chills",
  "মাথা ব্যথা ও জ্বর",
  "Chest Tightness",
  "Skin Rash",
] as const;

const SEVERITY_CONFIG: Record<
  TriageSeverity,
  {
    label: string;
    emoji: string;
    badgeClass: string;
    cardClass: string;
    dotClass: string;
    Icon: typeof CheckCircle2;
  }
> = {
  LOW: {
    label: "LOW",
    emoji: "🟢",
    badgeClass:
      "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300",
    cardClass:
      "border-emerald-200/80 bg-gradient-to-br from-emerald-50/70 via-white to-slate-50 dark:border-emerald-500/20 dark:from-emerald-950/25 dark:via-slate-900/80 dark:to-slate-950/90",
    dotClass: "bg-emerald-500 dark:bg-emerald-400",
    Icon: CheckCircle2,
  },
  MODERATE: {
    label: "MODERATE",
    emoji: "🟡",
    badgeClass:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300",
    cardClass:
      "border-amber-200/80 bg-gradient-to-br from-amber-50/70 via-white to-slate-50 dark:border-amber-500/25 dark:from-amber-950/25 dark:via-slate-900/80 dark:to-slate-950/90",
    dotClass: "bg-amber-500 dark:bg-amber-400",
    Icon: ShieldAlert,
  },
  URGENT: {
    label: "URGENT",
    emoji: "🔴",
    badgeClass:
      "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300",
    cardClass:
      "border-rose-200 bg-gradient-to-br from-rose-50/80 via-white to-slate-50 shadow-[0_0_28px_-14px_rgba(244,63,94,0.28)] dark:border-rose-500/35 dark:from-rose-950/35 dark:via-slate-900/85 dark:to-slate-950/95 dark:shadow-[0_0_32px_-12px_rgba(244,63,94,0.35)]",
    dotClass:
      "bg-rose-500 animate-pulse motion-reduce:animate-none dark:bg-rose-400",
    Icon: AlertTriangle,
  },
};

function formatTimestamp(): string {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date());
}

function createWelcomeMessage(): ChatMessage {
  return {
    id: "welcome-initial",
    kind: "welcome",
    role: "assistant",
    text: "Hello — I'm the HealthGrid 360 AI Health Assistant. Describe your symptoms or pick a quick chip below for preliminary triage guidance and specialist recommendations.",
    timestamp: "Now",
  };
}

function getReadableError(error: unknown): string {
  if (error instanceof ApiFetchError) return error.message;
  if (error instanceof Error) return error.message;
  return "Unable to reach the AI triage service. Please try again.";
}

async function readResponseError(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  if (
    typeof body === "object" &&
    body !== null &&
    "message" in body &&
    typeof body.message === "string"
  ) {
    return body.message;
  }
  return `AI triage request failed (${response.status}). Please try again.`;
}

async function postAiAssistant(requestBody: Record<string, unknown>) {
  const token = await getApiAccessToken();
  return fetch("/api/ai-assistant", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(requestBody),
  });
}

function TriageTypingSkeleton() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.2 }}
      role="status"
      aria-label="Analyzing symptoms with HealthGrid 360 AI"
      className="mr-auto flex w-full max-w-[92%] items-start gap-3 sm:max-w-[82%]"
    >
      <Avatar className="mt-0.5 size-8 shrink-0 border border-teal-200 bg-teal-50 dark:border-teal-400/25 dark:bg-teal-500/10">
        <AvatarFallback className="bg-transparent text-teal-700 dark:text-teal-300">
          <Bot className="size-4" aria-hidden="true" />
        </AvatarFallback>
      </Avatar>

      <div className="w-full space-y-3 rounded-2xl rounded-tl-sm border border-teal-200 bg-white/95 p-4 shadow-[0_0_24px_-12px_rgba(13,148,136,0.2)] backdrop-blur-xl dark:border-teal-500/20 dark:bg-slate-900/75 dark:shadow-[0_0_28px_-12px_rgba(45,212,191,0.28)]">
        <div className="flex items-center gap-2.5 text-xs font-medium text-teal-800 dark:text-teal-200">
          <span className="inline-flex items-center gap-1" aria-hidden="true">
            {[0, 1, 2].map((index) => (
              <motion.span
                key={index}
                className="size-1.5 rounded-full bg-teal-500 dark:bg-teal-300"
                animate={{ opacity: [0.3, 1, 0.3], scale: [0.85, 1.15, 0.85] }}
                transition={{
                  duration: 0.9,
                  repeat: Number.POSITIVE_INFINITY,
                  delay: index * 0.16,
                }}
              />
            ))}
          </span>
          <span>Evaluating symptoms &amp; matching department…</span>
        </div>
        <div className="space-y-2">
          <Skeleton className="h-4 w-3/4 bg-slate-200 dark:bg-slate-800/90" />
          <Skeleton className="h-4 w-full bg-slate-200/80 dark:bg-slate-800/75" />
          <Skeleton className="h-4 w-2/3 bg-slate-200/70 dark:bg-slate-800/60" />
        </div>
        <div className="flex items-center justify-between pt-1">
          <Skeleton className="h-6 w-28 rounded-full bg-slate-200 dark:bg-slate-800/80" />
          <Skeleton className="h-8 w-44 rounded-lg bg-slate-200 dark:bg-slate-800/80" />
        </div>
      </div>
    </motion.div>
  );
}

function isConversationalResult(
  data: TriageResult | ConversationalResult,
): data is ConversationalResult {
  return data.responseType === "greeting" || data.responseType === "off_topic";
}

function TriageRecommendationCard({ result }: { result: TriageResult }) {
  const severity = SEVERITY_CONFIG[result.severity];
  const SeverityIcon = severity.Icon;
  const isUrgent = result.severity === "URGENT";
  const isBengali = result.userLanguage === "bn";
  const advice = result.summaryAdvice || result.immediateAdvice;

  const specialistHref = `/doctors?department=${encodeURIComponent(
    result.recommendedDepartment,
  )}`;

  function handleNavigateToSpecialists(event: MouseEvent<HTMLButtonElement>) {
    try {
      storeAiTriageSummary(result.summary);
      toast.success(
        isBengali
          ? `${result.recommendedDepartment} বিভাগের ডাক্তারদের তালিকা দেখানো হচ্ছে।`
          : `Showing ${result.recommendedDepartment} specialists with your triage summary attached.`,
      );
    } catch {
      event.preventDefault();
      toast.error(
        isBengali
          ? "ট্রায়াজ সারসংক্ষেপ সংরক্ষণ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।"
          : "Could not attach your triage summary for booking. Please try again.",
      );
    }
  }

  return (
    <Card
      className={`w-full gap-0 rounded-2xl rounded-tl-sm border py-0 text-slate-900 backdrop-blur-xl dark:text-slate-100 ${severity.cardClass}`}
    >
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 border-b border-slate-200/80 px-4 py-3.5 dark:border-slate-800/80 sm:px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-400/20 dark:bg-teal-500/10 dark:text-teal-300">
            <Stethoscope className="size-4" aria-hidden="true" />
          </div>
          <div>
            <CardTitle className="text-sm font-semibold text-slate-900 dark:text-white">
              {isBengali
                ? "প্রাথমিক ট্রায়াজ মূল্যায়ন ও পরামর্শ"
                : "Triage Assessment & Recommendation"}
            </CardTitle>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {isBengali
                ? "প্রাথমিক এআই নির্দেশনা · চিকিৎসা নির্ণয় নয়"
                : "Preliminary AI guidance · Not a medical diagnosis"}
            </p>
          </div>
        </div>

        <Badge
          className={`gap-1.5 border px-2.5 py-1 text-[11px] font-semibold tracking-wider ${severity.badgeClass}`}
          aria-label={`Severity level: ${result.severity}`}
        >
          <span aria-hidden="true">{severity.emoji}</span>
          <SeverityIcon className="size-3" aria-hidden="true" />
          {severity.label}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-4 px-4 py-4 sm:px-5">
        {result.conversationalMessage && (
          <p className="text-sm leading-6 text-slate-800 dark:text-slate-200">
            {result.conversationalMessage}
          </p>
        )}

        {isUrgent && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-5 text-rose-900 dark:border-rose-500/35 dark:bg-rose-500/10 dark:text-rose-100"
          >
            <AlertTriangle
              className="mt-0.5 size-4 shrink-0 text-rose-600 dark:text-rose-300"
              aria-hidden="true"
            />
            <p>
              {isBengali
                ? "এই লক্ষণগুলোর জন্য জরুরি চিকিৎসা প্রয়োজন হতে পারে। অবস্থা গুরুতর বা দ্রুত অবনতি হলে অবিলম্বে নিকটস্থ জরুরি বিভাগে যোগাযোগ করুন।"
                : "These symptoms may require urgent medical attention. If severe or rapidly worsening, contact local emergency services immediately."}
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/90 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {isBengali ? "সুপারিশকৃত বিভাগ" : "Recommended Department"}
          </span>
          <Badge className="border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 dark:border-teal-400/30 dark:bg-teal-500/15 dark:text-teal-200">
            <Stethoscope className="size-3" aria-hidden="true" />
            {result.recommendedDepartment}
          </Badge>
        </div>

        {result.recommendedDoctors && (
          <section className="space-y-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {isBengali
                ? "যাচাইকৃত বিশেষজ্ঞ ডাক্তার"
                : "Verified specialist doctors"}
            </h3>
            {result.recommendedDoctors.length > 0 ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {result.recommendedDoctors.map((doctor) => (
                  <div
                    key={doctor.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white/80 p-3 dark:border-slate-800 dark:bg-slate-950/50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {doctor.name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {doctor.specialty}
                        {doctor.rating === undefined
                          ? ""
                          : ` · ★ ${doctor.rating.toFixed(1)}`}
                      </p>
                      {doctor.location && (
                        <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {doctor.location}
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      render={
                        <Link
                          href={`/doctors/${encodeURIComponent(doctor.id)}`}
                        />
                      }
                      onClick={(event: MouseEvent<HTMLButtonElement>) => {
                        try {
                          storeAiTriageSummary(result.summary);
                          toast.success(
                            isBengali
                              ? `${doctor.name}-এর প্রোফাইল খোলা হচ্ছে।`
                              : `Opening ${doctor.name}'s profile for booking.`,
                          );
                        } catch {
                          event.preventDefault();
                          toast.error(
                            isBengali
                              ? "ট্রায়াজ সারসংক্ষেপ সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।"
                              : "Could not attach the triage summary. Please try again.",
                          );
                        }
                      }}
                      className="h-9 w-full gap-2 rounded-lg bg-teal-600 text-xs font-semibold text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                    >
                      {isBengali ? "অ্যাপয়েন্টমেন্ট বুক করুন" : "Book Appointment"}
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs leading-5 text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                {isBengali
                  ? "এই বিভাগে বর্তমানে কোনো যাচাইকৃত ডাক্তার পাওয়া যায়নি।"
                  : "No verified doctors are currently listed for this department."}
              </p>
            )}
          </section>
        )}

        <div className="space-y-1.5">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {isBengali ? "লক্ষণ সারসংক্ষেপ" : "Assessment Summary"}
          </h3>
          <p className="text-sm leading-6 text-slate-800 dark:text-slate-200">
            {result.summary}
          </p>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 dark:border-amber-500/20 dark:bg-amber-500/5">
          <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-200">
            <ShieldAlert className="size-3.5" aria-hidden="true" />
            {isBengali
              ? "তাৎক্ষণিক সতর্কতামূলক পরামর্শ"
              : "Immediate Precautionary Advice"}
          </h3>
          <p className="mt-1 text-xs leading-5 text-amber-950/90 dark:text-slate-200">
            {advice}
          </p>
        </div>

        <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] leading-4 text-slate-500">
            {result.disclaimer}
          </p>
          <Button
            type="button"
            render={<Link href={specialistHref} />}
            onClick={handleNavigateToSpecialists}
            className={`h-9 shrink-0 gap-2 rounded-xl px-4 text-xs font-semibold transition ${
              isUrgent
                ? "border border-rose-300 bg-rose-600 text-white hover:bg-rose-500 dark:border-rose-400/35 dark:bg-rose-500/20 dark:text-rose-100 dark:hover:bg-rose-500/30"
                : "bg-teal-600 text-white shadow-sm shadow-teal-900/15 hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950 dark:shadow-teal-950/40 dark:hover:bg-teal-400"
            }`}
          >
            <span>
              {isBengali
                ? "সাজেস্টকৃত ডাক্তার খুঁজুন"
                : "Find Recommended Specialists"}
            </span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function AiAssistantChatInner() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const promptParam = searchParams.get("prompt")?.trim() || null;

  const { data: session, isPending: sessionPending } = useSession();
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    createWelcomeMessage(),
  ]);
  const [input, setInput] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const inFlightRef = useRef(false);
  const messageIdRef = useRef(1);
  const autoPromptHandledRef = useRef(false);

  const isPatient = session?.user.role === "PATIENT";
  const canSubmit = isPatient && !sessionPending;

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (container) {
      container.scrollTo({
        top: container.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [messages, isSubmitting]);

  useEffect(() => {
    if (!isSubmitting && canSubmit) {
      textareaRef.current?.focus();
    }
  }, [isSubmitting, canSubmit]);

  useEffect(() => {
    if (!canSubmit || !promptParam || promptParam.length < 2) return;
    if (autoPromptHandledRef.current === true) return;

    const timer = window.setTimeout(() => {
      if (autoPromptHandledRef.current) return;
      autoPromptHandledRef.current = true;
      const params = new URLSearchParams(searchParams.toString());
      params.delete("prompt");
      const nextSearch = params.toString();
      router.replace(
        `${pathname || "/dashboard/patient/ai-assistant"}${nextSearch ? `?${nextSearch}` : ""}`,
      );
      void sendSymptoms(promptParam);
    }, 50);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canSubmit, promptParam]);

  async function sendSymptoms(rawText: string) {
    const symptoms = rawText.trim();
    if (symptoms.length < 2) {
      toast.error("Please enter at least 2 characters describing your symptoms.");
      return;
    }
    if (inFlightRef.current) return;

    if (!session) {
      toast.error("Please sign in with a patient account to run AI triage.");
      return;
    }
    if (session.user.role !== "PATIENT") {
      toast.error("AI Health Assistant is available to patient accounts.");
      return;
    }

    inFlightRef.current = true;
    setIsSubmitting(true);
    setInput("");

    const userMessage: ChatMessage = {
      id: `msg-${messageIdRef.current++}`,
      kind: "user",
      role: "user",
      text: symptoms,
      timestamp: formatTimestamp(),
    };
    setMessages((prev) => [...prev, userMessage]);

    const recentHistory = messages
      .filter((m) => m.kind !== "welcome" && m.kind !== "error")
      .slice(-6)
      .map((m) => ({
        role: m.role,
        text:
          m.kind === "triage"
            ? m.result.conversationalMessage || m.result.summary
            : m.text,
      }));

    try {
      const requestBody =
        recentHistory.length > 0
          ? { symptoms, history: recentHistory }
          : { symptoms };

      let response = await postAiAssistant(requestBody);

      if (!response.ok) {
        const errorText = await readResponseError(response);
        if (recentHistory.length > 0 && errorText.includes("history")) {
          response = await postAiAssistant({ symptoms });
          if (!response.ok) {
            throw new Error(await readResponseError(response));
          }
        } else {
          throw new Error(errorText);
        }
      }

      const payload: unknown = await response.json();
      const parsed = triageResponseSchema.safeParse(payload);
      if (!parsed.success) {
        throw new Error(
          "The AI triage service returned an unexpected response format.",
        );
      }

      const data = parsed.data.data;
      if (isConversationalResult(data)) {
        setMessages((prev) => [
          ...prev,
          {
            id: `msg-${messageIdRef.current++}`,
            kind: "conversational",
            role: "assistant",
            text: data.conversationalMessage,
            userLanguage: data.userLanguage,
            timestamp: formatTimestamp(),
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `msg-${messageIdRef.current++}`,
            kind: "triage",
            role: "assistant",
            result: data,
            timestamp: formatTimestamp(),
          },
        ]);
      }
    } catch (error) {
      const message = getReadableError(error);
      toast.error(message);
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-${messageIdRef.current++}`,
          kind: "error",
          role: "assistant",
          text: `I couldn't complete your triage request right now. ${message}`,
          timestamp: formatTimestamp(),
        },
      ]);
    } finally {
      inFlightRef.current = false;
      setIsSubmitting(false);
    }
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendSymptoms(input);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!isSubmitting && canSubmit && input.trim().length >= 2) {
        void sendSymptoms(input);
      }
    }
  }

  function handleQuickChipClick(symptom: string) {
    if (isSubmitting) return;
    setInput(symptom);
    if (!canSubmit) {
      toast.info("Sign in with a patient account to analyze this symptom.");
      return;
    }
    void sendSymptoms(symptom);
  }

  function handleResetConversation() {
    if (isSubmitting) return;
    setMessages([createWelcomeMessage()]);
    setInput("");
    toast.success("Conversation cleared.");
    textareaRef.current?.focus();
  }

  const userInitials =
    session?.user.name
      ?.trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "PT";

  return (
    <div className="relative mx-auto flex h-[calc(100dvh-5rem)] w-full max-w-7xl flex-col gap-3 overflow-hidden px-3 py-3 sm:px-5 sm:py-4 lg:grid lg:grid-cols-[19rem_1fr] lg:gap-5 lg:px-6">
      {/* Subtle Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute -left-24 top-12 size-80 rounded-full bg-teal-400/10 blur-3xl dark:bg-teal-500/10" />
        <div className="absolute -right-24 bottom-8 size-80 rounded-full bg-cyan-400/10 blur-3xl dark:bg-indigo-500/10" />
      </div>

      {/* Left Sidebar (Desktop) / Compact Top Header (Mobile) */}
      <aside className="flex shrink-0 flex-col gap-2.5 lg:h-full lg:justify-between lg:overflow-y-auto lg:rounded-3xl lg:border lg:border-slate-200 lg:bg-white/90 lg:p-4 lg:backdrop-blur-xl lg:dark:border-slate-800 lg:dark:bg-slate-900/60">
        <div className="space-y-3">
          {/* Header */}
          <header className="flex items-center justify-between gap-2 lg:flex-col lg:items-start">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="border border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-400/25 dark:bg-teal-500/10 dark:text-teal-200">
                <Sparkles className="size-3" aria-hidden="true" />
                HealthGrid 360 AI Triage
              </Badge>
              <h1 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white sm:text-xl lg:w-full">
                AI Health Assistant
              </h1>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSubmitting || messages.length <= 1}
              onClick={handleResetConversation}
              className="h-8 shrink-0 border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white lg:hidden"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              New chat
            </Button>
          </header>

          {/* 1. Medical Safety Disclaimer Banner */}
          <Alert
            variant="info"
            className="py-2 shadow-sm shadow-sky-900/5 dark:border-slate-800 dark:bg-slate-950/60 dark:backdrop-blur-xl dark:shadow-[0_0_24px_-12px_rgba(56,189,248,0.28)]"
          >
            <Info className="size-4" aria-hidden="true" />
            <AlertTitle className="text-xs font-semibold text-sky-900 dark:text-sky-200">
              Medical Safety Disclaimer
            </AlertTitle>
            <AlertDescription className="text-[11px] leading-4 text-sky-900/80 dark:text-slate-300">
              HealthGrid 360 AI Assistant provides preliminary triage guidance
              only and is not a substitute for professional diagnosis or
              emergency care.
            </AlertDescription>
          </Alert>

          {/* Desktop Quick Symptom Chips in Sidebar */}
          <div className="hidden space-y-2 pt-1 lg:block">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Quick Suggestions
            </p>
            <div
              aria-label="Quick symptom suggestions"
              className="flex flex-wrap gap-2"
            >
              {QUICK_SYMPTOM_CHIPS.map((symptom) => (
                <Button
                  key={symptom}
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSubmitting || sessionPending}
                  onClick={() => handleQuickChipClick(symptom)}
                  className="h-7 rounded-full border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:border-teal-400 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700/90 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:border-teal-400/50 dark:hover:bg-teal-500/10 dark:hover:text-teal-200"
                >
                  {symptom}
                </Button>
              ))}
            </div>
          </div>
        </div>

        {/* Desktop Sidebar Footer: New Conversation */}
        <div className="hidden space-y-2.5 border-t border-slate-200 pt-3 dark:border-slate-800 lg:block">
          <p className="text-[11px] leading-4 text-slate-500 dark:text-slate-400">
            Supports English &amp; বাংলা. Ask naturally or describe symptoms for
            specialist routing.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isSubmitting || messages.length <= 1}
            onClick={handleResetConversation}
            className="h-9 w-full justify-center border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            New conversation
          </Button>
        </div>
      </aside>

      {/* Right Main Panel: Full-Height Interactive AI Chat Container */}
      <Card className="flex min-h-0 flex-1 flex-col gap-0 overflow-hidden rounded-3xl border border-slate-200 bg-white/90 py-0 text-slate-900 shadow-xl shadow-slate-900/5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100 dark:shadow-2xl dark:shadow-black/40 lg:h-full">
        <CardHeader className="flex shrink-0 flex-row items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/90 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/50 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar className="size-8 border border-teal-200 bg-teal-50 dark:border-teal-400/25 dark:bg-teal-500/10">
              <AvatarFallback className="bg-transparent text-teal-700 dark:text-teal-300">
                <Bot className="size-4" aria-hidden="true" />
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <CardTitle className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                HealthGrid 360 AI Assistant
              </CardTitle>
              <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)] dark:bg-emerald-400 dark:shadow-[0_0_8px_rgba(52,211,153,0.85)]"
                />
                Ready for preliminary symptom triage
              </p>
            </div>
          </div>

          <Badge className="hidden border border-slate-200 bg-white text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-400 sm:inline-flex">
            {messages.length - 1}{" "}
            {messages.length - 1 === 1 ? "message" : "messages"}
          </Badge>
        </CardHeader>

        {/* Scrollable Chat History */}
        <div
          ref={scrollContainerRef}
          role="region"
          aria-label="AI Triage conversation history"
          tabIndex={0}
          className="min-h-0 flex-1 overflow-y-auto bg-gradient-to-b from-slate-50/40 to-white px-4 py-4 dark:from-transparent dark:to-transparent sm:px-6"
        >
          <div
            aria-live="polite"
            aria-relevant="additions text"
            className="mx-auto flex w-full max-w-4xl flex-col gap-5"
          >
            {messages.map((message) => (
              <motion.div
                key={message.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                className={
                  message.role === "user"
                    ? "ml-auto flex max-w-[88%] items-start gap-2.5 sm:max-w-[78%]"
                    : "mr-auto flex w-full max-w-[96%] items-start gap-2.5 sm:max-w-[90%]"
                }
              >
                {message.role === "assistant" && (
                  <Avatar className="mt-0.5 size-8 shrink-0 border border-teal-200 bg-teal-50 dark:border-teal-400/25 dark:bg-teal-500/10">
                    <AvatarFallback className="bg-transparent text-teal-700 dark:text-teal-300">
                      <Bot className="size-4" aria-hidden="true" />
                    </AvatarFallback>
                  </Avatar>
                )}

                {message.kind === "user" ? (
                  <>
                    <div className="space-y-1">
                      <div className="rounded-2xl rounded-tr-sm border border-teal-200 bg-gradient-to-br from-teal-50 to-cyan-50 px-4 py-3 text-sm leading-6 whitespace-pre-wrap text-slate-900 shadow-sm shadow-teal-900/5 dark:border-teal-400/25 dark:from-teal-500/20 dark:to-indigo-500/15 dark:text-slate-100 dark:shadow-lg dark:shadow-black/20">
                        {message.text}
                      </div>
                      <p className="text-right text-[10px] text-slate-500">
                        You · {message.timestamp}
                      </p>
                    </div>
                    <Avatar className="mt-0.5 size-8 shrink-0 border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
                      {session?.user.image && (
                        <AvatarImage
                          src={session.user.image}
                          alt=""
                          referrerPolicy="no-referrer"
                        />
                      )}
                      <AvatarFallback className="bg-transparent text-[10px] font-semibold text-slate-700 dark:text-slate-200">
                        {userInitials || <UserRound className="size-4" />}
                      </AvatarFallback>
                    </Avatar>
                  </>
                ) : message.kind === "triage" ? (
                  <div className="w-full space-y-1">
                    <TriageRecommendationCard result={message.result} />
                    <p className="pl-1 text-[10px] text-slate-500">
                      HealthGrid 360 AI · {message.timestamp}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div
                      className={`rounded-2xl rounded-tl-sm border px-4 py-3 text-sm leading-6 whitespace-pre-wrap ${
                        message.kind === "error"
                          ? "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-100"
                          : "border-slate-200 bg-slate-100/90 text-slate-800 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-200 dark:backdrop-blur-xl"
                      }`}
                    >
                      {message.kind === "error" && (
                        <AlertTriangle
                          className="mr-2 inline size-4 text-rose-600 dark:text-rose-300"
                          aria-hidden="true"
                        />
                      )}
                      {message.text}
                    </div>
                    <p className="pl-1 text-[10px] text-slate-500">
                      HealthGrid 360 AI · {message.timestamp}
                    </p>
                  </div>
                )}
              </motion.div>
            ))}

            <AnimatePresence>
              {isSubmitting && <TriageTypingSkeleton />}
            </AnimatePresence>

          </div>
        </div>

        {/* Bottom Composer: Chips + Auto-Submit Textarea */}
        <CardContent className="shrink-0 space-y-2.5 border-t border-slate-200 bg-slate-50/85 p-3.5 dark:border-slate-800 dark:bg-slate-950/60 sm:p-4">
          {!sessionPending && !isPatient && (
            <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-500/25 dark:bg-amber-500/10 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-amber-900 dark:text-amber-100">
                {session
                  ? "AI symptom triage is restricted to patient accounts."
                  : "Sign in with a patient account to start an AI triage conversation."}
              </p>
              {!session && (
                <Button
                  type="button"
                  render={<Link href="/login" />}
                  size="sm"
                  className="bg-teal-600 text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                >
                  Sign in
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Button>
              )}
            </div>
          )}

          {/* 2. Quick Symptom Suggestion Chips (Mobile/Tablet; Desktop uses Sidebar) */}
          <div
            aria-label="Quick symptom suggestions"
            className="flex items-center gap-2 overflow-x-auto pb-1 lg:hidden"
          >
            {QUICK_SYMPTOM_CHIPS.map((symptom) => (
              <Button
                key={symptom}
                type="button"
                variant="outline"
                size="sm"
                disabled={isSubmitting || sessionPending}
                onClick={() => handleQuickChipClick(symptom)}
                className="h-7 shrink-0 rounded-full border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:border-teal-400 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700/90 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:border-teal-400/50 dark:hover:bg-teal-500/10 dark:hover:text-teal-200"
              >
                {symptom}
              </Button>
            ))}
          </div>

          {/* 5. Input Textarea + Send Button */}
          <form
            onSubmit={handleFormSubmit}
            className="flex items-end gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-inner shadow-slate-900/5 transition focus-within:border-teal-500/60 focus-within:ring-2 focus-within:ring-teal-500/10 dark:border-slate-800 dark:bg-slate-900/90 dark:shadow-black/30 dark:focus-within:border-teal-400/50 dark:focus-within:ring-teal-400/15"
          >
            <label htmlFor="ai-triage-textarea" className="sr-only">
              Describe your symptoms
            </label>
            <textarea
              ref={textareaRef}
              id="ai-triage-textarea"
              rows={1}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              maxLength={2000}
              disabled={!canSubmit || isSubmitting}
              placeholder="Describe your symptoms or say hi (English / বাংলা)… Enter to send"
              className="max-h-32 min-h-[2.5rem] flex-1 resize-none bg-transparent px-2.5 py-2 text-sm leading-6 text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
            <Button
              type="submit"
              aria-label="Send symptoms for triage"
              disabled={!canSubmit || isSubmitting || input.trim().length < 2}
              className="size-10 shrink-0 rounded-xl bg-teal-600 text-white shadow-sm shadow-teal-900/20 transition hover:bg-teal-500 disabled:bg-slate-200 disabled:text-slate-400 dark:bg-teal-500 dark:text-slate-950 dark:shadow-teal-950/40 dark:hover:bg-teal-400 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
            >
              {isSubmitting ? (
                <LoaderCircle
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Send className="size-4" aria-hidden="true" />
              )}
            </Button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-500">
            <span>Enter to send · Shift+Enter for newline</span>
            <span className="tabular-nums">{input.length}/2000</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export function AiAssistantChat() {
  return (
    <Suspense fallback={null}>
      <AiAssistantChatInner />
    </Suspense>
  );
}
