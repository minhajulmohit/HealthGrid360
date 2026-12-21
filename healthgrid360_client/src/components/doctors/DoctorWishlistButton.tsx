"use client";

import { useRouter } from "next/navigation";
import { Heart, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useWishlist } from "@/components/providers/WishlistProvider";

interface DoctorWishlistButtonProps {
  doctorId: string;
  doctorName: string;
  onSavedChange?: (saved: boolean) => void;
}

export function DoctorWishlistButton({
  doctorId,
  doctorName,
  onSavedChange,
}: DoctorWishlistButtonProps) {
  const router = useRouter();
  const {
    isPatient,
    isAuthenticated,
    isSessionPending,
    isLoading,
    isSaved,
    isSaving,
    toggleSavedDoctor,
  } = useWishlist();
  const saved = isSaved(doctorId);
  const saving = isSaving(doctorId);

  async function handleToggle() {
    if (!isPatient) {
      toast.info("Sign in with a patient account to save specialists.");
      if (!isAuthenticated && !isSessionPending) router.push("/login");
      return;
    }

    const nextSaved = await toggleSavedDoctor(doctorId, doctorName);
    if (nextSaved !== null) onSavedChange?.(nextSaved);
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      disabled={isSessionPending || (isPatient && isLoading) || saving}
      onClick={() => void handleToggle()}
      aria-label={
        saved
          ? `Remove ${doctorName} from saved specialists`
          : `Save ${doctorName} to saved specialists`
      }
      aria-pressed={saved}
      title={saved ? "Remove from saved specialists" : "Save specialist"}
      className="size-9 shrink-0 border-slate-200 bg-white/80 text-slate-500 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-400 dark:hover:border-rose-400/40 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
    >
      {saving ? (
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
      ) : (
        <Heart
          className={`size-4 ${saved ? "fill-current text-rose-500" : ""}`}
          aria-hidden="true"
        />
      )}
    </Button>
  );
}
