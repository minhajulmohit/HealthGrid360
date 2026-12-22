"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Camera,
  HeartPulse,
  LoaderCircle,
  RefreshCw,
  Save,
  ShieldCheck,
  UserRound,
  Volume2,
} from "lucide-react";
import {
  Controller,
  useForm,
  type FieldErrors,
} from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ApiFetchError, apiFetch } from "@/lib/api-client";
import { authClient, useSession } from "@/lib/auth-client";
import {
  storeAccessibilityPreferences,
  type AccessibilityPreferences,
} from "@/lib/accessibility-preferences";
import { getDashboardHomePath } from "@/lib/dashboard-routes";

const genders = ["FEMALE", "MALE", "OTHER", "PREFER_NOT_TO_SAY"] as const;
const bloodGroups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;

const preferenceSchema = z.object({
  isSoundEnabled: z.boolean(),
  isSpeechEnabled: z.boolean(),
  highContrast: z.boolean(),
  reducedMotion: z.boolean(),
});

const patientProfileResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string().email(),
  role: z.literal("PATIENT"),
  image: z.string().nullable(),
  phoneNumber: z.string(),
  age: z.number().nullable(),
  gender: z.enum(genders).nullable(),
  bloodGroup: z.enum(bloodGroups).nullable(),
  emergencyContactName: z.string(),
  emergencyContactPhone: z.string(),
  homeAddress: z.string(),
  knownAllergies: z.string(),
  chronicConditions: z.string(),
  pastSurgeries: z.string(),
  bio: z.string().optional().default(""),
  accessibilityPreferences: preferenceSchema,
});

const patientProfileFormSchema = z.object({
  name: z.string().trim().min(1, "Enter your full name.").max(120),
  phoneNumber: z.string().trim().max(32, "Phone number must be 32 characters or fewer."),
  age: z.number().int().min(0).max(130).nullable(),
  gender: z.enum(genders).nullable(),
  bloodGroup: z.enum(bloodGroups).nullable(),
  emergencyContactName: z
    .string()
    .trim()
    .max(120, "Contact name must be 120 characters or fewer."),
  emergencyContactPhone: z
    .string()
    .trim()
    .max(32, "Phone number must be 32 characters or fewer."),
  homeAddress: z.string().trim().max(500, "Address must be 500 characters or fewer."),
  knownAllergies: z
    .string()
    .trim()
    .max(2000, "Allergies must be 2000 characters or fewer."),
  chronicConditions: z
    .string()
    .trim()
    .max(2000, "Conditions must be 2000 characters or fewer."),
  pastSurgeries: z
    .string()
    .trim()
    .max(2000, "Surgery history must be 2000 characters or fewer."),
  bio: z.string().trim().max(1600, "Bio must be 1600 characters or fewer."),
  isSoundEnabled: z.boolean(),
  isSpeechEnabled: z.boolean(),
  highContrast: z.boolean(),
  reducedMotion: z.boolean(),
});

const uploadResponseSchema = z.object({ imageUrl: z.string().url() });

type PatientProfile = z.infer<typeof patientProfileResponseSchema>;
type PatientProfileFormValues = z.infer<typeof patientProfileFormSchema>;
type ProfileTab = "personal" | "medical" | "accessibility";

const defaultValues: PatientProfileFormValues = {
  name: "",
  phoneNumber: "",
  age: null,
  gender: null,
  bloodGroup: null,
  emergencyContactName: "",
  emergencyContactPhone: "",
  homeAddress: "",
  knownAllergies: "",
  chronicConditions: "",
  pastSurgeries: "",
  bio: "",
  isSoundEnabled: false,
  isSpeechEnabled: false,
  highContrast: false,
  reducedMotion: false,
};

function getErrorMessage(error: unknown) {
  if (error instanceof ApiFetchError) return error.message;
  return error instanceof Error ? error.message : "Something went wrong.";
}

function messageFromPayload(payload: unknown, fallback: string) {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "message" in payload &&
    typeof payload.message === "string"
  ) {
    return payload.message;
  }
  return fallback;
}

async function readJson(response: Response): Promise<unknown> {
  return response.json().catch(() => null);
}

