"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { z } from "zod";
import { apiFetch } from "@/lib/api-client";
import { useSession } from "@/lib/auth-client";

const wishlistResponseSchema = z.object({
  savedDoctorIds: z.array(z.string()),
});

const toggleResponseSchema = z.object({
  doctorId: z.string(),
  saved: z.boolean(),
});

type WishlistContextValue = {
  isPatient: boolean;
  isAuthenticated: boolean;
  isSessionPending: boolean;
  isLoading: boolean;
  isSaved: (doctorId: string) => boolean;
  isSaving: (doctorId: string) => boolean;
  toggleSavedDoctor: (doctorId: string, doctorName: string) => Promise<boolean | null>;
};

const WishlistContext = createContext<WishlistContextValue | null>(null);

async function responseError(response: Response) {
  const payload: unknown = await response.json().catch(() => null);
  if (
    typeof payload === "object" &&
    payload !== null &&
    "message" in payload &&
    typeof payload.message === "string"
  ) {
    return payload.message;
  }
  return `Wishlist request failed (${response.status}).`;
}

export function WishlistProvider({ children }: { children: ReactNode }) {
  const { data: session, isPending: isSessionPending } = useSession();
  const userId = session?.user.id ?? null;
  const isPatient = session?.user.role === "PATIENT";
  const isAuthenticated = Boolean(session);
  const [savedDoctorIds, setSavedDoctorIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [pendingDoctorIds, setPendingDoctorIds] = useState<Set<string>>(
    () => new Set(),
  );
  const isLoading =
    isPatient && userId !== null && loadedUserId !== userId;

  useEffect(() => {
    if (isSessionPending || !isPatient || !userId) return;

    const controller = new AbortController();
    async function loadWishlist() {
      try {
        const response = await apiFetch("/api/patient/wishlist", {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error(await responseError(response));

        const payload: unknown = await response.json();
        const parsed = wishlistResponseSchema.safeParse(payload);
        if (!parsed.success) {
          throw new Error("The wishlist service returned an unexpected response.");
        }
        if (controller.signal.aborted) return;
        setSavedDoctorIds(new Set(parsed.data.savedDoctorIds));
        setLoadedUserId(userId);
      } catch (error) {
        if (controller.signal.aborted) return;
        setSavedDoctorIds(new Set());
        setLoadedUserId(userId);
        toast.error(
          error instanceof Error
            ? error.message
            : "Unable to load saved specialists.",
        );
      }
    }

    void loadWishlist();
    return () => controller.abort();
  }, [isPatient, isSessionPending, userId]);

  const isSaved = useCallback(
    (doctorId: string) =>
      isPatient &&
      userId !== null &&
      loadedUserId === userId &&
      savedDoctorIds.has(doctorId.toLowerCase()),
    [isPatient, loadedUserId, savedDoctorIds, userId],
  );

  const isSaving = useCallback(
    (doctorId: string) => pendingDoctorIds.has(doctorId.toLowerCase()),
    [pendingDoctorIds],
  );

  const toggleSavedDoctor = useCallback(
    async (doctorId: string, doctorName: string) => {
      const normalizedDoctorId = doctorId.toLowerCase();
      if (!isPatient || isSessionPending) return null;
      if (pendingDoctorIds.has(normalizedDoctorId)) return null;

      setPendingDoctorIds((current) =>
        new Set(current).add(normalizedDoctorId),
      );
      try {
        const response = await apiFetch("/api/patient/wishlist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ doctorId: normalizedDoctorId }),
        });
        if (!response.ok) throw new Error(await responseError(response));

        const payload: unknown = await response.json();
        const parsed = toggleResponseSchema.safeParse(payload);
        if (!parsed.success) {
          throw new Error("The wishlist service returned an unexpected response.");
        }

        const result = parsed.data;
        setSavedDoctorIds((current) => {
          const next = new Set(current);
          if (result.saved) next.add(result.doctorId.toLowerCase());
          else next.delete(result.doctorId.toLowerCase());
          return next;
        });
        toast.success(
          result.saved
            ? `${doctorName} added to saved specialists.`
            : `${doctorName} removed from saved specialists.`,
        );
        return result.saved;
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Unable to update saved specialists.",
        );
        return null;
      } finally {
        setPendingDoctorIds((current) => {
          const next = new Set(current);
          next.delete(normalizedDoctorId);
          return next;
        });
      }
    },
    [isPatient, isSessionPending, pendingDoctorIds],
  );

  const value = useMemo(
    () => ({
      isPatient,
      isAuthenticated,
      isSessionPending,
      isLoading,
      isSaved,
      isSaving,
      toggleSavedDoctor,
    }),
    [
      isPatient,
      isAuthenticated,
      isLoading,
      isSessionPending,
      isSaved,
      isSaving,
      toggleSavedDoctor,
    ],
  );

  return (
    <WishlistContext.Provider value={value}>
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const context = useContext(WishlistContext);
  if (!context) {
    throw new Error("useWishlist must be used within a WishlistProvider.");
  }
  return context;
}
