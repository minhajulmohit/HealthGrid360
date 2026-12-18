"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  BadgeCheck,
  Camera,
  Check,
  LoaderCircle,
  LockKeyhole,
  Mic,
  Moon,
  ShieldCheck,
  Sun,
  Volume2,
  type LucideIcon,
} from "lucide-react";
import { useTheme } from "next-themes";
import {
  Controller,
  useForm,
  useWatch,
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
import {
  defaultAccessibilityPreferences,
  storeAccessibilityPreferences,
  type AccessibilityPreferences,
} from "@/lib/accessibility-preferences";
import { authClient, useSession } from "@/lib/auth-client";
import { getDashboardHomePath } from "@/lib/dashboard-routes";

const profileSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name.").max(120),
  image: z.string(),
  phoneNumber: z.string().trim().max(32, "Phone number is too long."),
  bio: z.string().trim().max(1600, "Bio must be 1600 characters or fewer."),
  medicalRegistrationNumber: z
    .string()
    .trim()
    .min(1, "BMDC registration number is required.")
    .max(80),
  specialty: z.string().min(1, "Select your primary specialty."),
  degrees: z.string().trim().min(1, "Enter at least one qualification.").max(300),
  yearsExperience: z
    .string()
    .regex(/^\d*$/, "Enter a whole number of years.")
    .refine((value) => value === "" || Number(value) <= 80, {
      message: "Years of experience cannot exceed 80.",
    }),
  defaultConsultationFee: z
    .string()
    .regex(/^\d*(\.\d{0,2})?$/, "Enter a valid fee in BDT.")
    .refine((value) => value === "" || Number(value) <= 1000000, {
      message: "Fee cannot exceed ৳1,000,000.",
    }),
  isSoundEnabled: z.boolean(),
  isSpeechEnabled: z.boolean(),
  highContrast: z.boolean(),
  reducedMotion: z.boolean(),
});

type ProfileFormValues = z.infer<typeof profileSchema>;
type PasswordValues = {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
};

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    newPassword: z.string().min(8, "Use at least 8 characters."),
    confirmNewPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((value) => value.newPassword === value.confirmNewPassword, {
    message: "Passwords do not match.",
    path: ["confirmNewPassword"],
  });

const specialties = [
  "Cardiology",
  "Dermatology",
  "Endocrinology",
  "Gastroenterology",
  "Neurology",
  "Obstetrics & Gynecology",
  "Ophthalmology",
  "Pediatrics",
];

const initialValues: ProfileFormValues = {
  name: "",
  image: "",
  phoneNumber: "",
  bio: "",
  medicalRegistrationNumber: "",
  specialty: "",
  degrees: "",
  yearsExperience: "",
  defaultConsultationFee: "",
  ...defaultAccessibilityPreferences,
};

const subscribeToNothing = () => () => {};
const getClientMountedSnapshot = () => true;
const getServerMountedSnapshot = () => false;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function apiMessage(payload: unknown, fallback: string) {
  return isRecord(payload) && typeof payload.message === "string"
    ? payload.message
    : fallback;
}

function responsePreferences(value: unknown): AccessibilityPreferences {
  if (!isRecord(value)) return defaultAccessibilityPreferences;
  return {
    isSoundEnabled: value.isSoundEnabled === true,
    isSpeechEnabled: value.isSpeechEnabled === true,
    highContrast: value.highContrast === true,
    reducedMotion: value.reducedMotion === true,
  };
}

function ProfileField({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-xs text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
    </div>
  );
}

