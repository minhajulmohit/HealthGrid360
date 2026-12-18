export type ProfileCompletenessSource = {
  medicalRegistrationNumber?: unknown;
  specialty?: unknown;
  degrees?: unknown;
  defaultConsultationFee?: unknown;
  image?: unknown;
};

const requiredProfileFields = [
  {
    key: "medicalRegistrationNumber",
    label: "BMDC Registration Number",
  },
  { key: "specialty", label: "Primary Specialty / Department" },
  { key: "degrees", label: "Medical Degrees & Qualifications" },
] as const;

export function checkProfileCompleteness(user: ProfileCompletenessSource | null) {
  const missingFields: string[] = requiredProfileFields
    .filter(({ key }) => {
      const value = user?.[key];
      return typeof value !== "string" || value.trim().length === 0;
    })
    .map(({ label }) => label);

  if (
    typeof user?.defaultConsultationFee !== "number" ||
    !Number.isFinite(user.defaultConsultationFee) ||
    user.defaultConsultationFee < 0
  ) {
    missingFields.push("Default Consultation Fee");
  }

  const image = typeof user?.image === "string" ? user.image.trim() : "";
  let hasValidImage = false;
  try {
    const url = new URL(image);
    hasValidImage = url.protocol === "https:" || url.protocol === "http:";
  } catch {
    hasValidImage = false;
  }
  if (!hasValidImage) missingFields.push("Profile Photo / Avatar");

  return {
    isComplete: missingFields.length === 0,
    missingFields,
  };
}
