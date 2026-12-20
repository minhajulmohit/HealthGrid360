"use client";

import { BadgeCheck, ExternalLink, ShieldAlert } from "lucide-react";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AdminDoctor } from "@/lib/admin-doctors";

type DocInspectionModalProps = {
  doctor: AdminDoctor | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApprove: (doctor: AdminDoctor) => void;
  onReject: (doctor: AdminDoctor) => void;
  isApproving: boolean;
};

function getInitials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] ?? "")
      .join("")
      .toUpperCase() || "DR"
  );
}

function getDepartmentName(doctor: AdminDoctor) {
  if (!doctor.departmentId) return "Department unavailable";
  return typeof doctor.departmentId === "string"
    ? doctor.departmentId
    : doctor.departmentId.name;
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value);
}

function formatAppliedAt(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : new Intl.DateTimeFormat("en", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

export function DocInspectionModal({
  doctor,
  open,
  onOpenChange,
  onApprove,
  onReject,
  isApproving,
}: DocInspectionModalProps) {
  if (!doctor) return null;

  const canReview =
    doctor.verificationStatus === "PENDING" && !doctor.isSuspended;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl border-slate-200 bg-white/95 p-0 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/95">
        <div className="border-b border-slate-200 p-5 dark:border-slate-800 sm:p-6">
          <div className="flex items-start gap-4">
            <Avatar className="size-14 shrink-0 ring-2 ring-teal-100 dark:ring-teal-500/20">
              {doctor.avatarUrl && <AvatarImage src={doctor.avatarUrl} alt="" />}
              <AvatarFallback className="bg-teal-50 font-semibold text-teal-800 dark:bg-teal-950 dark:text-teal-200">
                {getInitials(doctor.name)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <DialogTitle className="truncate">{doctor.name}</DialogTitle>
              <DialogDescription className="mt-1 truncate">
                {getDepartmentName(doctor)} · {doctor.email || "Email unavailable"}
              </DialogDescription>
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge
                  variant="outline"
                  className={
                    doctor.isSuspended
                      ? "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      : doctor.verificationStatus === "APPROVED"
                        ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                        : doctor.verificationStatus === "REJECTED"
                          ? "border-rose-500/25 bg-rose-500/10 text-rose-800 dark:text-rose-300"
                          : "border-amber-500/25 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                  }
                >
                  {doctor.isSuspended
                    ? "Suspended"
                    : doctor.verificationStatus}
                </Badge>
                {doctor.isVerified && (
                  <Badge className="gap-1 border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300">
                    <BadgeCheck className="size-3" aria-hidden="true" />
                    Public verified checkmark visible
                  </Badge>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-5 p-5 sm:p-6">
          <section aria-labelledby="doctor-credential-heading">
            <h3
              id="doctor-credential-heading"
              className="text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              Credential details
            </h3>
            <dl className="mt-3 grid gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900/60">
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">
                  BMDC license number
                </dt>
                <dd className="mt-1 break-all font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {doctor.bmdcNumber || "Not provided"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">
                  Applied
                </dt>
                <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                  {formatAppliedAt(doctor.createdAt)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">
                  Hospital / clinic affiliation
                </dt>
                <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                  {doctor.location || "Not provided"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">
                  Experience
                </dt>
                <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                  {doctor.experienceYears === undefined
                    ? "Not provided"
                    : `${doctor.experienceYears} years`}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">
                  Default consultation fee
                </dt>
                <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                  {formatCurrency(doctor.consultationFee)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">
                  Contact
                </dt>
                <dd className="mt-1 break-all text-sm font-medium text-slate-900 dark:text-slate-100">
                  {doctor.phoneNumber || "Phone unavailable"}
                </dd>
              </div>
            </dl>
          </section>

          <section aria-labelledby="doctor-qualifications-heading">
            <h3
              id="doctor-qualifications-heading"
              className="text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              Degrees &amp; qualifications
            </h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {doctor.qualifications.length > 0 ? (
                doctor.qualifications.map((qualification) => (
                  <Badge
                    key={qualification}
                    variant="outline"
                    className="border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300"
                  >
                    {qualification}
                  </Badge>
                ))
              ) : (
                <p className="text-sm text-slate-500">No qualifications supplied.</p>
              )}
            </div>
          </section>

          <section aria-labelledby="doctor-bio-heading">
            <h3
              id="doctor-bio-heading"
              className="text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              Professional bio
            </h3>
            <p className="mt-2 whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-sm leading-6 text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
              {doctor.bio || "No professional bio supplied."}
            </p>
          </section>

          <section aria-labelledby="doctor-certificate-heading">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3
                id="doctor-certificate-heading"
                className="text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                BMDC certificate
              </h3>
              {doctor.bmdcCertificateUrl && (
                <a
                  href={doctor.bmdcCertificateUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 underline underline-offset-2 dark:text-teal-300"
                >
                  Open document
                  <ExternalLink className="size-3" aria-hidden="true" />
                </a>
              )}
            </div>
            {doctor.bmdcCertificateUrl ? (
              <iframe
                src={doctor.bmdcCertificateUrl}
                title={`${doctor.name} BMDC certificate preview`}
                sandbox=""
                referrerPolicy="no-referrer"
                className="mt-2 h-64 w-full rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
              />
            ) : (
              <div className="mt-2 flex items-center gap-3 rounded-xl border border-dashed border-amber-300 bg-amber-50/60 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/5 dark:text-amber-200">
                <ShieldAlert className="size-5 shrink-0" aria-hidden="true" />
                No certificate document link was submitted.
              </div>
            )}
          </section>

          {doctor.rejectionReason && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-500/20 dark:bg-rose-500/5 dark:text-rose-200">
              Previous rejection: {doctor.rejectionReason}
            </p>
          )}
        </div>

        <footer className="flex flex-col-reverse gap-2 border-t border-slate-200 p-5 sm:flex-row sm:justify-end dark:border-slate-800">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
          {canReview && (
            <>
              <Button
                type="button"
                variant="destructive"
                onClick={() => onReject(doctor)}
                disabled={isApproving}
              >
                Reject application
              </Button>
              <Button
                type="button"
                onClick={() => onApprove(doctor)}
                disabled={isApproving}
                className="bg-teal-700 text-white hover:bg-teal-600"
              >
                {isApproving ? "Approving..." : "Approve credentials"}
              </Button>
            </>
          )}
        </footer>
      </DialogContent>
    </Dialog>
  );
}
