"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  Ban,
  CalendarDays,
  CheckCircle2,
  ClipboardPlus,
  Download,
  Clock3,
  FileHeart,
  Play,
  UserRound,
  Video,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AppointmentStatus, QueueAppointment } from "@/lib/operator-queue";

type PatientQueueTableProps = {
  appointments: QueueAppointment[];
  updatingAppointmentId: string;
  onStatusChange: (appointmentId: string, status: AppointmentStatus) => void;
  onViewSymptoms: (appointment: QueueAppointment) => void;
  onPrescribe: (appointment: QueueAppointment) => void;
  onCancel: (appointment: QueueAppointment) => void;
  updatingAttendanceAppointmentId: string;
  onAttendanceToggle: (appointment: QueueAppointment) => void;
  onDownloadNote: (appointment: QueueAppointment) => void;
};

const statusStyles: Record<AppointmentStatus, string> = {
  PENDING:
    "border-amber-500/25 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  CONFIRMED:
    "border-amber-500/25 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  IN_PROGRESS:
    "border-cyan-500/25 bg-cyan-500/10 text-cyan-800 dark:text-cyan-300",
  COMPLETED:
    "border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
  CANCELLED:
    "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400",
};

function getStatusLabel(status: AppointmentStatus) {
  if (status === "IN_PROGRESS") return "In progress";
  if (status === "CONFIRMED") return "Scheduled";
  return status.charAt(0) + status.slice(1).toLowerCase();
}

