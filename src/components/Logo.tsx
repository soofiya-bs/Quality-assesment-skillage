export function Logo({ size = "md" }: { size?: "sm" | "md" }) {
  return (
    <span className={`logo logo-${size}`} aria-label="skillage">
      <span className="logo-mark" aria-hidden>
        <svg viewBox="0 0 24 24" width="100%" height="100%">
          <path d="M8 7l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="16.5" cy="7.5" r="1.6" fill="currentColor" />
        </svg>
      </span>
      <span className="logo-word">skillage</span>
    </span>
  );
}
