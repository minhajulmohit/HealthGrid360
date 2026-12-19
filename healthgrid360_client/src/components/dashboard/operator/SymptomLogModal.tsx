"use client";

import { AlertTriangle, BrainCircuit, CalendarClock, FileHeart } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import type { QueueAppointment } from "@/lib/operator-queue";

type SymptomLogModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patientName: string;
  healthLog: QueueAppointment["healthLog"];
};

function formatCreatedAt(value?: string | Date) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function SymptomLogModal({
  open,
  onOpenChange,
  patientName,
  healthLog,
}: SymptomLogModalProps) {
  const recordedAt = formatCreatedAt(healthLog?.createdAt);
  const department =
    healthLog?.recommendedDepartment || healthLog?.suggestedDepartment;
  const summary = healthLog?.summary || healthLog?.reason;
  const immediateAdvice =
    healthLog?.immediateAdvice || healthLog?.precautionaryAdvice;
  const severityClassName =
    healthLog?.severity === "URGENT"
      ? "border-rose-300/30 bg-rose-400/10 text-rose-200"
      : healthLog?.severity === "MODERATE"
        ? "border-amber-300/30 bg-amber-400/10 text-amber-200"
        : "border-emerald-300/30 bg-emerald-400/10 text-emerald-200";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <div className="flex items-start gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-300">
            <FileHeart className="size-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <DialogTitle>Patient health log</DialogTitle>
            <DialogDescription className="mt-1">
              Latest submitted symptom details for {patientName}.
            </DialogDescription>
          </div>
        </div>

        {healthLog ? (
          <div className="mt-5 space-y-4">
            {recordedAt && (
              <p className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <CalendarClock className="size-4" aria-hidden="true" />
                Recorded {recordedAt}
              </p>
            )}
            {healthLog.symptoms.trim() && (
              <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/70">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Symptoms described
                </h3>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-800 dark:text-slate-200">
                  {healthLog.symptoms}
                </p>
              </section>
            )}

            {(department || summary || immediateAdvice || healthLog.severity) && (
              <section className="rounded-xl border border-cyan-200 bg-cyan-50/70 p-4 dark:border-cyan-400/20 dark:bg-cyan-400/5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-cyan-800 dark:text-cyan-200">
                  <div className="flex items-center gap-2">
                    <BrainCircuit className="size-4" aria-hidden="true" />
                    <h3 className="text-sm font-semibold">AI triage guidance</h3>
                  </div>
                  {healthLog.severity && (
                    <Badge className={severityClassName}>
                      {healthLog.severity}
                    </Badge>
                  )}
                </div>
                {department && (
                  <p className="mt-3 text-sm text-slate-800 dark:text-slate-200">
                    Recommended department:{" "}
                    <span className="font-semibold">{department}</span>
                  </p>
                )}
                {summary && (
                  <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">
                    {summary}
                  </p>
                )}
                {immediateAdvice && (
                  <p className="mt-3 border-t border-cyan-200 pt-3 text-sm leading-6 text-slate-700 dark:border-cyan-400/15 dark:text-slate-300">
                    Precautionary advice: {immediateAdvice}
                  </p>
                )}
              </section>
            )}

            <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/5 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {healthLog.disclaimer ||
                "AI triage is preliminary information, not a medical diagnosis. Use your clinical judgment."}
            </p>
          </div>
        ) : (
          <div className="mt-5 rounded-xl border border-dashed border-slate-300 px-5 py-10 text-center dark:border-slate-700">
            <FileHeart
              className="mx-auto size-8 text-slate-400"
              aria-hidden="true"
            />
            <p className="mt-3 text-sm font-medium text-slate-800 dark:text-slate-200">
              No health log has been submitted.
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              The patient has not shared AI triage symptoms yet.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
