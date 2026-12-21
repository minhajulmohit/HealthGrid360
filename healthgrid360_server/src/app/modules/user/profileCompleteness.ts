export type ProfileCompletenessSource = {
  name?: unknown;
  phoneNumber?: unknown;
  image?: unknown;
  medicalRegistrationNumber?: unknown;
  bmdcCertificateUrl?: unknown;
  specialty?: unknown;
  degrees?: unknown;
  defaultConsultationFee?: unknown;
  bio?: unknown;
  yearsExperience?: unknown;
  clinicAffiliation?: unknown;
  languagesSpoken?: unknown;
  professionalLinks?: unknown;
  videoIntroUrl?: unknown;
};

const requiredProfileFields = [
  { key: "name", label: "Full Name" },
  { key: "phoneNumber", label: "Phone Number" },
  { key: "image", label: "Profile Photo / Avatar" },
  { key: "medicalRegistrationNumber", label: "BMDC Registration Number" },
  { key: "bmdcCertificateUrl", label: "BMDC Certificate Document Link" },
  { key: "specialty", label: "Primary Specialty / Department" },
  { key: "degrees", label: "Educational Degrees" },
  { key: "defaultConsultationFee", label: "Default Consultation Fee (USD)" },
] as const;

const optionalProfileFields = [
  { key: "bio", label: "About Me / Doctor Bio" },
  { key: "yearsExperience", label: "Years of Experience" },
  { key: "clinicAffiliation", label: "Hospital / Clinic Address" },
  { key: "languagesSpoken", label: "Languages Spoken" },
  { key: "professionalLinks", label: "Professional Links" },
  { key: "videoIntroUrl", label: "Video Introduction" },
] as const;

function hasText(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

function isHttpUrl(value: unknown): boolean {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function isHttpsUrl(value: unknown): boolean {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    return new URL(value.trim()).protocol === "https:";
  } catch {
    return false;
  }
}

function hasProfessionalLink(value: unknown): boolean {
  if (typeof value !== "object" || value === null) return false;
  return Object.values(value).some((link) => isHttpUrl(link));
}

function isVideoIntroUrl(value: unknown): boolean {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const url = new URL(value.trim());
    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "vimeo.com", "www.vimeo.com", "player.vimeo.com"].includes(
        url.hostname.toLowerCase(),
      )
    );
  } catch {
    return false;
  }
}

function hasRequiredValue(
  key: (typeof requiredProfileFields)[number]["key"],
  user: ProfileCompletenessSource | null,
): boolean {
  const value = user?.[key];
  if (key === "defaultConsultationFee") {
    return (
      typeof value === "number" &&
      Number.isFinite(value) &&
      value >= 0
    );
  }
  if (key === "bmdcCertificateUrl") return isHttpsUrl(value);
  if (key === "image") return isHttpUrl(value);
  return hasText(value);
}

function hasOptionalValue(
  key: (typeof optionalProfileFields)[number]["key"],
  user: ProfileCompletenessSource | null,
): boolean {
  const value = user?.[key];
  if (key === "yearsExperience") {
    return (
      typeof value === "number" &&
      Number.isFinite(value) &&
      value >= 0
    );
  }
  if (key === "professionalLinks") return hasProfessionalLink(value);
  if (key === "videoIntroUrl") return isVideoIntroUrl(value);
  return hasText(value);
}

export function calculateProfileScore(user: ProfileCompletenessSource | null) {
  const missingRequired = requiredProfileFields
    .filter(({ key }) => !hasRequiredValue(key, user))
    .map(({ label }) => label);
  const missingOptional = optionalProfileFields
    .filter(({ key }) => !hasOptionalValue(key, user))
    .map(({ label }) => label);
  const completedRequired = requiredProfileFields.length - missingRequired.length;
  const completedOptional = optionalProfileFields.length - missingOptional.length;

  return {
    totalPercentage: Math.round(
      (completedRequired * (70 / requiredProfileFields.length) +
        completedOptional * (30 / optionalProfileFields.length)) *
        100,
    ) / 100,
    isVerificationEligible: missingRequired.length === 0,
    missingRequired,
    missingOptional,
  };
}

export function checkProfileCompleteness(user: ProfileCompletenessSource | null) {
  const profileScore = calculateProfileScore(user);
  return {
    isComplete: profileScore.isVerificationEligible,
    missingFields: profileScore.missingRequired,
  };
}