function profileToFormValues(profile: PatientProfile): PatientProfileFormValues {
  return {
    name: profile.name,
    phoneNumber: profile.phoneNumber,
    age: profile.age,
    gender: profile.gender,
    bloodGroup: profile.bloodGroup,
    emergencyContactName: profile.emergencyContactName,
    emergencyContactPhone: profile.emergencyContactPhone,
    homeAddress: profile.homeAddress,
    knownAllergies: profile.knownAllergies,
    chronicConditions: profile.chronicConditions,
    pastSurgeries: profile.pastSurgeries,
    bio: profile.bio,
    ...profile.accessibilityPreferences,
  };
}

function getInitials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] ?? "")
      .join("")
      .toUpperCase() || "PT"
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="text-xs text-rose-600 dark:text-rose-400" role="alert">
      {message}
    </p>
  );
}

function ProfileSkeleton() {
  return (
    <div role="status" aria-label="Loading patient profile" className="space-y-5">
      <Card className="rounded-2xl border border-slate-800 bg-slate-900/60 py-0 backdrop-blur-xl">
        <CardContent className="flex items-center gap-4 p-6">
          <Skeleton className="size-20 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-4 w-64 max-w-[60vw]" />
          </div>
        </CardContent>
      </Card>
      <Card className="rounded-2xl border border-slate-800 bg-slate-900/60 py-0 backdrop-blur-xl">
        <CardContent className="space-y-5 p-6">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </CardContent>
      </Card>
    </div>
  );
}

function TextField({
  id,
  label,
  error,
  description,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {description && <p className="text-xs text-muted-foreground">{description}</p>}
      <FieldError message={error} />
    </div>
  );
}

function fieldError(
  errors: FieldErrors<PatientProfileFormValues>,
  field: keyof PatientProfileFormValues,
) {
  return errors[field]?.message as string | undefined;
}

function accessibilityPreferences(values: PatientProfileFormValues): AccessibilityPreferences {
  return {
    isSoundEnabled: values.isSoundEnabled,
    isSpeechEnabled: values.isSpeechEnabled,
    highContrast: values.highContrast,
    reducedMotion: values.reducedMotion,
  };
}

