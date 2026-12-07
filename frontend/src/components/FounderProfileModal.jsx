import { useEffect } from "react";
import { createPortal } from "react-dom";
import {
  Briefcase,
  Building2,
  ExternalLink,
  Globe,
  Loader2,
  Mail,
  MapPin,
  Sparkles,
  User,
  X,
} from "lucide-react";
import AlertBanner from "./AlertBanner";

export default function FounderProfileModal({
  open,
  founder,
  loading = false,
  error = null,
  generatingEmail = false,
  onGenerateEmail,
  onClose,
}) {
  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(e) {
      if (e.key === "Escape" && onClose) {
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const founderBio =
    founder?.founder_description || founder?.background || founder?.bio || founder?.experience;

  return createPortal(
    <div
      className="fr-anim-overlay fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="founder-profile-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="fr-anim-modal flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 px-6 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100">
              <User className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="founder-profile-modal-title"
                className="truncate text-lg font-semibold text-slate-900"
              >
                {loading ? "Loading Founder Profile..." : founder?.founder_name || "Founder Profile"}
              </h2>
              {!loading && founder && (
                <p className="truncate text-sm text-slate-500">
                  {founder.designation || "Founder"} • {founder.startup_name}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close founder profile"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {error && <AlertBanner variant="error">{error}</AlertBanner>}

          {loading ? (
            <div className="space-y-4 py-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[1, 2, 3, 4].map((k) => (
                  <div key={k} className="h-16 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
              <div className="h-28 animate-pulse rounded-xl bg-slate-100" />
              <div className="h-28 animate-pulse rounded-xl bg-slate-100" />
            </div>
          ) : founder ? (
            <>
              {/* Role & Contact Summary */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <p className="text-xs font-medium text-slate-500">Current Role</p>
                  <p className="mt-1 text-sm font-medium text-slate-900">
                    {founder.designation || "Founder"}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <p className="text-xs font-medium text-slate-500">Company &amp; Industry</p>
                  <p className="mt-1 text-sm font-medium text-slate-900">
                    {founder.startup_name}
                    {founder.industry ? ` (${founder.industry})` : ""}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <p className="text-xs font-medium text-slate-500">Public Business Email</p>
                  <div className="mt-1 flex items-center gap-1.5 text-sm">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    {founder.email ? (
                      <span className="break-all font-medium text-slate-900">{founder.email}</span>
                    ) : (
                      <span className="italic text-slate-400">Not publicly listed</span>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <p className="text-xs font-medium text-slate-500">LinkedIn Profile</p>
                  <div className="mt-1 text-sm">
                    {founder.linkedin_url ? (
                      <a
                        href={founder.linkedin_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 font-medium text-blue-600 hover:underline"
                      >
                        View on LinkedIn <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    ) : (
                      <span className="italic text-slate-400">Not available</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Founder Background */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-blue-600" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    Founder Experience &amp; Background
                  </h3>
                </div>
                {founderBio ? (
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-700">{founderBio}</p>
                ) : (
                  <p className="mt-2.5 text-sm italic text-slate-500">
                    Additional founder background information is not available.
                  </p>
                )}
              </div>

              {/* Company Details */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-blue-600" />
                    <h3 className="text-sm font-semibold text-slate-900">
                      About {founder.startup_name}
                    </h3>
                  </div>
                  {founder.industry && (
                    <span className="rounded-md bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
                      {founder.industry}
                    </span>
                  )}
                </div>

                {founder.description ? (
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-700">
                    {founder.description}
                  </p>
                ) : (
                  <p className="mt-2.5 text-sm italic text-slate-500">
                    Company description is not available.
                  </p>
                )}

                <div className="mt-3.5 flex flex-wrap items-center gap-4 border-t border-slate-200/70 pt-3 text-xs text-slate-600">
                  {founder.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      {founder.location}
                    </span>
                  )}
                  {founder.website && (
                    <a
                      href={founder.website}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline"
                    >
                      <Globe className="h-3.5 w-3.5" />
                      Website <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {founder.hiring_page && (
                    <a
                      href={founder.hiring_page}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline"
                    >
                      Careers Page <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200/80 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Close
          </button>
          {founder && onGenerateEmail && (
            <button
              type="button"
              disabled={generatingEmail}
              onClick={() => onGenerateEmail(founder.founder_id)}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-all hover:bg-blue-700 disabled:opacity-60"
            >
              {generatingEmail ? (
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
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
