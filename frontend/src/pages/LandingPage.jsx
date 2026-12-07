import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  FileText,
  FileUp,
  Layers,
  Mail,
  Menu,
  SearchCheck,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import BrandLogo from "../components/BrandLogo";
import Reveal from "../components/Reveal";

const CANDIDATE_SKILLS = [
  { label: "Python", matchIdx: 0 },
  { label: "Machine Learning", matchIdx: 0 },
  { label: "FastAPI", matchIdx: 1 },
  { label: "Telemetry / APIs", matchIdx: 1 },
  { label: "React", matchIdx: -1 },
];

const PREVIEW_FOUNDERS = [
  {
    rank: 1,
    name: "Arghya Bhattacharya",
    role: "Co-founder & CTO",
    company: "Adalat AI",
    industry: "AI / Machine Learning",
    email: "arghya@adalat.ai",
    reason: "Builds vernacular speech-to-text & NLP systems aligned with your Python and ML projects.",
  },
  {
    rank: 2,
    name: "Pranay Prateek",
    role: "Co-founder & CEO",
    company: "SigNoz",
    industry: "Developer Tools / SaaS",
    email: "pranay@signoz.io",
    reason: "Open-source observability platform matching your backend API and telemetry experience.",
  },
];

const FEATURES = [
  {
    icon: FileUp,
    title: "Structured CV Extraction",
    description:
      "Upload PDF or DOCX resumes and review extracted skills, education, projects, and internships in a clean editable workspace.",
  },
  {
    icon: SearchCheck,
    title: "Relevant Founder Ranking",
    description:
      "Match your technical background against verified startup founders and see clear, plain-language reasons why each founder fits.",
  },
  {
    icon: UserCheck,
    title: "Founder Context & Emails",
    description:
      "Explore each founder's role, documented professional background, startup focus, and publicly verified contact details in one place.",
  },
  {
    icon: Sparkles,
    title: "Personalised Email Drafting",
    description:
      "Generate grounded internship outreach drafts referencing your overlapping skills and projects alongside the startup's actual work.",
  },
  {
    icon: Layers,
    title: "Focused Outreach Queue",
    description:
      "Search, filter by status or candidate, edit drafts comfortably, approve messages, and track every outreach state cleanly.",
  },
  {
    icon: ShieldCheck,
    title: "Safe Test-Send Controls",
    description:
      "Validate formatting and delivery with explicit test-mode safeguards before ever reaching out externally.",
  },
];

const STEPS = [
  {
    step: "01",
    title: "Upload your CV",
    description: "Drop in your PDF or DOCX resume to automatically extract skills, education, projects, and experience.",
  },
  {
    step: "02",
    title: "Review & refine profile",
    description: "Check the extracted fields, add missing skills, and save a clean candidate profile.",
  },
  {
    step: "03",
    title: "Discover matching founders",
    description: "Rank relevant startup founders, read their backgrounds, and understand why each startup fits you.",
  },
  {
    step: "04",
    title: "Draft & manage outreach",
    description: "Generate personalised cold emails, refine the copy, approve drafts, and track your pipeline.",
  },
];

