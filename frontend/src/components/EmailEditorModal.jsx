import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  Briefcase,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Globe,
  Loader2,
  Mail,
  MapPin,
  Save,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import StatusBadge from "./StatusBadge";
import AlertBanner from "./AlertBanner";
import ConfirmDialog from "./ConfirmDialog";
import ToastNotification from "./ToastNotification";
import {
  deleteOutreachDraft,
  getFounder,
  testSendEmail,
  updateEmail,
  updateOutreachStatus,
} from "../services/api";
import { extractApiError, formatDateTime } from "../utils/formatters";

function getInitials(name) {
  if (!name) return "F";
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function EmailEditorModal({
  record = null,
  records = null,
  initialIndex = 0,
  founderContextMap = {},
  warnings = [],
  warningsMap = {},
  generatorUsed = null,
  generatorMap = {},
  onClose,
  onUpdated,
  onDeleted,
}) {
  const incomingQueue = useMemo(() => {
    if (Array.isArray(records) && records.length > 0) return records;
    return record ? [record] : [];
  }, [records, record]);

  const [queue, setQueue] = useState(incomingQueue);
  const [activeIndex, setActiveIndex] = useState(() => {
    if (incomingQueue.length === 0) return 0;
    return Math.min(Math.max(initialIndex, 0), incomingQueue.length - 1);
  });
  const [editsById, setEditsById] = useState({});
  const [founderDetailsById, setFounderDetailsById] = useState(founderContextMap || {});
  const [loadingFounderId, setLoadingFounderId] = useState(null);

  const [saving, setSaving] = useState(false);
  const [savingAll, setSavingAll] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [sendingAll, setSendingAll] = useState(null);
  const [confirmTestMode, setConfirmTestMode] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingDraft, setDeletingDraft] = useState(false);

  const [feedback, setFeedback] = useState(null);
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    setQueue(incomingQueue);
    const boundedIdx =
      incomingQueue.length > 0
        ? Math.min(Math.max(initialIndex, 0), incomingQueue.length - 1)
        : 0;
    setActiveIndex(boundedIdx);
    setEditsById({});
    setFeedback(null);
    setError(null);
    setToast(null);
    setConfirmTestMode(false);
    setConfirmDeleteOpen(false);
  }, [incomingQueue, initialIndex]);

  useEffect(() => {
    if (!founderContextMap || Object.keys(founderContextMap).length === 0) return;
    setFounderDetailsById((prev) => {
      const merged = { ...prev };
      for (const [fId, ctx] of Object.entries(founderContextMap)) {
        merged[fId] = { ...(prev[fId] || {}), ...ctx };
      }
      return merged;
    });
  }, [founderContextMap]);

  const currentRecord = queue[activeIndex] || null;
  const currentFounderId = currentRecord?.founder_id;

  // Fetch full founder + startup details for the right Experience sidebar if missing
  useEffect(() => {
    if (!currentFounderId) return;
    const existing = founderDetailsById[currentFounderId];
    // Already has startup description/location fetched from /api/founders/{id}
    if (existing && (existing.description !== undefined || existing.website !== undefined || existing._loaded)) {
      return;
    }

    let active = true;
    setLoadingFounderId(currentFounderId);
    getFounder(currentFounderId)
      .then((detail) => {
        if (!active) return;
        setFounderDetailsById((prev) => ({
          ...prev,
          [currentFounderId]: {
            ...(prev[currentFounderId] || {}),
            ...detail,
            _loaded: true,
          },
        }));
      })
      .catch(() => {
        if (!active) return;
        setFounderDetailsById((prev) => ({
          ...prev,
          [currentFounderId]: {
            ...(prev[currentFounderId] || {}),
            _loaded: true,
          },
        }));
      })
      .finally(() => {
        if (active) setLoadingFounderId(null);
      });

    return () => {
      active = false;
    };
  }, [currentFounderId, founderDetailsById]);

  // Clear transient per-item confirmation/feedback when switching queue items
  useEffect(() => {
    setFeedback(null);
    setError(null);
    setConfirmTestMode(false);
  }, [activeIndex]);

  if (!currentRecord) return null;

  const currentEdit = editsById[currentRecord.outreach_id];
  const subject = currentEdit?.email_subject ?? currentRecord.email_subject ?? "";
  const body = currentEdit?.email_body ?? currentRecord.email_body ?? "";
  const isSent = currentRecord.status === "Sent";

  const isDirty = (rec) => {
    const edit = editsById[rec.outreach_id];
    if (!edit) return false;
    return (
      edit.email_subject !== (rec.email_subject || "") ||
      edit.email_body !== (rec.email_body || "")
    );
  };

  const dirtyRecords = queue.filter((rec) => rec.status !== "Sent" && isDirty(rec));
  const unsentRecords = queue.filter((rec) => rec.status !== "Sent");
  const currentIsDirty = !isSent && isDirty(currentRecord);

  const currentWarnings = warningsMap[currentRecord.outreach_id] || warnings || [];
  const currentGenerator = generatorMap[currentRecord.outreach_id] || generatorUsed;
  const founderDetail = founderDetailsById[currentRecord.founder_id] || {};
  const hasFounderPriorBio = Boolean(
    founderDetail.founder_description ||
      founderDetail.background ||
      founderDetail.bio ||
      founderDetail.experience
  );
  const founderName = founderDetail.founder_name || currentRecord.founder_name;
  const founderDesignation =
    founderDetail.designation || currentRecord.founder_designation || "Founder";
  const startupName = founderDetail.startup_name || currentRecord.startup_name;
  const founderEmail = founderDetail.email ?? currentRecord.founder_email;
  const founderLinkedin = founderDetail.linkedin_url;

  function handleFieldChange(field, value) {
    const id = currentRecord.outreach_id;
    setEditsById((prev) => ({
      ...prev,
      [id]: {
        email_subject:
          field === "email_subject"
            ? value
            : (prev[id]?.email_subject ?? currentRecord.email_subject ?? ""),
        email_body:
          field === "email_body"
            ? value
            : (prev[id]?.email_body ?? currentRecord.email_body ?? ""),
      },
    }));
  }

  function applyRecordUpdate(updated) {
    setQueue((prev) =>
      prev.map((item) => (item.outreach_id === updated.outreach_id ? updated : item))
    );
    setEditsById((prev) => {
      const next = { ...prev };
      delete next[updated.outreach_id];
      return next;
    });
    if (onUpdated) onUpdated(updated);
  }

  async function handleSaveDraft(e) {
    if (e) e.preventDefault();
    setError(null);
    setFeedback(null);
    if (!subject.trim() || !body.trim()) {
      setError("Both subject and email body are required.");
      return;
    }
    setSaving(true);
    try {
      const updated = await updateEmail(currentRecord.outreach_id, {
        email_subject: subject.trim(),
        email_body: body.trim(),
      });
      applyRecordUpdate(updated);
      setFeedback("Changes saved successfully.");
      setToast({ variant: "success", message: "Changes saved successfully." });
    } catch (err) {
      const msg = extractApiError(err, "Failed to save draft.");
      setError(msg);
      setToast({ variant: "error", message: msg });
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAllUnsaved() {
    if (dirtyRecords.length === 0 || savingAll) return;
    setError(null);
    setFeedback(null);

    for (const rec of dirtyRecords) {
      const edit = editsById[rec.outreach_id];
      if (!edit.email_subject.trim() || !edit.email_body.trim()) {
        setError(`Subject and body cannot be blank for ${rec.founder_name}.`);
        return;
      }
    }

    setSavingAll(true);
    let savedCount = 0;
    try {
      for (const rec of dirtyRecords) {
        const edit = editsById[rec.outreach_id];
        const updated = await updateEmail(rec.outreach_id, {
          email_subject: edit.email_subject.trim(),
          email_body: edit.email_body.trim(),
        });
        applyRecordUpdate(updated);
        savedCount += 1;
      }
      setToast({
        variant: "success",
        message: `Saved ${savedCount} draft${savedCount === 1 ? "" : "s"} successfully!`,
      });
    } catch (err) {
      const msg = extractApiError(err, "Failed to save all drafts.");
      setError(msg);
      setToast({ variant: "error", message: msg });
    } finally {
      setSavingAll(false);
    }
  }

  async function handleStatusChange(nextStatus) {
    setError(null);
    setFeedback(null);
    if (currentIsDirty && (!subject.trim() || !body.trim())) {
      setError("Both subject and email body are required.");
      return;
    }
    setUpdatingStatus(true);
    try {
      // Save any pending text edits alongside the status update atomically
      const updated = currentIsDirty
        ? await updateEmail(currentRecord.outreach_id, {
            email_subject: subject.trim(),
            email_body: body.trim(),
            status: nextStatus,
          })
        : await updateOutreachStatus(currentRecord.outreach_id, nextStatus);
      applyRecordUpdate(updated);
      setFeedback(`Status updated to ${updated.status}.`);
      setToast({
        variant: "success",
        message: `Marked as ${updated.status}.`,
      });
    } catch (err) {
      const msg = extractApiError(err, "Failed to update outreach status.");
      setError(msg);
      setToast({ variant: "error", message: msg });
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handleTestSend() {
    setError(null);
    setFeedback(null);
    if (!confirmTestMode) {
      setError("Please confirm explicit test mode before sending.");
      return;
    }
    setSendingTest(true);
    try {
      // Save edits first if dirty so test send reflects the latest copy
      if (currentIsDirty) {
        if (!subject.trim() || !body.trim()) {
          setError("Both subject and email body are required.");
          setSendingTest(false);
          return;
        }
        const saved = await updateEmail(currentRecord.outreach_id, {
          email_subject: subject.trim(),
          email_body: body.trim(),
        });
        applyRecordUpdate(saved);
      }

      const res = await testSendEmail(currentRecord.outreach_id, true);
      const nextRecord = {
        ...currentRecord,
        email_subject: subject.trim(),
        email_body: body.trim(),
        status: res.status,
        sent_at: res.sent_at,
      };
      applyRecordUpdate(nextRecord);
      setFeedback(res.message);
      setToast({ variant: "success", message: res.message });
    } catch (err) {
      const msg = extractApiError(err, "Controlled test send failed.");
      setError(msg);
      setToast({ variant: "error", message: msg });
    } finally {
      setSendingTest(false);
    }
  }

  async function handleTestSendAll() {
    setError(null);
    setFeedback(null);
    if (!confirmTestMode) {
      setError("Please enable explicit test mode above before sending all emails.");
      return;
    }
    if (unsentRecords.length === 0 || sendingAll || sendingTest) return;

    for (const rec of unsentRecords) {
      const edit = editsById[rec.outreach_id];
      const recSubj = (edit?.email_subject ?? rec.email_subject ?? "").trim();
      const recBody = (edit?.email_body ?? rec.email_body ?? "").trim();
      if (!recSubj || !recBody) {
        setError(`Subject and body cannot be blank for ${rec.founder_name}.`);
        return;
      }
    }

    setSendingAll({ total: unsentRecords.length, completed: 0 });
    let sentCount = 0;
    const failedNames = [];

    try {
      for (let i = 0; i < unsentRecords.length; i += 1) {
        const rec = unsentRecords[i];
        const edit = editsById[rec.outreach_id];
        const recSubj = (edit?.email_subject ?? rec.email_subject ?? "").trim();
        const recBody = (edit?.email_body ?? rec.email_body ?? "").trim();

        try {
          if (isDirty(rec)) {
            const saved = await updateEmail(rec.outreach_id, {
              email_subject: recSubj,
              email_body: recBody,
            });
            applyRecordUpdate(saved);
          }

          const res = await testSendEmail(rec.outreach_id, true);
          applyRecordUpdate({
            ...rec,
            email_subject: recSubj,
            email_body: recBody,
            status: res.status,
            sent_at: res.sent_at,
          });
          sentCount += 1;
        } catch (err) {
          failedNames.push(`${rec.founder_name} (${extractApiError(err, "failed")})`);
        }

        setSendingAll({ total: unsentRecords.length, completed: i + 1 });
      }

      if (failedNames.length > 0 && sentCount > 0) {
        const msg = `Sent ${sentCount} test email(s); failed for: ${failedNames.join("; ")}.`;
        setError(msg);
        setToast({ variant: "error", message: msg });
      } else if (failedNames.length > 0) {
        const msg = `Test send failed: ${failedNames[0]}`;
        setError(msg);
        setToast({ variant: "error", message: msg });
      } else {
        const msg = `All ${sentCount} test email${sentCount === 1 ? "" : "s"} delivered to your configured test recipient.`;
        setFeedback(msg);
        setToast({ variant: "success", message: msg });
      }
    } finally {
      setSendingAll(null);
    }
  }

  async function handleConfirmDeleteCurrentDraft() {
    if (isSent || deletingDraft) return;
    setDeletingDraft(true);
    setError(null);
    const targetId = currentRecord.outreach_id;
    try {
      await deleteOutreachDraft(targetId);
      setConfirmDeleteOpen(false);
      if (onDeleted) onDeleted(targetId);

      const remaining = queue.filter((item) => item.outreach_id !== targetId);
      setEditsById((prev) => {
        const next = { ...prev };
        delete next[targetId];
        return next;
      });

      if (remaining.length === 0) {
        onClose();
      } else {
        setQueue(remaining);
        setActiveIndex((prevIdx) => Math.min(prevIdx, remaining.length - 1));
        setToast({ variant: "success", message: "Draft deleted successfully." });
      }
    } catch (err) {
      const msg = extractApiError(err, "Failed to delete draft.");
      setError(msg);
      setToast({ variant: "error", message: msg });
      setConfirmDeleteOpen(false);
    } finally {
      setDeletingDraft(false);
    }
  }

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape" && !confirmDeleteOpen && onClose) {
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmDeleteOpen, onClose]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="multi-email-modal-title"
      className="fr-anim-overlay fixed top-16 right-0 bottom-0 left-0 z-20 flex flex-col bg-white lg:left-64"
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* Top Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3.5 sm:px-6">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Mail className="h-4 w-4" />
            </div>
            <h2
              id="multi-email-modal-title"
              className="text-base font-semibold text-slate-900 sm:text-lg"
            >
              {queue.length > 1 ? "Review Outreach Emails" : "Email Draft"}
            </h2>
            <StatusBadge status={currentRecord.status} />
            {currentIsDirty && (
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-amber-200">
                Unsaved edits
              </span>
            )}
            {currentGenerator && (
              <span className="hidden rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 sm:inline-block">
                Generator: {currentGenerator}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            {queue.length > 1 && (
              <span
                data-testid="email-queue-counter"
                className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700"
              >
                {activeIndex + 1} of {queue.length}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Multi-Email Queue Strip */}
        {queue.length > 1 && (
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-5 py-2.5 sm:px-6">
            <div className="flex flex-1 items-center gap-2 overflow-x-auto pb-0.5">
              {queue.map((item, idx) => {
                const isActive = idx === activeIndex;
                const itemDirty = item.status !== "Sent" && isDirty(item);
                const statusDot =
                  item.status === "Sent"
                    ? "bg-emerald-500"
                    : item.status === "Approved"
                      ? "bg-blue-600"
                      : "bg-slate-400";

                return (
                  <button
                    key={item.outreach_id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      isActive
                        ? "border-blue-600 bg-blue-600 text-white shadow-xs"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${isActive ? "bg-white" : statusDot}`}
                      aria-hidden="true"
                    />
                    <span>
                      {idx + 1}. {item.founder_name}
                    </span>
                    <span
                      className={`text-[11px] ${isActive ? "text-blue-100" : "text-slate-400"}`}
                    >
                      ({item.startup_name})
                    </span>
                    {itemDirty && (
                      <span
                        title="Unsaved changes"
                        className={`font-bold ${isActive ? "text-amber-200" : "text-amber-600"}`}
                      >
                        •
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {dirtyRecords.length > 0 && (
              <button
                type="button"
                disabled={savingAll}
                onClick={handleSaveAllUnsaved}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-60"
              >
                {savingAll ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Save All Unsaved ({dirtyRecords.length})
              </button>
            )}
          </div>
        )}

        {/* Two-Column Workspace Content */}
        <form
          onSubmit={handleSaveDraft}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div
            key={currentRecord.outreach_id}
            className="fr-anim-page grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12 lg:overflow-hidden"
          >
            {/* Left Column: Email Composer */}
            <div className="flex flex-col space-y-4 p-5 sm:p-6 lg:col-span-7 lg:h-full lg:overflow-y-auto">
              {/* Recipient / Sender Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-600">
                <div>
                  <span className="font-medium text-slate-500">From: </span>
                  <span className="font-medium text-slate-800">
                    {currentRecord.candidate_name || "Candidate"}
                  </span>
                  {currentRecord.candidate_email ? ` <${currentRecord.candidate_email}>` : ""}
                </div>
                <div>
                  <span className="font-medium text-slate-500">To: </span>
                  <span className="font-medium text-slate-800">{founderName}</span>
                  {founderEmail ? (
                    ` <${founderEmail}>`
                  ) : (
                    <span className="ml-1 italic text-slate-400">(Email not publicly listed)</span>
                  )}
                </div>
              </div>

              {currentWarnings.length > 0 && (
                <AlertBanner variant="warning" title="Generation Notices">
                  <ul className="list-disc space-y-0.5 pl-4">
                    {currentWarnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </AlertBanner>
              )}

              {error && (
                <AlertBanner variant="error" onClose={() => setError(null)}>
                  {error}
                </AlertBanner>
              )}
              {feedback && (
                <AlertBanner variant="success" onClose={() => setFeedback(null)}>
                  {feedback}
                </AlertBanner>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  Subject
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => handleFieldChange("email_subject", e.target.value)}
                  disabled={isSent}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none disabled:bg-slate-100"
                  maxLength={255}
                  required
                />
              </div>

              <div className="flex flex-1 flex-col">
                <label className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  Email Body
                </label>
                <textarea
                  value={body}
                  onChange={(e) => handleFieldChange("email_body", e.target.value)}
                  disabled={isSent}
                  rows={12}
                  className="min-h-[240px] w-full flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm leading-relaxed text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none disabled:bg-slate-100"
                  required
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>Created: {formatDateTime(currentRecord.created_at)}</span>
                <span>Updated: {formatDateTime(currentRecord.updated_at)}</span>
                {currentRecord.sent_at && <span>Sent: {formatDateTime(currentRecord.sent_at)}</span>}
              </div>

              {/* Controlled Test Send Box */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                  <div className="flex-1 text-xs text-slate-600">
                    <p className="font-semibold text-slate-800">
                      Controlled Test Send (Never sends to startup founders)
                    </p>
                    <p className="mt-0.5">
                      Delivers strictly to{" "}
                      <code className="rounded bg-white px-1 py-0.5 text-slate-800">
                        TEST_EMAIL_RECIPIENT
                      </code>{" "}
                      configured in{" "}
                      <code className="rounded bg-white px-1 py-0.5 text-slate-800">
                        backend/.env
                      </code>
                      .
                    </p>
                    <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-slate-700">
                      <input
                        type="checkbox"
                        checked={confirmTestMode}
                        onChange={(e) => setConfirmTestMode(e.target.checked)}
                        disabled={isSent}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span>Enable explicit test mode (send only to my configured test recipient)</span>
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Founder Experience & Company Context Sidebar */}
            <aside className="border-t border-slate-200 bg-slate-50/70 p-5 sm:p-6 lg:col-span-5 lg:h-full lg:overflow-y-auto lg:border-t-0 lg:border-l">
              {/* Founder Identity Header */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-50 text-sm font-semibold text-blue-700 ring-1 ring-blue-100">
                    {getInitials(founderName)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-base font-semibold text-slate-900">{founderName}</h3>
                    <p className="mt-0.5 text-sm text-slate-600">
                      {founderDesignation} at{" "}
                      <span className="font-medium text-slate-800">{startupName}</span>
                    </p>
                    {founderDetail.location && (
                      <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-500">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        {founderDetail.location}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-3.5 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3 text-xs">
                  {founderEmail ? (
                    <span className="inline-flex items-center gap-1.5 text-slate-700">
                      <Mail className="h-3.5 w-3.5 text-slate-400" />
                      {founderEmail}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 italic text-slate-400">
                      <Mail className="h-3.5 w-3.5" />
                      Email not publicly listed
                    </span>
                  )}

                  {founderLinkedin && (
                    <a
                      href={founderLinkedin}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline"
                    >
                      LinkedIn <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>

              {/* Founder Experience Section */}
              <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Briefcase className="h-4 w-4 text-blue-600" />
                    <h4 className="text-sm font-semibold text-slate-900">Experience</h4>
                  </div>
                  {loadingFounderId === currentFounderId && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
                  )}
                </div>

                {/* Current Position Card (grounded in DB fields only) */}
                <div className="mt-3.5 flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-xs font-semibold text-white">
                    {getInitials(startupName)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900">{founderDesignation}</p>
                    <p className="text-sm text-slate-700">{startupName}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      {founderDetail.industry && (
                        <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">
                          {founderDetail.industry}
                        </span>
                      )}
                      {founderDetail.location && (
                        <span className="text-xs text-slate-500">{founderDetail.location}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Prior Background / Career History */}
                <div className="mt-4 border-t border-slate-100 pt-3">
                  {hasFounderPriorBio ? (
                    <p className="text-sm leading-relaxed text-slate-700">
                      {founderDetail.founder_description ||
                        founderDetail.background ||
                        founderDetail.bio ||
                        founderDetail.experience}
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      <p className="text-xs italic text-slate-500">
                        Prior career history is not stored in the database.
                      </p>
                      {founderLinkedin && (
                        <a
                          href={founderLinkedin}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                        >
                          View full career background on LinkedIn{" "}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Company Details Section (Strictly separated from founder personal experience) */}
              <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-blue-600" />
                  <h4 className="text-sm font-semibold text-slate-900">About {startupName}</h4>
                </div>
                {loadingFounderId === currentFounderId ? (
                  <p className="mt-2 text-xs text-slate-400">Loading startup details...</p>
                ) : founderDetail.description ? (
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {founderDetail.description}
                  </p>
                ) : (
                  <p className="mt-2 text-xs italic text-slate-400">
                    No startup description recorded.
                  </p>
                )}

                {(founderDetail.website || founderDetail.hiring_page) && (
                  <div className="mt-3 flex flex-wrap gap-3 border-t border-slate-100 pt-2.5 text-xs">
                    {founderDetail.website && (
                      <a
                        href={founderDetail.website}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline"
                      >
                        <Globe className="h-3.5 w-3.5" />
                        Website
                      </a>
                    )}
                    {founderDetail.hiring_page && (
                      <a
                        href={founderDetail.hiring_page}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Careers / Hiring
                      </a>
                    )}
                  </div>
                )}
              </div>

              {/* Why Relevant (placed at the very bottom of the right context sidebar) */}
              {founderDetail.explanation && (
                <div className="mt-4 rounded-2xl border border-blue-100 bg-blue-50/70 p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-blue-700 uppercase">
                    <Sparkles className="h-3.5 w-3.5" />
                    Why Relevant
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                    {founderDetail.explanation}
                  </p>
                </div>
              )}
            </aside>
          </div>

          {/* Bottom Action Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-3.5 sm:px-6">
            {/* Left: Delete Draft */}
            <div className="flex items-center gap-2">
              {!isSent && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  disabled={deletingDraft}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                  aria-label="Delete draft"
                >
                  <Trash2 className="h-4 w-4" />
                  <span className="hidden sm:inline">Delete Draft</span>
                </button>
              )}
            </div>

            {/* Right: Save, Approve, Test Send, Queue Navigation */}
            <div className="flex flex-wrap items-center gap-2">
              {!isSent && (
                <>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 shadow-xs hover:bg-slate-50 disabled:opacity-60"
                  >
                    {saving ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4 text-blue-600" />
                    )}
                    Save Changes
                  </button>

                  {currentRecord.status !== "Approved" ? (
                    <button
                      type="button"
                      disabled={updatingStatus}
                      onClick={() => handleStatusChange("Approved")}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-60"
                    >
                      {updatingStatus ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      Approve
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={updatingStatus}
                      onClick={() => handleStatusChange("Draft")}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                    >
                      <UserCheck className="h-4 w-4 text-slate-500" />
                      Revert to Draft
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={sendingTest || Boolean(sendingAll) || !confirmTestMode}
                    onClick={handleTestSend}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {sendingTest ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    Test Send
                  </button>
                </>
              )}

              {unsentRecords.length > 1 && (
                <button
                  type="button"
                  disabled={sendingTest || Boolean(sendingAll) || !confirmTestMode}
                  onClick={handleTestSendAll}
                  title="Sends all unsent emails in this queue strictly to your configured TEST_EMAIL_RECIPIENT"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {sendingAll ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Sending ({sendingAll.completed}/{sendingAll.total})...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      Send All ({unsentRecords.length})
                    </>
                  )}
                </button>
              )}

              {queue.length > 1 && (
                <div className="flex items-center gap-1.5 border-l border-slate-200 pl-2">
                  <button
                    type="button"
                    disabled={activeIndex === 0}
                    onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                    aria-label="Previous email"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span className="hidden sm:inline">Prev</span>
                  </button>
                  <button
                    type="button"
                    disabled={activeIndex >= queue.length - 1}
                    onClick={() => setActiveIndex((i) => Math.min(queue.length - 1, i + 1))}
                    className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3.5 py-2 text-sm font-medium text-white shadow-xs hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-45"
                    aria-label="Next email"
                  >
                    <span className="hidden sm:inline">Next</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={onClose}
                className="rounded-xl px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
              >
                Close
              </button>
            </div>
          </div>
        </form>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete Draft"
        message="Are you sure you want to delete this draft?"
        confirmLabel="Delete"
        cancelLabel="Cancel"
        loading={deletingDraft}
        onConfirm={handleConfirmDeleteCurrentDraft}
        onCancel={() => setConfirmDeleteOpen(false)}
      />

      <ToastNotification toast={toast} onDismiss={() => setToast(null)} />
    </div>,
    document.body
  );
}
