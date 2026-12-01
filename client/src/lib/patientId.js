// The patient ID people see and type: a plain number (100001, 100002, ...) from
// patients.patient_no. Falls back to the start of the internal ID until
// migration 017 has given every patient a number.
export function patientIdText(p) {
  if (p?.patientNo != null) return String(p.patientNo);
  return (p?.uid || "").slice(0, 8);
}
