import { useEffect, useRef, useState } from "react";
import { Nfc, Search, UserPlus, Usb, QrCode, ArrowRight, Download } from "lucide-react";
import { downloadCardPdf } from "../../lib/medicardPrint.js";
import api from "../../lib/api.js";
import Card from "../../components/Card.jsx";
import IcNumberField from "../../components/IcNumberField.jsx";
import { ageFrom, parseIc } from "../../lib/mykad.js";
import { isNfcSupported, scanOnce } from "../../lib/nfc.js";
import { isDeskReaderSupported, readCardUid } from "../../lib/deskReader.js";
import { useToast } from "../../context/ToastContext.jsx";
import QrCodeCard from "../../components/QrCodeCard.jsx";
import QrScannerView from "../../components/QrScannerView.jsx";
import { t } from "../../i18n/index.js";
import { patientIdText } from "../../lib/patientId.js";

const emptyForm = {
  name: "", email: "", password: "", ic: "", dob: "", age: "", gender: "Male",
  bloodType: "O+", allergies: "", chronicIllnesses: "", height: "", weight: "",
  phone: "", emergencyContactName: "", emergencyContactPhone: "",
};

export default function AdminRegisterCard() {
  const toast = useToast();
  const [step, setStep] = useState(1);
  const [mode, setMode] = useState("new"); // "new" | "existing" — who the scanned card gets bound to
  const [cardUid, setCardUid] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [justAssigned, setJustAssigned] = useState(false);
  const [nfcScanning, setNfcScanning] = useState(false);
  const [deskScanning, setDeskScanning] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const abortRef = useRef(null);
  const manualInputRef = useRef(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  // Keeps the manual UID field focused so a USB HID card reader (which just
  // "types" the UID into whatever's focused, like a keyboard) can scan cards
  // back-to-back at a registration desk without anyone touching the mouse.
  useEffect(() => {
    if (step === 1) manualInputRef.current?.focus();
  }, [step, error]);

  const handleScan = (e) => {
    e.preventDefault();
    if (!cardUid.trim()) return;
    setStep(2);
  };

  const handleQrDecode = (text) => {
    setShowQr(false);
    setCardUid(text);
    setStep(2);
  };

  const startNfcScan = async () => {
    setError(null);
    setNfcScanning(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      toast.info(t("Hold the unassigned NFC card near your device..."), { duration: 6000 });
      const uid = await scanOnce({ signal: controller.signal });
      setCardUid(uid);
      setStep(2);
    } catch (err) {
      setError(err.message || t("NFC scan failed or was cancelled."));
    } finally {
      setNfcScanning(false);
    }
  };

  const startDeskScan = async () => {
    setError(null);
    setDeskScanning(true);
    try {
      const uid = await readCardUid();
      setCardUid(uid);
      setStep(2);
    } catch (err) {
      setError(err.message || t("Desk reader scan failed."));
    } finally {
      setDeskScanning(false);
    }
  };

  const update = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  // A readable IC number fills in date of birth, age and gender (staff can still change them).
  const updateIc = (ic, info) =>
    setForm((f) => {
      // if the IC stops being readable, clear what the previous IC filled in (not what staff typed)
      const filledByIc = !info.dob && f.dob && f.dob === parseIc(f.ic).dob;
      return {
        ...f,
        ic,
        ...(info.dob && { dob: info.dob, age: String(info.age) }),
        ...(filledByIc && { dob: "", age: "" }),
        ...(info.gender && { gender: info.gender }),
      };
    });
  const updateDob = (e) => {
    const dob = e.target.value;
    const age = ageFrom(dob);
    setForm((f) => ({ ...f, dob, ...(age !== null && { age: String(age) }) }));
  };

  const resetAll = () => {
    setForm(emptyForm);
    setCardUid("");
    setStep(1);
    setMode("new");
    setSearch("");
    setSearchResults([]);
    setSelectedPatient(null);
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const { data } = await api.post("/nfc/register", { cardUid, ...form });
      setSuccess(data);
      setJustAssigned(false);
      resetAll();
      toast.success(t("Card registered to {name}.", { name: data.name }));
    } catch (err) {
      setError(err.response?.data?.error || t("Registration failed."));
    } finally {
      setSaving(false);
    }
  };

  const runSearch = async (e) => {
    e.preventDefault();
    if (!search.trim()) return;
    setSearching(true);
    setError(null);
    try {
      const { data } = await api.get("/patients", { params: { search: search.trim() } });
      // patients with no card, or whose card was reported lost (it gets replaced)
      setSearchResults(data.filter((p) => !p.cardUid || p.cardStatus === "lost"));
    } catch {
      setError(t("Search failed."));
    } finally {
      setSearching(false);
    }
  };

  const assignExisting = async () => {
    if (!selectedPatient) return;
    setSaving(true);
    setError(null);
    try {
      const { data } = await api.post(`/patients/${selectedPatient.uid}/card`, { cardUid });
      setSuccess(data);
      setJustAssigned(true);
      resetAll();
      toast.success(t("Card assigned to {name}.", { name: data.name }));
    } catch (err) {
      setError(err.response?.data?.error || t("Assigning the card failed."));
    } finally {
      setSaving(false);
    }
  };

  if (step === 1) {
    const nfcSupported = isNfcSupported();
    const deskSupported = isDeskReaderSupported();
    const waiting = nfcScanning || deskScanning;

    const heading = nfcScanning
      ? t("Waiting for a tap...")
      : deskScanning
      ? t("Waiting for a tap on the desk reader...")
      : t("Scan an Unassigned Card");

    const subtext = nfcScanning
      ? t("Hold the new card against the back of your device.")
      : deskScanning
      ? t("Hold the card on the reader — close its own software first.")
      : t("Tap a phone, use a desk reader, or type the card's UID below.");

    return (
      <div className="mx-auto max-w-md space-y-4">
        <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100">{t("Register New Card")}</h1>

        <Card>
          <div className="flex flex-col items-center gap-5 py-2 text-center">
            <div className="relative flex h-20 w-20 items-center justify-center">
              {waiting && (
                <>
                  <span className="absolute inset-0 animate-ping rounded-full bg-brand-400/30" />
                  <span className="absolute inset-2 animate-ping rounded-full bg-brand-400/20 [animation-delay:200ms]" />
                </>
              )}
              <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-brand-50 text-brand-600 dark:bg-brand-900 dark:text-brand-300">
                <Nfc size={30} strokeWidth={1.75} />
              </span>
            </div>

            <div>
              <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">{heading}</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtext}</p>
            </div>

            {(nfcSupported || deskSupported) && (
              <div className={`grid w-full gap-2 ${nfcSupported && deskSupported ? "grid-cols-2" : "grid-cols-1"}`}>
                {nfcSupported && (
                  <button
                    onClick={startNfcScan}
                    disabled={waiting}
                    className="flex items-center justify-center gap-1.5 rounded-lg bg-brand-600 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                  >
                    <Nfc size={15} /> {t("Tap Phone")}
                  </button>
                )}
                {deskSupported && (
                  <button
                    onClick={startDeskScan}
                    disabled={waiting}
                    className="flex items-center justify-center gap-1.5 rounded-lg bg-brand-600 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                  >
                    <Usb size={15} /> {t("Desk Reader")}
                  </button>
                )}
              </div>
            )}

            {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

            <div className="flex w-full items-center gap-3">
              <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              <span className="text-xs font-medium text-slate-400 dark:text-slate-500">{t("or enter UID manually")}</span>
              <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            </div>

            <form onSubmit={handleScan} className="flex w-full gap-2">
              <input
                ref={manualInputRef}
                value={cardUid}
                onChange={(e) => setCardUid(e.target.value)}
                placeholder={t("e.g. 0443FADB3D0289")}
                className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-center text-sm tracking-widest focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                required
              />
              <button
                type="submit"
                className="flex items-center justify-center rounded-lg bg-slate-800 px-3.5 text-white hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600"
                aria-label={t("Continue with this UID")}
              >
                <ArrowRight size={17} />
              </button>
            </form>
          </div>
        </Card>

        <Card>
          <div className="flex flex-col items-center gap-4 py-6 text-center">
            <QrCode size={44} strokeWidth={1.5} className="text-brand-600 dark:text-brand-300" />
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {t("Scan a printed QR code (e.g. from a previously issued card) with your device's camera instead of tapping or typing.")}
            </p>
            {showQr ? (
              <div className="w-full space-y-3">
                <QrScannerView onDecode={handleQrDecode} onError={(err) => setError(err.message || t("Camera error."))} />
                <button
                  onClick={() => setShowQr(false)}
                  className="w-full rounded-lg border border-slate-300 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  {t("Cancel")}
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowQr(true)}
                className="w-full rounded-lg bg-brand-600 py-2 text-sm font-semibold text-white hover:bg-brand-700"
              >
                {t("Scan QR Code")}
              </button>
            )}
          </div>
        </Card>

        {success && (
          <Card>
            <p className="text-sm font-semibold text-green-600">
              {t("Card registered to")} {success.name} {t("(UID:")} {success.cardUid}).
              {success.patientNo != null && <> {t("Patient ID")}: <span className="font-mono">{success.patientNo}</span></>}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {justAssigned
                ? t("This patient can keep using their existing login — only the card is new.")
                : `A verification email has been sent to ${success.email} — they must confirm it before they can log in.`}
            </p>
            <button
              onClick={() => downloadCardPdf({ name: success.name, cardUid: success.cardUid }).catch(() => setError(t("Couldn't create the PDF.")))}
              className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-lg bg-brand-600 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
            >
              <Download size={16} /> {t("Download card to print (PDF)")}
            </button>
            <div className="mt-4">
              <QrCodeCard
                value={success.cardUid}
                label={t("Optional: print this QR code on the card as a fallback for phones without NFC.")}
              />
            </div>
          </Card>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100">{t("Assign Card UID:")} {cardUid}</h1>

      <div className="flex gap-2">
        <button
          onClick={() => setMode("new")}
          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium ${
            mode === "new"
              ? "bg-brand-600 text-white"
              : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          }`}
        >
          <UserPlus size={14} /> {t("New Patient")}
        </button>
        <button
          onClick={() => setMode("existing")}
          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium ${
            mode === "existing"
              ? "bg-brand-600 text-white"
              : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          }`}
        >
          <Search size={14} /> {t("Existing Patient")}
        </button>
      </div>

      {mode === "new" ? (
        <Card>
          <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
            label={t("Full Name (as on IC)")}
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value.toUpperCase() }))}
            autoCapitalize="characters"
            required
          />
            <Input label={t("Email (login)")} type="email" value={form.email} onChange={update("email")} required />
            <Input label={t("Temporary Password")} value={form.password} onChange={update("password")} required />
            <IcNumberField value={form.ic} onChange={updateIc} />
            <Input label={t("Date of Birth")} type="date" value={form.dob} onChange={updateDob} />
            <Input label={t("Age")} type="number" value={form.age} onChange={update("age")} />
            <Select label={t("Gender")} value={form.gender} onChange={update("gender")} options={["Male", "Female", "Other"]} />
            <Select label={t("Blood Type")} value={form.bloodType} onChange={update("bloodType")} options={["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]} />
            <Input label={t("Allergies (comma separated)")} value={form.allergies} onChange={update("allergies")} />
            <Input label={t("Chronic Illnesses (comma separated)")} value={form.chronicIllnesses} onChange={update("chronicIllnesses")} />
            <Input label={t("Height (cm)")} type="number" value={form.height} onChange={update("height")} />
            <Input label={t("Weight (kg)")} type="number" value={form.weight} onChange={update("weight")} />
            <Input label={t("Phone")} value={form.phone} onChange={update("phone")} />
            <Input label={t("Emergency Contact Name")} value={form.emergencyContactName} onChange={update("emergencyContactName")} />
            <Input label={t("Emergency Contact Phone")} value={form.emergencyContactPhone} onChange={update("emergencyContactPhone")} />

            <div className="col-span-full flex items-center gap-3">
              {error && <p className="text-sm text-red-600">{error}</p>}
              <button
                type="button"
                onClick={() => setStep(1)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50"
              >
                {t("Back")}
              </button>
              <button
                disabled={saving}
                className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {saving ? t("Registering...") : t("Confirm Registration")}
              </button>
            </div>
          </form>
        </Card>
      ) : (
        <Card>
          <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">
            {t("For a patient who already has an account but no card yet — search by name or IC, then assign this card to them. Their login and existing records are untouched.")}
          </p>
          <form onSubmit={runSearch} className="mb-4 flex gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("Search by name, IC or patient ID...")}
              className="min-w-0 flex-1 rounded-lg border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 px-3 py-2 text-sm"
            />
            <button
              disabled={searching}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {searching ? t("Searching...") : t("Search")}
            </button>
          </form>

          {searchResults.length === 0 && !searching && (
            <p className="text-sm text-slate-400">
              {t("No cardless patients found yet — try a search above.")}
            </p>
          )}

          <div className="space-y-2">
            {searchResults.map((p) => (
              <button
                key={p.uid}
                type="button"
                onClick={() => setSelectedPatient(p)}
                className={`block w-full rounded-lg border px-3 py-2 text-left text-sm ${
                  selectedPatient?.uid === p.uid
                    ? "border-brand-500 bg-brand-50 dark:bg-brand-900/40"
                    : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                }`}
              >
                <span className="font-medium text-slate-800 dark:text-slate-100">{p.name}</span>
                <span className="ml-2 text-xs text-slate-400">{t("Patient ID")} {patientIdText(p)} &middot; {p.ic || p.email}</span>
              </button>
            ))}
          </div>

          <div className="mt-4 flex items-center gap-3">
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button
              type="button"
              onClick={() => setStep(1)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50"
            >
              {t("Back")}
            </button>
            <button
              type="button"
              onClick={assignExisting}
              disabled={saving || !selectedPatient}
              className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {saving ? t("Assigning...") : selectedPatient ? `Assign Card to ${selectedPatient.name}` : t("Select a patient")}
            </button>
          </div>
        </Card>
      )}
    </div>
  );
}

function Input({ label, ...props }) {
  return (
    <div>
      <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">{label}</label>
      <input {...props} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 px-3 py-2 text-sm" />
    </div>
  );
}

function Select({ label, options, ...props }) {
  return (
    <div>
      <label className="mb-1 block text-xs text-slate-500 dark:text-slate-400">{label}</label>
      <select {...props} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 px-3 py-2 text-sm">
        {options.map((o) => (
          <option key={o} value={o}>
            {t(o)}
          </option>
        ))}
      </select>
    </div>
  );
}
