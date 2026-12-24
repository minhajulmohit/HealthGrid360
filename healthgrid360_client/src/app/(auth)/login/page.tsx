"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Bot,
  Eye,
  EyeOff,
  HeartPulse,
  LoaderCircle,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Users,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { authClient, signIn, useSession } from "@/lib/auth-client";
import { getDashboardHomePath } from "@/lib/dashboard-routes";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(6, "Password must be at least 6 characters."),
  rememberMe: z.boolean(),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const platformHighlights = [
  { value: "10k+", label: "Patients", Icon: Users },
  { value: "24/7", label: "AI Triage", Icon: Bot },
  { value: "Verified", label: "Doctors", Icon: Stethoscope },
];

function getDashboardPath(role: string) {
  switch (role) {
    case "PATIENT":
      return "/dashboard/patient";
    case "OPERATOR":
      return "/dashboard/operator";
    case "ADMIN":
      return "/dashboard/admin";
    default:
      return null;
  }
}

function AuthLoadingScreen({ message }: { message: string }) {
  return (
    <main
      role="status"
      aria-live="polite"
      className="flex min-h-[60vh] flex-1 flex-col items-center justify-center gap-4 bg-slate-50 px-4 text-slate-900 dark:bg-slate-950 dark:text-slate-100"
    >
      <LoaderCircle
        className="size-8 animate-spin text-teal-600 dark:text-teal-400"
        aria-hidden="true"
      />
      <p className="text-sm text-slate-500 dark:text-slate-400">{message}</p>
    </main>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const { data: session, isPending: isSessionPending } = useSession();
  const prefersReducedMotion = useReducedMotion();
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (isSessionPending || !session) return;
    const dashboardPath = getDashboardHomePath(session.user.role);
    if (dashboardPath) router.replace(dashboardPath);
  }, [isSessionPending, router, session]);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const {
    register,
    handleSubmit,
    clearErrors,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
      rememberMe: true,
    },
  });

  async function onSubmit(values: LoginFormValues) {
    if (isSessionPending || session || isSubmitting || isGoogleLoading) return;

    clearErrors("root.server");

    try {
      const { data, error } = await signIn.email({
        email: values.email,
        password: values.password,
        rememberMe: values.rememberMe,
      });

      if (error) {
        const message = error.message || "Invalid email or password.";
        setError("root.server", { type: "server", message });
        toast.error(message);
        return;
      }

      if (!data) {
        const message = "We could not confirm your sign-in. Please try again.";
        setError("root.server", { type: "server", message });
        toast.error(message);
        return;
      }

      const dashboardPath = getDashboardPath(data.user.role);
      if (!dashboardPath) {
        const message =
          "Your account role is not recognized. Please contact support.";
        setError("root.server", { type: "server", message });
        toast.error(message);
        return;
      }

      toast.success("Welcome back to HealthGrid 360.");
      router.replace(dashboardPath);
    } catch (error) {
      console.error("Login failed", error);
      const message = "Unable to sign in right now. Please try again.";
      setError("root.server", { type: "server", message });
      toast.error(message);
    }
  }

  async function onGoogleSignIn() {
    if (isSessionPending || session || isSubmitting || isGoogleLoading) return;

    setIsGoogleLoading(true);

    try {
      const { error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/callback",
      });

      if (error) {
        toast.error(error.message || "Unable to sign in with Google.");
      }
    } catch (error) {
      console.error("Google sign-in failed", error);
      toast.error("Unable to sign in with Google. Please try again.");
    } finally {
      setIsGoogleLoading(false);
    }
  }

  if (isSessionPending || session) {
    return (
      <AuthLoadingScreen
        message={
          isSessionPending
            ? "Checking your session..."
            : "Redirecting to your dashboard..."
        }
      />
    );
  }

  return (
    <main className="relative isolate flex flex-1 items-center justify-center overflow-hidden bg-slate-50 px-4 py-10 dark:bg-slate-950 sm:px-6 lg:py-14">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-36 top-12 -z-10 size-[30rem] rounded-full bg-teal-500/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 -right-32 -z-10 size-[32rem] rounded-full bg-cyan-500/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-40 dark:opacity-20"
        style={{
          backgroundImage:
            "radial-gradient(rgba(15,118,110,.18) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
          maskImage:
            "linear-gradient(to bottom, transparent, black 15%, black 85%, transparent)",
        }}
      />

      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: "easeOut" }}
        className="w-full max-w-6xl"
      >
        <Card className="grid overflow-hidden rounded-[2rem] border border-white/80 bg-white/75 py-0 shadow-2xl shadow-teal-950/10 backdrop-blur-2xl dark:border-slate-700/80 dark:bg-slate-900/75 lg:grid-cols-[0.9fr_1.1fr]">
          <section className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-teal-800 via-teal-700 to-cyan-700 p-7 text-white sm:p-10 lg:p-12">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-20 top-28 size-64 rounded-full border border-white/10"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-8 top-40 size-40 rounded-full border border-white/10"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-28 -left-24 size-72 rounded-full bg-cyan-300/10 blur-2xl"
            />

            <div className="relative">
              <Link
                href="/"
                aria-label="HealthGrid 360 home"
                className="inline-flex items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-4 focus-visible:ring-offset-teal-800"
              >
                <span className="flex size-11 items-center justify-center rounded-2xl border border-white/20 bg-white/10 shadow-inner shadow-white/10">
                  <HeartPulse className="size-6" aria-hidden="true" />
                </span>
                <span className="text-lg font-bold tracking-tight">
                  HealthGrid <span className="text-cyan-200">360</span>
                </span>
              </Link>

              <Badge className="mt-12 h-auto gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-teal-50 hover:bg-white/10">
                <Sparkles className="size-3.5" aria-hidden="true" />
                Your care, connected
              </Badge>
              <h1 className="mt-5 max-w-md text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
                Welcome Back to HealthGrid 360
              </h1>
              <p className="mt-4 max-w-md text-sm leading-6 text-teal-50/90 sm:text-base">
                Continue your health journey with trusted specialists and
                thoughtful, technology-enabled care.
              </p>

              <div className="mt-9 grid max-w-md grid-cols-3 gap-3">
                {platformHighlights.map(({ value, label, Icon }) => (
                  <div
                    key={label}
                    className="rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur-md sm:p-4"
                  >
                    <Icon
                      className="size-5 text-cyan-100"
                      aria-hidden="true"
                    />
                    <p className="mt-3 text-lg font-bold tracking-tight sm:text-xl">
                      {value}
                    </p>
                    <p className="mt-0.5 text-[11px] text-teal-50/80 sm:text-xs">
                      {label}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="relative mt-10 inline-flex w-fit items-center gap-3 rounded-2xl border border-white/20 bg-white/10 p-4 shadow-lg shadow-teal-950/10 backdrop-blur-md">
              <span className="flex size-10 items-center justify-center rounded-xl bg-white/15 text-cyan-100">
                <ShieldCheck className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold">Your health data matters</p>
                <p className="mt-0.5 text-xs text-teal-50/80">
                  HIPAA-aligned security practices
                </p>
              </div>
            </div>
          </section>

          <section className="p-6 sm:p-10 lg:p-12">
            <div className="mx-auto max-w-lg">
              <div className="mb-8">
                <p className="text-sm font-semibold text-teal-700 dark:text-teal-300">
                  Welcome back
                </p>
                <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl">
                  Sign in to your account
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">
                  Enter your details to securely continue.
                </p>
              </div>

              <form
                onSubmit={handleSubmit(onSubmit)}
                noValidate
                className="space-y-5"
              >
                {errors.root?.server?.message && (
                  <p
                    role="alert"
                    aria-live="assertive"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300"
                  >
                    {errors.root.server.message}
                  </p>
                )}

                <div>
                  <label
                    htmlFor="email"
                    className="mb-1.5 block text-sm font-medium text-slate-800 dark:text-slate-200"
                  >
                    Email address
                  </label>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      aria-invalid={Boolean(errors.email)}
                      aria-describedby={errors.email ? "email-error" : undefined}
                      {...register("email")}
                      className="h-12 w-full rounded-xl border border-slate-200 bg-white/70 pl-10 pr-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15 aria-invalid:border-rose-500 dark:border-slate-700 dark:bg-slate-950/40 dark:text-white dark:placeholder:text-slate-500"
                    />
                  </div>
                  {errors.email?.message && (
                    <p
                      id="email-error"
                      className="mt-1.5 text-xs text-rose-600"
                      role="alert"
                    >
                      {errors.email.message}
                    </p>
                  )}
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <label
                      htmlFor="password"
                      className="text-sm font-medium text-slate-800 dark:text-slate-200"
                    >
                      Password
                    </label>
                    <Link
                      href="/forgot-password"
                      className="rounded-sm text-xs font-semibold text-teal-700 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:text-teal-300"
                    >
                      Forgot Password?
                    </Link>
                  </div>
                  <div className="relative">
                    <LockKeyhole
                      className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      aria-invalid={Boolean(errors.password)}
                      aria-describedby={
                        errors.password ? "password-error" : undefined
                      }
                      {...register("password")}
                      className="h-12 w-full rounded-xl border border-slate-200 bg-white/70 pl-10 pr-11 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15 aria-invalid:border-rose-500 dark:border-slate-700 dark:bg-slate-950/40 dark:text-white dark:placeholder:text-slate-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((visible) => !visible)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 hover:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:text-slate-400 dark:hover:text-teal-300"
                    >
                      {showPassword ? (
                        <EyeOff className="size-4" aria-hidden="true" />
                      ) : (
                        <Eye className="size-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {errors.password?.message && (
                    <p
                      id="password-error"
                      className="mt-1.5 text-xs text-rose-600"
                      role="alert"
                    >
                      {errors.password.message}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between">
                  <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-600 dark:text-slate-400">
                    <input
                      type="checkbox"
                      {...register("rememberMe")}
                      className="size-4 rounded border-slate-300 accent-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 dark:border-slate-600 dark:bg-slate-900"
                    />
                    Remember me
                  </label>
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <LockKeyhole className="size-3.5" aria-hidden="true" />
                    Secure sign-in
                  </span>
                </div>

                <Button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    isGoogleLoading ||
                    isSessionPending ||
                    Boolean(session)
                  }
                  className="h-12 w-full gap-2 rounded-xl bg-gradient-to-r from-teal-700 to-cyan-600 text-sm font-semibold text-white shadow-lg shadow-teal-700/20 transition hover:-translate-y-0.5 hover:from-teal-800 hover:to-cyan-700 hover:shadow-teal-700/30 disabled:translate-y-0 disabled:shadow-none"
                >
                  {isSubmitting ? (
                    <>
                      <LoaderCircle
                        className="size-4 animate-spin"
                        aria-hidden="true"
                      />
                      Signing in...
                    </>
                  ) : (
                    <>
                      Sign in
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </>
                  )}
                </Button>

                <div className="relative py-1 text-center">
                  <span className="absolute inset-x-0 top-1/2 border-t border-slate-200 dark:border-slate-700" />
                  <span className="relative bg-white px-3 text-xs text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                    or continue with
                  </span>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  onClick={onGoogleSignIn}
                  disabled={
                    isSubmitting ||
                    isGoogleLoading ||
                    isSessionPending ||
                    Boolean(session)
                  }
                  className="h-12 w-full gap-3 rounded-xl border-slate-300 bg-white/70 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950/40 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  {isGoogleLoading ? (
                    <LoaderCircle
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="text-lg font-bold text-[#4285F4]"
                    >
                      G
                    </span>
                  )}
                  Continue with Google
                </Button>
              </form>

              <p className="mt-7 text-center text-sm text-slate-600 dark:text-slate-400">
                Don&apos;t have an account?{" "}
                <Link
                  href="/register"
                  className="font-semibold text-teal-700 underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:text-teal-300"
                >
                  Sign up
                </Link>
              </p>
            </div>
          </section>
        </Card>
      </motion.div>
    </main>
  );
}
