import { Router } from "express";
import { supabase } from "../lib/supabase.js";
import { ageFromDob } from "../lib/time.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { getClientOrigin } from "../lib/env.js";
import { MALAYSIA_HOSPITALS } from "../lib/malaysiaHospitals.js";

const router = Router();

// Returns the logged-in user's own profile, merged with role-specific data.
router.get("/me", requireAuth, async (req, res) => {
  const { uid, role } = req.user;
  let extra = {};

  if (role === "patient") {
    const { data } = await supabase.from("patients").select("*").eq("id", uid).single();
    extra = data ? toPatientJson(data) : {};
  } else if (role === "doctor") {
    const { data } = await supabase.from("doctors").select("*").eq("id", uid).single();
    extra = data ? { department: data.department, hospital: data.hospital, avatarUrl: data.avatar_url } : {};
  }

  res.json({ ...req.user, ...extra });
});

// Admin-only: create a doctor or admin account.
router.post("/", requireAuth, requireRole("admin"), async (req, res) => {
  const { email, password, name, role, department, hospital } = req.body;
  if (!email || !password || !name || !role) {
    return res.status(400).json({ error: "email, password, name, role are required" });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: "The password must be at least 6 characters." });
  }
  if (!["doctor", "admin"].includes(role)) {
    return res.status(400).json({ error: "role must be 'doctor' or 'admin'" });
  }
  if (role === "doctor" && !MALAYSIA_HOSPITALS.includes(hospital)) {
    return res.status(400).json({ error: "hospital must be one of the listed Malaysian hospitals" });
  }

  const { data: created, error: createError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: false,
  });
  if (createError) {
    return res.status(400).json({ error: createError.message });
  }

  supabase.auth
    .resend({ type: "signup", email, options: { emailRedirectTo: getClientOrigin() } })
    .catch((err) => {
      console.error("Failed to send verification email:", err.message);
    });

  const uid = created.user.id;
  // if a later step fails, remove what was made so no half-created login is left
  const undo = async () => {
    await supabase.from("profiles").delete().eq("id", uid);
    await supabase.auth.admin.deleteUser(uid).catch(() => {});
  };
  const { error: profileError } = await supabase
    .from("profiles")
    .insert({ id: uid, role, name, email });
  if (profileError) {
    await undo();
    return res.status(400).json({ error: profileError.message });
  }

  if (role === "doctor") {
    const { error: doctorError } = await supabase
      .from("doctors")
      .insert({ id: uid, name, email, department: department || "General", hospital });
    if (doctorError) {
      await undo();
      return res.status(400).json({ error: doctorError.message });
    }
  }

  res.status(201).json({ uid, email, name, role });
});

// List doctors (admin or doctor).
router.get("/doctors", requireAuth, requireRole("admin", "doctor"), async (_req, res) => {
  const { data, error } = await supabase.from("doctors").select("*").order("name");
  if (error) return res.status(500).json({ error: error.message });

  res.json(
    data.map((d) => ({
      uid: d.id, name: d.name, email: d.email, department: d.department,
      hospital: d.hospital, avatarUrl: d.avatar_url,
    }))
  );
});

export function toPatientJson(row) {
  return {
    uid: row.id,
    // the plain-number patient ID shown to people (migration 017); null until it has run
    patientNo: row.patient_no ?? null,
    name: row.name,
    email: row.email,
    ic: row.ic,
    dob: row.dob,
    // worked out from the date of birth when there is one, so it is always current
    age: ageFromDob(row.dob) ?? row.age,
    gender: row.gender,
    bloodType: row.blood_type,
    allergies: row.allergies,
    chronicIllnesses: row.chronic_illnesses,
    height: row.height,
    weight: row.weight,
    phone: row.phone,
    emergencyContactName: row.emergency_contact_name,
    emergencyContactPhone: row.emergency_contact_phone,
    cardUid: row.card_uid,
    // "active" or "lost" (null when there is no card); older rows have no status yet
    cardStatus: row.card_uid ? row.card_status || "active" : null,
    cardLostAt: row.card_lost_at || null,
    avatarUrl: row.avatar_url,
    createdAt: row.created_at,
  };
}

export default router;