function getInitials(name?: string | null) {
  if (!name?.trim()) return "PT";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function formatTime(value: string) {
  const match = /(?:^|T)([01]\d|2[0-3]):([0-5]\d)/.exec(value);
  if (!match) return value;
  const hours = Number(match[1]);
  const suffix = hours >= 12 ? "PM" : "AM";
  return `${String(hours % 12 || 12).padStart(2, "0")}:${match[2]} ${suffix}`;
}

function formatDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function allowedNextStatuses(status: AppointmentStatus): AppointmentStatus[] {
  if (status === "PENDING") return ["PENDING", "IN_PROGRESS"];
  if (status === "CONFIRMED") return ["CONFIRMED", "IN_PROGRESS"];
  if (status === "IN_PROGRESS") return ["IN_PROGRESS", "COMPLETED"];
  return [status];
}

function getScheduledTime(date: string, time: string) {
  const parsed = new Date(`${date}T${time}:00+06:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.getTime();
}

export function PatientQueueTable({
  appointments,
  updatingAppointmentId,
  onStatusChange,
  onViewSymptoms,
  onPrescribe,
  onCancel,
  updatingAttendanceAppointmentId,
  onAttendanceToggle,
  onDownloadNote,
}: PatientQueueTableProps) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  if (appointments.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 px-5 py-14 text-center dark:border-slate-700">
        <CalendarDays
          className="mx-auto size-9 text-slate-400"
          aria-hidden="true"
        />
        <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
          No appointments in this queue.
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Try another date or adjust the queue filters.
        </p>
      </div>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent dark:hover:bg-transparent">
          <TableHead className="min-w-64">Patient details</TableHead>
          <TableHead className="min-w-48">Time slot &amp; mode</TableHead>
          <TableHead className="min-w-36">Health log</TableHead>
          <TableHead className="min-w-40">Progress</TableHead>
          <TableHead className="min-w-40">Attendance</TableHead>
          <TableHead className="min-w-52 text-right">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {appointments.map((appointment) => {
          const patient = appointment.patient;
          const patientName = patient?.name || "Patient profile unavailable";
          const healthDetails = [
            appointment.healthLog?.age !== undefined &&
            appointment.healthLog.age !== null
              ? `${appointment.healthLog.age} yrs`
              : null,
            appointment.healthLog?.gender
              ? appointment.healthLog.gender.replaceAll("_", " ").toLowerCase()
              : null,
          ].filter(Boolean);
          const nextStatuses = allowedNextStatuses(appointment.status);
          const scheduledStart = getScheduledTime(
            appointment.date,
            appointment.startTime,
          );
          const scheduledEnd = getScheduledTime(
            appointment.date,
            appointment.endTime,
          );
          const canStartBySchedule =
            scheduledStart !== null &&
            scheduledEnd !== null &&
            now >= scheduledStart &&
            now < scheduledEnd;
          const canCompleteBySchedule =
            scheduledEnd !== null && now >= scheduledEnd;
          const statusOptions = nextStatuses.filter(
            (status) =>
              status === appointment.status ||
              (status === "IN_PROGRESS" && canStartBySchedule) ||
              (status === "COMPLETED" && canCompleteBySchedule),
          );
          const canStart =
            canStartBySchedule &&
            (appointment.status === "PENDING" ||
              appointment.status === "CONFIRMED");
          const canPrescribe = appointment.status === "IN_PROGRESS";
          const canCancel =
            (appointment.status === "PENDING" ||
              appointment.status === "CONFIRMED") &&
            appointment.paymentStatus !== "PAID";
          const statusSelectLabel = `Update ${patientName}'s consultation progress`;
          const isUpdating = updatingAppointmentId === appointment.id;
          const isUpdatingAttendance =
            updatingAttendanceAppointmentId === appointment.id;
          const canMarkAttendance = [
            "CONFIRMED",
            "IN_PROGRESS",
            "COMPLETED",
          ].includes(appointment.status) &&
            scheduledStart !== null &&
            now >= scheduledStart;

          return (
            <TableRow
              key={appointment.id}
              data-speech-label={`Patient ${patientName}. ${getStatusLabel(appointment.status)} consultation, ${formatTime(appointment.startTime)}.`}
            >
              <TableCell>
                <div className="flex items-start gap-3">
                  <Avatar className="mt-0.5 border border-slate-200 dark:border-slate-700">
                    {patient?.image && (
                      <AvatarImage
                        src={patient.image}
                        alt=""
                        referrerPolicy="no-referrer"
                      />
                    )}
                    <AvatarFallback className="bg-teal-50 text-xs font-semibold text-teal-800 dark:bg-teal-400/10 dark:text-teal-200">
                      {getInitials(patient?.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {patientName}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {healthDetails.length > 0
                        ? healthDetails.join(" · ")
                        : "Age and gender not provided"}
                    </p>
                    <p className="mt-1 break-all text-xs text-slate-600 dark:text-slate-400">
                      {patient?.email || "Email unavailable"}
                    </p>
                    {patient?.phoneNumber && (
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {patient.phoneNumber}
                      </p>
                    )}
                  </div>
                </div>
              </TableCell>
              <TableCell>
                <p className="font-medium text-slate-900 dark:text-slate-100">
                  {formatTime(appointment.startTime)} –{" "}
                  {formatTime(appointment.endTime)}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {formatDate(appointment.date)}
                </p>
                <Badge
                  variant="outline"
                  className={`mt-2 ${
                    appointment.mode === "ONLINE"
                      ? "border-cyan-500/25 bg-cyan-500/10 text-cyan-800 dark:text-cyan-300"
                      : "border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                  }`}
                >
                  {appointment.mode === "ONLINE" ? (
                    <Video className="mr-1 size-3" aria-hidden="true" />
                  ) : (
                    <UserRound className="mr-1 size-3" aria-hidden="true" />
                  )}
                  {appointment.mode === "ONLINE" ? "Telehealth" : "In-person"}
                </Badge>
              </TableCell>
              <TableCell>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onViewSymptoms(appointment)}
                  className="gap-1.5"
                >
                  <FileHeart className="size-3.5" aria-hidden="true" />
                  View symptoms
                </Button>
              </TableCell>
              <TableCell>
                <Badge
                  variant="outline"
                  className={statusStyles[appointment.status]}
                >
                  {appointment.status === "IN_PROGRESS" && (
                    <Activity className="mr-1 size-3" aria-hidden="true" />
                  )}
                  {appointment.status === "COMPLETED" && (
                    <CheckCircle2 className="mr-1 size-3" aria-hidden="true" />
                  )}
                  {appointment.status === "PENDING" && (
                    <Clock3 className="mr-1 size-3" aria-hidden="true" />
                  )}
                  {getStatusLabel(appointment.status)}
                </Badge>
                <Select
                  className="mt-2 h-9 min-w-36 text-xs"
                  value={appointment.status}
                  disabled={
                    isUpdating ||
                    statusOptions.length === 1 ||
                    appointment.status === "CANCELLED" ||
                    appointment.status === "COMPLETED"
                  }
                  onChange={(event) => {
                    if (
                      nextStatuses.includes(
                        event.target.value as AppointmentStatus,
                      )
                    ) {
                      onStatusChange(
                        appointment.id,
                        event.target.value as AppointmentStatus,
                      );
                    }
                  }}
                  aria-label={statusSelectLabel}
                >
                  {statusOptions.map((status) => (
                    <option key={status} value={status}>
                      {getStatusLabel(status)}
                    </option>
                  ))}
                </Select>
              </TableCell>
              <TableCell>
                <Badge
                  variant="outline"
                  className={
                    appointment.attendanceStatus === "ATTENDED"
                      ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                      : appointment.attendanceStatus === "NO_SHOW"
                        ? "border-rose-500/25 bg-rose-500/10 text-rose-800 dark:text-rose-300"
                        : "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                  }
                >
                  {appointment.attendanceStatus?.replace("_", " ") ??
                    "Not marked"}
                </Badge>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="mt-1 h-8 gap-1 px-2 text-xs"
                  disabled={!canMarkAttendance || isUpdatingAttendance}
                  onClick={() => onAttendanceToggle(appointment)}
                  aria-label={`Toggle attendance for ${patientName}`}
                >
                  {isUpdatingAttendance ? (
                    <Clock3 className="size-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  )}
                  {appointment.attendanceStatus === "ATTENDED"
                    ? "Mark no-show"
                    : "Mark attended"}
                </Button>
              </TableCell>
              <TableCell className="text-right">
                <div className="flex flex-col items-stretch justify-end gap-2 sm:flex-row">
                  {canStart ? (
                    <Button
                      type="button"
                      size="sm"
                      disabled={isUpdating}
                      onClick={() =>
                        onStatusChange(appointment.id, "IN_PROGRESS")
                      }
                      className="gap-1.5 bg-teal-700 text-white hover:bg-teal-600 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                    >
                      {isUpdating ? (
                        <Activity className="size-3.5 animate-pulse" aria-hidden="true" />
                      ) : (
                        <Play className="size-3.5" aria-hidden="true" />
                      )}
                      Start consultation
                    </Button>
                  ) : appointment.status === "IN_PROGRESS" ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled
                      className="gap-1.5 border-cyan-500/25 text-cyan-800 dark:text-cyan-300"
                    >
                      <Activity className="size-3.5" aria-hidden="true" />
                      In consultation
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    size="sm"
                    variant={canPrescribe ? "outline" : "ghost"}
                    disabled={!canPrescribe}
                    onClick={() => onPrescribe(appointment)}
                    className={
                      canPrescribe
                        ? "gap-1.5 border-violet-300 text-violet-800 hover:bg-violet-50 dark:border-violet-400/20 dark:text-violet-200 dark:hover:bg-violet-400/10"
                        : "gap-1.5 text-slate-400"
                    }
                  >
                    <ClipboardPlus className="size-3.5" aria-hidden="true" />
                    {appointment.prescription
                      ? "Prescription issued"
                      : "Prescribe & notes"}
                  </Button>
                  {appointment.prescription && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onDownloadNote(appointment)}
                      className="gap-1.5"
                      aria-label={`Download consultation note for ${patientName}`}
                    >
                      <Download className="size-3.5" aria-hidden="true" />
                      Download note
                    </Button>
                  )}
                  {canCancel && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onCancel(appointment)}
                      className="gap-1.5 border-rose-300 text-rose-800 hover:bg-rose-50 dark:border-rose-400/20 dark:text-rose-200 dark:hover:bg-rose-400/10"
                    >
                      <Ban className="size-3.5" aria-hidden="true" />
                      Cancel
                    </Button>
                  )}
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
