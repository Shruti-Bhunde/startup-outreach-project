import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  Edit3,
  Mail,
  RefreshCw,
  RotateCcw,
  Search,
  SearchCheck,
  Send,
  Trash2,
} from "lucide-react";
import {
  deleteOutreachDraft,
  getOutreachByProfile,
  listOutreach,
  listProfiles,
  testSendEmail,
  updateOutreachStatus,
} from "../services/api";
import { extractApiError, formatDateTime } from "../utils/formatters";
import AlertBanner from "../components/AlertBanner";
import ConfirmDialog from "../components/ConfirmDialog";
import EmailEditorModal from "../components/EmailEditorModal";
import StatusBadge from "../components/StatusBadge";
import ToastNotification from "../components/ToastNotification";
import { EmptyState, TableSkeleton } from "../components/StateBlocks";

export default function OutreachPage() {
  const [records, setRecords] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [profileFilter, setProfileFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reviewModal, setReviewModal] = useState(null);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkApproving, setBulkApproving] = useState(false);
  const [bulkSending, setBulkSending] = useState(null);
  const [confirmBulkSendOpen, setConfirmBulkSendOpen] = useState(false);
  const [draftToDelete, setDraftToDelete] = useState(null);
  const [deletingDraft, setDeletingDraft] = useState(false);
  const [toast, setToast] = useState(null);
  const selectAllRef = useRef(null);

  async function fetchOutreachData(nextStatus = statusFilter, nextProfile = profileFilter) {
    setLoading(true);
    setError(null);
    try {
      const [profilesRes, outreachRes] = await Promise.all([
        listProfiles(),
        nextProfile && !nextStatus
          ? getOutreachByProfile(Number(nextProfile))
          : listOutreach({
              status: nextStatus || undefined,
              profile_id: nextProfile ? Number(nextProfile) : undefined,
            }),
      ]);
      setProfiles(profilesRes.profiles || []);
      setRecords(outreachRes.records || []);
      setSelectedIds(new Set());
    } catch (err) {
      setError(extractApiError(err, "Failed to load outreach records."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchOutreachData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, profileFilter]);

  const visibleRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return records;
    return records.filter((rec) =>
      [
        rec.founder_name,
        rec.startup_name,
        rec.candidate_name,
        rec.email_subject,
        rec.email_body,
      ]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q))
    );
  }, [records, searchQuery]);

  function handleOpenSingleOrQueue(indexInVisible) {
    if (visibleRecords.length === 0) return;
    setReviewModal({
      records: visibleRecords,
      initialIndex: Math.max(0, Math.min(indexInVisible, visibleRecords.length - 1)),
    });
  }

  function handleReviewSelected() {
    const selected = visibleRecords.filter((r) => selectedIds.has(r.outreach_id));
    if (selected.length === 0) return;
    setReviewModal({
      records: selected,
      initialIndex: 0,
    });
  }

  function toggleRowSelection(outreachId) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(outreachId)) {
        next.delete(outreachId);
      } else {
        next.add(outreachId);
      }
      return next;
    });
  }

  function toggleSelectAll() {
    setSelectedIds((prev) => {
      const allSelected =
        visibleRecords.length > 0 && visibleRecords.every((r) => prev.has(r.outreach_id));
      if (allSelected) return new Set();
      return new Set(visibleRecords.map((r) => r.outreach_id));
    });
  }

  async function handleApproveSelected() {
    const targets = visibleRecords.filter(
      (r) => selectedIds.has(r.outreach_id) && r.status === "Draft"
    );
    if (targets.length === 0 || bulkApproving) return;
    setBulkApproving(true);
    setError(null);
    try {
      const updatedList = await Promise.all(
        targets.map((r) => updateOutreachStatus(r.outreach_id, "Approved"))
      );
      const updatedMap = new Map(updatedList.map((u) => [u.outreach_id, u]));
      setRecords((prev) => prev.map((item) => updatedMap.get(item.outreach_id) || item));
      setToast({
        variant: "success",
        message: `Approved ${updatedList.length} draft${updatedList.length === 1 ? "" : "s"}.`,
      });
    } catch (err) {
      const msg = extractApiError(err, "Failed to approve selected drafts.");
      setError(msg);
      setToast({ variant: "error", message: msg });
    } finally {
      setBulkApproving(false);
    }
  }

  function handleRecordUpdated(updated) {
    setRecords((prev) =>
      prev.map((item) => (item.outreach_id === updated.outreach_id ? updated : item))
    );
  }

  function handleRecordDeletedFromModal(deletedOutreachId) {
    setRecords((prev) => prev.filter((item) => item.outreach_id !== deletedOutreachId));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(deletedOutreachId);
      return next;
    });
    setToast({ variant: "success", message: "Draft deleted." });
  }

  const allSelected =
    visibleRecords.length > 0 && visibleRecords.every((r) => selectedIds.has(r.outreach_id));
  const someSelected =
    visibleRecords.some((r) => selectedIds.has(r.outreach_id)) && !allSelected;
  const selectedDraftCount = visibleRecords.filter(
    (r) => selectedIds.has(r.outreach_id) && r.status === "Draft"
  ).length;
  const selectedUnsentTargets = visibleRecords.filter(
    (r) => selectedIds.has(r.outreach_id) && r.status !== "Sent"
  );

  async function handleConfirmBulkTestSend() {
    if (selectedUnsentTargets.length === 0 || bulkSending) return;
    setConfirmBulkSendOpen(false);
    setBulkSending({ total: selectedUnsentTargets.length, completed: 0 });
    setError(null);

    let sentCount = 0;
    const failedNames = [];
    for (let i = 0; i < selectedUnsentTargets.length; i += 1) {
      const rec = selectedUnsentTargets[i];
      try {
        const res = await testSendEmail(rec.outreach_id, true);
        setRecords((prev) =>
          prev.map((item) =>
            item.outreach_id === rec.outreach_id
              ? { ...item, status: res.status, sent_at: res.sent_at }
              : item
          )
        );
        sentCount += 1;
      } catch (err) {
        failedNames.push(`${rec.founder_name} (${extractApiError(err, "failed")})`);
      }
      setBulkSending({ total: selectedUnsentTargets.length, completed: i + 1 });
    }

    setBulkSending(null);
    if (failedNames.length > 0 && sentCount > 0) {
      const msg = `Sent ${sentCount} test email(s); failed for: ${failedNames.join("; ")}.`;
      setError(msg);
      setToast({ variant: "error", message: msg });
    } else if (failedNames.length > 0) {
      const msg = `Test send failed: ${failedNames[0]}`;
      setError(msg);
      setToast({ variant: "error", message: msg });
    } else {
      setToast({
        variant: "success",
        message: `All ${sentCount} test email${sentCount === 1 ? "" : "s"} delivered to your configured test recipient.`,
      });
    }
  }

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someSelected;
    }
  }, [someSelected]);

  async function handleConfirmDeleteDraft() {
    if (!draftToDelete || deletingDraft) return;
    setDeletingDraft(true);
    setError(null);
    try {
      await deleteOutreachDraft(draftToDelete.outreach_id);
      setDraftToDelete(null);
      await fetchOutreachData();
      setToast({ variant: "success", message: "Draft deleted." });
    } catch (err) {
      const msg = extractApiError(err, "Failed to delete draft.");
      setError(msg);
      setToast({ variant: "error", message: msg });
      setDraftToDelete(null);
    } finally {
      setDeletingDraft(false);
    }
  }

  const hasFilters = Boolean(statusFilter || profileFilter || searchQuery.trim());

  return (
    <div className="space-y-6">
      {/* Search & Filters Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-5">
            <label
              htmlFor="outreach-search"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              Search Outreach
            </label>
            <div className="relative">
              <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                id="outreach-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search founder, startup, subject, or body..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
              />
            </div>
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="outreach-status-filter"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              Status
            </label>
            <select
              id="outreach-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
            >
              <option value="">All Statuses</option>
              <option value="Draft">Draft</option>
              <option value="Approved">Approved</option>
              <option value="Sent">Sent</option>
              <option value="Failed">Failed</option>
            </select>
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="outreach-profile-filter"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              Candidate Profile
            </label>
            <select
              id="outreach-profile-filter"
              value={profileFilter}
              onChange={(e) => setProfileFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
            >
              <option value="">All Profiles</option>
              {profiles.map((p, idx) => (
                <option key={p.profile_id} value={p.profile_id}>
                  {idx + 1}. {p.candidate_name || "Candidate Profile"}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-end gap-2 lg:col-span-2">
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("");
                  setProfileFilter("");
                  setSearchQuery("");
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={() => fetchOutreachData()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-4 w-4 text-slate-500" />
              <span className="hidden xl:inline">Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <AlertBanner variant="error" onClose={() => setError(null)}>
          {error}
        </AlertBanner>
      )}

      {selectedIds.size > 0 && (
        <div className="fr-anim-pop flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/90 px-4 py-3 shadow-xs">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white">
              {selectedIds.size} selected
            </span>
            <span className="text-sm text-slate-700">
              Review, edit, or approve selected outreach emails together.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Clear
            </button>
            {selectedDraftCount > 0 && (
              <button
                type="button"
                disabled={bulkApproving || Boolean(bulkSending)}
                onClick={handleApproveSelected}
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3.5 py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                Approve Drafts ({selectedDraftCount})
              </button>
            )}
            {selectedUnsentTargets.length > 0 && (
              <button
                type="button"
                disabled={Boolean(bulkSending)}
                onClick={() => setConfirmBulkSendOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-sm font-medium text-emerald-700 hover:bg-emerald-100 disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {bulkSending
                  ? `Sending (${bulkSending.completed}/${bulkSending.total})...`
                  : `Send All (${selectedUnsentTargets.length})`}
              </button>
            )}
            <button
              type="button"
              disabled={Boolean(bulkSending)}
              onClick={handleReviewSelected}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 disabled:opacity-60"
            >
              <Edit3 className="h-4 w-4" />
              Review Selected ({selectedIds.size})
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <TableSkeleton rows={5} />
      ) : visibleRecords.length === 0 ? (
        <EmptyState
          icon={Mail}
          title={hasFilters ? "No matching outreach records" : "No outreach drafts created"}
          description={
            hasFilters
              ? "Try clearing your search query or changing the status/candidate filters."
              : "Rank founders for a candidate profile and click 'Generate Email' to create your first outreach draft."
          }
          action={
            hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("");
                  setProfileFilter("");
                  setSearchQuery("");
                }}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Clear Filters
              </button>
            ) : (
              <Link
                to="/match"
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <SearchCheck className="h-4 w-4" /> Find Founders
              </Link>
            )
          }
        />
      ) : (
        <>
          {/* Desktop Table View */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs md:block">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/90 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    <th className="w-10 px-4 py-3.5">
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        checked={allSelected}
                        onChange={toggleSelectAll}
                        aria-label="Select all outreach records"
                        className="h-4 w-4 cursor-pointer rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                    </th>
                    <th className="px-4 py-3.5">Founder &amp; Startup</th>
                    <th className="px-4 py-3.5">Candidate</th>
                    <th className="px-4 py-3.5">Subject &amp; Preview</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5">Created</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleRecords.map((rec, idx) => {
                    const isChecked = selectedIds.has(rec.outreach_id);
                    return (
                      <tr
                        key={rec.outreach_id}
                        className={`transition-colors ${
                          isChecked ? "bg-blue-50/40" : "hover:bg-slate-50/80"
                        }`}
                      >
                        <td className="px-4 py-3.5 align-top">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleRowSelection(rec.outreach_id)}
                            aria-label={`Select email for ${rec.founder_name}`}
                            className="mt-0.5 h-4 w-4 cursor-pointer rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <p className="font-semibold text-slate-900">{rec.founder_name}</p>
                          <p className="text-xs text-slate-500">
                            {rec.founder_designation ? `${rec.founder_designation} • ` : ""}
                            {rec.startup_name}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 align-top text-slate-700">
                          {rec.candidate_name || "Candidate Profile"}
                        </td>
                        <td className="max-w-md px-4 py-3.5 align-top">
                          <p
                            className="truncate font-medium text-slate-900"
                            title={rec.email_subject}
                          >
                            {rec.email_subject}
                          </p>
                          <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                            {rec.email_body}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <StatusBadge status={rec.status} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 align-top text-xs text-slate-500">
                          {formatDateTime(rec.created_at)}
                        </td>
                        <td className="px-4 py-3.5 text-right align-top">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenSingleOrQueue(idx)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                            >
                              <Edit3 className="h-3.5 w-3.5 text-blue-600" />
                              {rec.status === "Sent" ? "View" : "Open / Edit"}
                            </button>
                            {rec.status !== "Sent" && (
                              <button
                                type="button"
                                onClick={() => setDraftToDelete(rec)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100"
                                aria-label={`Delete draft for ${rec.founder_name}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Card List View */}
          <div className="space-y-3 md:hidden">
            {visibleRecords.map((rec, idx) => {
              const isChecked = selectedIds.has(rec.outreach_id);
              return (
                <div
                  key={rec.outreach_id}
                  className={`rounded-2xl border p-4 shadow-xs ${
                    isChecked ? "border-blue-300 bg-blue-50/30" : "border-slate-200 bg-white"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleRowSelection(rec.outreach_id)}
                        aria-label={`Select email for ${rec.founder_name}`}
                        className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {rec.founder_name}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {rec.startup_name} • {rec.candidate_name || "Candidate"}
                        </p>
                      </div>
                    </div>
                    <StatusBadge status={rec.status} />
                  </div>

                  <p className="mt-3 text-sm font-medium text-slate-900">{rec.email_subject}</p>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
                    {rec.email_body}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <span className="text-[11px] text-slate-400">
                      {formatDateTime(rec.created_at)}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenSingleOrQueue(idx)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                      >
                        <Edit3 className="h-3.5 w-3.5 text-blue-600" />
                        {rec.status === "Sent" ? "View" : "Open / Edit"}
                      </button>
                      {rec.status !== "Sent" && (
                        <button
                          type="button"
                          onClick={() => setDraftToDelete(rec)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {reviewModal && (
        <EmailEditorModal
          records={reviewModal.records}
          initialIndex={reviewModal.initialIndex}
          onClose={() => setReviewModal(null)}
          onUpdated={handleRecordUpdated}
          onDeleted={handleRecordDeletedFromModal}
        />
      )}

      <ConfirmDialog
        open={Boolean(draftToDelete)}
        title="Delete Draft"
        message={`Are you sure you want to delete the outreach draft for ${
          draftToDelete?.founder_name || "this founder"
        }?`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        loading={deletingDraft}
        onConfirm={handleConfirmDeleteDraft}
        onCancel={() => setDraftToDelete(null)}
      />

      <ConfirmDialog
        open={confirmBulkSendOpen}
        title="Controlled Test Send All"
        message={`Send ${selectedUnsentTargets.length} selected email${
          selectedUnsentTargets.length === 1 ? "" : "s"
        } in controlled test mode? All emails will be delivered strictly to your configured TEST_EMAIL_RECIPIENT (never to startup founders).`}
        confirmLabel={`Send All (${selectedUnsentTargets.length})`}
        confirmVariant="primary"
        cancelLabel="Cancel"
        loading={Boolean(bulkSending)}
        onConfirm={handleConfirmBulkTestSend}
        onCancel={() => setConfirmBulkSendOpen(false)}
      />

      <ToastNotification toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
