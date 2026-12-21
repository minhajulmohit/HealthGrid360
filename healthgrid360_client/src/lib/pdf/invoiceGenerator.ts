import { jsPDF } from "jspdf";
import type { PatientPayment } from "@/lib/patient-payments";

function formatCurrency(amount: number, currency: PatientPayment["currency"]): string {
  const symbol = currency === "BDT" ? "৳" : "$";
  const formattedAmount = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${symbol}${formattedAmount} ${currency}`;
}

function formatReadableDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatConsultationWindow(
  date: string,
  startTime: string,
  endTime: string,
): string {
  const parsedDate = new Date(`${date}T12:00:00`);
  const formattedDate = Number.isNaN(parsedDate.getTime())
    ? date
    : new Intl.DateTimeFormat("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(parsedDate);
  return `${formattedDate} · ${startTime} – ${endTime}`;
}

/**
 * Generates a PDF receipt using currency and provider values from the payment record.
 */
export function downloadPaymentInvoicePdf(payment: PatientPayment): void {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 48;
  const contentWidth = pageWidth - margin * 2;
  const appointment = payment.appointment;
  const doctor = appointment?.doctor;
  const verifiedBy =
    payment.provider === "stripe" ? "Stripe-Verified" : "SSLCommerz-Verified";

  // Brand Header Band
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageWidth, 116, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text("HealthGrid 360", margin, 52);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(148, 163, 184); // slate-400
  doc.text("CareSync Telehealth & Consultation Billing Receipt", margin, 72);
  doc.text(`Official ${verifiedBy} Payment Invoice`, margin, 88);

  // Status Pill
  const isPaid = payment.status === "PAID";
  doc.setFillColor(isPaid ? 16 : 245, isPaid ? 185 : 158, isPaid ? 129 : 11);
  doc.roundedRect(pageWidth - margin - 92, 42, 92, 26, 13, 13, "F");
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(isPaid ? "PAID" : payment.status, pageWidth - margin - 46, 59, {
    align: "center",
  });

  // Transaction Metadata Grid
  let y = 152;
  doc.setTextColor(100, 116, 139);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("TRANSACTION ID", margin, y);
  doc.text("PAYMENT DATE", margin + 210, y);
  doc.text("PAYMENT METHOD", margin + 355, y);

  y += 16;
  doc.setTextColor(15, 23, 42);
  doc.setFont("courier", "bold");
  doc.setFontSize(10.5);
  doc.text(payment.transactionId, margin, y);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.text(formatReadableDate(payment.createdAt), margin + 210, y);
  doc.text(
    payment.provider === "stripe" ? "Stripe Checkout (Card)" : "SSLCommerz",
    margin + 355,
    y,
  );

  // Hairline Divider
  y += 22;
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);

  // Billed To & Provider Card
  y += 24;
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin, y, contentWidth, 118, 8, 8, "F");
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, 118, 8, 8, "S");

  // Left: Patient Info
  doc.setTextColor(100, 116, 139);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("BILLED TO (PATIENT)", margin + 18, y + 24);

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(payment.patient?.name || "Patient", margin + 18, y + 44);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Appointment ID: ${payment.appointmentId}`, margin + 18, y + 66);
  if (appointment) {
    doc.text(
      `Visit Mode: ${appointment.mode === "ONLINE" ? "Telehealth Video" : "In-Person Clinic"}`,
      margin + 18,
      y + 84,
    );
  }

  // Right: Doctor Info
  const rightCol = margin + contentWidth / 2 + 10;
  doc.setTextColor(100, 116, 139);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("ATTENDING SPECIALIST", rightCol, y + 24);

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(doctor?.name || "Attending Specialist", rightCol, y + 44);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Specialty: ${doctor?.specialty || "General Practice"}`,
    rightCol,
    y + 62,
  );
  doc.setFont("helvetica", "bold");
  doc.setTextColor(15, 118, 110);
  doc.text(
    `Doctor Reg. No. (BMDC): ${doctor?.bmdcNumber || "Pending Verification"}`,
    rightCol,
    y + 80,
  );
  doc.setFont("helvetica", "normal");
  doc.setTextColor(71, 85, 105);
  if (doctor?.clinicAffiliation || appointment?.clinicAffiliation) {
    doc.text(
      `Clinic: ${doctor?.clinicAffiliation || appointment?.clinicAffiliation}`,
      rightCol,
      y + 98,
    );
  }

  // Fee Breakdown Table
  y += 150;
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(`Fee Breakdown (${payment.currency})`, margin, y);

  y += 14;
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentWidth, 30, "F");
  doc.setTextColor(71, 85, 105);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("DESCRIPTION", margin + 16, y + 19);
  doc.text(`AMOUNT (${payment.currency})`, pageWidth - margin - 16, y + 19, {
    align: "right",
  });

  // Row 1: Consultation Fee
  y += 30;
  const consultationFee = appointment?.fee ?? payment.amount;
  const serviceFee =
    payment.serviceCharge !== null && payment.serviceCharge !== undefined
      ? payment.serviceCharge
      : Math.max(0, Math.round((payment.amount - consultationFee) * 100) / 100);

  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y + 40, pageWidth - margin, y + 40);
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(
    `Medical Consultation${doctor?.name ? ` — ${doctor.name}` : ""}`,
    margin + 16,
    y + 24,
  );
  doc.text(
    formatCurrency(consultationFee, payment.currency),
    pageWidth - margin - 16,
    y + 24,
    { align: "right" },
  );

  // Row 2: Platform / Processing Fee
  y += 40;
  doc.line(margin, y + 36, pageWidth - margin, y + 36);
  doc.setTextColor(71, 85, 105);
  doc.text("Platform & Processing Fee", margin + 16, y + 22);
  doc.text(
    formatCurrency(serviceFee, payment.currency),
    pageWidth - margin - 16,
    y + 22,
    { align: "right" },
  );

  // Row 3: Consultation Window
  if (appointment) {
    y += 36;
    doc.line(margin, y + 36, pageWidth - margin, y + 36);
    doc.text(
      `Scheduled Slot: ${formatConsultationWindow(appointment.date, appointment.startTime, appointment.endTime)}`,
      margin + 16,
      y + 22,
    );
    doc.text("Included", pageWidth - margin - 16, y + 22, { align: "right" });
  }

  // Total Row
  y += 44;
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(margin, y, contentWidth, 44, 6, 6, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(isPaid ? "TOTAL PAID" : "TOTAL DUE", margin + 18, y + 27);
  doc.text(
    formatCurrency(payment.amount, payment.currency),
    pageWidth - margin - 18,
    y + 27,
    { align: "right" },
  );

  // Footer verification note
  const footerY = doc.internal.pageSize.getHeight() - 78;
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, footerY, pageWidth - margin, footerY);
  doc.setTextColor(100, 116, 139);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(
    isPaid
      ? `This invoice confirms payment received and verified via ${verifiedBy} for HealthGrid 360 / CareSync.`
      : `Current status: ${payment.status}. This document is a billing record and not confirmation of settlement.`,
    margin,
    footerY + 18,
  );
  doc.text(
    `Generated on ${new Date().toUTCString()} · Ref: ${payment.transactionId}`,
    margin,
    footerY + 34,
  );

  const safeTxn = payment.transactionId.replace(/[^a-zA-Z0-9_-]/g, "");
  doc.save(`HealthGrid360-Invoice-${safeTxn || payment.id}.pdf`);
}
