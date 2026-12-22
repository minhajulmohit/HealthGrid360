"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type FormEvent,
} from "react";
import {
  Bell,
  BellRing,
  Camera,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  MapPin,
  Moon,
  Save,
  Settings2,
  ShieldCheck,
  Sun,
  UserRound,
} from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { useTheme } from "next-themes";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { AdminNotificationsPanel } from "@/components/dashboard/admin/AdminNotificationsPanel";
import { apiFetch } from "@/lib/api-client";
import { authClient } from "@/lib/auth-client";

const adminSettingsSchema = z.object({
  maintenanceMode: z.boolean().default(false),
});

const adminProfileSchema = z.object({
  name: z.string().default(""),
  email: z.string().email().or(z.literal("")).default(""),
  image: z.string().nullable().default(null),
  phoneNumber: z.string().nullable().default(null),
  officeLocation: z.string().nullable().default(null),
  settings: adminSettingsSchema.default({
    maintenanceMode: false,
  }),
});

type AdminProfile = z.infer<typeof adminProfileSchema>;
type PasswordVisibility = {
  current: boolean;
  next: boolean;
  confirm: boolean;
};

const EMPTY_PROFILE: AdminProfile = {
  name: "",
  email: "",
  image: null,
  phoneNumber: null,
  officeLocation: null,
  settings: {
    maintenanceMode: false,
  },
};

const settingsTabs = [
  "personal",
  "security",
  "platform",
  "notifications",
] as const;
type SettingsTab = (typeof settingsTabs)[number];

const subscribeToNothing = () => () => {};
const getClientMountedSnapshot = () => true;
const getServerMountedSnapshot = () => false;

function isSettingsTab(value: string): value is SettingsTab {
  return settingsTabs.some((tab) => tab === value);
}

function getInitials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "AD"
  );
}

function getRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

async function getResponseMessage(response: Response, fallback: string) {
  const body: unknown = await response.json().catch(() => null);
  const record = getRecord(body);
  return typeof record?.message === "string" ? record.message : fallback;
}

function getProfilePayload(body: unknown) {
  const record = getRecord(body);
  if (!record) return body;
  return record.profile ?? record.data ?? body;
}

