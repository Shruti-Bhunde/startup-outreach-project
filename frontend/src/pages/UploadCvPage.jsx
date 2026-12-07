import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
  Plus,
  Save,
  SearchCheck,
  UploadCloud,
  X,
} from "lucide-react";
import { updateProfile, uploadCv } from "../services/api";
import { extractApiError, formatFileSize, validateCvFile } from "../utils/formatters";
import AlertBanner from "../components/AlertBanner";
import ToastNotification from "../components/ToastNotification";

function linesToArray(text) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export default function UploadCvPage() {
  const navigate = useNavigate();
  const inputRef = useRef(null);

  const [selectedFile, setSelectedFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null);

  // Extracted review state (shown after upload succeeds)
  const [uploadedProfile, setUploadedProfile] = useState(null);
  const [candidateName, setCandidateName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [skills, setSkills] = useState([]);
  const [newSkill, setNewSkill] = useState("");
  const [educationText, setEducationText] = useState("");
  const [experienceText, setExperienceText] = useState("");
  const [projectsText, setProjectsText] = useState("");
  const [savingReview, setSavingReview] = useState(false);

  function handleFileSelection(file) {
    setError(null);
    if (!file) return;
    const validationError = validateCvFile(file);
    if (validationError) {
      setSelectedFile(null);
      setError(validationError);
      return;
    }
    setSelectedFile(file);
  }

  function handleDragOver(e) {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(true);
  }

  function handleDragLeave(e) {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
  }

  function handleDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    handleFileSelection(file);
  }

  function hydrateReviewState(result) {
    setUploadedProfile(result);
    setCandidateName(result.candidate_name || "");
    setEmail(result.email || "");
    setPhone(result.phone || "");
    setSkills(Array.isArray(result.skills) ? result.skills : []);
    setEducationText((result.education || []).join("\n"));
    setExperienceText((result.experience || []).join("\n"));
    setProjectsText((result.projects || []).join("\n"));
  }

  async function handleUpload() {
    if (!selectedFile) {
      setError("Please select a PDF or DOCX CV first.");
      return;
    }
    const validationError = validateCvFile(selectedFile);
    if (validationError) {
      setError(validationError);
      return;
    }

    setUploading(true);
    setProgress(0);
    setError(null);
    try {
      const result = await uploadCv(selectedFile, setProgress);
      hydrateReviewState(result);
      setToast({
        variant: "success",
        message: "CV uploaded and extracted. Please review details below.",
      });
    } catch (err) {
      setError(extractApiError(err, "CV upload failed."));
    } finally {
      setUploading(false);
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

  async function handleSaveReview(destination) {
    if (!uploadedProfile || savingReview) return;
    setError(null);
    if (!candidateName.trim()) {
      setError("Candidate name is required before saving.");
      return;
    }
    if (!email.trim()) {
      setError("Candidate email is required before saving.");
      return;
    }

    setSavingReview(true);
    try {
      const updated = await updateProfile(uploadedProfile.profile_id, {
        candidate_name: candidateName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        skills,
        education: linesToArray(educationText),
        experience: linesToArray(experienceText),
        projects: linesToArray(projectsText),
      });
      setUploadedProfile((prev) => ({ ...prev, ...updated }));
      setToast({ variant: "success", message: "Profile saved." });

      if (destination === "match") {
        navigate(`/match?profileId=${updated.profile_id}`);
      } else if (destination === "profiles") {
        navigate(`/profiles/${updated.profile_id}`);
      }
    } catch (err) {
      const msg = extractApiError(err, "Failed to save reviewed profile.");
      setError(msg);
      setToast({ variant: "error", message: msg });
    } finally {
      setSavingReview(false);
    }
  }

  function handleResetUpload() {
    setUploadedProfile(null);
    setSelectedFile(null);
    setProgress(0);
    setError(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {error && (
        <AlertBanner variant="error" title="Action Required" onClose={() => setError(null)}>
          {error}
        </AlertBanner>
      )}

      {!uploadedProfile ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-10 text-center transition-all ${
              dragActive
                ? "border-blue-500 bg-blue-50/70"
                : "border-slate-300 bg-slate-50/60 hover:border-blue-300 hover:bg-slate-50"
            }`}
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
              <UploadCloud className="h-6 w-6" />
            </div>
            <p className="mt-4 text-sm font-semibold text-slate-900">
              Drag and drop your CV here, or browse from your device
            </p>
            <p className="mt-1.5 text-xs text-slate-500">
              Supported formats: <span className="font-medium text-slate-700">PDF (.pdf)</span> and{" "}
              <span className="font-medium text-slate-700">Word (.docx)</span> • Maximum size:{" "}
              <span className="font-medium text-slate-700">5 MB</span>
            </p>

            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
              onChange={(e) => handleFileSelection(e.target.files?.[0])}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
              className="mt-5 inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              <FileUp className="h-4 w-4 text-blue-600" />
              Browse Files
            </button>
          </div>

          {/* Selected File Preview */}
          {selectedFile && (
            <div className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <FileText className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">{selectedFile.name}</p>
                  <p className="text-xs text-slate-500">{formatFileSize(selectedFile.size)}</p>
                </div>
              </div>
              {!uploading && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null);
                    if (inputRef.current) inputRef.current.value = "";
                  }}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                  aria-label="Remove selected file"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          )}

          {/* Progress Bar */}
          {uploading && (
            <div className="mt-5 space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                <span>Uploading and extracting candidate information...</span>
                <span>{progress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
            <p className="text-xs text-slate-500">
              After upload, you can review and edit extracted fields before matching.
            </p>
            <button
              type="button"
              disabled={!selectedFile || uploading}
              onClick={handleUpload}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-all hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Processing CV...
                </>
              ) : (
                <>
                  <FileUp className="h-4 w-4" />
                  Upload &amp; Extract Profile
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        /* Post-Upload Extracted Candidate Review Interface */
        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200/80 pb-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Review Extracted Candidate Information
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Extracted from <span className="font-medium text-slate-700">{uploadedProfile.original_filename}</span>.
                  Please check and correct any details below before proceeding.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleResetUpload}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Upload Different CV
            </button>
          </div>

          <AlertBanner variant="warning" title="Please verify extracted details before proceeding">
            Automated CV parsing may miss or misread fields depending on resume layout. Confirm your
            name, email, skills, education, experience, and projects below.
            {uploadedProfile.extraction_warnings?.length > 0 && (
              <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs">
                {uploadedProfile.extraction_warnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            )}
          </AlertBanner>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Candidate Name *
              </label>
              <input
                type="text"
                value={candidateName}
                onChange={(e) => setCandidateName(e.target.value)}
                placeholder="Enter full name"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Email *</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="candidate@example.com"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Optional phone number"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
              />
            </div>
          </div>

          {/* Skills */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Extracted Skills ({skills.length})
            </label>
            <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              {skills.length === 0 ? (
                <span className="text-xs italic text-slate-400">
                  No skills detected — add skills below.
                </span>
              ) : (
                skills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700"
                  >
                    {skill}
                    <button
                      type="button"
                      onClick={() => setSkills(skills.filter((s) => s !== skill))}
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
                placeholder="Add missing skill..."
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

          <div className="grid grid-cols-1 gap-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Education (one entry per line)
              </label>
              <textarea
                rows={2}
                value={educationText}
                onChange={(e) => setEducationText(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Experience / Internships (one entry per line)
              </label>
              <textarea
                rows={3}
                value={experienceText}
                onChange={(e) => setExperienceText(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Projects (one entry per line)
              </label>
              <textarea
                rows={3}
                value={projectsText}
                onChange={(e) => setProjectsText(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200/80 pt-4">
            <button
              type="button"
              disabled={savingReview}
              onClick={() => handleSaveReview("profiles")}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <Save className="h-4 w-4 text-blue-600" />
              Save &amp; View Profile
            </button>
            <button
              type="button"
              disabled={savingReview}
              onClick={() => handleSaveReview("match")}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 disabled:opacity-60"
            >
              {savingReview ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <SearchCheck className="h-4 w-4" />
              )}
              Save &amp; Find Founders
            </button>
          </div>
        </div>
      )}

      <ToastNotification toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