export default function PatientProfileSettingsPage() {
  const router = useRouter();
  const { data: session, isPending: sessionPending } = useSession();
  const role = session?.user?.role;
  const isPatient = role === "PATIENT";
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [profile, setProfile] = useState<PatientProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [activeTab, setActiveTab] = useState<ProfileTab>("personal");
  const [retryAttempt, setRetryAttempt] = useState(0);
  const {
    control,
    formState: { errors, isDirty, isSubmitting },
    handleSubmit,
    register,
    reset,
  } = useForm<PatientProfileFormValues>({
    resolver: zodResolver(patientProfileFormSchema),
    defaultValues,
  });

  const loadProfile = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const response = await apiFetch("/api/users/me", { signal });
        const payload = await readJson(response);
        if (!response.ok) {
          throw new Error(
            messageFromPayload(payload, "Could not load your profile."),
          );
        }
        const result = patientProfileResponseSchema.safeParse(payload);
        if (!result.success) {
          throw new Error("The server returned an invalid patient profile.");
        }
        if (signal?.aborted) return;
        setProfile(result.data);
        reset(profileToFormValues(result.data));
      } catch (error) {
        if (signal?.aborted) return;
        setLoadError(getErrorMessage(error));
      } finally {
        if (!signal?.aborted) setIsLoading(false);
      }
    },
    [reset],
  );

  useEffect(() => {
    if (sessionPending) return;
    if (!session) {
      router.replace("/login");
      return;
    }
    if (!isPatient) {
      router.replace(getDashboardHomePath(role) || "/login");
    }
  }, [isPatient, role, router, session, sessionPending]);

  useEffect(() => {
    if (sessionPending || !isPatient) return;
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => void loadProfile(controller.signal),
      0,
    );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isPatient, loadProfile, retryAttempt, sessionPending]);

  async function onSubmit(values: PatientProfileFormValues) {
    try {
      const response = await apiFetch("/api/users/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: values.name,
          phoneNumber: values.phoneNumber,
          age: values.age,
          gender: values.gender,
          bloodGroup: values.bloodGroup,
          emergencyContactName: values.emergencyContactName,
          emergencyContactPhone: values.emergencyContactPhone,
          homeAddress: values.homeAddress,
          knownAllergies: values.knownAllergies,
          chronicConditions: values.chronicConditions,
          pastSurgeries: values.pastSurgeries,
          bio: values.bio,
          accessibilityPreferences: accessibilityPreferences(values),
        }),
      });
      const payload = await readJson(response);
      if (!response.ok) {
        throw new Error(
          messageFromPayload(payload, "Could not save your profile."),
        );
      }
      const result = patientProfileResponseSchema.safeParse(payload);
      if (!result.success) {
        throw new Error("The server returned an invalid saved profile.");
      }

      setProfile(result.data);
      reset(profileToFormValues(result.data));
      try {
        storeAccessibilityPreferences(result.data.accessibilityPreferences);
      } catch {
        toast.warning(
          "Your profile was saved, but local accessibility preferences could not be updated.",
        );
      }
      try {
        const { error } = await authClient.updateUser({
          name: result.data.name,
        });
        if (error) {
          toast.warning(
            "Profile saved. Refresh the page if your account name does not update.",
          );
          return;
        }
      } catch {
        toast.warning(
          "Profile saved. Refresh the page if your account name does not update.",
        );
        return;
      }
      toast.success("Patient profile saved successfully.");
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  async function uploadImage(file?: File) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Choose a JPEG, PNG, or WebP image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be 5 MB or smaller.");
      return;
    }

    setIsUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append("image", file);
      const uploadResponse = await apiFetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const uploadPayload = await readJson(uploadResponse);
      if (!uploadResponse.ok) {
        throw new Error(
          messageFromPayload(uploadPayload, "Could not upload this image."),
        );
      }
      const uploadResult = uploadResponseSchema.safeParse(uploadPayload);
      if (!uploadResult.success) {
        throw new Error("The image service returned an invalid image URL.");
      }

      const profileResponse = await apiFetch("/api/users/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: uploadResult.data.imageUrl }),
      });
      const profilePayload = await readJson(profileResponse);
      if (!profileResponse.ok) {
        throw new Error(
          messageFromPayload(profilePayload, "Could not apply the uploaded photo."),
        );
      }
      const profileResult =
        patientProfileResponseSchema.safeParse(profilePayload);
      if (!profileResult.success) {
        throw new Error("The server returned an invalid updated profile.");
      }

      setProfile(profileResult.data);
      try {
        const { error } = await authClient.updateUser({
          image: uploadResult.data.imageUrl,
        });
        if (error) {
          toast.warning(
            "Photo saved. Refresh the page if your account avatar does not update.",
          );
          return;
        }
      } catch {
        toast.warning(
          "Photo saved. Refresh the page if your account avatar does not update.",
        );
        return;
      }
      toast.success("Profile photo uploaded and saved.");
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setIsUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  const waitingForAccess = sessionPending || (!session && !loadError);

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
      <header className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-950 via-slate-900 to-teal-950 px-6 py-7 text-white shadow-xl shadow-slate-950/20 sm:px-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20 [background-image:linear-gradient(to_right,rgba(148,163,184,.2)_1px,transparent_1px),linear-gradient(to_bottom,rgba(148,163,184,.2)_1px,transparent_1px)] [background-size:28px_28px]"
        />
        <div className="relative flex items-center gap-4">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl border border-teal-300/20 bg-teal-300/10 text-teal-200">
            <UserRound className="size-6" aria-hidden="true" />
          </div>
          <div>
            <Badge className="mb-2 border-teal-300/20 bg-teal-300/10 text-teal-100">
              Patient settings
            </Badge>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Profile &amp; Health Settings
            </h1>
            <p className="mt-1 text-sm leading-6 text-slate-300">
              Keep your personal, medical, and accessibility details up to date.
            </p>
          </div>
        </div>
      </header>

      {waitingForAccess || isLoading ? (
        <ProfileSkeleton />
      ) : loadError || !profile ? (
        <Card className="rounded-2xl border border-rose-400/30 bg-rose-50/70 py-0 dark:border-rose-900/50 dark:bg-rose-950/20">
          <CardContent
            role="alert"
            className="flex flex-col items-center px-6 py-12 text-center"
          >
            <AlertCircle
              className="size-9 text-rose-600 dark:text-rose-400"
              aria-hidden="true"
            />
            <h2 className="mt-4 text-lg font-semibold">
              Profile settings couldn&apos;t be loaded
            </h2>
            <p className="mt-2 max-w-lg text-sm text-muted-foreground">
              {loadError || "Your profile data is unavailable."}
            </p>
            <Button
              type="button"
              className="mt-5"
              onClick={() => setRetryAttempt((attempt) => attempt + 1)}
            >
              <RefreshCw aria-hidden="true" />
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          <Card className="rounded-2xl border border-slate-800 bg-slate-900/60 text-slate-100 shadow-sm backdrop-blur-xl">
            <CardContent className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
              <div className="relative size-20 shrink-0">
                <Avatar size="lg" className="size-20 border border-slate-700">
                  {profile.image && (
                    <AvatarImage
                      src={profile.image}
                      alt={`${profile.name} profile`}
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <AvatarFallback className="bg-teal-400/10 text-lg font-semibold text-teal-200">
                    {getInitials(profile.name)}
                  </AvatarFallback>
                </Avatar>
                {isUploadingImage && (
                  <div
                    className="absolute inset-0 flex items-center justify-center rounded-full bg-slate-950/75 text-white"
                    role="status"
                    aria-label="Uploading profile photo"
                  >
                    <LoaderCircle
                      className="size-6 animate-spin"
                      aria-hidden="true"
                    />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-semibold">{profile.name}</h2>
                <p className="mt-1 truncate text-sm text-slate-400">
                  {profile.email}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    aria-label="Choose a profile photo"
                    onChange={(event) => {
                      void uploadImage(event.target.files?.[0]);
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isUploadingImage}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Camera aria-hidden="true" />
                    {isUploadingImage ? "Uploading..." : "Change photo"}
                  </Button>
                  <span className="text-xs text-slate-500">
                    JPEG, PNG, or WebP · up to 5 MB
                  </span>
                </div>
              </div>
              <Badge className="w-fit border-emerald-400/20 bg-emerald-400/10 text-emerald-200">
                <ShieldCheck aria-hidden="true" />
                Patient account
              </Badge>
            </CardContent>
          </Card>

          <Card className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60 py-0 text-slate-100 shadow-sm backdrop-blur-xl">
            <CardHeader className="border-b border-slate-800 p-5 sm:p-6">
              <CardTitle className="text-lg">Your information</CardTitle>
              <CardDescription>
                Only information you choose to provide is saved to your patient
                profile.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 sm:p-6">
              <Tabs
                value={activeTab}
                onValueChange={(value) => {
                  if (
                    value === "personal" ||
                    value === "medical" ||
                    value === "accessibility"
                  ) {
                    setActiveTab(value);
                  }
                }}
              >
                <TabsList
                  aria-label="Patient profile settings sections"
                  className="mb-6 grid h-auto grid-cols-3 gap-1 border border-slate-800 bg-slate-950/70 dark:bg-slate-950/70"
                >
                  <TabsTab value="personal" className="min-h-10">
                    Personal
                  </TabsTab>
                  <TabsTab value="medical" className="min-h-10">
                    Medical history
                  </TabsTab>
                  <TabsTab value="accessibility" className="min-h-10">
                    Accessibility
                  </TabsTab>
                </TabsList>

                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={activeTab}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.15 }}
                  >
                    <TabsPanel value="personal" className="space-y-5">
                      <section className="grid gap-5 sm:grid-cols-2">
                        <TextField
                          id="patient-name"
                          label="Full name"
                          error={fieldError(errors, "name")}
                        >
                          <Input
                            id="patient-name"
                            autoComplete="name"
                            aria-invalid={Boolean(errors.name)}
                            {...register("name")}
                          />
                        </TextField>
                        <TextField
                          id="patient-email"
                          label="Email address"
                          description="Email changes are managed through your account security settings."
                        >
                          <Input
                            id="patient-email"
                            type="email"
                            value={profile.email}
                            disabled
                            autoComplete="email"
                          />
                        </TextField>
                        <TextField
                          id="patient-phone"
                          label="Phone number"
                          error={fieldError(errors, "phoneNumber")}
                        >
                          <Input
                            id="patient-phone"
                            type="tel"
                            autoComplete="tel"
                            aria-invalid={Boolean(errors.phoneNumber)}
                            {...register("phoneNumber")}
                          />
                        </TextField>
                        <TextField
                          id="patient-age"
                          label="Age"
                          error={fieldError(errors, "age")}
                        >
                          <Controller
                            control={control}
                            name="age"
                            render={({ field }) => (
                              <Input
                                id="patient-age"
                                type="number"
                                min={0}
                                max={130}
                                inputMode="numeric"
                                value={field.value ?? ""}
                                onBlur={field.onBlur}
                                onChange={(event) =>
                                  field.onChange(
                                    event.target.value === ""
                                      ? null
                                      : Number(event.target.value),
                                  )
                                }
                                ref={field.ref}
                                aria-invalid={Boolean(errors.age)}
                              />
                            )}
                          />
                        </TextField>
                        <TextField id="patient-gender" label="Gender">
                          <Controller
                            control={control}
                            name="gender"
                            render={({ field }) => (
                              <Select
                                id="patient-gender"
                                value={field.value ?? ""}
                                onBlur={field.onBlur}
                                onChange={(event) =>
                                  field.onChange(event.target.value || null)
                                }
                                ref={field.ref}
                              >
                                <option value="">Prefer not to specify</option>
                                <option value="FEMALE">Female</option>
                                <option value="MALE">Male</option>
                                <option value="OTHER">Other</option>
                                <option value="PREFER_NOT_TO_SAY">
                                  Prefer not to say
                                </option>
                              </Select>
                            )}
                          />
                        </TextField>
                        <TextField id="patient-blood-group" label="Blood group">
                          <Controller
                            control={control}
                            name="bloodGroup"
                            render={({ field }) => (
                              <Select
                                id="patient-blood-group"
                                value={field.value ?? ""}
                                onBlur={field.onBlur}
                                onChange={(event) =>
                                  field.onChange(event.target.value || null)
                                }
                                ref={field.ref}
                              >
                                <option value="">Select blood group</option>
                                {bloodGroups.map((bloodGroup) => (
                                  <option key={bloodGroup} value={bloodGroup}>
                                    {bloodGroup}
                                  </option>
                                ))}
                              </Select>
                            )}
                          />
                        </TextField>
                      </section>

                      <section className="space-y-5 border-t border-slate-800 pt-5">
                        <div>
                          <h3 className="font-semibold">Emergency contact</h3>
                          <p className="mt-1 text-sm text-muted-foreground">
                            Optional contact details for urgent situations.
                          </p>
                        </div>
                        <div className="grid gap-5 sm:grid-cols-2">
                          <TextField
                            id="emergency-contact-name"
                            label="Contact person"
                            error={fieldError(errors, "emergencyContactName")}
                          >
                            <Input
                              id="emergency-contact-name"
                              autoComplete="off"
                              aria-invalid={Boolean(errors.emergencyContactName)}
                              {...register("emergencyContactName")}
                            />
                          </TextField>
                          <TextField
                            id="emergency-contact-phone"
                            label="Contact phone"
                            error={fieldError(errors, "emergencyContactPhone")}
                          >
                            <Input
                              id="emergency-contact-phone"
                              type="tel"
                              autoComplete="off"
                              aria-invalid={Boolean(errors.emergencyContactPhone)}
                              {...register("emergencyContactPhone")}
                            />
                          </TextField>
                        </div>
                        <TextField
                          id="home-address"
                          label="Home address"
                          error={fieldError(errors, "homeAddress")}
                        >
                          <Textarea
                            id="home-address"
                            rows={3}
                            autoComplete="street-address"
                            aria-invalid={Boolean(errors.homeAddress)}
                            {...register("homeAddress")}
                          />
                        </TextField>
                        <TextField
                          id="patient-bio"
                          label="About you (bio)"
                          description="Optional short description about yourself for your care team."
                          error={fieldError(errors, "bio")}
                        >
                          <Textarea
                            id="patient-bio"
                            rows={4}
                            placeholder="Tell your care team a little about yourself, such as lifestyle or care preferences."
                            aria-invalid={Boolean(errors.bio)}
                            {...register("bio")}
                          />
                        </TextField>
                      </section>
                    </TabsPanel>

                    <TabsPanel value="medical" className="space-y-5">
                      <div className="flex items-start gap-3 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4">
                        <HeartPulse
                          className="mt-0.5 size-5 shrink-0 text-amber-300"
                          aria-hidden="true"
                        />
                        <p className="text-sm leading-6 text-slate-300">
                          This information helps your care team prepare. Share
                          only what you are comfortable including in your
                          profile.
                        </p>
                      </div>
                      <TextField
                        id="known-allergies"
                        label="Known allergies"
                        description="Include medicine, food, or other allergies. Separate multiple entries with commas."
                        error={fieldError(errors, "knownAllergies")}
                      >
                        <Textarea
                          id="known-allergies"
                          rows={3}
                          placeholder="List known allergies, or leave blank if none are known."
                          aria-invalid={Boolean(errors.knownAllergies)}
                          {...register("knownAllergies")}
                        />
                      </TextField>
                      <TextField
                        id="chronic-conditions"
                        label="Pre-existing chronic conditions"
                        description="For example: diabetes or hypertension."
                        error={fieldError(errors, "chronicConditions")}
                      >
                        <Textarea
                          id="chronic-conditions"
                          rows={3}
                          placeholder="Add any ongoing conditions you want your care team to know about."
                          aria-invalid={Boolean(errors.chronicConditions)}
                          {...register("chronicConditions")}
                        />
                      </TextField>
                      <TextField
                        id="past-surgeries"
                        label="Past surgeries"
                        description="Include the procedure and approximate date, if known."
                        error={fieldError(errors, "pastSurgeries")}
                      >
                        <Textarea
                          id="past-surgeries"
                          rows={3}
                          placeholder="Add relevant surgery history."
                          aria-invalid={Boolean(errors.pastSurgeries)}
                          {...register("pastSurgeries")}
                        />
                      </TextField>
                    </TabsPanel>

                    <TabsPanel value="accessibility" className="space-y-4">
                      <div className="mb-5">
                        <h3 className="font-semibold">
                          Accessibility preferences
                        </h3>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Choose how HealthGrid 360 communicates with you.
                        </p>
                      </div>
                      <Card className="rounded-xl border border-slate-800 bg-slate-950/50 py-0">
                        <CardContent className="flex items-center justify-between gap-5 p-4">
                          <div className="flex items-start gap-3">
                            <Volume2
                              className="mt-0.5 size-5 shrink-0 text-teal-300"
                              aria-hidden="true"
                            />
                            <div>
                              <Label
                                htmlFor="sound-feedback"
                                className="cursor-pointer"
                              >
                                UI sound feedback
                              </Label>
                              <p className="mt-1 text-sm text-muted-foreground">
                                Play short sounds for important interface
                                feedback.
                              </p>
                            </div>
                          </div>
                          <Controller
                            control={control}
                            name="isSoundEnabled"
                            render={({ field }) => (
                              <Switch
                                id="sound-feedback"
                                checked={field.value}
                                onCheckedChange={field.onChange}
                                onBlur={field.onBlur}
                                aria-label="Enable UI sound feedback"
                              />
                            )}
                          />
                        </CardContent>
                      </Card>

                      <Card className="rounded-xl border border-slate-800 bg-slate-950/50 py-0">
                        <CardContent className="flex items-center justify-between gap-5 p-4">
                          <div className="flex items-start gap-3">
                            <ShieldCheck
                              className="mt-0.5 size-5 shrink-0 text-cyan-300"
                              aria-hidden="true"
                            />
                            <div>
                              <Label
                                htmlFor="speech-assistance"
                                className="cursor-pointer"
                              >
                                Speech &amp; screen reader assistance
                              </Label>
                              <p className="mt-1 text-sm text-muted-foreground">
                                Enable spoken interface assistance where
                                available.
                              </p>
                            </div>
                          </div>
                          <Controller
                            control={control}
                            name="isSpeechEnabled"
                            render={({ field }) => (
                              <Switch
                                id="speech-assistance"
                                checked={field.value}
                                onCheckedChange={field.onChange}
                                onBlur={field.onBlur}
                                aria-label="Enable speech and screen reader assistance"
                              />
                            )}
                          />
                        </CardContent>
                      </Card>
                    </TabsPanel>
                  </motion.div>
                </AnimatePresence>
              </Tabs>
            </CardContent>
            <div className="flex flex-col-reverse justify-between gap-3 border-t border-slate-800 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
              <p className="text-xs text-slate-500">
                {isDirty
                  ? "You have unsaved changes."
                  : "Your profile is up to date."}
              </p>
              <Button
                type="submit"
                disabled={!isDirty || isSubmitting || isUploadingImage}
                className="bg-teal-600 text-white hover:bg-teal-700"
              >
                {isSubmitting ? (
                  <LoaderCircle className="animate-spin" aria-hidden="true" />
                ) : (
                  <Save aria-hidden="true" />
                )}
                {isSubmitting ? "Saving profile..." : "Save changes"}
              </Button>
            </div>
          </Card>
        </form>
      )}
    </main>
  );
}
