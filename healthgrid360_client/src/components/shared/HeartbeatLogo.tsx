type HeartbeatLogoProps = {
  className: string;
};

export function HeartbeatLogo({ className }: HeartbeatLogoProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={`${className} overflow-visible`}
      aria-hidden="true"
    >
      <circle
        className="healthgrid-heart-ripple"
        cx="32"
        cy="32"
        r="21"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <g className="healthgrid-heart-beat">
        <path
          d="M32 53C27 49 12 39 12 26C12 14 26 11 32 22C38 11 52 14 52 26C52 39 37 49 32 53Z"
          fill="var(--surface)"
          stroke="currentColor"
          strokeLinejoin="round"
          strokeWidth="2.5"
        />
        <path
          className="healthgrid-heart-pulse"
          d="M13 32H23L27 24L34 41L40 28L43 32H51"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2.5"
        />
      </g>
    </svg>
  );
}