export default function AdminSettingsPage() {
  const { resolvedTheme, setTheme } = useTheme();
  const themeReady = useSyncExternalStore(
    subscribeToNothing,
    getClientMountedSnapshot,
    getServerMountedSnapshot,
  );
  const [profile, setProfile] = useState<AdminProfile>(EMPTY_PROFILE);
  const [activeTab, setActiveTab] = useState<SettingsTab>("personal");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordVisibility, setPasswordVisibility] =
    useState<PasswordVisibility>({
      current: false,
      next: false,
      confirm: false,
    });
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const selectNotificationsTab = () => {
      if (window.location.hash === "#notifications") {
        setActiveTab("notifications");
      }
    };
    selectNotificationsTab();
    window.addEventListener("hashchange", selectNotificationsTab);
    return () => window.removeEventListener("hashchange", selectNotificationsTab);
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function loadProfile() {
      setIsLoading(true);
      setLoadError("");

      try {
        const response = await apiFetch("/api/admin/profile", {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(
            await getResponseMessage(
              response,
              "Unable to load admin profile settings.",
            ),
          );
        }

        const body: unknown = await response.json();
        const parsedProfile = adminProfileSchema.safeParse(
          getProfilePayload(body),
        );
        if (!parsedProfile.success) {
          throw new Error("The admin profile response was invalid.");
        }

        setProfile(parsedProfile.data);
      } catch (error) {
        if (controller.signal.aborted) return;
        const message =
          error instanceof Error
            ? error.message
            : "Unable to load admin profile settings.";
        setLoadError(message);
        toast.error(message);
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }

    void loadProfile();
    return () => controller.abort();
  }, [refreshKey]);

  function updateProfile<K extends keyof AdminProfile>(
    key: K,
    value: AdminProfile[K],
  ) {
    setProfile((current) => ({ ...current, [key]: value }));
  }

  function updateSetting(
    key: keyof AdminProfile["settings"],
    value: boolean,
  ) {
    setProfile((current) => ({
      ...current,
      settings: { ...current.settings, [key]: value },
    }));
  }

  async function handleAvatarUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Select a valid image file for your avatar.");
      event.target.value = "";
      return;
    }

    setIsUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append("image", file);

      const response = await apiFetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      if (!response.ok) {
        throw new Error(
          await getResponseMessage(response, "Avatar upload failed."),
        );
      }

      const body: unknown = await response.json();
      const upload = getRecord(body);
      if (typeof upload?.imageUrl !== "string") {
        throw new Error("The upload service returned an invalid image URL.");
      }

      updateProfile("image", upload.imageUrl);
      toast.success("Avatar uploaded. Save your settings to apply it.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Avatar upload failed.",
      );
    } finally {
      setIsUploadingAvatar(false);
      event.target.value = "";
    }
  }

  async function handleSaveSettings() {
    if (!profile.name.trim()) {
      toast.error("Full name is required.");
      return;
    }

    setIsSaving(true);
    try {
      const response = await apiFetch("/api/admin/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: profile.name.trim(),
          image: profile.image,
          phoneNumber: profile.phoneNumber?.trim() ?? "",
          officeLocation: profile.officeLocation?.trim() ?? "",
          settings: profile.settings,
        }),
      });
      if (!response.ok) {
        throw new Error(
          await getResponseMessage(response, "Unable to save admin settings."),
        );
      }

      toast.success("Admin settings updated successfully!");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to save admin settings.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handlePasswordChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!currentPassword || !newPassword || !confirmPassword) {
      toast.error("Complete all password fields before saving.");
      return;
    }
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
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
        throw new Error(error.message || "Unable to update your password.");
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password updated successfully!");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to update your password.",
      );
    } finally {
      setIsChangingPassword(false);
    }
  }

  if (isLoading) {
    return (
      <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <Skeleton className="h-44 rounded-3xl bg-slate-200 dark:bg-slate-800/70" />
        <Skeleton className="h-12 rounded-xl bg-slate-200 dark:bg-slate-800/70" />
        <Skeleton className="h-96 rounded-3xl bg-slate-200 dark:bg-slate-800/70" />
      </main>
    );
  }

  if (loadError) {
    return (
      <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
        <Card className="border-slate-200 bg-white/80 text-slate-900 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100">
          <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
            <ShieldCheck className="size-10 text-rose-400" aria-hidden="true" />
            <div>
              <h1 className="text-lg font-semibold">Settings unavailable</h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{loadError}</p>
            </div>
            <Button
              type="button"
              onClick={() => setRefreshKey((key) => key + 1)}
              className="bg-teal-600 text-white hover:bg-teal-500"
            >
              Try again
            </Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 text-slate-900 sm:px-6 lg:px-8 dark:text-slate-100">
      <Card className="overflow-hidden border-slate-200 bg-white/80 shadow-xl shadow-slate-900/5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:shadow-black/10">
        <CardContent className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div className="flex min-w-0 items-center gap-5">
            <div className="relative shrink-0">
              <Avatar className="size-20 border border-slate-200 ring-4 ring-teal-500/10 dark:border-slate-700">
                {profile.image && (
                  <AvatarImage
                    src={profile.image}
                    alt={`${profile.name || "Admin"} avatar`}
                  />
                )}
                <AvatarFallback className="bg-teal-50 text-lg font-semibold text-teal-800 dark:bg-slate-800 dark:text-teal-200">
                  {getInitials(profile.name)}
                </AvatarFallback>
              </Avatar>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                className="sr-only"
                aria-label="Upload admin avatar"
                onChange={handleAvatarUpload}
              />
              <Button
                type="button"
                size="icon-sm"
                aria-label="Upload admin avatar"
                disabled={isUploadingAvatar}
                onClick={() => avatarInputRef.current?.click()}
                className="absolute -bottom-1 -right-1 rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                {isUploadingAvatar ? (
                  <LoaderCircle className="animate-spin" aria-hidden="true" />
                ) : (
                  <Camera aria-hidden="true" />
                )}
              </Button>
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Admin profile</p>
              <h1 className="mt-1 truncate text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">
                {profile.name || "System Administrator"}
              </h1>
              <p className="mt-1 truncate text-sm text-slate-600 dark:text-slate-400">
                {profile.email || "Email unavailable"}
              </p>
            </div>
          </div>
          <Badge className="w-fit gap-1.5 border border-teal-200 bg-teal-50 px-3 py-1.5 text-teal-800 hover:bg-teal-50 dark:border-teal-400/20 dark:bg-teal-400/10 dark:text-teal-200 dark:hover:bg-teal-400/10">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            System Administrator
          </Badge>
        </CardContent>
      </Card>

      <Tabs
        value={activeTab}
        onValueChange={(value) => {
          if (isSettingsTab(value)) setActiveTab(value);
        }}
      >
        <TabsList
          aria-label="Admin settings sections"
          className="grid h-auto grid-cols-2 gap-1 rounded-2xl border-slate-200 bg-slate-100/80 p-1.5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 sm:grid-cols-4"
        >
          <TabsTab value="personal" className="gap-2 text-slate-600 dark:text-slate-300">
            <UserRound className="size-4" aria-hidden="true" />
            Personal Info
          </TabsTab>
          <TabsTab value="security" className="gap-2 text-slate-600 dark:text-slate-300">
            <KeyRound className="size-4" aria-hidden="true" />
            Security
          </TabsTab>
          <TabsTab value="platform" className="gap-2 text-slate-600 dark:text-slate-300">
            <Settings2 className="size-4" aria-hidden="true" />
            Platform
          </TabsTab>
          <TabsTab value="notifications" className="gap-2 text-slate-600 dark:text-slate-300">
            <Bell className="size-4" aria-hidden="true" />
            Notifications
          </TabsTab>
        </TabsList>

        <TabsPanel value="personal" className="mt-5">
          <Card className="border-slate-200 bg-white/80 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
            <CardHeader>
              <CardTitle className="text-slate-900 dark:text-white">Personal information</CardTitle>
              <CardDescription className="text-slate-600 dark:text-slate-400">
                Update your administrator contact and workplace details.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="admin-name" className="text-slate-700 dark:text-slate-300">
                  Full Name
                </Label>
                <Input
                  id="admin-name"
                  autoComplete="name"
                  value={profile.name}
                  onChange={(event) => updateProfile("name", event.target.value)}
                  placeholder="Your full name"
                  className="border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="admin-email" className="text-slate-700 dark:text-slate-300">
                  Email address
                </Label>
                <Input
                  id="admin-email"
                  type="email"
                  value={profile.email}
                  readOnly
                  aria-readonly="true"
                  className="border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400"
                />
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Your account email is managed by your sign-in provider.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="admin-phone" className="text-slate-700 dark:text-slate-300">
                  Phone Number
                </Label>
                <Input
                  id="admin-phone"
                  type="tel"
                  autoComplete="tel"
                  value={profile.phoneNumber ?? ""}
                  onChange={(event) =>
                    updateProfile("phoneNumber", event.target.value)
                  }
                  placeholder="+1 555 000 0000"
                  className="border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="admin-location" className="text-slate-700 dark:text-slate-300">
                  Office Location
                </Label>
                <div className="relative">
                  <MapPin
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500"
                    aria-hidden="true"
                  />
                  <Input
                    id="admin-location"
                    value={profile.officeLocation ?? ""}
                    onChange={(event) =>
                      updateProfile("officeLocation", event.target.value)
                    }
                    placeholder="City, country"
                    className="border-slate-300 bg-white pl-9 text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsPanel>

        <TabsPanel value="security" className="mt-5">
          <Card className="border-slate-200 bg-white/80 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
            <CardHeader>
              <CardTitle className="text-slate-900 dark:text-white">Security</CardTitle>
              <CardDescription className="text-slate-600 dark:text-slate-400">
                Use a strong password that you do not reuse on other sites.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handlePasswordChange}
                className="max-w-2xl space-y-5"
              >
                <PasswordField
                  id="current-password"
                  label="Current Password"
                  value={currentPassword}
                  visible={passwordVisibility.current}
                  autoComplete="current-password"
                  onChange={setCurrentPassword}
                  onToggle={() =>
                    setPasswordVisibility((current) => ({
                      ...current,
                      current: !current.current,
                    }))
                  }
                />
                <PasswordField
                  id="new-password"
                  label="New Password"
                  value={newPassword}
                  visible={passwordVisibility.next}
                  autoComplete="new-password"
                  onChange={setNewPassword}
                  onToggle={() =>
                    setPasswordVisibility((current) => ({
                      ...current,
                      next: !current.next,
                    }))
                  }
                />
                <PasswordField
                  id="confirm-password"
                  label="Confirm Password"
                  value={confirmPassword}
                  visible={passwordVisibility.confirm}
                  autoComplete="new-password"
                  onChange={setConfirmPassword}
                  onToggle={() =>
                    setPasswordVisibility((current) => ({
                      ...current,
                      confirm: !current.confirm,
                    }))
                  }
                />
                <Button
                  type="submit"
                  disabled={isChangingPassword}
                  className="bg-teal-600 text-white hover:bg-teal-500"
                >
                  {isChangingPassword ? (
                    <LoaderCircle className="animate-spin" aria-hidden="true" />
                  ) : (
                    <KeyRound aria-hidden="true" />
                  )}
                  {isChangingPassword ? "Updating password..." : "Update password"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsPanel>

        <TabsPanel value="platform" className="mt-5 space-y-5">
          <Card className="border-slate-200 bg-white/80 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
            <CardHeader>
              <CardTitle className="text-slate-900 dark:text-white">
                Platform availability
              </CardTitle>
              <CardDescription className="text-slate-600 dark:text-slate-400">
                Maintenance mode blocks public and non-admin access. Administrators can still sign in and manage the platform.
              </CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-slate-200 dark:divide-slate-800">
              <SettingToggle
                title="System Maintenance Mode"
                description="Show a maintenance notice to visitors and block non-admin API access until disabled."
                checked={profile.settings.maintenanceMode}
                onCheckedChange={(checked) =>
                  updateSetting("maintenanceMode", checked)
                }
              />
            </CardContent>
          </Card>
          <Card className="border-slate-200 bg-white/80 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
            <CardHeader>
              <CardTitle className="text-slate-900 dark:text-white">
                Appearance
              </CardTitle>
              <CardDescription className="text-slate-600 dark:text-slate-400">
                Choose a theme for this browser. Your choice is saved automatically.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                type="button"
                variant="outline"
                disabled={!themeReady}
                aria-label={
                  resolvedTheme === "dark"
                    ? "Switch to light theme"
                    : "Switch to dark theme"
                }
                onClick={() =>
                  setTheme(resolvedTheme === "dark" ? "light" : "dark")
                }
              >
                {resolvedTheme === "dark" ? (
                  <Sun className="size-4" aria-hidden="true" />
                ) : (
                  <Moon className="size-4" aria-hidden="true" />
                )}
                Switch to {resolvedTheme === "dark" ? "light" : "dark"} theme
              </Button>
            </CardContent>
          </Card>
        </TabsPanel>
        <TabsPanel value="notifications">
          <AdminNotificationsPanel isActive={activeTab === "notifications"} />
        </TabsPanel>
      </Tabs>

      <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Your changes are applied after saving.
        </p>
        <Button
          type="button"
          disabled={isSaving || isUploadingAvatar}
          onClick={() => void handleSaveSettings()}
          className="min-w-36 bg-teal-600 text-white hover:bg-teal-500"
        >
          {isSaving ? (
            <LoaderCircle className="animate-spin" aria-hidden="true" />
          ) : (
            <Save aria-hidden="true" />
          )}
          {isSaving ? "Saving..." : "Save settings"}
        </Button>
      </div>
    </main>
  );
}

