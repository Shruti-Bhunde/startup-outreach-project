import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  Calendar,
  Edit3,
  FileUp,
  Loader2,
  Mail,
  Plus,
  Save,
  SearchCheck,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import {
  deleteProfile,
  getProfile,
  listProfiles,
  updateProfile,
} from "../services/api";
import { extractApiError, formatDateTime } from "../utils/formatters";
import AlertBanner from "../components/AlertBanner";
import ConfirmDialog from "../components/ConfirmDialog";
import ToastNotification from "../components/ToastNotification";
import { CardListSkeleton, EmptyState, LoadingState } from "../components/StateBlocks";

function linesToArray(text) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export default function ProfilesPage() {
  const { profileId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const editorRef = useRef(null);

  const [profiles, setProfiles] = useState([]);
  const [selectedProfile, setSelectedProfile] = useState(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Editable form state
  const [candidateName, setCandidateName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [skills, setSkills] = useState([]);
  const [newSkill, setNewSkill] = useState("");
  const [educationText, setEducationText] = useState("");
  const [experienceText, setExperienceText] = useState("");
  const [projectsText, setProjectsText] = useState("");

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [profilePendingDelete, setProfilePendingDelete] = useState(null);
  const [confirmCascade, setConfirmCascade] = useState(false);
  const [cascadeWarning, setCascadeWarning] = useState(null);
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null);

  const uploadBanner = location.state?.uploadResult;

  function populateForm(p) {
    setSelectedProfile(p);
    setCandidateName(p.candidate_name || "");
    setEmail(p.email || "");
    setPhone(p.phone || "");
    setSkills(Array.isArray(p.skills) ? p.skills : []);
    setEducationText((p.education || []).join("\n"));
    setExperienceText((p.experience || []).join("\n"));
    setProjectsText((p.projects || []).join("\n"));
    setConfirmCascade(false);
    setCascadeWarning(null);
  }

  async function fetchProfiles(targetId = null) {
    setLoadingList(true);
    setError(null);
    try {
      const res = await listProfiles();
      const items = res.profiles || [];
      setProfiles(items);

      const idToSelect = targetId ? Number(targetId) : items[0]?.profile_id || null;
      if (idToSelect) {
        await loadSingleProfile(idToSelect);
      } else {
        setSelectedProfile(null);
      }
    } catch (err) {
      setError(extractApiError(err, "Failed to load candidate profiles."));
    } finally {
      setLoadingList(false);
    }
  }

  async function loadSingleProfile(id) {
    setLoadingDetail(true);
    setError(null);
    try {
      const detail = await getProfile(id);
      populateForm(detail);
    } catch (err) {
      setError(extractApiError(err, "Failed to load candidate profile."));
    } finally {
      setLoadingDetail(false);
    }
  }

  useEffect(() => {
    fetchProfiles(profileId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId]);

  function handleSelectProfile(id) {
    navigate(`/profiles/${id}`);
    if (window.innerWidth < 1024 && editorRef.current) {
      setTimeout(() => {
        editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
    }
  }

  function handleAddSkill() {
    const trimmed = newSkill.trim();
    if (!trimmed) return;
    if (!skills.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      setSkills([...skills, trimmed]);
    }
    setNewSkill("");
  }

  function handleRemoveSkill(skillToRemove) {
    setSkills(skills.filter((s) => s !== skillToRemove));
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    if (!selectedProfile || saving) return;
    setError(null);

    if (!candidateName.trim()) {
      const msg = "Candidate name cannot be blank.";
      setError(msg);
      setToast({ variant: "error", message: msg });
      return;
    }
    if (!email.trim()) {
      const msg = "Candidate email is required.";
      setError(msg);
      setToast({ variant: "error", message: msg });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        candidate_name: candidateName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        skills,
        education: linesToArray(educationText),
        experience: linesToArray(experienceText),
        projects: linesToArray(projectsText),
      };
      const updated = await updateProfile(selectedProfile.profile_id, payload);
      populateForm(updated);
      setProfiles((prev) =>
        prev.map((item) => (item.profile_id === updated.profile_id ? updated : item))
      );
      setToast({ variant: "success", message: "Profile saved." });
    } catch (err) {
      const msg = extractApiError(err, "Failed to update candidate profile.");
      setError(msg);
      setToast({ variant: "error", message: msg });
    } finally {
      setSaving(false);
    }
  }

  async function executeDeleteProfile(targetProfile, forceCascade = false) {
    if (!targetProfile || deleting) return;
    setError(null);
    setDeleting(true);
    try {
      const res = await deleteProfile(targetProfile.profile_id, forceCascade);
      const remaining = profiles.filter((p) => p.profile_id !== targetProfile.profile_id);
      setProfiles(remaining);
      setProfilePendingDelete(null);
      setConfirmCascade(false);
      setCascadeWarning(null);
      setToast({ variant: "success", message: res.message || "Profile deleted successfully." });
      if (remaining.length > 0) {
        navigate(`/profiles/${remaining[0].profile_id}`, { replace: true });
      } else {
        setSelectedProfile(null);
        navigate("/profiles", { replace: true });
      }
    } catch (err) {
      if (err.response?.status === 409) {
        setProfilePendingDelete(null);
        if (selectedProfile?.profile_id !== targetProfile.profile_id) {
          await loadSingleProfile(targetProfile.profile_id);
        }
        setConfirmCascade(true);
        setCascadeWarning(extractApiError(err));
      } else {
        setProfilePendingDelete(null);
        const msg = extractApiError(err, "Failed to delete profile.");
        setError(msg);
        setToast({ variant: "error", message: msg });
      }
    } finally {
      setDeleting(false);
    }
  }

  if (loadingList) {
    return <CardListSkeleton rows={3} />;
  }

  if (profiles.length === 0) {
    return (
      <div className="space-y-6">
        <EmptyState
          icon={Users}
          title="No candidate profiles uploaded"
          description="Upload a PDF or DOCX CV first to extract candidate details and start matching with founders."
          action={
            <Link
              to="/upload"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-700"
            >
              <FileUp className="h-4 w-4" /> Upload CV
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {uploadBanner && (
        <AlertBanner variant="info" title="CV Uploaded — Review Extracted Details">
          Please check the extracted candidate name, email, skills, education, and experience below
          before saving or matching founders.
        </AlertBanner>
      )}

      {error && (
        <AlertBanner variant="error" onClose={() => setError(null)}>
          {error}
        </AlertBanner>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Candidate Profile Cards */}
        <aside className="space-y-3 lg:col-span-5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-semibold text-slate-900">
              Saved Profiles ({profiles.length})
            </h2>
            <Link
              to="/upload"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              <FileUp className="h-3.5 w-3.5" /> Upload Another CV
            </Link>
          </div>

          <div className="space-y-3">
            {profiles.map((p) => {
              const isSelected = selectedProfile?.profile_id === p.profile_id;
              const hasMissing = !p.candidate_name || !p.email;
              const previewSkills = (p.skills || []).slice(0, 4);
              const extraSkillCount = Math.max(0, (p.skills || []).length - previewSkills.length);

              return (
                <div
                  key={p.profile_id}
                  className={`rounded-2xl border p-4 shadow-xs transition-all ${
                    isSelected
                      ? "border-blue-400 bg-blue-50/40 ring-1 ring-blue-200"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                          isSelected ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        <User className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="truncate text-sm font-semibold text-slate-900">
                            {p.candidate_name || (
                              <span className="italic text-amber-700">Name pending review</span>
                            )}
                          </h3>
                          {hasMissing && (
                            <span
                              title="Missing required candidate fields"
                              className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-200"
                            >
                              <AlertTriangle className="h-3 w-3" /> Incomplete
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-slate-500">
                          <Mail className="h-3 w-3 shrink-0 text-slate-400" />
                          <span className="truncate">{p.email || "Email not set"}</span>
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Key Skills */}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {previewSkills.length > 0 ? (
                      <>
                        {previewSkills.map((skill) => (
                          <span
                            key={skill}
                            className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                          >
                            {skill}
                          </span>
                        ))}
                        {extraSkillCount > 0 && (
                          <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                            +{extraSkillCount} more
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-xs italic text-slate-400">No skills listed yet</span>
                    )}
                  </div>

                  {/* Created Date & Actions */}
                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Calendar className="h-3 w-3" />
                      Created {formatDateTime(p.created_at)}
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSelectProfile(p.profile_id)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                          isSelected
                            ? "bg-blue-600 text-white"
                            : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <Edit3 className="h-3 w-3" />
                        {isSelected ? "Editing" : "View / Edit"}
                      </button>
                      <button
                        type="button"
                        disabled={deleting}
                        onClick={() => setProfilePendingDelete(p)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-50"
                        aria-label={`Delete ${p.candidate_name || "candidate"} profile`}
                      >
                        <Trash2 className="h-3 w-3" />
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Editable Profile Form */}
        <section ref={editorRef} className="lg:col-span-7">
          {loadingDetail || !selectedProfile ? (
            <LoadingState message="Loading profile details..." />
          ) : (
            <form
              onSubmit={handleSaveProfile}
              className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    {selectedProfile.candidate_name || "Candidate Profile"}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Last updated {formatDateTime(selectedProfile.updated_at || selectedProfile.created_at)}
                  </p>
                </div>
                <Link
                  to={`/match?profileId=${selectedProfile.profile_id}`}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-all hover:bg-blue-700"
                >
                  <SearchCheck className="h-4 w-4" />
                  Find Matching Founders
                </Link>
              </div>

              {cascadeWarning && confirmCascade && (
                <AlertBanner variant="warning" title="Linked Outreach Drafts Found">
                  <p>{cascadeWarning}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => executeDeleteProfile(selectedProfile, true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                    >
                      {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Confirm Delete Profile &amp; Linked Outreach
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmCascade(false);
                        setCascadeWarning(null);
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  </div>
                </AlertBanner>
              )}

              {/* Basic Fields */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-sm font-medium text-slate-700">Candidate Name *</label>
                    {!candidateName.trim() && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
                        Required
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    value={candidateName}
                    onChange={(e) => setCandidateName(e.target.value)}
                    placeholder="Enter candidate full name"
                    className={`w-full rounded-xl border px-3.5 py-2 text-sm focus:ring-2 focus:outline-none ${
                      !candidateName.trim()
                        ? "border-amber-300 bg-amber-50/40 focus:border-amber-500 focus:ring-amber-500/20"
                        : "border-slate-300 focus:border-blue-500 focus:ring-blue-500/20"
                    }`}
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-sm font-medium text-slate-700">Email *</label>
                    {!email.trim() && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
                        Required
                      </span>
                    )}
                  </div>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="candidate@example.com"
                    className={`w-full rounded-xl border px-3.5 py-2 text-sm focus:ring-2 focus:outline-none ${
                      !email.trim()
                        ? "border-amber-300 bg-amber-50/40 focus:border-amber-500 focus:ring-amber-500/20"
                        : "border-slate-300 focus:border-blue-500 focus:ring-blue-500/20"
                    }`}
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-sm font-medium text-slate-700">Phone</label>
                    {!phone.trim() && <span className="text-xs text-slate-400">Optional</span>}
                  </div>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 9876543210"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                  />
                </div>
              </div>

              {/* Skills Tag Editor */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Skills ({skills.length})
                </label>
                <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                  {skills.length === 0 ? (
                    <span className="text-xs text-slate-400">No skills added yet.</span>
                  ) : (
                    skills.map((skill) => (
                      <span
                        key={skill}
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700"
                      >
                        {skill}
                        <button
                          type="button"
                          onClick={() => handleRemoveSkill(skill)}
                          className="rounded p-0.5 hover:bg-blue-200/60"
                          aria-label={`Remove ${skill}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))
                  )}
                </div>
                <div className="mt-2 flex gap-2">
                  <input
                    type="text"
                    value={newSkill}
                    onChange={(e) => setNewSkill(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddSkill();
                      }
                    }}
                    placeholder="Add a skill (e.g. FastAPI, PyTorch, React)"
                    className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddSkill}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Plus className="h-4 w-4" /> Add
                  </button>
                </div>
              </div>

              {/* Education, Experience, Projects */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Education (one entry per line)
                </label>
                <textarea
                  rows={3}
                  value={educationText}
                  onChange={(e) => setEducationText(e.target.value)}
                  placeholder="Enter education entries..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Experience / Internships (one entry per line)
                </label>
                <textarea
                  rows={4}
                  value={experienceText}
                  onChange={(e) => setExperienceText(e.target.value)}
                  placeholder="Enter internship or work experience..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Projects (one entry per line)
                </label>
                <textarea
                  rows={4}
                  value={projectsText}
                  onChange={(e) => setProjectsText(e.target.value)}
                  placeholder="Enter academic or personal projects..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
                />
              </div>

              {/* Footer Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-4">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setProfilePendingDelete(selectedProfile)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete Profile
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-all hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(profilePendingDelete)}
        title="Delete Candidate Profile"
        message={`Are you sure you want to delete "${
          profilePendingDelete?.candidate_name || "this candidate profile"
        }"?`}
        confirmLabel="Delete Profile"
        cancelLabel="Cancel"
        loading={deleting}
        onConfirm={() => executeDeleteProfile(profilePendingDelete, false)}
        onCancel={() => setProfilePendingDelete(null)}
      />

      <ToastNotification toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
