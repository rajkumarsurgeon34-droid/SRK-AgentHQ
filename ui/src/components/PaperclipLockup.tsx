import type { SVGProps } from "react";

interface PaperclipLockupProps extends Omit<SVGProps<SVGSVGElement>, "children"> {
  decorative?: boolean;
  title?: string;
}

/** SRK AgentHQ hub mark: three agents linked to one HQ node, drawn in currentColor. */
function SrkMarkShapes() {
  return (
    <g>
      <rect x="0" y="0" width="32" height="32" rx="8" fill="currentColor" />
      <g stroke="var(--background, #18181b)" strokeWidth="1.6" strokeLinecap="round">
        <line x1="16" y1="11" x2="9" y2="7" />
        <line x1="16" y1="11" x2="23" y2="7" />
        <line x1="16" y1="11" x2="16" y2="5.5" />
      </g>
      <g fill="var(--background, #18181b)">
        <circle cx="9" cy="7" r="1.9" />
        <circle cx="23" cy="7" r="1.9" />
        <circle cx="16" cy="5" r="1.9" />
        <text x="16" y="25" textAnchor="middle" fontFamily="inherit" fontWeight="800" fontSize="11" letterSpacing="-0.3">SRK</text>
      </g>
    </g>
  );
}

/**
 * The SRK AgentHQ lockup — mark plus wordmark. Fills follow `currentColor`
 * so it works on light and dark themes. Size with a height class (`h-5 w-auto`).
 */
export function PaperclipLockup({
  decorative = false,
  title = "SRK AgentHQ",
  className,
  ...rest
}: PaperclipLockupProps) {
  return (
    <svg
      {...rest}
      className={className}
      viewBox="0 0 174 32"
      fill="currentColor"
      role={decorative ? undefined : "img"}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : title}
      focusable="false"
    >
      <SrkMarkShapes />
      <text x="40" y="23" fontFamily="inherit" fontWeight="700" fontSize="19" letterSpacing="-0.4">
        SRK AgentHQ
      </text>
    </svg>
  );
}

/** The mark alone. */
export function PaperclipMark({
  decorative = false,
  title = "SRK AgentHQ",
  className,
  ...rest
}: PaperclipLockupProps) {
  return (
    <svg
      {...rest}
      className={className}
      viewBox="0 0 32 32"
      fill="currentColor"
      role={decorative ? undefined : "img"}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : title}
      focusable="false"
    >
      <SrkMarkShapes />
    </svg>
  );
}
