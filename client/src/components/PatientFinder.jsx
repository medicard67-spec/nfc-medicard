import { useEffect, useRef, useState } from "react";
import { Search, UserSearch, ChevronRight } from "lucide-react";
import api from "../lib/api.js";
import Avatar from "./Avatar.jsx";
import CardStatusBadge from "./CardStatusBadge.jsx";
import { patientIdText } from "../lib/patientId.js";
import { t } from "../i18n/index.js";

// "No card?" fallback for the scan pages: find a patient by name, IC or
// patient ID and pick them, instead of tapping or scanning their card.
export default function PatientFinder({ onPick, description }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setLoading(false);
      setFailed(false);
      return undefined;
    }
    setLoading(true);
    const id = ++latest.current;
    const timer = setTimeout(() => {
      api
        .get("/patients", { params: { search: q } })
        // only the answer to the newest search counts
        .then((res) => id === latest.current && (setResults(res.data.slice(0, 8)), setFailed(false)))
        .catch(() => id === latest.current && (setResults([]), setFailed(true)))
        .finally(() => id === latest.current && setLoading(false));
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  const q = query.trim();

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600 dark:bg-brand-900 dark:text-brand-300">
          <UserSearch size={18} />
        </span>
        <div>
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{t("No card? Find the patient")}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">{description}</p>
        </div>
      </div>

      <div className="relative">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("Search by name, IC or patient ID...")}
          className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />
      </div>

      {q.length >= 2 && (
        <div>
          {loading && results.length === 0 ? (
            <p className="py-2 text-center text-sm text-slate-400 dark:text-slate-500">{t("Searching...")}</p>
          ) : failed ? (
            <p className="py-2 text-center text-sm text-red-600 dark:text-red-400">{t("Couldn't search right now. Try again.")}</p>
          ) : results.length === 0 ? (
            <p className="py-2 text-center text-sm text-slate-400 dark:text-slate-500">{t("No patients found.")}</p>
          ) : (
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
              {results.map((p) => (
                <li key={p.uid}>
                  <button
                    type="button"
                    onClick={() => onPick(p)}
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Avatar name={p.name} url={p.avatarUrl} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{p.name}</p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {t("Patient ID")} <span className="font-mono">{patientIdText(p)}</span>
                        {p.ic ? <> &middot; {t("IC:")} {p.ic}</> : null}
                      </p>
                    </div>
                    <CardStatusBadge cardUid={p.cardUid} status={p.cardStatus} className="hidden sm:inline-flex" />
                    <ChevronRight size={16} className="flex-shrink-0 text-slate-400" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
