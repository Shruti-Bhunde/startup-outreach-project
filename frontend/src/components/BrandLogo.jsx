export default function BrandLogo({ size = "md", showSubtitle = false, subtitle = "AI Founder Outreach" }) {
  const boxSize = size === "sm" ? "h-8 w-8 rounded-lg" : "h-9 w-9 rounded-xl";
  const textSize = size === "sm" ? "text-sm" : "text-base";

  return (
    <div className="inline-flex items-center gap-2.5">
      <div
        className={`flex ${boxSize} shrink-0 items-center justify-center bg-gradient-to-br from-blue-600 to-blue-700 text-white shadow-xs ring-1 ring-blue-700/20`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="h-4.5 w-4.5"
          aria-hidden="true"
        >
          <path
            d="M4 17L10.5 6L15 13L20 7"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="20" cy="7" r="2" fill="currentColor" />
        </svg>
      </div>
      <div className="leading-tight">
        <span className={`block font-semibold tracking-tight text-slate-900 ${textSize}`}>
          Founder<span className="text-blue-600">Reach</span>
        </span>
        {showSubtitle && (
          <span className="block text-[11px] font-medium text-slate-500">{subtitle}</span>
        )}
      </div>
    </div>
  );
}
