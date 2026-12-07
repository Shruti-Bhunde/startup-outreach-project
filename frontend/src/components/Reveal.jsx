import { useEffect, useRef, useState } from "react";

/**
 * Lightweight IntersectionObserver scroll-reveal wrapper.
 * Falls back immediately to visible when `prefers-reduced-motion: reduce` is active.
 */
export default function Reveal({
  children,
  className = "",
  delayMs = 0,
  variant = "up",
}) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(() => {
    if (typeof window === "undefined") return true;
    return Boolean(
      window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  });

  useEffect(() => {
    if (visible) return undefined;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.unobserve(entry.target);
            break;
          }
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -32px 0px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  const hiddenClass =
    variant === "pop"
      ? "opacity-0 translate-y-4 scale-[0.96]"
      : "opacity-0 translate-y-5";
  const shownClass =
    variant === "pop"
      ? "opacity-100 translate-y-0 scale-100"
      : "opacity-100 translate-y-0";

  return (
    <div
      ref={ref}
      style={delayMs ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={`transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform ${
        visible ? shownClass : hiddenClass
      } ${className}`}
    >
      {children}
    </div>
  );
}
