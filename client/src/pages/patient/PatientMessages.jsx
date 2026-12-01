import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowLeft, MessageCircle, PenSquare, Users } from "lucide-react";
import api from "../../lib/api.js";
import { useAuth } from "../../context/AuthContext.jsx";
import Card from "../../components/Card.jsx";
import Avatar from "../../components/Avatar.jsx";
import EmptyState from "../../components/EmptyState.jsx";
import { SkeletonList } from "../../components/Skeleton.jsx";
import Conversation from "../../components/Conversation.jsx";
import { t, dateLocale } from "../../i18n/index.js";

// Today: "2:30 pm"; earlier: "3 Nov".
function shortTime(iso) {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay
    ? d.toLocaleTimeString(dateLocale(), { hour: "numeric", minute: "2-digit" })
    : d.toLocaleDateString(dateLocale(), { day: "numeric", month: "short" });
}

// The patient's inbox: one conversation per doctor (the mirror of the doctor's
// inbox, which has one per patient). ?doctor=<id> (or "care") opens a thread.
export default function PatientMessages() {
  const { profile } = useAuth();
  const [params, setParams] = useSearchParams();
  const open = params.get("doctor");
  const [threads, setThreads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [picking, setPicking] = useState(false);
  const [doctors, setDoctors] = useState(null);

  useEffect(() => {
    if (open) return undefined;
    const load = () =>
      api
        .get("/messages/patient-inbox")
        .then((res) => setThreads(res.data))
        .catch(() => {})
        .finally(() => setLoading(false));
    load();
    const interval = setInterval(load, 20000);
    return () => clearInterval(interval);
  }, [open]);

  useEffect(() => {
    if ((picking || open) && !doctors) api.get("/messages/doctors").then((res) => setDoctors(res.data)).catch(() => setDoctors([]));
  }, [picking, open, doctors]);

  const openThread = (doctorId) => {
    setPicking(false);
    setParams({ doctor: doctorId || "care" });
  };

  if (open) {
    const th = threads.find((x) => (x.doctorId || "care") === open);
    const doc = doctors?.find((d) => d.uid === open);
    const title = open === "care" ? t("Care team") : th?.doctorName || doc?.name || t("Doctor");
    const sub = open === "care" ? t("Any doctor on your care team can reply.") : th?.department || doc?.department || "";
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setParams({})}
            aria-label={t("Back")}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ArrowLeft size={16} />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold text-slate-800 dark:text-slate-100">{title}</h1>
            {sub && <p className="truncate text-sm text-slate-500 dark:text-slate-400">{t(sub)}</p>}
          </div>
        </div>
        <Conversation
          key={open}
          patientId={profile?.uid}
          doctorId={open}
          emptyText="No messages yet. Write your message below."
          placeholder="Write a message..."
          listClass="max-h-[60vh]"
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-800 dark:text-slate-100">{t("Messages")}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t("Your conversations with your doctors.")}</p>
        </div>
        <button
          onClick={() => setPicking((p) => !p)}
          className="flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
        >
          <PenSquare size={15} /> {t("New message")}
        </button>
      </div>

      {picking && (
        <Card title={t("Who do you want to message?")}>
          {!doctors ? (
            <SkeletonList rows={2} />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              <button onClick={() => openThread(null)} className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-50 text-brand-600 dark:bg-brand-900 dark:text-brand-300">
                  <Users size={17} />
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{t("Care team")}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t("Any doctor on your care team can reply.")}</p>
                </div>
              </button>
              {doctors.map((d) => (
                <button key={d.uid} onClick={() => openThread(d.uid)} className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60">
                  <Avatar name={d.name} url={d.avatarUrl} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{d.name}</p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">{t(d.department)}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>
      )}

      {loading && <SkeletonList rows={3} />}

      {!loading && threads.length === 0 && !picking && (
        <EmptyState
          icon={MessageCircle}
          title={t("No conversations yet")}
          subtitle={t("Tap New message to write to a doctor. Their replies will show up here.")}
        />
      )}

      {!loading && threads.length > 0 && (
        <Card className="divide-y divide-slate-100 p-0 dark:divide-slate-800">
          {threads.map((th) => {
            const m = th.lastMessage;
            const unread = th.unread > 0;
            const name = th.doctorId ? th.doctorName || t("Doctor") : t("Care team");
            return (
              <button
                key={th.doctorId || "care"}
                onClick={() => openThread(th.doctorId)}
                className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
              >
                {th.doctorId ? (
                  <Avatar name={name} url={th.avatarUrl} size="sm" />
                ) : (
                  <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600 dark:bg-brand-900 dark:text-brand-300">
                    <Users size={17} />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className={`truncate text-sm text-slate-800 dark:text-slate-100 ${unread ? "font-bold" : "font-semibold"}`}>{name}</p>
                    <span className={`flex-shrink-0 text-xs ${unread ? "font-semibold text-brand-700 dark:text-brand-300" : "text-slate-400 dark:text-slate-500"}`}>
                      {shortTime(m.createdAt)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <p className={`truncate text-sm ${unread ? "font-medium text-slate-700 dark:text-slate-200" : "text-slate-500 dark:text-slate-400"}`}>
                      {m.senderRole === "patient" && <span className="text-slate-400 dark:text-slate-500">{t("You:")} </span>}
                      {m.text}
                    </p>
                    {unread && (
                      <span className="flex h-5 min-w-[1.25rem] flex-shrink-0 items-center justify-center rounded-full bg-brand-600 px-1.5 text-[11px] font-bold text-white">
                        {th.unread > 9 ? "9+" : th.unread}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </Card>
      )}
    </div>
  );
}