function PasswordField({
  id,
  label,
  value,
  visible,
  autoComplete,
  onChange,
  onToggle,
}: {
  id: string;
  label: string;
  value: string;
  visible: boolean;
  autoComplete: string;
  onChange: (value: string) => void;
  onToggle: () => void;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="text-slate-700 dark:text-slate-300">
        {label}
      </Label>
      <div className="relative">
        <Input
          id={id}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="border-slate-300 bg-white pr-11 text-slate-900 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={visible ? `Hide ${label}` : `Show ${label}`}
          onClick={onToggle}
          className="absolute right-1 top-1/2 -translate-y-1/2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          {visible ? (
            <EyeOff className="size-4" aria-hidden="true" />
          ) : (
            <Eye className="size-4" aria-hidden="true" />
          )}
        </Button>
      </div>
    </div>
  );
}

function SettingToggle({
  title,
  description,
  checked,
  onCheckedChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-5 py-5 first:pt-0 last:pb-0">
      <div className="flex min-w-0 gap-3">
        <BellRing
          className="mt-0.5 size-4 shrink-0 text-teal-300"
          aria-hidden="true"
        />
        <div>
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{title}</p>
          <p className="mt-1 text-sm leading-5 text-slate-600 dark:text-slate-400">{description}</p>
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
