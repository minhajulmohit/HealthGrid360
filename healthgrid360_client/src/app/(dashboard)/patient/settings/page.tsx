"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import {
  Bell,
  CalendarClock,
  Camera,
  CheckCheck,
  Eye,
  EyeOff,
  HeartPulse,
  KeyRound,
  LoaderCircle,
  Moon,
  Save,
  ShieldCheck,
  Sun,
  UserRound,
  Volume2,
} from "lucide-react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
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
import { apiFetch } from "@/lib/api-client";
import { authClient } from "@/lib/auth-client";
import {
  storeAccessibilityPreferences,
  type AccessibilityPreferences,
} from "@/lib/accessibility-preferences";
import {
  getUserNotifications,
  markAllUserNotificationsRead,
  notificationsReadEvent,
  type UserNotification,
} from "@/lib/notifications";

type SettingsTab = "personal" | "medical" | "security" | "notifications";

interface SerialNotificationItem {
  id: string;
  kind: "UPCOMING" | "SYSTEM";
  title: string;
  message: string;
  timestamp: string;
  isRead: boolean;
}

type GenderOption = "FEMALE" | "MALE" | "OTHER" | "PREFER_NOT_TO_SAY" | "";
type BloodGroupOption =
  | "A+"
  | "A-"
  | "B+"
  | "B-"
  | "AB+"
  | "AB-"
  | "O+"
  | "O-"
  | "";

interface PatientSettingsState {
  name: string;
  email: string;
  image: string;
  phoneNumber: string;
  dateOfBirth: string;
  gender: GenderOption;
  bloodGroup: BloodGroupOption;
  emergencyContactPhone: string;
  emergencyContactRelation: string;
  height: string;
  weight: string;
  knownAllergies: string;
  chronicConditions: string;
  currentMedications: string;
  accessibilityPreferences: AccessibilityPreferences;
}

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;

