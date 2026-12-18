type ProfileCompletenessSource = {
  medicalRegistrationNumber?: unknown;
  specialty?: unknown;
  degrees?: unknown;
  defaultConsultationFee?: unknown;
  image?: unknown;
};

const requiredProfileFields = [
  ["medicalRegistrationNumber", "BMDC Registration Number"],
  ["specialty", "Primary Specialty / Department"],
  ["degrees", "Medical Degrees & Qualifications"],
] as const;

export function checkProfileCompleteness(user: unknown) {
  const profile =
    typeof user === "object" && user !== null
      ? (user as ProfileCompletenessSource)
      : null;
  const missingFields: string[] = requiredProfileFields
    .filter(([key]) => {
      const value = profile?.[key];
      return typeof value !== "string" || value.trim().length === 0;
    })
    .map(([, label]) => label);

  if (
    typeof profile?.defaultConsultationFee !== "number" ||
    !Number.isFinite(profile.defaultConsultationFee) ||
    profile.defaultConsultationFee < 0
  ) {
    missingFields.push("Default Consultation Fee");
  }

  const image = typeof profile?.image === "string" ? profile.image.trim() : "";
  let hasValidImage = false;
  try {
    const url = new URL(image);
    hasValidImage = url.protocol === "https:" || url.protocol === "http:";
  } catch {
    hasValidImage = false;
  }
  if (!hasValidImage) missingFields.push("Profile Photo / Avatar");

  return { isComplete: missingFields.length === 0, missingFields };
}
