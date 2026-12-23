import {
  Baby,
  Bone,
  Brain,
  BrainCircuit,
  Bug,
  Dna,
  Droplet,
  Droplets,
  Ear,
  Eye,
  Flower2,
  GlassWater,
  Hand,
  HeartHandshake,
  HeartPulse,
  Ribbon,
  Scan,
  ScanFace,
  Siren,
  Soup,
  Stethoscope,
  Users,
  Wind,
  type LucideIcon,
} from "lucide-react";

export type SpecialtyVisual = {
  Icon: LucideIcon;
  color: string;
};

export const defaultSpecialtyVisual: SpecialtyVisual = {
  Icon: Stethoscope,
  color: "text-teal-600 dark:text-teal-300",
};

export const specialtyVisuals: Record<string, SpecialtyVisual> = {
  cardiology: {
    Icon: HeartPulse,
    color: "text-rose-500 dark:text-rose-300",
  },
  dermatology: {
    Icon: ScanFace,
    color: "text-emerald-600 dark:text-emerald-300",
  },
  "emergency-medicine": {
    Icon: Siren,
    color: "text-red-600 dark:text-red-300",
  },
  endocrinology: {
    Icon: Dna,
    color: "text-violet-600 dark:text-violet-300",
  },
  "family-medicine": {
    Icon: Users,
    color: "text-teal-600 dark:text-teal-300",
  },
  gastroenterology: {
    Icon: Soup,
    color: "text-orange-600 dark:text-orange-300",
  },
  "general-medicine": defaultSpecialtyVisual,
  hematology: {
    Icon: Droplet,
    color: "text-red-600 dark:text-red-300",
  },
  "infectious-disease": {
    Icon: Bug,
    color: "text-lime-600 dark:text-lime-300",
  },
  nephrology: {
    Icon: GlassWater,
    color: "text-sky-600 dark:text-sky-300",
  },
  neurology: {
    Icon: Brain,
    color: "text-violet-600 dark:text-violet-300",
  },
  neurosurgery: {
    Icon: BrainCircuit,
    color: "text-indigo-600 dark:text-indigo-300",
  },
  "obstetrics-gynecology": {
    Icon: Flower2,
    color: "text-pink-600 dark:text-pink-300",
  },
  oncology: {
    Icon: Ribbon,
    color: "text-fuchsia-600 dark:text-fuchsia-300",
  },
  ophthalmology: {
    Icon: Eye,
    color: "text-cyan-600 dark:text-cyan-300",
  },
  orthopedics: {
    Icon: Bone,
    color: "text-amber-600 dark:text-amber-300",
  },
  "otolaryngology-ent": {
    Icon: Ear,
    color: "text-orange-600 dark:text-orange-300",
  },
  pediatrics: { Icon: Baby, color: "text-sky-600 dark:text-sky-300" },
  psychiatry: {
    Icon: HeartHandshake,
    color: "text-rose-600 dark:text-rose-300",
  },
  pulmonology: {
    Icon: Wind,
    color: "text-cyan-600 dark:text-cyan-300",
  },
  radiology: {
    Icon: Scan,
    color: "text-slate-600 dark:text-slate-300",
  },
  rheumatology: {
    Icon: Hand,
    color: "text-amber-600 dark:text-amber-300",
  },
  urology: {
    Icon: Droplets,
    color: "text-blue-600 dark:text-blue-300",
  },
};

export function getSpecialtyVisual(slug: string): SpecialtyVisual {
  return specialtyVisuals[slug] ?? defaultSpecialtyVisual;
}