const INITIAL_SETTINGS: PatientSettingsState = {
  name: "",
  email: "",
  image: "",
  phoneNumber: "",
  dateOfBirth: "",
  gender: "",
  bloodGroup: "",
  emergencyContactPhone: "",
  emergencyContactRelation: "",
  height: "",
  weight: "",
  knownAllergies: "",
  chronicConditions: "",
  currentMedications: "",
  accessibilityPreferences: {
    isSoundEnabled: false,
    isSpeechEnabled: false,
    highContrast: false,
    reducedMotion: false,
  },
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "PT";
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export default function PatientSettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>("personal");
  const { resolvedTheme, setTheme } = useTheme();
  const [form, setForm] = useState<PatientSettingsState>(INITIAL_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

  // Password Change State
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // Notifications State
  const [rawNotifications, setRawNotifications] = useState<UserNotification[]>(
    [],
  );
  const [serialNotifications, setSerialNotifications] = useState<
    SerialNotificationItem[]
  >([]);
  const [isLoadingNotifications, setIsLoadingNotifications] = useState(false);
  const [isMarkingRead, setIsMarkingRead] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  async function syncAuthImage(image: string | null) {
    try {
      const { error } = await authClient.updateUser({ image });
      if (error) throw new Error(error.message || "Unable to update account avatar.");
      return true;
    } catch (error) {
      console.error("Updating the account avatar failed", error);
      toast.warning("Photo saved. Refresh the page if your account avatar does not update.");
      return false;
    }
  }

  // Sync #notifications hash with active tab
  useEffect(() => {
    const syncHash = () => {
      if (window.location.hash === "#notifications") {
        setActiveTab("notifications");
      }
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function loadNotifications() {
      setIsLoadingNotifications(true);
      try {
        const [notifRes, apptRes] = await Promise.allSettled([
          getUserNotifications(),
          apiFetch("/api/appointments/my-appointments").then((r) =>
            r.ok ? r.json() : null,
          ),
        ]);

        if (!isMounted) return;

        const items: SerialNotificationItem[] = [];

        if (apptRes.status === "fulfilled" && apptRes.value) {
          const record = apptRes.value as Record<string, unknown>;
          const list = Array.isArray(record.appointments)
            ? record.appointments
            : Array.isArray(record.data)
              ? record.data
              : [];
          const now = Date.now();
          for (const entry of list) {
            if (typeof entry !== "object" || entry === null) continue;
            const appt = entry as Record<string, unknown>;
            const status = String(appt.status ?? "").toUpperCase();
            const paymentStatus = String(
              appt.paymentStatus ?? "",
            ).toUpperCase();
            if (status === "CANCELLED" || status === "COMPLETED") continue;
            if (paymentStatus !== "PAID") continue;
            const slot = appt.slotId as Record<string, unknown> | undefined;
            const doctor = appt.doctorId as Record<string, unknown> | undefined;
            const dateStr =
              typeof slot?.date === "string"
                ? slot.date
                : typeof appt.appointmentDate === "string"
                  ? appt.appointmentDate
                  : "";
            const timeStr =
              typeof slot?.startTime === "string" ? slot.startTime : "";
            const parsedDate = dateStr ? Date.parse(dateStr) : Number.NaN;
            if (!Number.isNaN(parsedDate) && parsedDate < now - 86_400_000) {
              continue;
            }
            const doctorName =
              typeof doctor?.name === "string" ? doctor.name : "your specialist";
            const department =
              typeof doctor?.specialty === "string" ? doctor.specialty : "";
            items.push({
              id: `appt-${String(appt._id ?? Math.random())}`,
              kind: "UPCOMING",
              title: `Upcoming Appointment with ${doctorName}`,
              message: [
                department ? `Department: ${department}` : "",
                dateStr ? `Date: ${dateStr}` : "",
                timeStr ? `Time: ${timeStr}` : "",
                `Status: ${status || "BOOKED"}`,
              ]
                .filter(Boolean)
                .join(" · "),
              timestamp: dateStr || new Date().toISOString(),
              isRead: false,
            });
          }
        }

        if (notifRes.status === "fulfilled") {
          setRawNotifications(notifRes.value.notifications);
          for (const n of notifRes.value.notifications) {
            items.push({
              id: n.id,
              kind: "SYSTEM",
              title: n.title,
              message: n.message,
              timestamp: n.createdAt,
              isRead: n.isRead,
            });
          }
        }

        setSerialNotifications(items);
      } finally {
        if (isMounted) setIsLoadingNotifications(false);
      }
    }

    void loadNotifications();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function loadPatientProfile() {
      setIsLoading(true);
      try {
        let response = await apiFetch("/api/patient/profile");
        if (response.status === 404) {
          response = await apiFetch("/api/users/me");
        }
        if (!response.ok) {
          const errorBody = await response.json().catch(() => null);
          throw new Error(
            errorBody?.message || "Failed to load patient profile settings.",
          );
        }

        const data = await response.json();
        if (!isMounted) return;

        setForm({
          name: data.name ?? "",
          email: data.email ?? "",
          image: data.image ?? "",
          phoneNumber: data.phoneNumber ?? "",
          dateOfBirth: data.dateOfBirth ?? "",
          gender: data.gender ?? "",
          bloodGroup: data.bloodGroup ?? "",
          emergencyContactPhone: data.emergencyContactPhone ?? "",
          emergencyContactRelation: data.emergencyContactRelation ?? "",
          height: data.height ?? "",
          weight: data.weight ?? "",
          knownAllergies: data.knownAllergies ?? "",
          chronicConditions: data.chronicConditions ?? "",
          currentMedications: data.currentMedications ?? "",
          accessibilityPreferences: {
            isSoundEnabled:
              data.accessibilityPreferences?.isSoundEnabled ?? false,
            isSpeechEnabled:
              data.accessibilityPreferences?.isSpeechEnabled ?? false,
            highContrast: data.accessibilityPreferences?.highContrast ?? false,
            reducedMotion:
              data.accessibilityPreferences?.reducedMotion ?? false,
          },
        });
        storeAccessibilityPreferences({
          isSoundEnabled:
            data.accessibilityPreferences?.isSoundEnabled ?? false,
          isSpeechEnabled:
            data.accessibilityPreferences?.isSpeechEnabled ?? false,
          highContrast: data.accessibilityPreferences?.highContrast ?? false,
          reducedMotion: data.accessibilityPreferences?.reducedMotion ?? false,
        });
      } catch (error) {
        if (!isMounted) return;
        const message =
          error instanceof Error
            ? error.message
            : "Could not load your profile settings.";
        toast.error(message);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    void loadPatientProfile();

    return () => {
      isMounted = false;
    };
  }, []);

  async function handlePhotoUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please select a valid image file (PNG, JPG, or WebP).");
      return;
    }

    setIsUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.append("image", file);

      const response = await apiFetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const errorBody = await response.json().catch(() => null);
        throw new Error(errorBody?.message || "Photo upload failed.");
      }

      const data = await response.json();
      if (typeof data?.imageUrl !== "string") {
        throw new Error("Upload service did not return a valid image URL.");
      }

      let profileResponse = await apiFetch("/api/patient/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: data.imageUrl }),
      });
      if (profileResponse.status === 404) {
        profileResponse = await apiFetch("/api/users/me", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image: data.imageUrl }),
        });
      }
      if (!profileResponse.ok) {
        const errorBody = await profileResponse.json().catch(() => null);
        throw new Error(errorBody?.message || "Could not save your profile photo.");
      }

      setForm((prev) => ({ ...prev, image: data.imageUrl }));
      const authImageSynced = await syncAuthImage(data.imageUrl);
      if (authImageSynced) {
        toast.success("Photo uploaded and saved to your profile.");
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to upload photo.";
      toast.error(message);
    } finally {
      setIsUploadingPhoto(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!form.name.trim()) {
      toast.error("Full Name is required.");
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        image: form.image.trim() ? form.image.trim() : null,
        phoneNumber: form.phoneNumber.trim(),
        dateOfBirth: form.dateOfBirth.trim(),
        gender: form.gender || null,
        bloodGroup: form.bloodGroup || null,
        emergencyContactPhone: form.emergencyContactPhone.trim(),
        emergencyContactRelation: form.emergencyContactRelation.trim(),
        height: form.height.trim(),
        weight: form.weight.trim(),
        knownAllergies: form.knownAllergies.trim(),
        chronicConditions: form.chronicConditions.trim(),
        currentMedications: form.currentMedications.trim(),
        accessibilityPreferences: form.accessibilityPreferences,
      };

      let response = await apiFetch("/api/patient/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (response.status === 404) {
        // Fallback for older backend servers that only expose /api/users/me
        const legacyPayload = {
          name: payload.name,
          image: payload.image,
          phoneNumber: payload.phoneNumber,
          gender: payload.gender,
          bloodGroup: payload.bloodGroup,
          emergencyContactPhone: payload.emergencyContactPhone,
          knownAllergies: payload.knownAllergies,
          chronicConditions: payload.chronicConditions,
          accessibilityPreferences: payload.accessibilityPreferences,
        };
        response = await apiFetch("/api/users/me", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(legacyPayload),
        });
      }

      if (!response.ok) {
        const errorBody = await response.json().catch(() => null);
        throw new Error(errorBody?.message || "Failed to update profile.");
      }

      storeAccessibilityPreferences(form.accessibilityPreferences);
      const authImageSynced = await syncAuthImage(payload.image);
      if (authImageSynced) {
        toast.success("Profile updated successfully!");
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not save your changes.";
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handlePasswordChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!currentPassword || !newPassword || !confirmNewPassword) {
      toast.error("Please fill in all password fields.");
      return;
    }
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      toast.error("New password and confirmation do not match.");
      return;
    }

    setIsChangingPassword(true);
    try {
      const { error } = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: false,
      });

      if (error) {
        throw new Error(error.message || "Failed to change password.");
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      toast.success("Password updated successfully!");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not change password.";
      toast.error(message);
    } finally {
      setIsChangingPassword(false);
    }
  }

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <div className="space-y-2">
          <Skeleton className="h-8 w-56 bg-slate-200 dark:bg-slate-800" />
          <Skeleton className="h-4 w-80 bg-slate-200 dark:bg-slate-800/80" />
        </div>
        <Skeleton className="h-12 w-full rounded-2xl bg-slate-200 dark:bg-slate-800" />
        <Skeleton className="h-96 w-full rounded-3xl bg-slate-200 dark:bg-slate-800/70" />
      </div>
    );
  }

  return (
    <div className="relative mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* Subtle Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute -left-24 top-10 size-80 rounded-full bg-teal-400/10 blur-3xl dark:bg-teal-500/10" />
        <div className="absolute -right-24 bottom-10 size-80 rounded-full bg-indigo-400/10 blur-3xl dark:bg-indigo-500/10" />
      </div>

      {/* Page Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Badge className="mb-2 border border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-400/25 dark:bg-teal-500/10 dark:text-teal-200">
            HealthGrid 360 · Patient Portal
          </Badge>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Profile Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage your personal details, medical profile, security credentials,
            and notification preferences.
          </p>
        </div>
      </header>

      <Tabs
        value={activeTab}
        onValueChange={(value) => setActiveTab(value as SettingsTab)}
        className="space-y-6"
      >
        <TabsList className="grid h-auto w-full grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100/90 p-1.5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 sm:grid-cols-4">
          <TabsTab
            value="personal"
            className="flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium sm:text-sm"
          >
            <UserRound className="size-4" aria-hidden="true" />
            <span>Personal Info</span>
          </TabsTab>
          <TabsTab
            value="medical"
            className="flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium sm:text-sm"
          >
            <HeartPulse className="size-4" aria-hidden="true" />
            <span>Medical Profile</span>
          </TabsTab>
          <TabsTab
            value="security"
            className="flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium sm:text-sm"
          >
            <ShieldCheck className="size-4" aria-hidden="true" />
            <span>Security &amp; Accessibility</span>
          </TabsTab>
          <TabsTab
            value="notifications"
            className="flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium sm:text-sm"
          >
            <Bell className="size-4" aria-hidden="true" />
            <span>Notifications</span>
          </TabsTab>
        </TabsList>

        {/* TAB 1: PERSONAL INFO */}
        <TabsPanel value="personal">
          <form onSubmit={handleSaveProfile}>
            <Card className="rounded-3xl border border-slate-200 bg-white/90 shadow-xl shadow-slate-900/5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:shadow-2xl dark:shadow-black/40">
              <CardHeader className="border-b border-slate-200/80 pb-5 dark:border-slate-800">
                <CardTitle className="text-lg font-semibold text-slate-900 dark:text-white">
                  Personal Information
                </CardTitle>
                <CardDescription className="text-slate-500 dark:text-slate-400">
                  Update your profile photo, contact details, and emergency
                  contact information.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-6 pt-6">
                {/* Avatar Upload Section */}
                <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-4">
                    <Avatar className="size-16 border border-teal-200 bg-teal-50 dark:border-teal-400/25 dark:bg-teal-500/10">
                      {form.image && (
                        <AvatarImage
                          src={form.image}
                          alt={form.name || "Patient"}
                          referrerPolicy="no-referrer"
                        />
                      )}
                      <AvatarFallback className="text-base font-semibold text-teal-700 dark:text-teal-300">
                        {getInitials(form.name)}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">
                        Profile Avatar
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Upload a photo or paste an ImgBB / HTTPS image URL below.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                      aria-label="Upload profile photo"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isUploadingPhoto}
                      onClick={() => fileInputRef.current?.click()}
                      className="gap-2 rounded-xl border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      {isUploadingPhoto ? (
                        <LoaderCircle className="size-4 animate-spin" />
                      ) : (
                        <Camera className="size-4" />
                      )}
                      <span>
                        {isUploadingPhoto ? "Uploading..." : "Upload Photo"}
                      </span>
                    </Button>
                  </div>
                </div>

                {/* Avatar URL Input */}
                <div className="space-y-2">
                  <Label htmlFor="avatar-url">Profile Image URL (ImgBB / HTTPS)</Label>
                  <Input
                    id="avatar-url"
                    type="url"
                    value={form.image}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, image: event.target.value }))
                    }
                    placeholder="https://i.ibb.co/example/avatar.png"
                    className="rounded-xl border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/60"
                  />
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                  {/* Full Name */}
                  <div className="space-y-2">
                    <Label htmlFor="full-name">Full Name</Label>
                    <Input
                      id="full-name"
                      required
                      value={form.name}
                      onChange={(event) =>
                        setForm((prev) => ({ ...prev, name: event.target.value }))
                      }
                      placeholder="e.g. Rahima Khatun"
                      className="rounded-xl border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/60"
                    />
                  </div>

                  {/* Email (Read-only) */}
                  <div className="space-y-2">
                    <Label htmlFor="email">Email Address</Label>
                    <Input
                      id="email"
                      type="email"
                      value={form.email}
                      disabled
                      readOnly
                      className="cursor-not-allowed rounded-xl border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-400"
                    />
                  </div>

                  {/* Phone Number */}
                  <div className="space-y-2">
                    <Label htmlFor="phone-number">Phone Number</Label>
                    <Input
                      id="phone-number"
                      type="tel"
                      value={form.phoneNumber}
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          phoneNumber: event.target.value,
                        }))
                      }
                      placeholder="+880 1XXX-XXXXXX"
                      className="rounded-xl border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/60"
                    />
                  </div>

                  {/* Date of Birth */}
                  <div className="space-y-2">
                    <Label htmlFor="date-of-birth">Date of Birth</Label>
                    <Input
                      id="date-of-birth"
                      type="date"
                      value={form.dateOfBirth}
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          dateOfBirth: event.target.value,
                        }))
                      }
                      className="rounded-xl border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/60"
                    />
                  </div>

                  {/* Gender */}
                  <div className="space-y-2">
                    <Label htmlFor="gender">Gender</Label>
                    <Select
                      id="gender"
                      value={form.gender}
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          gender: event.target.value as GenderOption,
                        }))
                      }
                    >
                      <option value="">Select gender</option>
                      <option value="MALE">Male</option>
                      <option value="FEMALE">Female</option>
                      <option value="OTHER">Other</option>
                      <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
                    </Select>
                  </div>

                  {/* Blood Group */}
                  <div className="space-y-2">
                    <Label htmlFor="blood-group">Blood Group</Label>
                    <Select
                      id="blood-group"
                      value={form.bloodGroup}
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          bloodGroup: event.target.value as BloodGroupOption,
                        }))
                      }
                    >
                      <option value="">Select blood group</option>
                      {BLOOD_GROUPS.map((group) => (
                        <option key={group} value={group}>
                          {group}
                        </option>
                      ))}
                    </Select>
                  </div>

                  {/* Emergency Contact Number */}
                  <div className="space-y-2">
                    <Label htmlFor="emergency-phone">
                      Emergency Contact Number
                    </Label>
                    <Input
                      id="emergency-phone"
                      type="tel"
                      value={form.emergencyContactPhone}
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          emergencyContactPhone: event.target.value,
                        }))
                      }
                      placeholder="+880 1XXX-XXXXXX"
                      className="rounded-xl border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/60"
                    />
                  </div>

                  {/* Emergency Contact Relation */}
                  <div className="space-y-2">
                    <Label htmlFor="emergency-relation">
                      Emergency Contact Relation
                    </Label>
                    <Input
                      id="emergency-relation"
                      value={form.emergencyContactRelation}
                      onChange={(event) =>
                        setForm((prev) => ({
                          ...prev,
                          emergencyContactRelation: event.target.value,
                        }))
                      }
                      placeholder="e.g. Spouse, Parent, Sibling"
                      className="rounded-xl border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/60"
                    />
                  </div>
                </div>

                <div className="flex justify-end border-t border-slate-200/80 pt-5 dark:border-slate-800">
                  <Button
                    type="submit"
                    disabled={isSaving}
                    data-speech-label="Save Changes"
                    className="gap-2 rounded-xl bg-teal-600 px-5 text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                  >
                    {isSaving ? (
                      <LoaderCircle className="size-4 animate-spin" />
                    ) : (
                      <Save className="size-4" />
                    )}
                    <span>{isSaving ? "Saving..." : "Save Changes"}</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </form>
        </TabsPanel>

        {/* TAB 2: MEDICAL PROFILE */}
        <TabsPanel value="medical">
          <form onSubmit={handleSaveProfile}>
            <Card className="rounded-3xl border border-slate-200 bg-white/90 shadow-xl shadow-slate-900/5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:shadow-2xl dark:shadow-black/40">
              <CardHeader className="border-b border-slate-200/80 pb-5 dark:border-slate-800">
                <CardTitle className="text-lg font-semibold text-slate-900 dark:text-white">
                  Medical Profile
                </CardTitle>
                <CardDescription className="text-slate-500 dark:text-slate-400">
                  Keep your physical metrics, allergies, chronic conditions, and
                  medications up to date for safer consultations.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-5 pt-6">
                <div className="grid gap-5 sm:grid-cols-2">
                  {/* Height */}
                  <div className="space-y-2">
                    <Label htmlFor="height">Height (in cm / ft)</Label>
                    <Input
                      id="height"
                      value={form.height}
                      onChange={(event) =>
                        setForm((prev) => ({ ...prev, height: event.target.value }))
                      }
                      placeholder="e.g. 170 cm or 5'7&quot;"
                      className="rounded-xl border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/60"
                    />
                  </div>

                  {/* Weight */}
                  <div className="space-y-2">
                    <Label htmlFor="weight">Weight (in kg)</Label>
                    <Input
                      id="weight"
                      value={form.weight}
                      onChange={(event) =>
                        setForm((prev) => ({ ...prev, weight: event.target.value }))
                      }
                      placeholder="e.g. 68 kg"
                      className="rounded-xl border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/60"
                    />
                  </div>
                </div>

                {/* Known Allergies */}
                <div className="space-y-2">
                  <Label htmlFor="known-allergies">Known Allergies</Label>
                  <Textarea
                    id="known-allergies"
                    rows={3}
                    value={form.knownAllergies}
                    onChange={(event) =>
                      setForm((prev) => ({
                        ...prev,
                        knownAllergies: event.target.value,
                      }))
                    }
                    placeholder="List any drug, food, or environmental allergies (e.g. Penicillin, Peanuts)..."
                    className="rounded-xl border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/60"
                  />
                </div>

                {/* Chronic Medical Conditions */}
                <div className="space-y-2">
                  <Label htmlFor="chronic-conditions">
                    Chronic Medical Conditions
                  </Label>
                  <Textarea
                    id="chronic-conditions"
                    rows={3}
                    value={form.chronicConditions}
                    onChange={(event) =>
                      setForm((prev) => ({
                        ...prev,
                        chronicConditions: event.target.value,
                      }))
                    }
                    placeholder="e.g. Type 2 Diabetes, Hypertension, Asthma..."
                    className="rounded-xl border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/60"
                  />
                </div>

                {/* Current Medications */}
                <div className="space-y-2">
                  <Label htmlFor="current-medications">
                    Current Medications
                  </Label>
                  <Textarea
                    id="current-medications"
                    rows={3}
                    value={form.currentMedications}
                    onChange={(event) =>
                      setForm((prev) => ({
                        ...prev,
                        currentMedications: event.target.value,
                      }))
                    }
                    placeholder="List any ongoing medications and dosages..."
                    className="rounded-xl border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/60"
                  />
                </div>

                <div className="flex justify-end border-t border-slate-200/80 pt-5 dark:border-slate-800">
                  <Button
                    type="submit"
                    disabled={isSaving}
                    data-speech-label="Save Changes"
                    className="gap-2 rounded-xl bg-teal-600 px-5 text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                  >
                    {isSaving ? (
                      <LoaderCircle className="size-4 animate-spin" />
                    ) : (
                      <Save className="size-4" />
                    )}
                    <span>{isSaving ? "Saving..." : "Save Changes"}</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </form>
        </TabsPanel>

        {/* TAB 3: ACCOUNT & SECURITY */}
        <TabsPanel value="security" className="space-y-6">
          {/* Password Change Card */}
          <form onSubmit={handlePasswordChange}>
            <Card className="rounded-3xl border border-slate-200 bg-white/90 shadow-xl shadow-slate-900/5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:shadow-2xl dark:shadow-black/40">
              <CardHeader className="border-b border-slate-200/80 pb-5 dark:border-slate-800">
                <CardTitle className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-white">
                  <KeyRound className="size-5 text-teal-600 dark:text-teal-400" />
                  Change Password
                </CardTitle>
                <CardDescription className="text-slate-500 dark:text-slate-400">
                  Use a strong password with at least 8 characters to protect
                  your account.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-5 pt-6">
                <div className="grid gap-5 sm:grid-cols-3">
                  {/* Current Password */}
                  <div className="space-y-2">
                    <Label htmlFor="current-password">Current Password</Label>
                    <div className="relative">
                      <Input
                        id="current-password"
                        type={showCurrentPassword ? "text" : "password"}
                        value={currentPassword}
                        onChange={(event) =>
                          setCurrentPassword(event.target.value)
                        }
                        placeholder="••••••••"
                        className="rounded-xl border-slate-200 bg-white pr-10 dark:border-slate-800 dark:bg-slate-950/60"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setShowCurrentPassword((prev) => !prev)
                        }
                        aria-label={
                          showCurrentPassword
                            ? "Hide current password"
                            : "Show current password"
                        }
                        className="absolute inset-y-0 right-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        {showCurrentPassword ? (
                          <EyeOff className="size-4" />
                        ) : (
                          <Eye className="size-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* New Password */}
                  <div className="space-y-2">
                    <Label htmlFor="new-password">New Password</Label>
                    <div className="relative">
                      <Input
                        id="new-password"
                        type={showNewPassword ? "text" : "password"}
                        value={newPassword}
                        onChange={(event) => setNewPassword(event.target.value)}
                        placeholder="••••••••"
                        className="rounded-xl border-slate-200 bg-white pr-10 dark:border-slate-800 dark:bg-slate-950/60"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        aria-label={
                          showNewPassword
                            ? "Hide new password"
                            : "Show new password"
                        }
                        className="absolute inset-y-0 right-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        {showNewPassword ? (
                          <EyeOff className="size-4" />
                        ) : (
                          <Eye className="size-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Confirm New Password */}
                  <div className="space-y-2">
                    <Label htmlFor="confirm-new-password">
                      Confirm New Password
                    </Label>
                    <div className="relative">
                      <Input
                        id="confirm-new-password"
                        type={showConfirmPassword ? "text" : "password"}
                        value={confirmNewPassword}
                        onChange={(event) =>
                          setConfirmNewPassword(event.target.value)
                        }
                        placeholder="••••••••"
                        className="rounded-xl border-slate-200 bg-white pr-10 dark:border-slate-800 dark:bg-slate-950/60"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setShowConfirmPassword((prev) => !prev)
                        }
                        aria-label={
                          showConfirmPassword
                            ? "Hide confirm password"
                            : "Show confirm password"
                        }
                        className="absolute inset-y-0 right-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="size-4" />
                        ) : (
                          <Eye className="size-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end border-t border-slate-200/80 pt-5 dark:border-slate-800">
                  <Button
                    type="submit"
                    disabled={isChangingPassword}
                    className="gap-2 rounded-xl bg-teal-600 px-5 text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                  >
                    {isChangingPassword ? (
                      <LoaderCircle className="size-4 animate-spin" />
                    ) : (
                      <KeyRound className="size-4" />
                    )}
                    <span>
                      {isChangingPassword
                        ? "Changing Password..."
                        : "Change Password"}
                    </span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </form>

          {/* Accessibility Preferences Card */}
          <form onSubmit={handleSaveProfile}>
            <Card className="rounded-3xl border border-slate-200 bg-white/90 shadow-xl shadow-slate-900/5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:shadow-2xl dark:shadow-black/40">
              <CardHeader className="border-b border-slate-200/80 pb-5 dark:border-slate-800">
                <CardTitle className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-white">
                  <Volume2 className="size-5 text-teal-600 dark:text-teal-400" />
                  Accessibility Preferences
                </CardTitle>
                <CardDescription className="text-slate-500 dark:text-slate-400">
                  Changes take effect immediately across your dashboard. Click
                  Save Changes to store them to your account.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4 pt-6">
                <div className="space-y-3">
                  {/* Theme Toggle (Light / Dark Mode) */}
                  <div
                    data-speech-label="Dark Mode Theme Toggle"
                    className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50"
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl border border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-400/25 dark:bg-teal-500/10 dark:text-teal-300">
                        {resolvedTheme === "dark" ? (
                          <Moon className="size-4" aria-hidden="true" />
                        ) : (
                          <Sun className="size-4" aria-hidden="true" />
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          Dark Mode Appearance
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Switch between Light Mode and Linear Dark Mode across
                          the application.
                        </p>
                      </div>
                    </div>
                    <Switch
                      checked={resolvedTheme === "dark"}
                      onCheckedChange={(checked) => {
                        const nextTheme = checked ? "dark" : "light";
                        setTheme(nextTheme);
                        toast.success(
                          `Switched to ${checked ? "Dark" : "Light"} Mode`,
                        );
                      }}
                      aria-label="Dark Mode Appearance"
                      data-speech-label="Dark Mode Appearance"
                    />
                  </div>

                  {(
                    [
                      {
                        key: "isSoundEnabled",
                        title: "Click Sound Feedback",
                        description:
                          "Play a subtle audio cue when clicking buttons, links, or toggles.",
                      },
                      {
                        key: "isSpeechEnabled",
                        title: "Voice Readout (Speech Synthesis)",
                        description:
                          "Read labeled controls aloud when focused or hovered.",
                      },
                      {
                        key: "highContrast",
                        title: "High Contrast Mode",
                        description:
                          "Increase text, border, and focus outline contrast for readability.",
                      },
                      {
                        key: "reducedMotion",
                        title: "Reduced Motion",
                        description:
                          "Minimize UI animations and transitions across the dashboard.",
                      },
                    ] as const
                  ).map((item) => (
                    <div
                      key={item.key}
                      data-speech-label={item.title}
                      className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50"
                    >
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          {item.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {item.description}
                        </p>
                      </div>
                      <Switch
                        checked={form.accessibilityPreferences[item.key]}
                        onCheckedChange={(checked) => {
                          const nextPrefs: AccessibilityPreferences = {
                            ...form.accessibilityPreferences,
                            [item.key]: checked,
                          };
                          setForm((prev) => ({
                            ...prev,
                            accessibilityPreferences: nextPrefs,
                          }));
                          storeAccessibilityPreferences(nextPrefs);
                        }}
                        aria-label={item.title}
                        data-speech-label={item.title}
                      />
                    </div>
                  ))}
                </div>

                <div className="flex justify-end border-t border-slate-200/80 pt-5 dark:border-slate-800">
                  <Button
                    type="submit"
                    disabled={isSaving}
                    data-speech-label="Save Changes"
                    className="gap-2 rounded-xl bg-teal-600 px-5 text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                  >
                    {isSaving ? (
                      <LoaderCircle className="size-4 animate-spin" />
                    ) : (
                      <Save className="size-4" />
                    )}
                    <span>{isSaving ? "Saving..." : "Save Changes"}</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </form>
        </TabsPanel>

        {/* TAB 4: NOTIFICATIONS (UPCOMING & PREVIOUS IN SERIAL TEXT LIST) */}
        <TabsPanel value="notifications" id="notifications">
          <Card className="rounded-3xl border border-slate-200 bg-white/90 shadow-xl shadow-slate-900/5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:shadow-2xl dark:shadow-black/40">
            <CardHeader className="flex flex-col gap-3 border-b border-slate-200/80 pb-5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-white">
                  <Bell className="size-5 text-teal-600 dark:text-teal-400" />
                  Notifications &amp; Upcoming Reminders
                </CardTitle>
                <CardDescription className="text-slate-500 dark:text-slate-400">
                  All upcoming appointment alerts and previous notifications
                  listed serially in text format.
                </CardDescription>
              </div>

              {rawNotifications.some((n) => !n.isRead) && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isMarkingRead}
                  onClick={async () => {
                    setIsMarkingRead(true);
                    try {
                      await markAllUserNotificationsRead(rawNotifications);
                      setRawNotifications((prev) =>
                        prev.map((n) => ({ ...n, isRead: true })),
                      );
                      setSerialNotifications((prev) =>
                        prev.map((item) =>
                          item.kind === "SYSTEM"
                            ? { ...item, isRead: true }
                            : item,
                        ),
                      );
                      window.dispatchEvent(new Event(notificationsReadEvent));
                      toast.success("All notifications marked as read.");
                    } catch (error) {
                      toast.error(
                        error instanceof Error
                          ? error.message
                          : "Could not mark notifications as read.",
                      );
                    } finally {
                      setIsMarkingRead(false);
                    }
                  }}
                  className="gap-1.5 rounded-xl border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {isMarkingRead ? (
                    <LoaderCircle className="size-3.5 animate-spin" />
                  ) : (
                    <CheckCheck className="size-3.5" />
                  )}
                  <span>Mark all as read</span>
                </Button>
              )}
            </CardHeader>

            <CardContent className="pt-6">
              {isLoadingNotifications ? (
                <div className="space-y-3">
                  <Skeleton className="h-16 w-full rounded-2xl bg-slate-200 dark:bg-slate-800" />
                  <Skeleton className="h-16 w-full rounded-2xl bg-slate-200 dark:bg-slate-800" />
                </div>
              ) : serialNotifications.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  No upcoming appointments or notifications yet.
                </div>
              ) : (
                <ol className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-slate-50/70 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950/50">
                  {serialNotifications.map((item, index) => (
                    <li
                      key={item.id}
                      className="flex flex-col gap-1 px-4 py-3.5 text-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          <span className="mr-2 font-mono text-xs text-teal-700 dark:text-teal-300">
                            #{index + 1}
                          </span>
                          {item.title}
                        </span>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          {item.kind === "UPCOMING" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 font-medium text-teal-700 dark:bg-teal-500/15 dark:text-teal-300">
                              <CalendarClock className="size-3" />
                              Upcoming
                            </span>
                          ) : !item.isRead ? (
                            <span className="rounded-full bg-rose-50 px-2 py-0.5 font-medium text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                              New
                            </span>
                          ) : (
                            <span>Previous</span>
                          )}
                          <span>
                            {new Date(item.timestamp).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs leading-5 text-slate-600 dark:text-slate-300">
                        {item.message}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </TabsPanel>
      </Tabs>
    </div>
  );
}
