import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  FileEdit,
  FileUp,
  Mail,
  SearchCheck,
  Send,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
import { getDbTest, listOutreach, listProfiles } from "../services/api";
import { extractApiError, formatDateTime } from "../utils/formatters";
import AlertBanner from "../components/AlertBanner";
import CountUpNumber from "../components/CountUpNumber";
import StatusBadge from "../components/StatusBadge";
import { DashboardSkeleton, EmptyState } from "../components/StateBlocks";

export default function DashboardPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [stats, setStats] = useState({
    profilesCount: 0,
    startupsCount: 0,
    foundersCount: 0,
    draftsCount: 0,
    sentCount: 0,
    totalOutreachCount: 0,
  });
  const [recentProfiles, setRecentProfiles] = useState([]);
  const [recentOutreach, setRecentOutreach] = useState([]);

  useEffect(() => {
    let active = true;
    async function loadDashboard() {
      setLoading(true);
      setError(null);
      try {
        const [dbInfo, profilesRes, outreachRes] = await Promise.all([
          getDbTest(),
          listProfiles(),
          listOutreach(),
        ]);
        if (!active) return;

        const profiles = profilesRes.profiles || [];
        const records = outreachRes.records || [];
        const draftsCount = records.filter((r) => r.status === "Draft").length;
        const sentCount = records.filter((r) => r.status === "Sent").length;

        setStats({
          profilesCount: profilesRes.count ?? profiles.length,
          startupsCount: dbInfo.record_counts?.startups ?? 0,
          foundersCount: dbInfo.record_counts?.founders ?? 0,
          draftsCount,
          sentCount,
          totalOutreachCount: outreachRes.count ?? records.length,
        });
        setRecentProfiles(profiles.slice(0, 5));
        setRecentOutreach(records.slice(0, 5));
      } catch (err) {
        if (!active) return;
        setError(extractApiError(err, "Failed to load dashboard data."));
      } finally {
        if (active) setLoading(false);
      }
    }
    loadDashboard();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <DashboardSkeleton />;
  }

  const statCards = [
    {
      label: "Total Candidate Profiles",
      value: stats.profilesCount,
      sub: "Saved from uploaded CVs",
      icon: Users,
      accent: "bg-blue-50 text-blue-600",
    },
    {
      label: "Total Founders Available",
      value: stats.foundersCount,
      sub: `Across ${stats.startupsCount} Indian startups`,
      icon: UserCheck,
      accent: "bg-sky-50 text-sky-600",
    },
    {
      label: "Emails Generated",
      value: stats.totalOutreachCount,
      sub: "Personalised outreach records",
      icon: Sparkles,
      accent: "bg-indigo-50 text-indigo-600",
    },
    {
      label: "Outreach Drafts",
      value: stats.draftsCount,
      sub: "Ready for review or approval",
      icon: FileEdit,
      accent: "bg-amber-50 text-amber-600",
    },
  ];

  if (stats.sentCount > 0) {
    statCards.push({
      label: "Sent Emails",
      value: stats.sentCount,
      sub: "Delivered test-send records",
      icon: CheckCircle2,
      accent: "bg-emerald-50 text-emerald-600",
    });
  }

  const quickActions = [
    {
      to: "/upload",
      title: "Upload a CV",
      description: "Parse a PDF or DOCX resume and review extracted candidate details.",
      icon: FileUp,
      primary: true,
    },
    {
      to: "/match",
      title: "Find Matching Founders",
      description: "Rank relevant startup founders and inspect their backgrounds.",
      icon: SearchCheck,
      primary: false,
    },
    {
      to: "/outreach",
      title: "View Outreach Drafts",
      description: "Edit subjects and copy, approve drafts, or manage outreach status.",
      icon: Send,
      primary: false,
    },
  ];

  return (
    <div className="space-y-6">
      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      {/* Summary KPI Cards */}
      <section aria-label="Workspace metrics">
        <div
          className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${
            statCards.length === 5 ? "xl:grid-cols-5" : "xl:grid-cols-4"
          }`}
        >
          {statCards.map((card, idx) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                style={{ animationDelay: `${idx * 55}ms` }}
                className="fr-anim-pop rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    {card.label}
                  </p>
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${card.accent}`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
                  <CountUpNumber value={card.value} />
                </p>
                <p className="mt-1 text-xs text-slate-500">{card.sub}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Quick Actions */}
      <section aria-label="Quick actions" className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Quick Actions</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.to}
                to={action.to}
                className={`group flex items-start gap-4 rounded-2xl border p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-sm ${
                  action.primary
                    ? "border-blue-200 bg-gradient-to-br from-blue-50/70 to-white hover:border-blue-300"
                    : "border-slate-200 bg-white hover:border-blue-200"
                }`}
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                    action.primary
                      ? "bg-blue-600 text-white"
                      : "bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">{action.title}</h3>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600" />
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    {action.description}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Recent Activity */}
      <section aria-label="Recent activity" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recently Uploaded Profiles */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Recent Candidate Profiles</h2>
              <p className="text-xs text-slate-500">Recently uploaded or updated resumes</p>
            </div>
            <Link
              to="/profiles"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="p-5">
            {recentProfiles.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No candidate profiles yet"
                description="Upload a PDF or DOCX CV to extract candidate details and begin ranking founders."
                action={
                  <Link
                    to="/upload"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <FileUp className="h-3.5 w-3.5" /> Upload CV
                  </Link>
                }
              />
            ) : (
              <ul className="divide-y divide-slate-100">
                {recentProfiles.map((p) => (
                  <li key={p.profile_id} className="py-2.5 first:pt-0 last:pb-0">
                    <Link
                      to={`/profiles/${p.profile_id}`}
                      className="flex items-center justify-between gap-4 rounded-xl p-2 transition-colors hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {p.candidate_name || (
                            <span className="italic text-amber-700">Name pending review</span>
                          )}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {p.email || "Email pending"} • {p.skills?.length || 0} skill(s)
                        </p>
                      </div>
                      <span className="shrink-0 text-xs text-slate-400">
                        {formatDateTime(p.updated_at || p.created_at)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Recently Generated / Updated Outreach */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Recent Outreach Activity</h2>
              <p className="text-xs text-slate-500">Latest generated and updated emails</p>
            </div>
            <Link
              to="/outreach"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              Manage outreach <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="p-5">
            {recentOutreach.length === 0 ? (
              <EmptyState
                icon={Mail}
                title="No recent outreach activity"
                description="Rank founders for a candidate profile and generate a personalised cold email draft."
                action={
                  <Link
                    to="/match"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <SearchCheck className="h-3.5 w-3.5 text-blue-600" /> Find Founders
                  </Link>
                }
              />
            ) : (
              <ul className="divide-y divide-slate-100">
                {recentOutreach.map((rec) => (
                  <li key={rec.outreach_id} className="py-2.5 first:pt-0 last:pb-0">
                    <Link
                      to="/outreach"
                      className="flex items-center justify-between gap-4 rounded-xl p-2 transition-colors hover:bg-slate-50"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {rec.founder_name} •{" "}
                          <span className="font-normal text-slate-600">{rec.startup_name}</span>
                        </p>
                        <p className="truncate text-xs text-slate-500">{rec.email_subject}</p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          Updated {formatDateTime(rec.updated_at || rec.created_at)}
                        </p>
                      </div>
                      <StatusBadge status={rec.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