function PreferenceRow({
  icon: Icon,
  title,
  description,
  checked,
  onCheckedChange,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div
      className="flex items-center justify-between gap-5 rounded-2xl border border-slate-200 bg-white/70 p-4 dark:border-slate-800 dark:bg-slate-950/40"
      data-speech-label={`${title}. ${description}`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 rounded-xl bg-teal-500/10 p-2 text-teal-700 dark:text-teal-300">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</p>
          <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">
            {description}
          </p>
        </div>
      </div>
      <Switch
        checked={checked}
        onCheckedChange={onCheckedChange}
        aria-label={title}
      />
    </div>
  );
}

export default function OperatorProfilePage() {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const { data: session, isPending } = useSession();
  const isThemeReady = useSyncExternalStore(
    subscribeToNothing,
    getClientMountedSnapshot,
    getServerMountedSnapshot,
  );
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [activeTab, setActiveTab] = useState("personal");
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordValues, setPasswordValues] = useState<PasswordValues>({
    currentPassword: "",
    newPassword: "",
    confirmNewPassword: "",
  });
  const [passwordErrors, setPasswordErrors] = useState<
    Partial<Record<keyof PasswordValues, string>>
  >({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const {
    register,
    control,
    reset,
    getValues,
    setValue,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: initialValues,
  });
  const image = useWatch({ control, name: "image" });
  const fullName = useWatch({ control, name: "name" });

  useEffect(() => {
    if (isPending) return;
    if (!session) {
      router.replace("/login");
      return;
    }
    if (session.user.role !== "OPERATOR") {
      router.replace(getDashboardHomePath(session.user.role) ?? "/login");
      return;
    }

    let active = true;
    async function loadProfile() {
      setIsLoadingProfile(true);
      try {
        const response = await apiFetch("/api/users/me");
        const payload: unknown = await response.json();
        if (!response.ok) {
          throw new Error(apiMessage(payload, "Could not load your profile."));
        }
        if (!isRecord(payload) || typeof payload.name !== "string") {
          throw new Error("The server returned an invalid profile.");
        }

        const preferences = responsePreferences(payload.accessibilityPreferences);
        if (!active) return;
        reset({
          name: payload.name,
          image: typeof payload.image === "string" ? payload.image : "",
          phoneNumber:
            typeof payload.phoneNumber === "string" ? payload.phoneNumber : "",
          bio: typeof payload.bio === "string" ? payload.bio : "",
          medicalRegistrationNumber:
            typeof payload.medicalRegistrationNumber === "string"
              ? payload.medicalRegistrationNumber
              : "",
          specialty:
            typeof payload.specialty === "string" ? payload.specialty : "",
          degrees: typeof payload.degrees === "string" ? payload.degrees : "",
          yearsExperience:
            typeof payload.yearsExperience === "number"
              ? String(payload.yearsExperience)
              : "",
          defaultConsultationFee:
            typeof payload.defaultConsultationFee === "number"
              ? String(payload.defaultConsultationFee)
              : "",
          ...preferences,
        });
        storeAccessibilityPreferences(preferences);
      } catch (error) {
        toast.error(
          error instanceof ApiFetchError || error instanceof Error
            ? error.message
            : "Could not load your profile.",
        );
      } finally {
        if (active) setIsLoadingProfile(false);
      }
    }

    void loadProfile();
    return () => {
      active = false;
    };
  }, [isPending, reset, router, session]);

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
      const response = await apiFetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(apiMessage(payload, "Could not upload this image."));
      }
      if (!isRecord(payload) || typeof payload.imageUrl !== "string") {
        throw new Error("The server returned an invalid image URL.");
      }

      setValue("image", payload.imageUrl, {
        shouldDirty: true,
        shouldValidate: true,
      });
      toast.success("Photo uploaded. Save your profile to apply it.");
    } catch (error) {
      toast.error(
        error instanceof ApiFetchError || error instanceof Error
          ? error.message
          : "Could not upload this image.",
      );
    } finally {
      setIsUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function saveProfile(values: ProfileFormValues) {
    setIsSavingProfile(true);
    try {
      const accessibilityPreferences: AccessibilityPreferences = {
        isSoundEnabled: values.isSoundEnabled,
        isSpeechEnabled: values.isSpeechEnabled,
        highContrast: values.highContrast,
        reducedMotion: values.reducedMotion,
      };
      const response = await apiFetch("/api/users/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: values.name,
          image: values.image || null,
          phoneNumber: values.phoneNumber,
          bio: values.bio,
          medicalRegistrationNumber: values.medicalRegistrationNumber,
          specialty: values.specialty,
          degrees: values.degrees,
          yearsExperience:
            values.yearsExperience === "" ? null : Number(values.yearsExperience),
          defaultConsultationFee:
            values.defaultConsultationFee === ""
              ? null
              : Number(values.defaultConsultationFee),
          accessibilityPreferences,
        }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(apiMessage(payload, "Could not save your profile."));
      }

      const { error } = await authClient.updateUser({
        name: values.name,
        image: values.image || null,
      });
      storeAccessibilityPreferences(accessibilityPreferences);
      reset(values);
      if (error) {
        toast.warning("Profile saved, but your sign-in session could not be refreshed.");
      } else {
        toast.success("Profile updated successfully!");
      }
    } catch (error) {
      toast.error(
        error instanceof ApiFetchError || error instanceof Error
          ? error.message
          : "Could not save your profile.",
      );
    } finally {
      setIsSavingProfile(false);
    }
  }

  function updateAccessibilityPreference(
    key: keyof AccessibilityPreferences,
    checked: boolean,
  ) {
    setValue(key, checked, { shouldDirty: true });
    const preferences: AccessibilityPreferences = {
      isSoundEnabled:
        key === "isSoundEnabled" ? checked : getValues("isSoundEnabled"),
      isSpeechEnabled:
        key === "isSpeechEnabled" ? checked : getValues("isSpeechEnabled"),
      highContrast:
        key === "highContrast" ? checked : getValues("highContrast"),
      reducedMotion:
        key === "reducedMotion" ? checked : getValues("reducedMotion"),
    };

    try {
      storeAccessibilityPreferences(preferences);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? `Could not apply accessibility preference: ${error.message}`
          : "Could not apply accessibility preference.",
      );
    }
  }

  function onInvalidProfile(formErrors: FieldErrors<ProfileFormValues>) {
    if (
      formErrors.medicalRegistrationNumber ||
      formErrors.specialty ||
      formErrors.degrees ||
      formErrors.yearsExperience ||
      formErrors.defaultConsultationFee
    ) {
      setActiveTab("credentials");
      return;
    }
    if (
      formErrors.isSoundEnabled ||
      formErrors.isSpeechEnabled ||
      formErrors.highContrast ||
      formErrors.reducedMotion
    ) {
      setActiveTab("accessibility");
      return;
    }
    setActiveTab("personal");
  }

  async function changePassword() {
    const result = passwordSchema.safeParse(passwordValues);
    if (!result.success) {
      const nextErrors: Partial<Record<keyof PasswordValues, string>> = {};
      for (const issue of result.error.issues) {
        const field = issue.path[0];
        if (
          (field === "currentPassword" ||
            field === "newPassword" ||
            field === "confirmNewPassword") &&
          !nextErrors[field]
        ) {
          nextErrors[field] = issue.message;
        }
      }
      setPasswordErrors(nextErrors);
      return;
    }

    setPasswordErrors({});
    setIsChangingPassword(true);
    try {
      const { error } = await authClient.changePassword({
        currentPassword: result.data.currentPassword,
        newPassword: result.data.newPassword,
        revokeOtherSessions: true,
      });
      if (error) {
        toast.error(error.message || "Could not update your password.");
        return;
      }
      setPasswordValues({
        currentPassword: "",
        newPassword: "",
        confirmNewPassword: "",
      });
      toast.success("Password updated successfully.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not update your password.",
      );
    } finally {
      setIsChangingPassword(false);
    }
  }

  if (isPending || !session || session.user.role !== "OPERATOR" || isLoadingProfile) {
    return (
      <div className="mx-auto max-w-6xl space-y-6" role="status" aria-live="polite">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-14 w-full rounded-2xl" />
        <Skeleton className="h-[30rem] w-full rounded-2xl" />
        <span className="sr-only">Loading profile settings…</span>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-teal-500/20 bg-teal-500/10 px-3 py-1 text-xs font-medium text-teal-800 dark:text-teal-200">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Secure account settings
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-950 dark:text-white">
            Profile &amp; preferences
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">
            Manage your professional profile, accessibility, and account security.
          </p>
        </div>
        <Badge
          variant="outline"
          className="w-fit gap-1.5 border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
        >
          <BadgeCheck className="size-3.5" aria-hidden="true" />
          Specialist · Operator
        </Badge>
      </header>

      <form onSubmit={handleSubmit(saveProfile, onInvalidProfile)} noValidate>
        <Tabs
          value={activeTab}
          onValueChange={setActiveTab}
          className="space-y-5"
        >
          <TabsList
            aria-label="Profile settings sections"
            className="grid h-auto grid-cols-2 gap-1 sm:grid-cols-4"
          >
            <TabsTab value="personal">Personal info</TabsTab>
            <TabsTab value="credentials">Credentials</TabsTab>
            <TabsTab value="accessibility">Accessibility</TabsTab>
            <TabsTab value="security">Security</TabsTab>
          </TabsList>

          <TabsPanel value="personal">
            <Card className="border-slate-200/80 bg-white/80 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
              <CardHeader>
                <CardTitle>Personal information</CardTitle>
                <CardDescription>
                  Keep your contact details and public profile current.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-7">
                <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
                  <div className="relative">
                    <Avatar className="size-24 border-2 border-white shadow-lg dark:border-slate-700">
                      {image && (
                        <AvatarImage
                          src={image}
                          alt={`${fullName || "Operator"} profile photo`}
                          referrerPolicy="no-referrer"
                        />
                      )}
                      <AvatarFallback className="bg-teal-50 text-lg font-semibold text-teal-800 dark:bg-teal-400/10 dark:text-teal-200">
                        {(fullName || "OP")
                          .trim()
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((part) => part[0]?.toUpperCase())
                          .join("")}
                      </AvatarFallback>
                    </Avatar>
                    {isUploadingImage && (
                      <span className="absolute inset-0 flex items-center justify-center rounded-full bg-slate-950/60 text-white">
                        <LoaderCircle className="size-6 animate-spin" aria-hidden="true" />
                        <span className="sr-only">Uploading profile photo</span>
                      </span>
                    )}
                  </div>
                  <div className="space-y-2">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      Profile photo
                    </p>
                    <p className="max-w-md text-xs leading-5 text-slate-600 dark:text-slate-400">
                      Use a clear headshot. JPEG, PNG, or WebP, up to 5 MB.
                    </p>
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
                      variant="outline"
                      size="sm"
                      disabled={isUploadingImage}
                      onClick={() => fileInputRef.current?.click()}
                      className="gap-2"
                    >
                      {isUploadingImage ? (
                        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Camera className="size-4" aria-hidden="true" />
                      )}
                      Change photo
                    </Button>
                  </div>
                </div>

                <div className="grid gap-5 md:grid-cols-2">
                  <ProfileField id="profile-name" label="Full name" error={errors.name?.message}>
                    <Input
                      id="profile-name"
                      autoComplete="name"
                      aria-invalid={Boolean(errors.name)}
                      aria-describedby={errors.name ? "profile-name-error" : undefined}
                      {...register("name")}
                    />
                  </ProfileField>
                  <ProfileField id="profile-email" label="Email address">
                    <Input
                      id="profile-email"
                      type="email"
                      value={session.user.email}
                      disabled
                      autoComplete="email"
                    />
                  </ProfileField>
                  <ProfileField
                    id="profile-phone"
                    label="Phone number"
                    error={errors.phoneNumber?.message}
                  >
                    <Input
                      id="profile-phone"
                      type="tel"
                      autoComplete="tel"
                      placeholder="+880 1XXX-XXXXXX"
                      aria-invalid={Boolean(errors.phoneNumber)}
                      aria-describedby={
                        errors.phoneNumber ? "profile-phone-error" : undefined
                      }
                      {...register("phoneNumber")}
                    />
                  </ProfileField>
                  <ProfileField id="profile-role" label="Account role">
                    <Input id="profile-role" value="OPERATOR · Specialist" disabled />
                  </ProfileField>
                </div>
                <ProfileField
                  id="profile-bio"
                  label="Doctor bio / About me"
                  error={errors.bio?.message}
                >
                  <Textarea
                    id="profile-bio"
                    rows={5}
                    placeholder="Share your clinical approach and the care you provide."
                    aria-invalid={Boolean(errors.bio)}
                    aria-describedby={errors.bio ? "profile-bio-error" : undefined}
                    {...register("bio")}
                  />
                </ProfileField>
              </CardContent>
            </Card>
          </TabsPanel>

          <TabsPanel value="credentials">
            <Card className="border-slate-200/80 bg-white/80 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
              <CardHeader>
                <CardTitle>Medical credentials &amp; practice</CardTitle>
                <CardDescription>
                  Registration details are used for specialist verification.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-5 md:grid-cols-2">
                <ProfileField
                  id="medical-registration"
                  label="BMDC medical registration number *"
                  error={errors.medicalRegistrationNumber?.message}
                >
                  <Input
                    id="medical-registration"
                    placeholder="e.g. A-12345"
                    aria-invalid={Boolean(errors.medicalRegistrationNumber)}
                    aria-describedby={
                      errors.medicalRegistrationNumber
                        ? "medical-registration-error"
                        : undefined
                    }
                    {...register("medicalRegistrationNumber")}
                  />
                </ProfileField>
                <ProfileField
                  id="profile-specialty"
                  label="Primary specialty / department *"
                  error={errors.specialty?.message}
                >
                  <Select
                    id="profile-specialty"
                    aria-invalid={Boolean(errors.specialty)}
                    aria-describedby={
                      errors.specialty ? "profile-specialty-error" : undefined
                    }
                    {...register("specialty")}
                  >
                    <option value="">Select a specialty</option>
                    {specialties.map((specialty) => (
                      <option key={specialty} value={specialty}>
                        {specialty}
                      </option>
                    ))}
                  </Select>
                </ProfileField>
                <ProfileField
                  id="profile-degrees"
                  label="Degrees & qualifications *"
                  error={errors.degrees?.message}
                >
                  <Input
                    id="profile-degrees"
                    placeholder="MBBS, FCPS (Medicine)"
                    aria-invalid={Boolean(errors.degrees)}
                    aria-describedby={errors.degrees ? "profile-degrees-error" : undefined}
                    {...register("degrees")}
                  />
                </ProfileField>
                <ProfileField
                  id="profile-experience"
                  label="Years of experience"
                  error={errors.yearsExperience?.message}
                >
                  <Input
                    id="profile-experience"
                    type="number"
                    min={0}
                    max={80}
                    step={1}
                    placeholder="e.g. 8"
                    aria-invalid={Boolean(errors.yearsExperience)}
                    aria-describedby={
                      errors.yearsExperience ? "profile-experience-error" : undefined
                    }
                    {...register("yearsExperience")}
                  />
                </ProfileField>
                <ProfileField
                  id="consultation-fee"
                  label="Default consultation fee (BDT)"
                  error={errors.defaultConsultationFee?.message}
                >
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">
                      ৳
                    </span>
                    <Input
                      id="consultation-fee"
                      type="number"
                      min={0}
                      max={1000000}
                      step="0.01"
                      placeholder="1000"
                      className="pl-8"
                      aria-invalid={Boolean(errors.defaultConsultationFee)}
                      aria-describedby={
                        errors.defaultConsultationFee
                          ? "consultation-fee-error"
                          : undefined
                      }
                      {...register("defaultConsultationFee")}
                    />
                  </div>
                </ProfileField>
              </CardContent>
            </Card>
          </TabsPanel>

          <TabsPanel value="accessibility">
            <div className="space-y-5">
              <Card className="border-slate-200/80 bg-white/80 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
                <CardHeader>
                  <CardTitle>Appearance</CardTitle>
                  <CardDescription>
                    Choose the dashboard color theme. Your selection is saved on this
                    device and applies across the app.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div
                    role="group"
                    aria-label="Dashboard color theme"
                    className="grid gap-3 sm:grid-cols-2"
                  >
                    <Button
                      type="button"
                      variant="outline"
                      aria-pressed={isThemeReady && resolvedTheme === "light"}
                      disabled={!isThemeReady}
                      onClick={() => setTheme("light")}
                      className={`h-auto justify-start gap-3 p-4 ${
                        isThemeReady && resolvedTheme === "light"
                          ? "border-teal-500 bg-teal-500/10 text-teal-800 ring-2 ring-teal-500/20 dark:text-teal-200"
                          : ""
                      }`}
                    >
                      <Sun className="size-5" aria-hidden="true" />
                      <span className="text-left">
                        <span className="block font-semibold">Light theme</span>
                        <span className="mt-1 block text-xs font-normal text-slate-500 dark:text-slate-400">
                          Bright and clear
                        </span>
                      </span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      aria-pressed={isThemeReady && resolvedTheme === "dark"}
                      disabled={!isThemeReady}
                      onClick={() => setTheme("dark")}
                      className={`h-auto justify-start gap-3 p-4 ${
                        isThemeReady && resolvedTheme === "dark"
                          ? "border-teal-500 bg-teal-500/10 text-teal-800 ring-2 ring-teal-500/20 dark:text-teal-200"
                          : ""
                      }`}
                    >
                      <Moon className="size-5" aria-hidden="true" />
                      <span className="text-left">
                        <span className="block font-semibold">Dark theme</span>
                        <span className="mt-1 block text-xs font-normal text-slate-500 dark:text-slate-400">
                          Easier on low-light environments
                        </span>
                      </span>
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-slate-200/80 bg-white/80 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
                <CardHeader>
                  <CardTitle>Accessibility &amp; audio preferences</CardTitle>
                  <CardDescription>
                    Changes take effect immediately. Save profile settings to keep
                    them on your account.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Controller
                    control={control}
                    name="isSoundEnabled"
                    render={({ field }) => (
                      <PreferenceRow
                        icon={Volume2}
                        title="UI sound feedback"
                        description="Play a subtle sound when activating buttons and controls."
                        checked={field.value}
                        onCheckedChange={(checked) =>
                          updateAccessibilityPreference("isSoundEnabled", checked)
                        }
                      />
                    )}
                  />
                  <Controller
                    control={control}
                    name="isSpeechEnabled"
                    render={({ field }) => (
                      <PreferenceRow
                        icon={Mic}
                        title="Speech & screen-reader assistance"
                        description="Speak labeled patient queue items and key controls on focus or hover."
                        checked={field.value}
                        onCheckedChange={(checked) =>
                          updateAccessibilityPreference("isSpeechEnabled", checked)
                        }
                      />
                    )}
                  />
                  <Controller
                    control={control}
                    name="highContrast"
                    render={({ field }) => (
                      <PreferenceRow
                        icon={Check}
                        title="High contrast"
                        description="Increase contrast in the dashboard's shared surfaces and controls."
                        checked={field.value}
                        onCheckedChange={(checked) =>
                          updateAccessibilityPreference("highContrast", checked)
                        }
                      />
                    )}
                  />
                  <Controller
                    control={control}
                    name="reducedMotion"
                    render={({ field }) => (
                      <PreferenceRow
                        icon={ShieldCheck}
                        title="Reduce motion"
                        description="Minimize animations and transitions throughout the dashboard."
                        checked={field.value}
                        onCheckedChange={(checked) =>
                          updateAccessibilityPreference("reducedMotion", checked)
                        }
                      />
                    )}
                  />
                </CardContent>
              </Card>
            </div>
          </TabsPanel>

          <TabsPanel value="security">
            <Card className="border-slate-200/80 bg-white/80 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
              <CardHeader>
                <CardTitle>Security &amp; password</CardTitle>
                <CardDescription>
                  Updating your password signs out other active sessions.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                {(
                  [
                    ["currentPassword", "Current password", "current-password"],
                    ["newPassword", "New password", "new-password"],
                    ["confirmNewPassword", "Confirm new password", "new-password"],
                  ] as const
                ).map(([name, label, autoComplete]) => (
                  <ProfileField
                    key={name}
                    id={name}
                    label={label}
                    error={passwordErrors[name]}
                  >
                    <Input
                      id={name}
                      type="password"
                      autoComplete={autoComplete}
                      value={passwordValues[name]}
                      aria-invalid={Boolean(passwordErrors[name])}
                      aria-describedby={
                        passwordErrors[name] ? `${name}-error` : undefined
                      }
                      onChange={(event) => {
                        setPasswordValues((previous) => ({
                          ...previous,
                          [name]: event.target.value,
                        }));
                        setPasswordErrors((previous) => ({
                          ...previous,
                          [name]: undefined,
                        }));
                      }}
                    />
                  </ProfileField>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  disabled={isChangingPassword}
                  onClick={() => void changePassword()}
                  className="gap-2"
                >
                  {isChangingPassword ? (
                    <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <LockKeyhole className="size-4" aria-hidden="true" />
                  )}
                  Update password
                </Button>
              </CardContent>
            </Card>
          </TabsPanel>

          <div className="flex flex-col-reverse items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white/70 p-4 dark:border-slate-800 dark:bg-slate-900/50 sm:flex-row sm:items-center">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isDirty
                ? "You have unsaved profile changes."
                : "Your profile and preferences are up to date."}
            </p>
            <Button
              type="submit"
              disabled={isSavingProfile || isUploadingImage || !isDirty}
              className="w-full gap-2 bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400 sm:w-auto"
            >
              {isSavingProfile ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="size-4" aria-hidden="true" />
              )}
              {isSavingProfile ? "Saving changes…" : "Save profile settings"}
            </Button>
          </div>
        </Tabs>
      </form>
    </div>
  );
}
