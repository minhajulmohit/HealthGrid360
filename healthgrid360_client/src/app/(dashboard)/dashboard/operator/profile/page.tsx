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
  Bell,
  Camera,
  Check,
  Clock3,
  LoaderCircle,
  LockKeyhole,
  Mic,
  Moon,
  RefreshCw,
  ShieldAlert,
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
import { Progress } from "@/components/ui/progress";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ApiFetchError, apiFetch } from "@/lib/api-client";
import {
  departmentListResponseSchema,
  type MedicalDepartment,
} from "@/lib/departments";
import {
  defaultAccessibilityPreferences,
  storeAccessibilityPreferences,
  type AccessibilityPreferences,
} from "@/lib/accessibility-preferences";
import { authClient, useSession } from "@/lib/auth-client";
import { getDashboardHomePath } from "@/lib/dashboard-routes";
import { calculateProfileScore } from "@/lib/operator-profile";
import {
  formatNotificationDate,
  getUserNotifications,
  markAllUserNotificationsRead,
  notificationsReadEvent,
  type UserNotification,
} from "@/lib/notifications";

const optionalHttpUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => {
    if (!value) return true;
    try {
      const url = new URL(value);
      return url.protocol === "https:" || url.protocol === "http:";
    } catch {
      return false;
    }
  }, "Enter a valid HTTP or HTTPS URL.");

const videoIntroUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => {
    if (!value) return true;
    try {
      const url = new URL(value);
      return (
        (url.protocol === "https:" || url.protocol === "http:") &&
        [
          "youtube.com",
          "www.youtube.com",
          "m.youtube.com",
          "youtu.be",
          "vimeo.com",
          "www.vimeo.com",
          "player.vimeo.com",
        ].includes(url.hostname.toLowerCase())
      );
    } catch {
      return false;
    }
  }, "Use a valid YouTube or Vimeo URL.");

