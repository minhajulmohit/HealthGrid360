type ProfileData = Record<string, unknown>;

const requiredProfileFields = [
  { key: "name", label: "Full Name" },
  { key: "phoneNumber", label: "Phone Number" },
  { key: "image", label: "Profile Photo / Avatar" },
  { key: "medicalRegistrationNumber", label: "BMDC Registration Number" },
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

function isRecord(value: unknown): value is ProfileData {
  return typeof value === "object" && value !== null;
}

function hasText(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

function hasValidHttpUrl(value: unknown): boolean {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function hasVideoIntro(value: unknown): boolean {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const url = new URL(value.trim());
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
}

function hasNonNegativeNumber(value: unknown): boolean {
  if (typeof value !== "number" && typeof value !== "string") return false;
  if (typeof value === "string" && !value.trim()) return false;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0;
}

function hasProfessionalLink(value: unknown): boolean {
  if (!isRecord(value)) return false;
  return Object.values(value).some(hasValidHttpUrl);
}

function hasRequiredValue(key: string, profile: ProfileData | null): boolean {
  const value = profile?.[key];
  if (key === "image") return hasValidHttpUrl(value);
  if (key === "defaultConsultationFee") return hasNonNegativeNumber(value);
  return hasText(value);
}

function hasOptionalValue(key: string, profile: ProfileData | null): boolean {
  const value = profile?.[key];
  if (key === "yearsExperience") return hasNonNegativeNumber(value);
  if (key === "professionalLinks") return hasProfessionalLink(value);
  if (key === "videoIntroUrl") return hasVideoIntro(value);
  return hasText(value);
}

export function calculateProfileScore(doctorData: unknown) {
  const profile = isRecord(doctorData) ? doctorData : null;
  const missingRequired = requiredProfileFields
    .filter(({ key }) => !hasRequiredValue(key, profile))
    .map(({ label }) => label);
  const missingOptional = optionalProfileFields
    .filter(({ key }) => !hasOptionalValue(key, profile))
    .map(({ label }) => label);
  const completedRequired = requiredProfileFields.length - missingRequired.length;
  const completedOptional = optionalProfileFields.length - missingOptional.length;

  return {
    totalPercentage: completedRequired * 10 + completedOptional * 5,
    isVerificationEligible: missingRequired.length === 0,
    missingRequired,
    missingOptional,
  };
}

export function checkProfileCompleteness(user: unknown) {
  const score = calculateProfileScore(user);
  return {
    isComplete: score.isVerificationEligible,
    missingFields: score.missingRequired,
  };
}
