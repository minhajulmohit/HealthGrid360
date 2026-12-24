"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Camera,
  Check,
  Eye,
  EyeOff,
  HeartPulse,
  LoaderCircle,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserRound,
} from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { apiFetch } from "@/lib/api-client";
import { authClient, signUp, useSession } from "@/lib/auth-client";
import { getDashboardHomePath } from "@/lib/dashboard-routes";

const registerSchema = z
  .object({
    role: z.enum(["PATIENT", "OPERATOR"]),
    fullName: z.string().trim().min(3, "Name must be at least 3 characters."),
    email: z.string().trim().email("Enter a valid email address."),
    password: z
      .string()
      .min(6, "Password must be at least 6 characters.")
      .regex(/[A-Z]/, "Include at least one uppercase letter.")
      .regex(/[a-z]/, "Include at least one lowercase letter."),
    confirmPassword: z.string(),
    acceptTerms: z.boolean().refine((accepted) => accepted, {
      message: "You must agree to the terms to create an account.",
    }),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

const accountTypes = [
  {
    value: "PATIENT",
    label: "Patient",
    description: "Find care and manage appointments",
    Icon: UserRound,
  },
  {
    value: "OPERATOR",
    label: "Medical staff",
    description: "Doctor or healthcare professional",
    Icon: Stethoscope,
  },
] as const;

const careFeatures = [
  "Book appointments with trusted specialists",
  "Connect with doctors through secure telehealth",
  "Get AI-assisted guidance whenever you need it",
];

async function getResponseMessage(response: Response, fallback: string) {
  const body: unknown = await response.json().catch(() => null);
  if (
    typeof body === "object" &&
    body !== null &&
    "message" in body &&
    typeof body.message === "string"
  ) {
    return body.message;
  }
  return fallback;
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

export default function RegisterPage() {
  const router = useRouter();
  const { data: session, isPending: isSessionPending } = useSession();
  const prefersReducedMotion = useReducedMotion();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [profilePhoto, setProfilePhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [accountCreated, setAccountCreated] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [registeredRole, setRegisteredRole] = useState<
    RegisterFormValues["role"] | null
  >(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const photoPreviewRef = useRef<string | null>(null);
  const {
    register,
    handleSubmit,
    getValues,
    setError,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      role: "PATIENT",
      fullName: "",
      email: "",
      password: "",
      confirmPassword: "",
      acceptTerms: false,
    },
  });
  const selectedRole = useWatch({ control, name: "role" });

  useEffect(() => {
    if (isSessionPending || !session) return;
    const dashboardPath = getDashboardHomePath(session.user.role);
    if (dashboardPath) router.replace(dashboardPath);
  }, [isSessionPending, router, session]);

  useEffect(
    () => () => {
      if (photoPreviewRef.current) {
        URL.revokeObjectURL(photoPreviewRef.current);
      }
    },
    [],
  );

  function handlePhotoSelection(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setPhotoError("Choose a JPEG, PNG, or WebP photo.");
      setProfilePhoto(null);
      setPhotoPreview("");
      if (photoPreviewRef.current) {
        URL.revokeObjectURL(photoPreviewRef.current);
        photoPreviewRef.current = null;
      }
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setPhotoError("Your photo must be 5 MB or smaller.");
      setProfilePhoto(null);
      setPhotoPreview("");
      if (photoPreviewRef.current) {
        URL.revokeObjectURL(photoPreviewRef.current);
        photoPreviewRef.current = null;
      }
      return;
    }

    if (photoPreviewRef.current) {
      URL.revokeObjectURL(photoPreviewRef.current);
    }
    const previewUrl = URL.createObjectURL(file);
    photoPreviewRef.current = previewUrl;
    setProfilePhoto(file);
    setPhotoPreview(previewUrl);
    setPhotoError("");
  }

  async function uploadProfilePhoto(
    file: File,
    role: RegisterFormValues["role"],
  ) {
    const formData = new FormData();
    formData.append("image", file);

    const uploadResponse = await apiFetch("/api/upload", {
      method: "POST",
      body: formData,
    });
    if (!uploadResponse.ok) {
      throw new Error(
        await getResponseMessage(uploadResponse, "Photo upload failed."),
      );
    }

    const uploadResult: unknown = await uploadResponse.json();
    if (
      typeof uploadResult !== "object" ||
      uploadResult === null ||
      !("imageUrl" in uploadResult) ||
      typeof uploadResult.imageUrl !== "string"
    ) {
      throw new Error("The photo upload service returned an invalid response.");
    }

    const profileResponse = await apiFetch("/api/users/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: uploadResult.imageUrl }),
    });
    if (!profileResponse.ok) {
      throw new Error(
        await getResponseMessage(
          profileResponse,
          "Could not save your profile photo.",
        ),
      );
    }

    try {
      const { error } = await authClient.updateUser({
        image: uploadResult.imageUrl,
      });
      if (error) {
        throw new Error(error.message || "Could not sync your account photo.");
      }
      toast.success("Your HealthGrid 360 account is ready.");
    } catch (error) {
      console.error("Syncing the registered profile photo failed", error);
      toast.warning(
        "Your photo was saved. It may take a moment to appear on your account.",
      );
    }

    router.push(
      role === "PATIENT" ? "/dashboard/patient" : "/dashboard/operator",
    );
  }

  async function onSubmit(values: RegisterFormValues) {
    if (isSessionPending || session || isSubmitting || isGoogleLoading) return;

    if (accountCreated) {
      if (!profilePhoto) {
        router.push(
          (registeredRole ?? values.role) === "PATIENT"
            ? "/dashboard/patient"
            : "/dashboard/operator",
        );
        return;
      }
      try {
        await uploadProfilePhoto(profilePhoto, registeredRole ?? values.role);
      } catch (error) {
        toast.error(
          error instanceof Error
            ? `Your account was created, but the photo could not be saved: ${error.message}`
            : "Your account was created, but the photo could not be saved. Try again.",
        );
      }
      return;
    }

    let signUpError: string | null = null;
    try {
      const { error } = await signUp.email({
        email: values.email,
        password: values.password,
        name: values.fullName,
        role: values.role,
      });

      if (error) {
        signUpError = error.message || "Unable to create your account.";
      } else {
        setRegisteredRole(values.role);
        setAccountCreated(true);
      }
    } catch (error) {
      console.error("Registration failed", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to create your account. Please try again.",
      );
      return;
    }

    if (signUpError) {
      toast.error(signUpError);
      return;
    }

    if (!profilePhoto) {
      toast.success("Your HealthGrid 360 account is ready.");
      router.push(
        values.role === "PATIENT"
          ? "/dashboard/patient"
          : "/dashboard/operator",
      );
      return;
    }

    try {
      await uploadProfilePhoto(profilePhoto, values.role);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? `Your account was created, but the photo could not be saved: ${error.message}`
          : "Your account was created, but the photo could not be saved. Try again.",
      );
    }
  }

  async function onGoogleSignUp() {
    if (
      isSessionPending ||
      session ||
      isSubmitting ||
      isGoogleLoading ||
      accountCreated
    )
      return;

    if (!getValues("acceptTerms")) {
      const message = "You must agree to the terms to create an account.";
      setError("acceptTerms", { type: "manual", message });
      toast.error(message);
      return;
    }

    setIsGoogleLoading(true);

    try {
      const { error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/callback",
        additionalData: { role: selectedRole },
      });

      if (error) {
        toast.error(error.message || "Unable to create an account with Google.");
      }
    } catch (error) {
      console.error("Google registration failed", error);
      toast.error("Unable to create an account with Google. Please try again.");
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
                Care that moves with you
              </Badge>
              <h1 className="mt-5 max-w-md text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
                Next-Gen Care at Your Fingertips
              </h1>
              <p className="mt-4 max-w-md text-sm leading-6 text-teal-50/90 sm:text-base">
                Join a connected care experience built around your needs, your
                time, and your health.
              </p>

              <ul className="mt-8 space-y-4">
                {careFeatures.map((feature) => (
                  <li
                    key={feature}
                    className="flex items-start gap-3 text-sm leading-6 text-white/95"
                  >
                    <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-white/15 text-cyan-100">
                      <Check
                        className="size-3.5"
                        strokeWidth={2.5}
                        aria-hidden="true"
                      />
                    </span>
                    {feature}
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative mt-10 inline-flex w-fit items-center gap-3 rounded-2xl border border-white/20 bg-white/10 p-4 shadow-lg shadow-teal-950/10 backdrop-blur-md">
              <span className="flex size-10 items-center justify-center rounded-xl bg-white/15 text-cyan-100">
                <ShieldCheck className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold">Privacy-minded care</p>
                <p className="mt-0.5 text-xs text-teal-50/80">
                  HIPAA-aligned security practices
                </p>
              </div>
            </div>
          </section>

          <section className="p-6 sm:p-10 lg:p-12">
            <div className="mx-auto max-w-lg">
              <div className="mb-7">
                <p className="text-sm font-semibold text-teal-700 dark:text-teal-300">
                  Create your account
                </p>
                <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl">
                  Start your care journey
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">
                  Sign up to access trusted care, wherever you are.
                </p>
              </div>

              <form
                onSubmit={handleSubmit(onSubmit)}
                noValidate
                className="space-y-5"
              >
                <fieldset>
                  <legend className="mb-2 text-sm font-medium text-slate-800 dark:text-slate-200">
                    I am signing up as
                  </legend>
                  <div className="grid grid-cols-2 gap-3">
                    {accountTypes.map(({ value, label, description, Icon }) => {
                      const isSelected = selectedRole === value;

                      return (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() =>
                            setValue("role", value, {
                              shouldDirty: true,
                              shouldValidate: true,
                            })
                          }
                          className={`rounded-2xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 ${
                            isSelected
                              ? "border-teal-600 bg-teal-50/80 shadow-sm shadow-teal-900/5 dark:border-teal-400 dark:bg-teal-950/40"
                              : "border-slate-200 bg-white/60 hover:border-teal-300 hover:bg-teal-50/40 dark:border-slate-700 dark:bg-slate-900/40 dark:hover:border-teal-700"
                          }`}
                        >
                          <span className="flex items-center justify-between">
                            <Icon
                              className={`size-5 ${
                                isSelected
                                  ? "text-teal-700 dark:text-teal-300"
                                  : "text-slate-500 dark:text-slate-400"
                              }`}
                              aria-hidden="true"
                            />
                            {isSelected && (
                              <Check
                                className="size-4 text-teal-700 dark:text-teal-300"
                                aria-hidden="true"
                              />
                            )}
                          </span>
                          <span className="mt-3 block text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {label}
                          </span>
                          <span className="mt-1 block text-xs leading-4 text-slate-500 dark:text-slate-400">
                            {description}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <input type="hidden" {...register("role")} />
                  {errors.role?.message && (
                    <p className="mt-1.5 text-xs text-rose-600" role="alert">
                      {errors.role.message}
                    </p>
                  )}
                </fieldset>

                <div>
                  <label
                    htmlFor="profilePhoto"
                    className="mb-1.5 block text-sm font-medium text-slate-800 dark:text-slate-200"
                  >
                    Profile photo{" "}
                    <span className="font-normal text-slate-500 dark:text-slate-400">
                      (optional)
                    </span>
                  </label>
                  <input
                    ref={photoInputRef}
                    id="profilePhoto"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    aria-invalid={Boolean(photoError)}
                    aria-describedby={
                      photoError ? "profilePhoto-error" : "profilePhoto-help"
                    }
                    onChange={handlePhotoSelection}
                    className="sr-only"
                  />
                  <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white/60 p-4 sm:flex-row sm:items-center dark:border-slate-700 dark:bg-slate-900/40">
                    <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                      {photoPreview ? (
                        <Image
                          src={photoPreview}
                          alt="Selected profile photo preview"
                          width={64}
                          height={64}
                          unoptimized
                          className="size-full object-cover"
                        />
                      ) : (
                        <Camera className="size-6" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {profilePhoto?.name ?? "Add a photo of yourself (optional)"}
                      </p>
                      <p
                        id="profilePhoto-help"
                        className="mt-1 text-xs text-slate-500 dark:text-slate-400"
                      >
                        Optional. JPEG, PNG, or WebP. Maximum file size: 5 MB.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => photoInputRef.current?.click()}
                      className="shrink-0 border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Camera className="size-4" aria-hidden="true" />
                      {profilePhoto ? "Change photo" : "Choose photo"}
                    </Button>
                  </div>
                  {accountCreated && (
                    <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                      Your account is created. Upload your photo to finish setup.
                    </p>
                  )}
                  {photoError && (
                    <p
                      id="profilePhoto-error"
                      className="mt-1.5 text-xs text-rose-600"
                      role="alert"
                    >
                      {photoError}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="fullName"
                    className="mb-1.5 block text-sm font-medium text-slate-800 dark:text-slate-200"
                  >
                    Full name
                  </label>
                  <div className="relative">
                    <UserRound
                      className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="fullName"
                      autoComplete="name"
                      placeholder="Your full name"
                      aria-invalid={Boolean(errors.fullName)}
                      aria-describedby={
                        errors.fullName ? "fullName-error" : undefined
                      }
                      {...register("fullName")}
                      className="h-11 w-full rounded-xl border border-slate-200 bg-white/70 pl-10 pr-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15 aria-invalid:border-rose-500 dark:border-slate-700 dark:bg-slate-950/40 dark:text-white dark:placeholder:text-slate-500"
                    />
                  </div>
                  {errors.fullName?.message && (
                    <p
                      id="fullName-error"
                      className="mt-1.5 text-xs text-rose-600"
                      role="alert"
                    >
                      {errors.fullName.message}
                    </p>
                  )}
                </div>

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
                      className="h-11 w-full rounded-xl border border-slate-200 bg-white/70 pl-10 pr-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15 aria-invalid:border-rose-500 dark:border-slate-700 dark:bg-slate-950/40 dark:text-white dark:placeholder:text-slate-500"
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

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="password"
                      className="mb-1.5 block text-sm font-medium text-slate-800 dark:text-slate-200"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <LockKeyhole
                        className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="At least 6 characters"
                        aria-invalid={Boolean(errors.password)}
                        aria-describedby={
                          errors.password ? "password-error" : undefined
                        }
                        {...register("password")}
                        className="h-11 w-full rounded-xl border border-slate-200 bg-white/70 pl-10 pr-10 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15 aria-invalid:border-rose-500 dark:border-slate-700 dark:bg-slate-950/40 dark:text-white dark:placeholder:text-slate-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((visible) => !visible)}
                        aria-label={
                          showPassword ? "Hide password" : "Show password"
                        }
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

                  <div>
                    <label
                      htmlFor="confirmPassword"
                      className="mb-1.5 block text-sm font-medium text-slate-800 dark:text-slate-200"
                    >
                      Confirm password
                    </label>
                    <div className="relative">
                      <LockKeyhole
                        className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="confirmPassword"
                        type={showConfirmPassword ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="Re-enter password"
                        aria-invalid={Boolean(errors.confirmPassword)}
                        aria-describedby={
                          errors.confirmPassword
                            ? "confirmPassword-error"
                            : undefined
                        }
                        {...register("confirmPassword")}
                        className="h-11 w-full rounded-xl border border-slate-200 bg-white/70 pl-10 pr-10 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15 aria-invalid:border-rose-500 dark:border-slate-700 dark:bg-slate-950/40 dark:text-white dark:placeholder:text-slate-500"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setShowConfirmPassword((visible) => !visible)
                        }
                        aria-label={
                          showConfirmPassword
                            ? "Hide confirm password"
                            : "Show confirm password"
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-500 hover:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:text-slate-400 dark:hover:text-teal-300"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="size-4" aria-hidden="true" />
                        ) : (
                          <Eye className="size-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    {errors.confirmPassword?.message && (
                      <p
                        id="confirmPassword-error"
                        className="mt-1.5 text-xs text-rose-600"
                        role="alert"
                      >
                        {errors.confirmPassword.message}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex items-start gap-2.5">
                    <input
                      id="acceptTerms"
                      type="checkbox"
                      aria-invalid={Boolean(errors.acceptTerms)}
                      aria-describedby={
                        errors.acceptTerms ? "terms-error" : undefined
                      }
                      {...register("acceptTerms")}
                      className="mt-0.5 size-4 shrink-0 rounded border-slate-300 accent-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 dark:border-slate-600 dark:bg-slate-900"
                    />
                    <label
                      htmlFor="acceptTerms"
                      className="text-xs leading-5 text-slate-600 dark:text-slate-400"
                    >
                      I agree to the HealthGrid 360 Terms &amp; Conditions and
                      Privacy Policy.
                    </label>
                  </div>
                  {errors.acceptTerms?.message && (
                    <p
                      id="terms-error"
                      className="mt-1.5 text-xs text-rose-600"
                      role="alert"
                    >
                      {errors.acceptTerms.message}
                    </p>
                  )}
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
                      {accountCreated ? "Saving Photo..." : "Creating Account..."}
                    </>
                  ) : (
                    <>
                      {accountCreated ? "Retry Photo Upload" : "Create Account"}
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
                  onClick={onGoogleSignUp}
                  disabled={
                    isSubmitting ||
                    isGoogleLoading ||
                    isSessionPending ||
                    Boolean(session) ||
                    accountCreated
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

              <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
                Already have an account?{" "}
                <Link
                  href="/login"
                  className="font-semibold text-teal-700 underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:text-teal-300"
                >
                  Log in
                </Link>
              </p>
            </div>
          </section>
        </Card>
      </motion.div>
    </main>
  );
}