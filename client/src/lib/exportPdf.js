import { jsPDF } from "jspdf";
import { formatImagingDate } from "../components/ImagingCard.jsx";
import { patientIdText } from "./patientId.js";

async function loadImageAsDataUrl(url) {
  const res = await fetch(url, { mode: "cors" });
  if (!res.ok) throw new Error("Failed to fetch avatar image");
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function dataUrlFormat(dataUrl) {
  const match = dataUrl.match(/^data:image\/(\w+);/);
  const ext = (match ? match[1] : "png").toUpperCase();
  return ext === "JPG" ? "JPEG" : ext;
}

export async function exportPatientRecordPdf({ patient, history = [], medications = [], labs = [], radiology = [] }) {
  const doc = new jsPDF();
  const marginX = 14;
  let y = 18;

  let avatarDataUrl = null;
  if (patient.avatarUrl) {
    avatarDataUrl = await loadImageAsDataUrl(patient.avatarUrl).catch((err) => {
      console.error("Failed to load avatar for PDF export:", err);
      return null;
    });
  }

  const brand = [41, 82, 219];
  const muted = [100, 116, 139];
  const dark = [15, 23, 42];

  const heading = (text, size = 13) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(size);
    doc.setTextColor(...dark);
    doc.text(text, marginX, y);
    y += size * 0.6 + 2;
  };

  const line = (label, value, opts = {}) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...muted);
    doc.text(label, marginX, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...dark);
    doc.text(String(value ?? "—"), marginX + (opts.labelWidth || 42), y);
    y += 6;
  };

  const ensureSpace = (needed = 20) => {
    if (y + needed > 280) {
      doc.addPage();
      y = 18;
    }
  };

  // Header
  doc.setFillColor(...brand);
  doc.rect(0, 0, 210, 12, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("NFC MediCard — Patient Record Export", marginX, 8.5);
  y = 22;

  if (avatarDataUrl) {
    const size = 24;
    const x = 196 - size;
    try {
      doc.addImage(avatarDataUrl, dataUrlFormat(avatarDataUrl), x, y, size, size);
      doc.setDrawColor(226, 232, 240);
      doc.rect(x, y, size, size);
    } catch (err) {
      console.error("Failed to embed avatar in PDF:", err);
    }
  }

  heading(patient.name || "Unknown Patient", 16);
  doc.setDrawColor(226, 232, 240);
  doc.line(marginX, y, 196, y);
  y += 8;

  line("Patient ID:", patientIdText(patient));
  line("IC Number:", patient.ic);
  line("Date of Birth:", patient.dob);
  line("Age / Gender:", `${patient.age ?? "—"} / ${patient.gender || "—"}`);
  line("Blood Type:", patient.bloodType);
  line("Allergies:", (patient.allergies || []).join(", ") || "None recorded");
  line("Chronic Illnesses:", (patient.chronicIllnesses || []).join(", ") || "None recorded");
  line("Height / Weight:", `${patient.height ?? "—"} cm / ${patient.weight ?? "—"} kg`);
  line("Phone:", patient.phone);
  line("Emergency Contact:", `${patient.emergencyContactName || "—"} (${patient.emergencyContactPhone || "—"})`);
  y += 4;

  ensureSpace(30);
  heading("Medical History");
  if (history.length === 0) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    doc.setTextColor(...muted);
    doc.text("No records.", marginX, y);
    y += 8;
  } else {
    history.forEach((h) => {
      ensureSpace(18);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(...dark);
      doc.text(`${h.date}  —  ${h.diagnosis}`, marginX, y);
      y += 5;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(...muted);
      doc.text(`Physician: ${h.physician}`, marginX, y);
      y += 5;
      if (h.remarks) {
        const wrapped = doc.splitTextToSize(h.remarks, 175);
        doc.text(wrapped, marginX, y);
        y += wrapped.length * 4.5;
      }
      y += 3;
    });
  }

  ensureSpace(30);
  heading("Medications");
  if (medications.length === 0) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    doc.setTextColor(...muted);
    doc.text("No records.", marginX, y);
    y += 8;
  } else {
    medications.forEach((m) => {
      ensureSpace(10);
      const status = m.endDate ? `${m.startDate} to ${m.endDate}` : `current, since ${m.startDate}`;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(...dark);
      doc.text(`${m.name} — ${m.dosage}${m.frequency ? `, ${m.frequency}` : ""}  (${status})`, marginX, y);
      y += 6;
    });
  }

  ensureSpace(30);
  heading("Lab Results");
  if (labs.length === 0) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    doc.setTextColor(...muted);
    doc.text("No records.", marginX, y);
    y += 8;
  } else {
    labs.forEach((l) => {
      ensureSpace(10);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(...dark);
      doc.text(`${l.date}  —  ${l.testName}${l.flagged ? "  [ABNORMAL]" : ""}`, marginX, y);
      y += 6;
    });
  }

  ensureSpace(30);
  heading("Radiology / Imaging");
  if (radiology.length === 0) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    doc.setTextColor(...muted);
    doc.text("No records.", marginX, y);
    y += 8;
  } else {
    radiology.forEach((r) => {
      ensureSpace(10);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(...dark);
      doc.text(`${r.type} — ${r.anatomy || "—"} ${r.classification ? `(${r.classification})` : ""}${r.uploadedAt ? `  ·  ${formatImagingDate(r.uploadedAt, "en-MY")}` : ""}`, marginX, y);
      y += 6;
    });
  }

  doc.setFontSize(7);
  doc.setTextColor(...muted);
  doc.text(`Generated ${new Date().toLocaleString()} by NFC MediCard`, marginX, 292);

  doc.save(`${(patient.name || "patient").replace(/\s+/g, "_")}_record.pdf`);
}
