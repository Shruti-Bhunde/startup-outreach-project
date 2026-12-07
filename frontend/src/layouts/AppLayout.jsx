import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  FileUp,
  LayoutDashboard,
  Menu,
  SearchCheck,
  Send,
  Users,
  X,
} from "lucide-react";
import BrandLogo from "../components/BrandLogo";
import { getDbTest } from "../services/api";

const NAV_ITEMS = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/profiles", label: "My Profiles", icon: Users },
  { to: "/upload", label: "Upload CV", icon: FileUp },
  { to: "/match", label: "Find Founders", icon: SearchCheck },
  { to: "/outreach", label: "Outreach", icon: Send },
];

function getPageMeta(pathname) {
  if (pathname.startsWith("/profiles")) {
    return {
      title: "My Profiles",
      description: "Manage extracted candidate profiles and keep resume details accurate.",
      action: { to: "/upload", label: "Upload CV", icon: FileUp },
    };
  }
  if (pathname.startsWith("/upload")) {
    return {
      title: "Upload CV",
      description: "Upload a PDF or DOCX resume to extract structured candidate details.",
      action: { to: "/profiles", label: "View Profiles", icon: Users },
    };
  }
  if (pathname.startsWith("/match")) {
    return {
      title: "Find Founders",
      description: "Match your profile with relevant startup founders and draft tailored emails.",
      action: { to: "/outreach", label: "Outreach Queue", icon: Send },
    };
  }
  if (pathname.startsWith("/outreach")) {
    return {
      title: "Outreach",
      description: "Review, edit, approve, and manage your personalised outreach emails.",
      action: { to: "/match", label: "Find Founders", icon: SearchCheck },
    };
  }
  return {
    title: "Dashboard",
    description: "Workspace overview of candidate profiles, founder discovery, and email outreach.",
    action: { to: "/upload", label: "Upload CV", icon: FileUp },
  };
}

export default function AppLayout() {
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [apiStatus, setApiStatus] = useState({ state: "checking", label: "Connecting..." });

  const meta = getPageMeta(location.pathname);
  const ActionIcon = meta.action?.icon;

  useEffect(() => {
    let active = true;
    getDbTest()
      .then((res) => {
        if (!active) return;
        setApiStatus({
          state: res.connected ? "ok" : "error",
          label: res.connected ? "Workspace Online" : "Database Unavailable",
        });
      })
      .catch(() => {
        if (!active) return;
        setApiStatus({ state: "error", label: "Server Offline" });
      });
    return () => {
      active = false;
    };
  }, []);

  const navLinkClass = ({ isActive }) =>
    `group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
      isActive
        ? "bg-blue-50 text-blue-700 ring-1 ring-blue-100 shadow-2xs"
        : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
    }`;

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fr-anim-overlay fixed inset-0 z-30 bg-slate-900/35 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200/80 px-5">
          <Link
            to="/"
            onClick={() => setSidebarOpen(false)}
            className="focus:outline-none"
          >
            <BrandLogo size="sm" showSubtitle subtitle="Founder Outreach" />
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3.5" aria-label="Workspace Navigation">
          <p className="px-3 pb-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            Workspace
          </p>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={navLinkClass}
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={`h-4 w-4 shrink-0 transition-colors ${
                        isActive ? "text-blue-600" : "text-slate-400 group-hover:text-slate-600"
                      }`}
                    />
                    <span>{item.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-slate-200/80 p-3.5">
          <div className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200/90 bg-slate-50/80 px-3 py-2.5 text-xs">
            <div className="min-w-0">
              <p className="font-medium text-slate-700">{apiStatus.label}</p>
              <p className="text-[11px] text-slate-400">API &amp; Storage</p>
            </div>
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                apiStatus.state === "ok"
                  ? "bg-emerald-500 ring-4 ring-emerald-100"
                  : apiStatus.state === "error"
                    ? "bg-rose-500 ring-4 ring-rose-100"
                    : "bg-amber-400 ring-4 ring-amber-100"
              }`}
              aria-hidden="true"
            />
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Consistent Application Header */}
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-sm">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50 lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
                  {meta.title}
                </h1>
                <p className="hidden truncate text-xs text-slate-500 sm:block">
                  {meta.description}
                </p>
              </div>
            </div>

            {meta.action && (
              <div className="flex shrink-0 items-center gap-2.5">
                <Link
                  to={meta.action.to}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-all hover:bg-blue-700 active:scale-[0.98] sm:text-sm"
                >
                  {ActionIcon && <ActionIcon className="h-4 w-4" />}
                  <span>{meta.action.label}</span>
                </Link>
              </div>
            )}
          </div>
        </header>

        <main
          key={location.pathname}
          className="fr-anim-page mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8"
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}