const profileSchema = z.object({
  name: z.string().trim().min(1, "Enter your full name.").max(120),
  image: z.string(),
  phoneNumber: z.string().trim().max(32, "Phone number is too long."),
  bio: z.string().trim().max(1600, "Bio must be 1600 characters or fewer."),
  medicalRegistrationNumber: z.string().trim().max(80),
  bmdcCertificateUrl: z
    .string()
    .trim()
    .max(2048)
    .refine((value) => {
      if (!value) return true;
      try {
        return new URL(value).protocol === "https:";
      } catch {
        return false;
      }
    }, "Enter a valid HTTPS certificate link."),
  specialty: z.string().trim().max(100),
  degrees: z.string().trim().max(300),
  yearsExperience: z
    .string()
    .regex(/^\d*$/, "Enter a whole number of years.")
    .refine((value) => value === "" || Number(value) <= 80, {
      message: "Years of experience cannot exceed 80.",
    }),
  defaultConsultationFee: z
    .string()
    .regex(/^\d*(\.\d{0,2})?$/, "Enter a valid fee in USD.")
    .refine((value) => value === "" || Number(value) <= 1000000, {
      message: "Fee cannot exceed $1,000,000.",
    }),
  city: z.string().trim().max(100, "City must be 100 characters or fewer."),
  clinicAffiliation: z.string().trim().max(200),
  languagesSpoken: z.string().trim().max(200),
  linkedinUrl: optionalHttpUrlSchema,
  researchGateUrl: optionalHttpUrlSchema,
  websiteUrl: optionalHttpUrlSchema,
  videoIntroUrl: videoIntroUrlSchema,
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

const verificationStatuses = [
  "NOT_SUBMITTED",
  "PENDING",
  "APPROVED",
  "REJECTED",
] as const;
type OperatorVerificationStatus = (typeof verificationStatuses)[number];

const initialValues: ProfileFormValues = {
  name: "",
  image: "",
  phoneNumber: "",
  bio: "",
  medicalRegistrationNumber: "",
  bmdcCertificateUrl: "",
  specialty: "",
  degrees: "",
  yearsExperience: "",
  defaultConsultationFee: "",
  city: "",
  clinicAffiliation: "",
  languagesSpoken: "",
  linkedinUrl: "",
  researchGateUrl: "",
  websiteUrl: "",
  videoIntroUrl: "",
  ...defaultAccessibilityPreferences,
};

const subscribeToNothing = () => () => {};
const getClientMountedSnapshot = () => true;
const getServerMountedSnapshot = () => false;
const subscribeToNotificationHash = (callback: () => void) => {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
};
const getNotificationHashSnapshot = () =>
  window.location.hash === "#notifications";
const getServerNotificationHashSnapshot = () => false;
const isVerificationStatus = (
  value: unknown,
): value is OperatorVerificationStatus =>
  typeof value === "string" &&
  (verificationStatuses as readonly string[]).includes(value);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function apiMessage(payload: unknown, fallback: string) {
  return isRecord(payload) && typeof payload.message === "string"
    ? payload.message
    : fallback;
}

function getVerificationStatus(
  payload: unknown,
): OperatorVerificationStatus | null {
  if (!isRecord(payload) || !isVerificationStatus(payload.verificationStatus)) {
    return null;
  }
  return payload.verificationStatus;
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
  hint,
  requiredField = false,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: "required" | "optional";
  requiredField?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor={id}>
          {label}
          {requiredField && (
            <span className="ml-1 text-rose-600" aria-hidden="true">
              *
            </span>
          )}
          {requiredField && <span className="sr-only"> required</span>}
        </Label>
        {hint === "required" && (
          <Badge
            variant="outline"
            className="border-rose-500/25 bg-rose-500/5 text-[10px] text-rose-700 dark:text-rose-300"
          >
            Required for verification
          </Badge>
        )}
        {hint === "optional" && (
          <Badge
            variant="outline"
            className="border-slate-300/70 bg-slate-500/5 text-[10px] text-slate-600 dark:border-slate-700 dark:text-slate-400"
          >
            Optional · Boosts score
          </Badge>
        )}
      </div>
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
  const isNotificationsHashActive = useSyncExternalStore(
    subscribeToNotificationHash,
    getNotificationHashSnapshot,
    getServerNotificationHashSnapshot,
  );
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [departments, setDepartments] = useState<MedicalDepartment[]>([]);
  const [isLoadingDepartments, setIsLoadingDepartments] = useState(true);
  const [departmentLoadError, setDepartmentLoadError] = useState("");
  const [verificationStatus, setVerificationStatus] =
    useState<OperatorVerificationStatus>("NOT_SUBMITTED");
  const [isSubmittingVerification, setIsSubmittingVerification] =
    useState(false);
  const [activeTab, setActiveTab] = useState("personal");
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [isLoadingNotifications, setIsLoadingNotifications] = useState(false);
  const [notificationsError, setNotificationsError] = useState("");
  const [notificationsReloadKey, setNotificationsReloadKey] = useState(0);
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
  const watchedProfile = useWatch({ control });
  const profileScore = calculateProfileScore(watchedProfile);
  const image = useWatch({ control, name: "image" });
  const fullName = useWatch({ control, name: "name" });
  const currentTab = isNotificationsHashActive ? "notifications" : activeTab;
  const VerificationStatusIcon =
    verificationStatus === "APPROVED"
      ? BadgeCheck
      : verificationStatus === "PENDING"
        ? Clock3
        : verificationStatus === "REJECTED"
          ? ShieldAlert
          : ShieldCheck;
  const verificationSummary = !profileScore.isVerificationEligible
    ? "Action Required: Complete 8 core medical fields to request Admin verification."
    : verificationStatus === "PENDING"
      ? "Verification Submitted: Awaiting Admin Review."
      : verificationStatus === "APPROVED"
          ? "Verified Medical Specialist."
          : verificationStatus === "REJECTED"
            ? "Verification needs attention. Update your profile and submit again."
            : "Your profile is ready to submit for Admin verification.";
  const verificationSummaryStyle = !profileScore.isVerificationEligible
    ? "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200"
    : verificationStatus === "PENDING"
      ? "border-cyan-500/30 bg-cyan-500/10 text-cyan-800 shadow-[0_0_20px_rgba(6,182,212,0.12)] dark:text-cyan-200"
      : verificationStatus === "APPROVED"
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
          : verificationStatus === "REJECTED"
            ? "border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200"
            : "border-teal-500/30 bg-teal-500/10 text-teal-800 dark:text-teal-200";

  function changeProfileTab(value: string) {
    setActiveTab(value);
    if (
      value !== "notifications" &&
      window.location.hash === "#notifications"
    ) {
      window.history.replaceState(
        window.history.state,
        "",
        `${window.location.pathname}${window.location.search}`,
      );
      window.dispatchEvent(new Event("hashchange"));
    }
  }

  useEffect(() => {
    if (currentTab !== "notifications" || isPending || !session) return;

    let active = true;
    let loading = false;
    async function loadNotifications() {
      if (loading) return;
      loading = true;
      setIsLoadingNotifications(true);
      setNotificationsError("");
      try {
        const result = await getUserNotifications();
        if (!active) return;
        setNotifications(result.notifications);
        if (result.unreadCount > 0) {
          await markAllUserNotificationsRead(result.notifications);
          window.dispatchEvent(new Event(notificationsReadEvent));
          if (!active) return;
          setNotifications(
            result.notifications.map((notification) => ({
              ...notification,
              isRead: true,
            })),
          );
        }
      } catch (error) {
        console.error("Loading profile notifications failed", error);
        if (active) {
          setNotificationsError(
            error instanceof Error
              ? error.message
              : "Unable to load notifications.",
          );
        }
      } finally {
        loading = false;
        if (active) setIsLoadingNotifications(false);
      }
    }

    void loadNotifications();
    const timer = window.setInterval(() => {
      void loadNotifications();
    }, 45_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [currentTab, isPending, notificationsReloadKey, session]);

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
        setVerificationStatus(
          getVerificationStatus(payload) ?? "NOT_SUBMITTED",
        );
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
          bmdcCertificateUrl:
            typeof payload.bmdcCertificateUrl === "string"
              ? payload.bmdcCertificateUrl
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
          city: typeof payload.city === "string" ? payload.city : "",
          clinicAffiliation:
            typeof payload.clinicAffiliation === "string"
              ? payload.clinicAffiliation
              : "",
          languagesSpoken:
            typeof payload.languagesSpoken === "string"
              ? payload.languagesSpoken
              : "",
          linkedinUrl:
            isRecord(payload.professionalLinks) &&
            typeof payload.professionalLinks.linkedin === "string"
              ? payload.professionalLinks.linkedin
              : "",
          researchGateUrl:
            isRecord(payload.professionalLinks) &&
            typeof payload.professionalLinks.researchGate === "string"
              ? payload.professionalLinks.researchGate
              : "",
          websiteUrl:
            isRecord(payload.professionalLinks) &&
            typeof payload.professionalLinks.website === "string"
              ? payload.professionalLinks.website
              : "",
          videoIntroUrl:
            typeof payload.videoIntroUrl === "string"
              ? payload.videoIntroUrl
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

  useEffect(() => {
    if (isPending || session?.user.role !== "OPERATOR") return;

    let active = true;
    let isRefreshing = false;
    let hasReportedRefreshError = false;

    async function refreshVerificationStatus() {
      if (
        !active ||
        isRefreshing ||
        document.visibilityState !== "visible"
      ) {
        return;
      }

      isRefreshing = true;
      try {
        const response = await apiFetch("/api/slots/access");
        const payload: unknown = await response.json();
        if (!response.ok) {
          throw new Error(
            apiMessage(payload, "Could not refresh verification status."),
          );
        }
        if (
          !isRecord(payload) ||
          !isVerificationStatus(payload.verificationStatus)
        ) {
          throw new Error("The server returned an invalid verification status.");
        }

        if (active) {
          setVerificationStatus(payload.verificationStatus);
          hasReportedRefreshError = false;
        }
      } catch (error) {
        if (active && !hasReportedRefreshError) {
          toast.error(
            error instanceof ApiFetchError || error instanceof Error
              ? error.message
              : "Could not refresh verification status.",
          );
          hasReportedRefreshError = true;
        }
      } finally {
        isRefreshing = false;
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void refreshVerificationStatus();
      }
    };
    const interval = window.setInterval(
      () => void refreshVerificationStatus(),
      30_000,
    );

    window.addEventListener("focus", refreshVerificationStatus);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshVerificationStatus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isPending, session?.user.role]);

  useEffect(() => {
    if (isPending || session?.user.role !== "OPERATOR") return;
    const controller = new AbortController();
    let active = true;

    async function loadDepartments() {
      try {
        const response = await apiFetch("/api/departments", {
          signal: controller.signal,
        });
        const payload: unknown = await response.json();
        if (!response.ok) {
          throw new Error(apiMessage(payload, "Could not load departments."));
        }
        const parsed = departmentListResponseSchema.safeParse(payload);
        if (!parsed.success) {
          throw new Error("The server returned an invalid department list.");
        }
        if (parsed.data.departments.length === 0) {
          throw new Error("No active departments are available.");
        }
        if (active) {
          setDepartments(parsed.data.departments);
          setDepartmentLoadError("");
        }
      } catch (error) {
        if (!active || controller.signal.aborted) return;
        const message =
          error instanceof ApiFetchError || error instanceof Error
            ? error.message
            : "Could not load departments.";
        setDepartmentLoadError(message);
        toast.error(message);
      } finally {
        if (active) setIsLoadingDepartments(false);
      }
    }

    void loadDepartments();
    return () => {
      active = false;
      controller.abort();
    };
  }, [isPending, session]);

  useEffect(() => {
    if (session?.user.role !== "OPERATOR") return;
    let active = true;

    async function refreshVerificationStatus() {
      try {
        const response = await apiFetch("/api/slots/access");
        const payload: unknown = await response.json();
        if (!response.ok) {
          throw new Error(apiMessage(payload, "Could not refresh verification status."));
        }
        const nextStatus = getVerificationStatus(payload);
        if (!nextStatus) {
          throw new Error("The slot-access service returned an invalid status.");
        }
        if (active) setVerificationStatus(nextStatus);
      } catch (error) {
        if (active) {
          console.error("Refreshing verification status failed", error);
        }
      }
    }

    const timer = window.setInterval(() => {
      void refreshVerificationStatus();
    }, 60_000);
    window.addEventListener("focus", refreshVerificationStatus);

    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshVerificationStatus);
    };
  }, [session?.user.role]);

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

      const profileResponse = await apiFetch("/api/users/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: payload.imageUrl }),
      });
      const profilePayload: unknown = await profileResponse.json();
      if (!profileResponse.ok) {
        throw new Error(
          apiMessage(profilePayload, "Could not apply the uploaded photo."),
        );
      }
      const uploadedProfileStatus = getVerificationStatus(profilePayload);
      if (uploadedProfileStatus) {
        setVerificationStatus(uploadedProfileStatus);
      }

      setValue("image", payload.imageUrl, {
        shouldDirty: true,
        shouldValidate: true,
      });
      const { error } = await authClient.updateUser({ image: payload.imageUrl });
      if (error) {
        toast.warning(
          "Photo saved. Refresh the page if your account avatar does not update.",
        );
      } else {
        toast.success("Photo uploaded and applied to your account.");
      }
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

  async function saveProfile(values: ProfileFormValues): Promise<boolean> {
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
          bmdcCertificateUrl: values.bmdcCertificateUrl || null,
          specialty: values.specialty,
          degrees: values.degrees,
          yearsExperience:
            values.yearsExperience === "" ? null : Number(values.yearsExperience),
          defaultConsultationFee:
            values.defaultConsultationFee === ""
              ? null
              : Number(values.defaultConsultationFee),
          city: values.city,
          clinicAffiliation: values.clinicAffiliation,
          languagesSpoken: values.languagesSpoken,
          professionalLinks: {
            linkedin: values.linkedinUrl,
            researchGate: values.researchGateUrl,
            website: values.websiteUrl,
          },
          videoIntroUrl: values.videoIntroUrl,
          accessibilityPreferences,
        }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        throw new Error(apiMessage(payload, "Could not save your profile."));
      }
      const savedProfileStatus = getVerificationStatus(payload);
      if (savedProfileStatus) {
        setVerificationStatus(savedProfileStatus);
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
      return true;
    } catch (error) {
      toast.error(
        error instanceof ApiFetchError || error instanceof Error
          ? error.message
          : "Could not save your profile.",
      );
      return false;
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function submitProfileForVerification() {
    if (!profileScore.isVerificationEligible) {
      const personalFields = [
        "Full Name",
        "Phone Number",
        "Profile Photo / Avatar",
      ];
      setActiveTab(
        profileScore.missingRequired.some((field) =>
          personalFields.includes(field),
        )
          ? "personal"
          : "credentials",
      );
      toast.warning(
        `Complete the required fields: ${profileScore.missingRequired.join(", ")}.`,
      );
      return;
    }

    setIsSubmittingVerification(true);
    try {
      await handleSubmit(
        async (values) => {
          if (isDirty && !(await saveProfile(values))) return;
          const response = await apiFetch("/api/doctors/verification-request", {
            method: "POST",
          });
          const payload: unknown = await response.json();
          if (!response.ok) {
            throw new Error(
              apiMessage(payload, "Could not submit your verification request."),
            );
          }
          const nextStatus = getVerificationStatus(payload);
          if (nextStatus !== "PENDING" && nextStatus !== "APPROVED") {
            throw new Error("The server returned an invalid verification status.");
          }
          setVerificationStatus(nextStatus);
          toast.success("Profile submitted for verification!");
        },
        onInvalidProfile,
      )();
    } catch (error) {
      toast.error(
        error instanceof ApiFetchError || error instanceof Error
          ? error.message
          : "Could not submit your verification request.",
      );
    } finally {
      setIsSubmittingVerification(false);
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
      formErrors.bmdcCertificateUrl ||
      formErrors.specialty ||
      formErrors.degrees ||
      formErrors.yearsExperience ||
      formErrors.defaultConsultationFee ||
      formErrors.city ||
      formErrors.clinicAffiliation ||
      formErrors.languagesSpoken ||
      formErrors.linkedinUrl ||
      formErrors.researchGateUrl ||
      formErrors.websiteUrl ||
      formErrors.videoIntroUrl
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
        <div className="flex flex-wrap gap-2">
          <Badge
            variant="outline"
            className="w-fit gap-1.5 border-teal-500/25 bg-teal-500/10 text-teal-800 dark:text-teal-200"
          >
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Specialist · Operator
          </Badge>
        </div>
      </header>

      <Card className="border-slate-200/80 bg-white/80 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
        <CardContent className="grid gap-5 p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Profile completeness
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Core medical details contribute 70%; optional details add the remaining 30%.
                </p>
              </div>
              <Badge
                variant="outline"
                className="border-teal-500/30 bg-teal-500/10 px-2.5 py-1 text-sm font-semibold text-teal-800 dark:text-teal-200"
              >
                {profileScore.totalPercentage}% Complete
              </Badge>
            </div>
            <Progress
              value={profileScore.totalPercentage}
              aria-label={`Profile ${profileScore.totalPercentage}% complete`}
            />
            <p className="text-xs leading-5 text-slate-600 dark:text-slate-400" aria-live="polite">
              {profileScore.isVerificationEligible
                ? "All 8 required verification fields are complete."
                : `Missing required fields: ${profileScore.missingRequired.join(", ")}.`}
            </p>
          </div>
          <Badge
            variant="outline"
            className={`h-auto max-w-md justify-start gap-2 whitespace-normal px-3 py-2 text-left ${verificationSummaryStyle}`}
            aria-live="polite"
          >
            <VerificationStatusIcon className="size-4 shrink-0" aria-hidden="true" />
            {verificationSummary}
          </Badge>
          {profileScore.missingOptional.length > 0 && (
            <p className="text-xs text-slate-500 dark:text-slate-400 sm:col-span-2">
              Optional score boosters: {profileScore.missingOptional.join(", ")}.
            </p>
          )}
        </CardContent>
      </Card>

      <form onSubmit={handleSubmit(saveProfile, onInvalidProfile)} noValidate>
        <Tabs
          value={currentTab}
          onValueChange={changeProfileTab}
          className="space-y-5"
        >
          <TabsList
            aria-label="Profile settings sections"
            className="grid h-auto grid-cols-2 gap-1 sm:grid-cols-5"
          >
            <TabsTab value="personal">Personal info</TabsTab>
            <TabsTab value="credentials">Credentials</TabsTab>
            <TabsTab value="accessibility">Accessibility</TabsTab>
            <TabsTab value="notifications">Notifications</TabsTab>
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
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        Profile photo <span className="text-rose-600" aria-hidden="true">*</span>
                      </p>
                      <Badge
                        variant="outline"
                        className="border-rose-500/25 bg-rose-500/5 text-[10px] text-rose-700 dark:text-rose-300"
                      >
                        Required for verification
                      </Badge>
                    </div>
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
                  <ProfileField
                    id="profile-name"
                    label="Full name"
                    requiredField
                    hint="required"
                    error={errors.name?.message}
                  >
                    <Input
                      id="profile-name"
                      autoComplete="name"
                      aria-required="true"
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
                    requiredField
                    hint="required"
                    error={errors.phoneNumber?.message}
                  >
                    <Input
                      id="profile-phone"
                      type="tel"
                      aria-required="true"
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
                  hint="optional"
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
                  label="BMDC medical registration number"
                  requiredField
                  hint="required"
                  error={errors.medicalRegistrationNumber?.message}
                >
                  <Input
                    id="medical-registration"
                    placeholder="e.g. A-12345"
                    aria-required="true"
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
                  label="Primary specialty / department"
                  requiredField
                  hint="required"
                  error={errors.specialty?.message || departmentLoadError}
                >
                  <Select
                    id="profile-specialty"
                    aria-required="true"
                    disabled={isLoadingDepartments || departments.length === 0}
                    aria-invalid={Boolean(errors.specialty || departmentLoadError)}
                    aria-describedby={
                      errors.specialty || departmentLoadError
                        ? "profile-specialty-error"
                        : undefined
                    }
                    {...register("specialty")}
                  >
                    <option value="">
                      {isLoadingDepartments
                        ? "Loading departments..."
                        : departmentLoadError
                          ? "Departments unavailable"
                          : "Select a specialty"}
                    </option>
                    {departments.map((department) => (
                      <option key={department._id} value={department.name}>
                        {department.name}
                      </option>
                    ))}
                  </Select>
                </ProfileField>
                <ProfileField
                  id="bmdc-certificate"
                  label="BMDC certificate document link"
                  requiredField
                  hint="required"
                  error={errors.bmdcCertificateUrl?.message}
                >
                  <Input
                    id="bmdc-certificate"
                    type="url"
                    placeholder="https://..."
                    aria-invalid={Boolean(errors.bmdcCertificateUrl)}
                    aria-describedby={
                      errors.bmdcCertificateUrl
                        ? "bmdc-certificate-error"
                        : "bmdc-certificate-help"
                    }
                    {...register("bmdcCertificateUrl")}
                  />
                  <p
                    id="bmdc-certificate-help"
                    className="mt-1 text-xs text-slate-500 dark:text-slate-400"
                  >
                    Add a secure HTTPS link to your registration certificate. This is required for verification.
                  </p>
                </ProfileField>
                <ProfileField
                  id="profile-degrees"
                  label="Degrees & qualifications"
                  requiredField
                  hint="required"
                  error={errors.degrees?.message}
                >
                  <Input
                    id="profile-degrees"
                    placeholder="MBBS, FCPS (Medicine)"
                    aria-required="true"
                    aria-invalid={Boolean(errors.degrees)}
                    aria-describedby={errors.degrees ? "profile-degrees-error" : undefined}
                    {...register("degrees")}
                  />
                </ProfileField>
                <ProfileField
                  id="profile-experience"
                  label="Years of experience"
                  hint="optional"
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
                  label="Default consultation fee (USD)"
                  requiredField
                  hint="required"
                  error={errors.defaultConsultationFee?.message}
                >
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">
                      $
                    </span>
                    <Input
                      id="consultation-fee"
                      type="number"
                      min={0}
                      max={1000000}
                      step="0.01"
                      placeholder="1000"
                      className="pl-8"
                      aria-required="true"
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
                <ProfileField
                  id="doctor-city"
                  label="City"
                  hint="optional"
                  error={errors.city?.message}
                >
                  <Input
                    id="doctor-city"
                    placeholder="e.g. Dhaka"
                    aria-invalid={Boolean(errors.city)}
                    aria-describedby={
                      errors.city ? "doctor-city-error" : undefined
                    }
                    {...register("city")}
                  />
                </ProfileField>
                <ProfileField
                  id="clinic-affiliation"
                  label="Primary hospital / clinic address"
                  hint="optional"
                  error={errors.clinicAffiliation?.message}
                >
                  <Input
                    id="clinic-affiliation"
                    placeholder="Hospital, clinic, and chamber address"
                    aria-invalid={Boolean(errors.clinicAffiliation)}
                    aria-describedby={
                      errors.clinicAffiliation
                        ? "clinic-affiliation-error"
                        : undefined
                    }
                    {...register("clinicAffiliation")}
                  />
                </ProfileField>
                <ProfileField
                  id="languages-spoken"
                  label="Languages spoken"
                  hint="optional"
                  error={errors.languagesSpoken?.message}
                >
                  <Input
                    id="languages-spoken"
                    placeholder="Bengali, English"
                    aria-invalid={Boolean(errors.languagesSpoken)}
                    aria-describedby={
                      errors.languagesSpoken
                        ? "languages-spoken-error"
                        : undefined
                    }
                    {...register("languagesSpoken")}
                  />
                </ProfileField>
                <ProfileField
                  id="linkedin-url"
                  label="LinkedIn profile"
                  hint="optional"
                  error={errors.linkedinUrl?.message}
                >
                  <Input
                    id="linkedin-url"
                    type="url"
                    placeholder="https://www.linkedin.com/in/..."
                    aria-invalid={Boolean(errors.linkedinUrl)}
                    aria-describedby={
                      errors.linkedinUrl ? "linkedin-url-error" : undefined
                    }
                    {...register("linkedinUrl")}
                  />
                </ProfileField>
                <ProfileField
                  id="researchgate-url"
                  label="ResearchGate profile"
                  hint="optional"
                  error={errors.researchGateUrl?.message}
                >
                  <Input
                    id="researchgate-url"
                    type="url"
                    placeholder="https://www.researchgate.net/profile/..."
                    aria-invalid={Boolean(errors.researchGateUrl)}
                    aria-describedby={
                      errors.researchGateUrl
                        ? "researchgate-url-error"
                        : undefined
                    }
                    {...register("researchGateUrl")}
                  />
                </ProfileField>
                <ProfileField
                  id="website-url"
                  label="Professional website"
                  hint="optional"
                  error={errors.websiteUrl?.message}
                >
                  <Input
                    id="website-url"
                    type="url"
                    placeholder="https://example.com"
                    aria-invalid={Boolean(errors.websiteUrl)}
                    aria-describedby={
                      errors.websiteUrl ? "website-url-error" : undefined
                    }
                    {...register("websiteUrl")}
                  />
                </ProfileField>
                <ProfileField
                  id="video-intro-url"
                  label="Video introduction URL (YouTube or Vimeo)"
                  hint="optional"
                  error={errors.videoIntroUrl?.message}
                >
                  <Input
                    id="video-intro-url"
                    type="url"
                    placeholder="https://youtu.be/..."
                    aria-invalid={Boolean(errors.videoIntroUrl)}
                    aria-describedby={
                      errors.videoIntroUrl
                        ? "video-intro-url-error"
                        : undefined
                    }
                    {...register("videoIntroUrl")}
                  />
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

          <TabsPanel value="notifications">
            <Card id="notifications">
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div>
                  <CardTitle>Notifications</CardTitle>
                  <CardDescription className="mt-1">
                    Your notification history stays here. Opening this tab marks
                    new notifications as seen.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setNotificationsReloadKey((current) => current + 1)
                  }
                  disabled={isLoadingNotifications}
                >
                  {isLoadingNotifications ? (
                    <LoaderCircle
                      className="mr-2 size-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <RefreshCw
                      className="mr-2 size-4"
                      aria-hidden="true"
                    />
                  )}
                  Refresh
                </Button>
              </CardHeader>
              <CardContent>
                {isLoadingNotifications && notifications.length === 0 ? (
                  <div
                    role="status"
                    className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500 dark:text-slate-400"
                  >
                    <LoaderCircle
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                    Loading notifications...
                  </div>
                ) : notificationsError && notifications.length === 0 ? (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200"
                  >
                    <p>{notificationsError}</p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-3"
                      onClick={() =>
                        setNotificationsReloadKey((current) => current + 1)
                      }
                    >
                      Try again
                    </Button>
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="py-10 text-center">
                    <Bell
                      className="mx-auto size-6 text-slate-400"
                      aria-hidden="true"
                    />
                    <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                      No notifications yet
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      New updates will appear here with their date and time.
                    </p>
                  </div>
                ) : (
                  <ol
                    aria-label="Notification history"
                    className="divide-y divide-slate-200 dark:divide-slate-800"
                  >
                    {notifications.map((notification) => (
                      <li
                        key={notification.id}
                        className="flex flex-col gap-2 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {notification.title}
                            </h3>
                            <Badge
                              variant="outline"
                              className={
                                notification.isRead
                                  ? "text-slate-500"
                                  : "border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300"
                              }
                            >
                              {notification.isRead ? "Seen" : "New"}
                            </Badge>
                          </div>
                          <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
                            {notification.message}
                          </p>
                        </div>
                        <time
                          className="shrink-0 text-xs text-slate-500 dark:text-slate-400"
                          dateTime={notification.createdAt}
                        >
                          {formatNotificationDate(notification.createdAt)}
                        </time>
                      </li>
                    ))}
                  </ol>
                )}
              </CardContent>
            </Card>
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

          <div className="sticky bottom-3 z-20 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-lg backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/90 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isDirty
                ? "You have unsaved profile changes."
                : "Your profile and preferences are up to date."}
            </p>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
              {verificationStatus !== "PENDING" &&
                verificationStatus !== "APPROVED" && (
                  <span
                    className="w-full sm:w-auto"
                    title={
                      profileScore.missingRequired.length > 0
                        ? `Missing required fields: ${profileScore.missingRequired.join(", ")}`
                        : undefined
                    }
                  >
                    <Button
                      type="button"
                      disabled={
                        !profileScore.isVerificationEligible ||
                        isSubmittingVerification ||
                        isSavingProfile ||
                        isUploadingImage
                      }
                      onClick={() => void submitProfileForVerification()}
                      aria-describedby="verification-submit-help"
                      className="w-full gap-2 bg-cyan-700 text-white hover:bg-cyan-800 dark:bg-cyan-400 dark:text-slate-950 dark:hover:bg-cyan-300 sm:w-auto"
                    >
                      {isSubmittingVerification ? (
                        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <ShieldCheck className="size-4" aria-hidden="true" />
                      )}
                      {isSubmittingVerification
                        ? "Submitting…"
                        : verificationStatus === "REJECTED"
                          ? "Resubmit for Admin Approval"
                          : "Submit Profile for Admin Approval"}
                    </Button>
                  </span>
                )}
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
            <p id="verification-submit-help" className="sr-only">
              {profileScore.missingRequired.length > 0
                ? `Complete: ${profileScore.missingRequired.join(", ")}`
                : "Submit your required profile details to the administrator for verification."}
            </p>
          </div>
        </Tabs>
      </form>
    </div>
  );
}
