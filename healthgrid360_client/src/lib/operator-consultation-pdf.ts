import { jsPDF } from "jspdf";
import type { QueueAppointment } from "@/lib/operator-queue";

function formatConsultationTime(appointment: QueueAppointment) {
  return `${appointment.date} · ${appointment.startTime}–${appointment.endTime}`;
}

export function downloadConsultationNotePdf(
  appointment: QueueAppointment,
  doctorName: string,
) {
  const prescription = appointment.prescription;
  if (!prescription) return;

  const document = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 48;
  const pageWidth = document.internal.pageSize.getWidth();
  const pageHeight = document.internal.pageSize.getHeight();
  const contentWidth = pageWidth - margin * 2;
  let y = 52;

  document.setFillColor(15, 23, 42);
  document.rect(0, 0, pageWidth, 100, "F");
  document.setTextColor(255, 255, 255);
  document.setFont("helvetica", "bold");
  document.setFontSize(20);
  document.text("HealthGrid 360", margin, y);
  document.setFontSize(12);
  document.text("Consultation Note", margin, y + 24);
  document.setFont("helvetica", "normal");
  document.setFontSize(9);
  document.text(`Appointment ${appointment.id}`, margin, y + 42);

  y = 128;
  document.setTextColor(15, 23, 42);
  document.setFont("helvetica", "bold");
  document.setFontSize(12);
  document.text("Consultation details", margin, y);
  y += 18;
  document.setFont("helvetica", "normal");
  document.setFontSize(10);
  document.text(`Patient: ${appointment.patient?.name ?? "Patient"}`, margin, y);
  document.text(`Doctor: ${doctorName}`, margin + contentWidth / 2, y);
  y += 16;
  document.text(`Scheduled: ${formatConsultationTime(appointment)}`, margin, y);
  document.text(
    `Mode: ${appointment.mode === "ONLINE" ? "Telehealth" : "In-person"}`,
    margin + contentWidth / 2,
    y,
  );
  y += 16;
  document.text(
    `Attendance: ${appointment.attendanceStatus ?? "Not recorded"}`,
    margin,
    y,
  );

  function addSection(title: string, value: string) {
    if (!value.trim()) return;
    const lines = document.splitTextToSize(value.trim(), contentWidth);
    const sectionHeight = 32 + lines.length * 13;
    if (y + sectionHeight + 50 > pageHeight - margin) {
      document.addPage();
      y = margin;
    }

    y += 26;
    document.setFont("helvetica", "bold");
    document.setFontSize(10);
    document.setTextColor(15, 118, 110);
    document.text(title.toUpperCase(), margin, y);
    y += 15;
    document.setFont("helvetica", "normal");
    document.setFontSize(10);
    document.setTextColor(51, 65, 85);
    document.text(lines, margin, y);
    y += lines.length * 13 + 8;
  }

  addSection(
    "Reported symptoms",
    appointment.healthLog?.summary || appointment.healthLog?.symptoms || "",
  );
  addSection("Clinical diagnosis", prescription.diagnosis);
  addSection("Consultation notes", prescription.notes);
  addSection(
    "Medication",
    prescription.medications.length
      ? prescription.medications
          .map(
            (medicine) =>
              `${medicine.name} — ${medicine.dosage}, ${
                medicine.timing === "BEFORE_MEAL" ? "before" : "after"
              } meals, ${medicine.durationDays} days`,
          )
          .join("\n")
      : "No medication prescribed.",
  );
  addSection(
    "Recommended tests",
    prescription.recommendedTests.length
      ? prescription.recommendedTests.join("\n")
      : "No tests recommended.",
  );
  addSection("Advice", prescription.advice);
  addSection("Follow-up date", prescription.followUpDate ?? "");

  const footerY = y + 24;
  document.setDrawColor(203, 213, 225);
  document.line(margin, footerY - 12, pageWidth - margin, footerY - 12);
  document.setFont("helvetica", "normal");
  document.setFontSize(8);
  document.setTextColor(100, 116, 139);
  document.text(
    `Issued by ${doctorName} on ${new Date(
      prescription.issuedAt,
    ).toLocaleString()}. Confidential clinical record.`,
    margin,
    footerY,
  );

  document.save(`HealthGrid360-Consultation-Note-${appointment.id}.pdf`);
}
