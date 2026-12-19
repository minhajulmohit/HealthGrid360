import { z } from "zod";

const storageKey = "healthgrid360:pending-ai-triage-summary";
const transferExpiryMs = 60 * 60 * 1000;

const triageSummaryTransferSchema = z.object({
  summary: z.string().trim().min(1).max(500),
  savedAt: z.number().int().positive(),
});

export function storeAiTriageSummary(summary: string) {
  const transfer = triageSummaryTransferSchema.parse({
    summary,
    savedAt: Date.now(),
  });
  window.sessionStorage.setItem(storageKey, JSON.stringify(transfer));
}

export function readAiTriageSummary() {
  const stored = window.sessionStorage.getItem(storageKey);
  if (!stored) return null;

  let payload: unknown;
  try {
    payload = JSON.parse(stored);
  } catch {
    window.sessionStorage.removeItem(storageKey);
    throw new Error("The saved AI summary could not be read.");
  }

  const transfer = triageSummaryTransferSchema.safeParse(payload);
  if (!transfer.success) {
    window.sessionStorage.removeItem(storageKey);
    throw new Error("The saved AI summary is invalid.");
  }

  if (Date.now() - transfer.data.savedAt > transferExpiryMs) {
    window.sessionStorage.removeItem(storageKey);
    return null;
  }

  return transfer.data.summary;
}

export function clearAiTriageSummary() {
  window.sessionStorage.removeItem(storageKey);
}
