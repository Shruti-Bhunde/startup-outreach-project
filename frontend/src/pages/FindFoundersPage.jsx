import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Building2,
  ExternalLink,
  FileUp,
  Loader2,
  Mail,
  RotateCcw,
  Search,
  SearchCheck,
  Sparkles,
  User,
} from "lucide-react";
import {
  generateEmail,
  getFounder,
  listFounders,
  listProfiles,
  listStartupIndustries,
  listStartups,
  rankFounders,
} from "../services/api";
import { extractApiError } from "../utils/formatters";
import AlertBanner from "../components/AlertBanner";
import EmailEditorModal from "../components/EmailEditorModal";
import FounderProfileModal from "../components/FounderProfileModal";
import ToastNotification from "../components/ToastNotification";
import { CardListSkeleton, EmptyState } from "../components/StateBlocks";

export default function FindFoundersPage() {
  const [searchParams] = useSearchParams();
  const initialProfileId = searchParams.get("profileId");

  const [activeTab, setActiveTab] = useState("match");

  // Matching state
  const [profiles, setProfiles] = useState([]);
  const [selectedProfileId, setSelectedProfileId] = useState("");
  const [limit, setLimit] = useState("25");
  const [industryFilter, setIndustryFilter] = useState("ALL");
  const [companyFilter, setCompanyFilter] = useState("ALL");
  const [founderSearch, setFounderSearch] = useState("");
  const [loadingProfiles, setLoadingProfiles] = useState(true);
  const [ranking, setRanking] = useState(false);
  const [matchResult, setMatchResult] = useState(null);
  const [matchError, setMatchError] = useState(null);
  const [toast, setToast] = useState(null);

  // Email generation & multi-select queue state
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [generatingFounderId, setGeneratingFounderId] = useState(null);
  const [bulkGenerating, setBulkGenerating] = useState(null);
  const [modalData, setModalData] = useState(null);
  const selectAllRef = useRef(null);

  // Founder profile modal state
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileModalLoading, setProfileModalLoading] = useState(false);
  const [profileModalFounder, setProfileModalFounder] = useState(null);
  const [profileModalError, setProfileModalError] = useState(null);

  // Directory tab state
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [directoryError, setDirectoryError] = useState(null);
  const [startups, setStartups] = useState([]);
  const [founders, setFounders] = useState([]);
  const [industries, setIndustries] = useState([]);
  const [dirSearch, setDirSearch] = useState("");
  const [dirIndustry, setDirIndustry] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoadingProfiles(true);
      try {
        const res = await listProfiles();
        if (!active) return;
        const items = res.profiles || [];
        setProfiles(items);
        if (initialProfileId && items.some((p) => String(p.profile_id) === String(initialProfileId))) {
          setSelectedProfileId(String(initialProfileId));
        } else if (items.length > 0) {
          setSelectedProfileId(String(items[0].profile_id));
        }
      } catch (err) {
        if (!active) return;
        setMatchError(extractApiError(err, "Failed to load candidate profiles."));
      } finally {
        if (active) setLoadingProfiles(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [initialProfileId]);

  async function loadDirectory(search = dirSearch, ind = dirIndustry) {
    setDirectoryLoading(true);
    setDirectoryError(null);
    try {
      const [sRes, fRes, indRes] = await Promise.all([
        listStartups({ industry: ind || undefined, startup_name: search || undefined }),
        listFounders({ founder_name: search || undefined, industry: ind || undefined }),
        industries.length === 0 ? listStartupIndustries() : Promise.resolve({ industries }),
      ]);
      setStartups(sRes.startups || []);
      setFounders(fRes.founders || []);
      if (industries.length === 0 && Array.isArray(indRes.industries)) {
        setIndustries(indRes.industries);
      }
    } catch (err) {
      setDirectoryError(extractApiError(err, "Failed to load startup and founder directory."));
    } finally {
      setDirectoryLoading(false);
    }
  }

  useEffect(() => {
    if (activeTab === "directory" && startups.length === 0 && founders.length === 0) {
      loadDirectory();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  async function handleRunMatching() {
    if (!selectedProfileId) return;
    setRanking(true);
    setMatchError(null);
    try {
      const parsedLimit = limit === "ALL" ? null : Number(limit);
      const res = await rankFounders(Number(selectedProfileId), parsedLimit);
      setMatchResult(res);
      setIndustryFilter("ALL");
      setCompanyFilter("ALL");
      setFounderSearch("");
      setSelectedIds(new Set());
      setToast({
        variant: "success",
        message: "Founder ranking completed.",
      });
    } catch (err) {
      const msg = extractApiError(err, "Failed to rank founders.");
      setMatchError(msg);
      setMatchResult(null);
      setToast({ variant: "error", message: msg });
    } finally {
      setRanking(false);
    }
  }

  async function handleViewFounderProfile(founderId) {
    setProfileModalOpen(true);
    setProfileModalLoading(true);
    setProfileModalError(null);
    setProfileModalFounder(null);
    try {
      const detail = await getFounder(founderId);
      setProfileModalFounder(detail);
    } catch (err) {
      setProfileModalError(extractApiError(err, "Failed to load founder details."));
    } finally {
      setProfileModalLoading(false);
    }
  }

  async function handleGenerateEmail(founderId) {
    if (!selectedProfileId) {
      setMatchError("Please select a candidate profile first before generating an email.");
      return;
    }
    setGeneratingFounderId(founderId);
    setMatchError(null);
    try {
      const matchedItem = (matchResult?.results || []).find((r) => r.founder_id === founderId);
      const [emailRes, founderRes] = await Promise.allSettled([
        generateEmail({
          profile_id: Number(selectedProfileId),
          founder_id: founderId,
        }),
        profileModalFounder?.founder_id === founderId
          ? Promise.resolve(profileModalFounder)
          : getFounder(founderId),
      ]);

      if (emailRes.status === "rejected") {
        throw emailRes.reason;
      }

      const generated = emailRes.value;
      const founderDetail = founderRes.status === "fulfilled" ? founderRes.value : {};

      setProfileModalOpen(false);
      setToast({ variant: "success", message: "Email generated." });
      setModalData({
        records: [generated],
        initialIndex: 0,
        founderContextMap: {
          [founderId]: {
            ...(matchedItem || {}),
            ...founderDetail,
            explanation: matchedItem?.explanation || null,
          },
        },
        warningsMap: { [generated.outreach_id]: generated.warnings || [] },
        generatorMap: { [generated.outreach_id]: generated.generator_used },
      });
    } catch (err) {
      const msg = extractApiError(err, "Failed to generate email draft.");
      setMatchError(msg);
      setToast({ variant: "error", message: msg });
    } finally {
      setGeneratingFounderId(null);
    }
  }

  function toggleFounderSelection(founderId) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(founderId)) {
        next.delete(founderId);
      } else {
        next.add(founderId);
      }
      return next;
    });
  }

  function toggleSelectAllVisible() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const allSelected =
        visibleResults.length > 0 && visibleResults.every((r) => next.has(r.founder_id));
      if (allSelected) {
        visibleResults.forEach((r) => next.delete(r.founder_id));
      } else {
        visibleResults.forEach((r) => next.add(r.founder_id));
      }
      return next;
    });
  }

  async function handleGenerateSelectedEmails() {
    if (!selectedProfileId) {
      setMatchError("Please select a candidate profile first before generating emails.");
      return;
    }
    if (!selectedProfile?.candidate_name || !selectedProfile?.email) {
      setMatchError(
        "Candidate profile must have both name and email before generating outreach drafts."
      );
      return;
    }

    const orderedTargets = (matchResult?.results || []).filter((r) =>
      selectedIds.has(r.founder_id)
    );
    if (orderedTargets.length === 0) return;

    setBulkGenerating({ total: orderedTargets.length, completed: 0 });
    setMatchError(null);

    const generatedRecords = [];
    const warningsMap = {};
    const generatorMap = {};
    const founderContextMap = {};
    const failedNames = [];

    try {
      const batchSize = 3;
      for (let i = 0; i < orderedTargets.length; i += batchSize) {
        const batch = orderedTargets.slice(i, i + batchSize);
        const batchOutcomes = await Promise.all(
          batch.map(async (item) => {
            const [emailOutcome, founderOutcome] = await Promise.allSettled([
              generateEmail({
                profile_id: Number(selectedProfileId),
                founder_id: item.founder_id,
              }),
              getFounder(item.founder_id),
            ]);
            return { item, emailOutcome, founderOutcome };
          })
        );

        for (const { item, emailOutcome, founderOutcome } of batchOutcomes) {
          if (emailOutcome.status === "fulfilled") {
            const rec = emailOutcome.value;
            generatedRecords.push(rec);
            warningsMap[rec.outreach_id] = rec.warnings || [];
            generatorMap[rec.outreach_id] = rec.generator_used;
            const detail = founderOutcome.status === "fulfilled" ? founderOutcome.value : {};
            founderContextMap[item.founder_id] = {
              ...item,
              ...detail,
              explanation: item.explanation || null,
            };
          } else {
            failedNames.push(item.founder_name);
          }
        }

        setBulkGenerating({
          total: orderedTargets.length,
          completed: Math.min(i + batch.length, orderedTargets.length),
        });
      }

      if (failedNames.length > 0) {
        setMatchError(`Failed to generate drafts for: ${failedNames.join(", ")}.`);
      }

      if (generatedRecords.length > 0) {
        setSelectedIds(new Set());
        setToast({
          variant: "success",
          message: `Generated ${generatedRecords.length} email draft${
            generatedRecords.length === 1 ? "" : "s"
          }.`,
        });
        setModalData({
          records: generatedRecords,
          initialIndex: 0,
          founderContextMap,
          warningsMap,
          generatorMap,
        });
      }
    } catch (err) {
      setMatchError(extractApiError(err, "Failed to generate selected email drafts."));
    } finally {
      setBulkGenerating(null);
    }
  }

  const selectedProfile = profiles.find((p) => String(p.profile_id) === String(selectedProfileId));

  const availableIndustries = Array.from(
    new Set((matchResult?.results || []).map((r) => r.industry).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));

  const availableCompanies = Array.from(
    new Set((matchResult?.results || []).map((r) => r.startup_name).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));

  // Preserve exact backend ranking order while applying filters
  const visibleResults = (matchResult?.results || []).filter((r) => {
    if (industryFilter !== "ALL" && r.industry !== industryFilter) return false;
    if (companyFilter !== "ALL" && r.startup_name !== companyFilter) return false;
    if (founderSearch.trim()) {
      const q = founderSearch.trim().toLowerCase();
      if (!(r.founder_name || "").toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const hasActiveResultFilters =
    industryFilter !== "ALL" || companyFilter !== "ALL" || Boolean(founderSearch.trim());

  const allVisibleSelected =
    visibleResults.length > 0 && visibleResults.every((r) => selectedIds.has(r.founder_id));
  const someVisibleSelected =
    visibleResults.some((r) => selectedIds.has(r.founder_id)) && !allVisibleSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  return (
    <div className="space-y-6">
      {/* Intro & Mode Toggle */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            AI-Powered Founder Discovery
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Select a candidate profile to rank matching startup founders, review their backgrounds,
            and draft personalised outreach emails.
          </p>
        </div>

        <div className="inline-flex shrink-0 rounded-xl border border-slate-200 bg-slate-50 p-1">
          <button
            type="button"
            onClick={() => setActiveTab("match")}
            className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition-all ${
              activeTab === "match"
                ? "bg-white text-blue-700 shadow-2xs ring-1 ring-slate-200"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Ranked Matches
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("directory")}
            className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition-all ${
              activeTab === "directory"
                ? "bg-white text-blue-700 shadow-2xs ring-1 ring-slate-200"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Startup &amp; Founder Directory
          </button>
        </div>
      </div>

      {activeTab === "match" ? (
        <>
          {loadingProfiles ? (
            <CardListSkeleton rows={3} />
          ) : profiles.length === 0 ? (
            <EmptyState
              icon={FileUp}
              title="No candidate profiles uploaded"
              description="Upload and review a CV first before matching with startup founders."
              action={
                <Link
                  to="/upload"
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  <FileUp className="h-4 w-4" /> Upload CV
                </Link>
              }
            />
          ) : (
            <>
              {/* Matching Controls */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
                  <div className="md:col-span-6">
                    <label
                      htmlFor="candidate-profile-select"
                      className="mb-1.5 block text-sm font-medium text-slate-700"
                    >
                      Candidate Profile
                    </label>
                    <select
                      id="candidate-profile-select"
                      value={selectedProfileId}
                      onChange={(e) => setSelectedProfileId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                    >
                      {profiles.map((p, idx) => (
                        <option key={p.profile_id} value={p.profile_id}>
                          {idx + 1}. {p.candidate_name || "Candidate Profile"} ({p.skills?.length || 0} skills)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-3">
                    <label
                      htmlFor="results-limit-select"
                      className="mb-1.5 block text-sm font-medium text-slate-700"
                    >
                      Results to Display
                    </label>
                    <select
                      id="results-limit-select"
                      value={limit}
                      onChange={(e) => setLimit(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                    >
                      <option value="10">Top 10</option>
                      <option value="25">Top 25</option>
                      <option value="50">Top 50</option>
                      <option value="ALL">All Founders</option>
                    </select>
                  </div>

                  <div className="md:col-span-3">
                    <button
                      type="button"
                      disabled={ranking || !selectedProfileId}
                      onClick={handleRunMatching}
                      className="fr-btn-shine inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-all hover:bg-blue-700 hover:shadow-sm active:scale-[0.98] disabled:opacity-60"
                    >
                      {ranking ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Ranking...
                        </>
                      ) : (
                        <>
                          <SearchCheck className="h-4 w-4" />
                          Rank Founders
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {selectedProfile && (!selectedProfile.candidate_name || !selectedProfile.email) && (
                  <div className="mt-4">
                    <AlertBanner variant="warning">
                      {selectedProfile.candidate_name || "This candidate profile"} is missing{" "}
                      {!selectedProfile.candidate_name && !selectedProfile.email
                        ? "candidate name and email"
                        : !selectedProfile.candidate_name
                          ? "candidate name"
                          : "email"}
                      .{" "}
                      <Link
                        to={`/profiles/${selectedProfile.profile_id}`}
                        className="font-semibold underline"
                      >
                        Review &amp; complete profile
                      </Link>{" "}
                      before generating emails.
                    </AlertBanner>
                  </div>
                )}
              </div>

              {matchError && (
                <AlertBanner variant="error" onClose={() => setMatchError(null)}>
                  {matchError}
                </AlertBanner>
              )}

              {ranking && <CardListSkeleton rows={4} />}

              {!ranking && !matchResult && !matchError && (
                <EmptyState
                  icon={SearchCheck}
                  title="Ready to find matching founders"
                  description="Choose a candidate profile above and click 'Rank Founders' to see relevant startup founders ordered for your background."
                />
              )}

              {!ranking && matchResult && (
                <div className="space-y-4">
                  {/* Filters Card */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
                      <div className="lg:col-span-4">
                        <label
                          htmlFor="search-founder-name"
                          className="mb-1 block text-xs font-medium text-slate-600"
                        >
                          Search Founder Name
                        </label>
                        <div className="relative">
                          <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                          <input
                            id="search-founder-name"
                            type="text"
                            value={founderSearch}
                            onChange={(e) => setFounderSearch(e.target.value)}
                            placeholder="Search by founder name..."
                            className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="lg:col-span-3">
                        <label
                          htmlFor="filter-by-industry"
                          className="mb-1 block text-xs font-medium text-slate-600"
                        >
                          Filter by Industry
                        </label>
                        <select
                          id="filter-by-industry"
                          value={industryFilter}
                          onChange={(e) => setIndustryFilter(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
                        >
                          <option value="ALL">All Industries</option>
                          {availableIndustries.map((ind) => (
                            <option key={ind} value={ind}>
                              {ind}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="lg:col-span-3">
                        <label
                          htmlFor="filter-by-company"
                          className="mb-1 block text-xs font-medium text-slate-600"
                        >
                          Filter by Company
                        </label>
                        <select
                          id="filter-by-company"
                          value={companyFilter}
                          onChange={(e) => setCompanyFilter(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
                        >
                          <option value="ALL">All Companies</option>
                          {availableCompanies.map((comp) => (
                            <option key={comp} value={comp}>
                              {comp}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center justify-between gap-2 lg:col-span-2 lg:justify-end">
                        {hasActiveResultFilters && (
                          <button
                            type="button"
                            onClick={() => {
                              setIndustryFilter("ALL");
                              setCompanyFilter("ALL");
                              setFounderSearch("");
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reset
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Toolbar Row */}
                    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                      <div className="flex flex-wrap items-center gap-3">
                        {visibleResults.length > 0 && (
                          <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700 select-none">
                            <input
                              ref={selectAllRef}
                              type="checkbox"
                              checked={allVisibleSelected}
                              onChange={toggleSelectAllVisible}
                              aria-label="Select all visible founders"
                              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                            />
                            <span>Select all</span>
                          </label>
                        )}
                        <span className="hidden h-4 w-px bg-slate-200 sm:inline-block" />
                        <p className="text-sm text-slate-600">
                          Showing{" "}
                          <span className="font-semibold text-slate-900">
                            {visibleResults.length}
                          </span>{" "}
                          of{" "}
                          <span className="font-semibold text-slate-900">
                            {matchResult.results.length}
                          </span>{" "}
                          recommended founders for{" "}
                          <span className="font-semibold text-slate-900">
                            {matchResult.candidate_name || "Selected Candidate"}
                          </span>
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Multi-select Bulk Action Bar */}
                  {selectedIds.size > 0 && (
                    <div className="fr-anim-pop flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/90 px-4 py-3 shadow-xs">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-semibold text-white">
                          {selectedIds.size} selected
                        </span>
                        <span className="text-sm text-slate-700">
                          Generate and review personalised outreach drafts together.
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={Boolean(bulkGenerating)}
                          onClick={() => setSelectedIds(new Set())}
                          className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          Clear
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(bulkGenerating)}
                          onClick={handleGenerateSelectedEmails}
                          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 disabled:opacity-60"
                        >
                          {bulkGenerating ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              Generating ({bulkGenerating.completed}/{bulkGenerating.total})...
                            </>
                          ) : (
                            <>
                              <Sparkles className="h-4 w-4" />
                              Generate &amp; Review Emails ({selectedIds.size})
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Ranked Founder Cards */}
                  {visibleResults.length === 0 ? (
                    <EmptyState
                      icon={SearchCheck}
                      title="No matching founders found"
                      description="Try clearing or adjusting your industry, company, or founder name filters."
                      action={
                        hasActiveResultFilters ? (
                          <button
                            type="button"
                            onClick={() => {
                              setIndustryFilter("ALL");
                              setCompanyFilter("ALL");
                              setFounderSearch("");
                            }}
                            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Reset Filters
                          </button>
                        ) : null
                      }
                    />
                  ) : (
                    <div className="space-y-3.5">
                      {visibleResults.map((item, idx) => {
                        const isChecked = selectedIds.has(item.founder_id);
                        return (
                          <article
                            key={item.founder_id}
                            style={idx < 8 ? { animationDelay: `${idx * 35}ms` } : undefined}
                            className={`${idx < 8 ? "fr-anim-pop " : ""}rounded-2xl border p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                              isChecked
                                ? "border-blue-300 bg-blue-50/25 ring-1 ring-blue-200"
                                : "border-slate-200 bg-white hover:border-blue-200"
                            }`}
                          >
                            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                              <div className="flex min-w-0 flex-1 items-start gap-3.5">
                                <div className="pt-1">
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => toggleFounderSelection(item.founder_id)}
                                    aria-label={`Select ${item.founder_name}`}
                                    className="h-4 w-4 cursor-pointer rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                                  />
                                </div>

                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2.5">
                                    <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-blue-600 px-2 text-xs font-semibold text-white">
                                      #{item.rank}
                                    </span>
                                    <h3 className="text-lg font-semibold text-slate-900">
                                      {item.founder_name}
                                    </h3>
                                  </div>

                                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
                                    <span>{item.designation || "Founder"}</span>
                                    <span className="text-slate-300">•</span>
                                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                                      <Building2 className="h-4 w-4 text-blue-600" />
                                      {item.startup_name}
                                    </span>
                                    {item.industry && (
                                      <span className="rounded-md bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
                                        {item.industry}
                                      </span>
                                    )}
                                  </div>

                                  {/* Founder Description */}
                                  {item.founder_description && (
                                    <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                                      {item.founder_description}
                                    </p>
                                  )}

                                  {/* Match Explanation */}
                                  <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50/90 px-3.5 py-2.5 text-sm text-slate-700">
                                    <span className="font-semibold text-slate-900">
                                      Why relevant:{" "}
                                    </span>
                                    {item.explanation}
                                  </div>

                                  {/* Contact Details */}
                                  <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-600">
                                    <span className="inline-flex items-center gap-1.5">
                                      <Mail className="h-3.5 w-3.5 text-slate-400" />
                                      {item.email ? (
                                        <span className="font-medium text-slate-800">
                                          {item.email}
                                        </span>
                                      ) : (
                                        <span className="italic text-slate-400">
                                          Email not publicly listed
                                        </span>
                                      )}
                                    </span>
                                    {item.linkedin_url ? (
                                      <a
                                        href={item.linkedin_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline"
                                      >
                                        LinkedIn Profile <ExternalLink className="h-3 w-3" />
                                      </a>
                                    ) : (
                                      <span className="italic text-slate-400">
                                        LinkedIn not available
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Card Actions */}
                              <div className="flex flex-wrap items-center gap-2.5 lg:w-44 lg:shrink-0 lg:flex-col lg:items-stretch lg:pt-1">
                                <button
                                  type="button"
                                  onClick={() => handleViewFounderProfile(item.founder_id)}
                                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50"
                                >
                                  <User className="h-4 w-4 text-slate-500" />
                                  View Profile
                                </button>

                                <button
                                  type="button"
                                  disabled={
                                    generatingFounderId === item.founder_id ||
                                    Boolean(bulkGenerating)
                                  }
                                  onClick={() => handleGenerateEmail(item.founder_id)}
                                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-all hover:bg-blue-700 disabled:opacity-60"
                                >
                                  {generatingFounderId === item.founder_id ? (
                                    <>
                                      <Loader2 className="h-4 w-4 animate-spin" />
                                      Generating...
                                    </>
                                  ) : (
                                    <>
                                      <Sparkles className="h-4 w-4" />
                                      Generate Email
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </>
      ) : (
        /* Startup & Founder Directory Tab */
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-12 sm:items-end">
            <div className="sm:col-span-5">
              <label
                htmlFor="directory-search"
                className="mb-1 block text-xs font-medium text-slate-600"
              >
                Search Startup or Founder Name
              </label>
              <div className="relative">
                <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <input
                  id="directory-search"
                  type="text"
                  value={dirSearch}
                  onChange={(e) => setDirSearch(e.target.value)}
                  placeholder="Search startup or founder name..."
                  className="w-full rounded-xl border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
            <div className="sm:col-span-4">
              <label
                htmlFor="directory-industry"
                className="mb-1 block text-xs font-medium text-slate-600"
              >
                Filter by Industry
              </label>
              <select
                id="directory-industry"
                value={dirIndustry}
                onChange={(e) => setDirIndustry(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
              >
                <option value="">All Industries</option>
                {industries.map((ind) => (
                  <option key={ind} value={ind}>
                    {ind}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2 sm:col-span-3">
              <button
                type="button"
                onClick={() => loadDirectory(dirSearch, dirIndustry)}
                className="flex-1 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Filter
              </button>
              {(dirSearch || dirIndustry) && (
                <button
                  type="button"
                  onClick={() => {
                    setDirSearch("");
                    setDirIndustry("");
                    loadDirectory("", "");
                  }}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {directoryError && <AlertBanner variant="error">{directoryError}</AlertBanner>}

          {directoryLoading ? (
            <CardListSkeleton rows={3} />
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="border-b border-slate-200/80 px-5 py-3.5">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Startups ({startups.length})
                  </h3>
                </div>
                {startups.length === 0 ? (
                  <div className="p-6 text-center text-sm text-slate-500">
                    No startups match the selected filters.
                  </div>
                ) : (
                  <ul className="max-h-[36rem] divide-y divide-slate-100 overflow-y-auto p-4">
                    {startups.map((s) => (
                      <li key={s.startup_id} className="py-3 first:pt-0 last:pb-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-900">{s.startup_name}</p>
                          {s.industry && (
                            <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                              {s.industry}
                            </span>
                          )}
                        </div>
                        {s.location && <p className="mt-1 text-xs text-slate-500">{s.location}</p>}
                        {s.description && (
                          <p className="mt-1 text-xs leading-relaxed text-slate-600">
                            {s.description}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="border-b border-slate-200/80 px-5 py-3.5">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Founders ({founders.length})
                  </h3>
                </div>
                {founders.length === 0 ? (
                  <div className="p-6 text-center text-sm text-slate-500">
                    No founders match the selected filters.
                  </div>
                ) : (
                  <ul className="max-h-[36rem] divide-y divide-slate-100 overflow-y-auto p-4">
                    {founders.map((f) => (
                      <li
                        key={f.founder_id}
                        className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-900">
                            {f.founder_name}{" "}
                            <span className="font-normal text-slate-500">
                              — {f.designation || "Founder"} at {f.startup_name}
                            </span>
                          </p>
                          {f.founder_description && (
                            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                              {f.founder_description}
                            </p>
                          )}
                          <p className="mt-1 truncate text-xs text-slate-500">
                            {f.email || "Email not publicly listed"}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleViewFounderProfile(f.founder_id)}
                          className="shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          View Profile
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Founder Experience & Background Modal */}
      <FounderProfileModal
        open={profileModalOpen}
        founder={profileModalFounder}
        loading={profileModalLoading}
        error={profileModalError}
        generatingEmail={
          Boolean(profileModalFounder && generatingFounderId === profileModalFounder.founder_id)
        }
        onGenerateEmail={selectedProfileId ? handleGenerateEmail : null}
        onClose={() => setProfileModalOpen(false)}
      />

      {/* Email Generation & Multi-Email Review Workspace Modal */}
      {modalData && (
        <EmailEditorModal
          records={modalData.records}
          initialIndex={modalData.initialIndex || 0}
          founderContextMap={modalData.founderContextMap || {}}
          warningsMap={modalData.warningsMap || {}}
          generatorMap={modalData.generatorMap || {}}
          onClose={() => setModalData(null)}
        />
      )}

      <ToastNotification toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