export default function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activePreviewIdx, setActivePreviewIdx] = useState(0);
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const maxScroll = Math.max(doc.scrollHeight - window.innerHeight, 1);
      setScrollProgress(Math.min(100, Math.max(0, (window.scrollY / maxScroll) * 100)));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return undefined;

    const interval = setInterval(() => {
      setActivePreviewIdx((prev) => (prev === 0 ? 1 : 0));
    }, 4200);
    return () => clearInterval(interval);
  }, []);

  const activeFounder = PREVIEW_FOUNDERS[activePreviewIdx];

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Top Navigation */}
      <header
        className={`fr-anim-nav sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md transition-shadow duration-300 ${
          scrollProgress > 2 ? "shadow-sm shadow-slate-900/5" : ""
        }`}
      >
        {/* Subtle Scroll Progress Line */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 bottom-0 left-0 h-[2px] bg-transparent"
        >
          <div
            className="h-full bg-gradient-to-r from-blue-600 via-indigo-500 to-sky-500 transition-[width] duration-150 ease-out"
            style={{ width: `${scrollProgress}%` }}
          />
        </div>
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="focus:outline-none">
            <BrandLogo showSubtitle subtitle="Founder Discovery & Outreach" />
          </Link>

          <nav className="hidden items-center gap-8 md:flex" aria-label="Primary">
            <a
              href="#features"
              className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
            >
              How It Works
            </a>
            <a
              href="#about"
              className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
            >
              About
            </a>
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            <Link
              to="/upload"
              className="rounded-xl px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              Upload CV
            </Link>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition-all hover:bg-blue-700 active:scale-[0.98]"
            >
              Get Started
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="inline-flex items-center justify-center rounded-xl p-2 text-slate-600 hover:bg-slate-100 md:hidden"
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
            <div className="flex flex-col space-y-2">
              <a
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Features
              </a>
              <a
                href="#how-it-works"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                How It Works
              </a>
              <a
                href="#about"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                About
              </a>
              <div className="flex flex-col gap-2 border-t border-slate-100 pt-3">
                <Link
                  to="/upload"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-center text-sm font-medium text-slate-700"
                >
                  Upload CV
                </Link>
                <Link
                  to="/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-medium text-white"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200/80 bg-gradient-to-b from-slate-50/80 via-white to-white">
        <div
          aria-hidden="true"
          className="fr-hero-grid pointer-events-none absolute inset-0 opacity-75"
        />
        <div
          aria-hidden="true"
          className="fr-hero-orb pointer-events-none absolute -top-20 right-[8%] h-80 w-80 rounded-full bg-blue-500/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="fr-hero-orb-delayed pointer-events-none absolute top-32 -left-16 h-72 w-72 rounded-full bg-indigo-500/8 blur-3xl"
        />

        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-10">
            {/* Left Copy */}
            <div className="lg:col-span-6">
              <div className="fr-anim-up inline-flex items-center gap-2 rounded-full border border-blue-200/80 bg-blue-50/80 px-3 py-1 text-xs font-medium text-blue-700">
                <Sparkles className="h-3.5 w-3.5" />
                Built for Internship &amp; Early-Career Startup Outreach
              </div>

              <h1 className="fr-anim-up-delay-1 mt-5 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl lg:leading-[1.12]">
                Find the Right Founders.{" "}
                <span className="relative inline-block">
                  <span className="fr-text-gradient">Start Meaningful Conversations.</span>
                  <span
                    aria-hidden="true"
                    className="fr-underline-accent absolute right-0 -bottom-1 left-0 h-1 rounded-full bg-gradient-to-r from-blue-600/80 via-indigo-500/70 to-sky-500/70"
                  />
                </span>
              </h1>

              <p className="fr-anim-up-delay-2 mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                Discover relevant startup founders, understand their professional backgrounds and
                create personalised outreach emails — all from one platform.
              </p>

              <div className="fr-anim-up-delay-3 mt-8 flex flex-wrap items-center gap-3.5">
                <Link
                  to="/dashboard"
                  className="fr-btn-shine group inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 transition-all hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-md hover:shadow-blue-600/25 active:scale-[0.98]"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                </Link>
                <a
                  href="#features"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-700 shadow-xs transition-all hover:-translate-y-0.5 hover:border-slate-400 hover:bg-slate-50 active:scale-[0.98]"
                >
                  Explore Features
                </a>
              </div>

              <div className="fr-anim-up-delay-3 mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-blue-600" />
                  PDF &amp; DOCX CV Extraction
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-blue-600" />
                  Verified Founder Bios &amp; Emails
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-blue-600" />
                  Draft, Approve &amp; Test-Send Workflow
                </span>
              </div>
            </div>

            {/* Right Interactive Product Workspace Preview */}
            <div className="fr-anim-preview relative lg:col-span-6">
              <div className="fr-anim-float-subtle pointer-events-none absolute -top-3.5 right-5 z-10 hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-3 py-1 text-[11px] font-semibold text-emerald-700 shadow-md sm:inline-flex">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                Verified Founder Bio &amp; Email
              </div>
              <div className="fr-anim-float-delayed pointer-events-none absolute -bottom-3.5 left-5 z-10 hidden items-center gap-1.5 rounded-full border border-blue-200 bg-white px-3 py-1 text-[11px] font-semibold text-blue-700 shadow-md sm:inline-flex">
                <Sparkles className="h-3.5 w-3.5 text-blue-500" />
                Explainable Fit &amp; Ready Draft
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xl shadow-slate-200/60 transition-shadow duration-300 hover:shadow-2xl hover:shadow-blue-900/5 sm:p-5">
                {/* Window Chrome */}
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
                    <span className="ml-2 text-xs font-medium text-slate-400">
                      FounderReach Workspace
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                    Live Matching Ready
                  </span>
                </div>

                {/* Candidate Profile Summary */}
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-xs font-semibold text-white shadow-xs">
                        CV
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-slate-900">
                          Candidate Profile Selected
                        </p>
                        <p className="text-[11px] text-slate-500">
                          B.Tech Computer Science • Internship Track
                        </p>
                      </div>
                    </div>
                    <span className="rounded-md bg-white px-2 py-1 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
                      Profile Ready
                    </span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {CANDIDATE_SKILLS.map((skill) => {
                      const highlighted = skill.matchIdx === activePreviewIdx;
                      return (
                        <span
                          key={skill.label}
                          className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-all duration-300 ${
                            highlighted
                              ? "scale-[1.03] bg-blue-600 text-white shadow-xs"
                              : "bg-white text-slate-600 ring-1 ring-slate-200/80"
                          }`}
                        >
                          {skill.label}
                        </span>
                      );
                    })}
                  </div>
                </div>

                {/* Ranked Founder Cards */}
                <div className="mt-3.5 space-y-2.5">
                  {PREVIEW_FOUNDERS.map((item, idx) => {
                    const selected = idx === activePreviewIdx;
                    return (
                      <button
                        key={item.rank}
                        type="button"
                        onClick={() => setActivePreviewIdx(idx)}
                        className={`relative w-full overflow-hidden rounded-xl border p-3.5 text-left transition-all duration-300 ${
                          selected
                            ? "border-blue-300 bg-blue-50/40 shadow-xs ring-1 ring-blue-200/70"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        {selected && (
                          <span
                            key={`progress-${activePreviewIdx}`}
                            aria-hidden="true"
                            className="fr-anim-progress absolute top-0 right-0 left-0 h-0.5 bg-gradient-to-r from-blue-600 via-indigo-500 to-sky-500"
                          />
                        )}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-semibold transition-colors ${
                                selected
                                  ? "bg-blue-600 text-white"
                                  : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              #{item.rank}
                            </span>
                            <div>
                              <p className="text-sm font-semibold text-slate-900">{item.name}</p>
                              <p className="text-xs text-slate-500">
                                {item.role} • {item.company}
                              </p>
                            </div>
                          </div>
                          <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                            {item.industry}
                          </span>
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-slate-600">
                          <span className="font-medium text-slate-800">Why relevant: </span>
                          {item.reason}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Personalised Email Draft Preview */}
                <div
                  key={activePreviewIdx}
                  className="fr-anim-pop mt-3.5 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                    <div className="flex items-center gap-2">
                      <Mail className="h-3.5 w-3.5 text-blue-600" />
                      <span className="text-xs font-semibold text-slate-900">
                        Personalised Email Draft
                      </span>
                    </div>
                    <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                      Draft
                    </span>
                  </div>
                  <div className="mt-2.5 space-y-1.5 text-xs">
                    <p className="fr-anim-line-1 text-slate-500">
                      To:{" "}
                      <span className="font-medium text-slate-800">
                        {activeFounder.name} &lt;{activeFounder.email}&gt;
                      </span>
                    </p>
                    <p className="fr-anim-line-2 font-medium text-slate-900">
                      Subject: Tech Internship Inquiry — {activeFounder.company} (Python, ML)
                    </p>
                    <p className="fr-anim-line-3 line-clamp-2 leading-relaxed text-slate-600">
                      Hi {activeFounder.name.split(" ")[0]}, I&apos;ve been following{" "}
                      {activeFounder.company}&apos;s work closely and would love to contribute my
                      backend and machine learning project experience as an intern...
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold tracking-wider text-blue-600 uppercase">
            Platform Capabilities
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Everything you need for thoughtful founder outreach
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
            Designed to replace spreadsheets and generic cold templates with structured research,
            transparent relevance, and clean email management.
          </p>
        </Reveal>

        <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feat, idx) => {
            const Icon = feat.icon;
            return (
              <Reveal key={feat.title} variant="pop" delayMs={idx * 65} className="h-full">
                <div className="group h-full rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition-all duration-200 hover:-translate-y-1 hover:border-blue-200 hover:shadow-lg hover:shadow-blue-900/5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 transition-all duration-200 group-hover:scale-105 group-hover:bg-blue-600 group-hover:text-white">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-slate-900">{feat.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{feat.description}</p>
                </div>
              </Reveal>
            );
          })}
        </div>
      </section>

      {/* How It Works Section */}
      <section
        id="how-it-works"
        className="border-y border-slate-200/80 bg-slate-50/70 py-16 sm:py-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Reveal className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold tracking-wider text-blue-600 uppercase">
              How It Works
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              From CV upload to personalised draft in four clear steps
            </h2>
          </Reveal>

          <div className="relative mt-12">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-10 right-16 left-16 hidden h-px bg-gradient-to-r from-blue-200 via-indigo-300 to-sky-200 lg:block"
            />
            <div className="relative grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((item, idx) => (
                <Reveal key={item.step} variant="pop" delayMs={idx * 85} className="h-full">
                  <div className="group h-full rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition-all duration-200 hover:-translate-y-1 hover:border-blue-200 hover:shadow-md">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-xs font-bold text-blue-700 transition-all duration-200 group-hover:scale-105 group-hover:bg-blue-600 group-hover:text-white">
                      {item.step}
                    </span>
                    <h3 className="mt-4 text-base font-semibold text-slate-900">{item.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      {item.description}
                    </p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* About & Bottom CTA Section */}
      <section id="about" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <Reveal variant="pop">
          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-slate-50 via-white to-blue-50/60 p-8 shadow-sm sm:p-12">
            <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                  <Building2 className="h-3.5 w-3.5" />
                  About FounderReach
                </div>
                <h2 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                  Built for thoughtful internship &amp; early-career outreach
                </h2>
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
                  Finding the right startup founder shouldn&apos;t mean guessing email addresses or
                  sending mass generic messages. FounderReach brings together verified Indian
                  startup profiles, documented founder backgrounds, explainable matching, and an
                  integrated outreach editor so every conversation starts with genuine context.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 lg:col-span-4 lg:justify-end">
                <Link
                  to="/dashboard"
                  className="fr-btn-shine group inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-xs transition-all hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-md active:scale-[0.98]"
                >
                  Open Workspace
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                </Link>
                <Link
                  to="/upload"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition-all hover:-translate-y-0.5 hover:bg-slate-50 active:scale-[0.98]"
                >
                  <FileText className="h-4 w-4 text-blue-600" />
                  Upload CV
                </Link>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <BrandLogo size="sm" />
          <div className="flex flex-wrap items-center gap-6">
            <a href="#features" className="hover:text-slate-900">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-slate-900">
              How It Works
            </a>
            <Link to="/dashboard" className="hover:text-slate-900">
              Dashboard
            </Link>
            <Link to="/match" className="hover:text-slate-900">
              Find Founders
            </Link>
          </div>
          <p>FounderReach • AI-Powered Startup Outreach</p>
        </div>
      </footer>
    </div>
  );
}
