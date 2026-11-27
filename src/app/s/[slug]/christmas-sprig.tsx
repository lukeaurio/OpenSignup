/** Decorative only: the signup's own heading stays the accessible title. */
export function ChristmasSprig() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 240 100"
      className="christmas-sprig mx-auto mb-5 h-24 w-56"
      fill="none"
    >
      <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2">
        <path d="M28 66c35 6 62-4 92-30 30 26 57 36 92 30M120 36v44" />
        <path d="m43 67-9-16m20 15-5-23m17 19-1-24m13 19 3-24m8 18 7-23m8 14 9-23m83 48 9-16m-20 15 5-23m-17 19 1-24m-13 19-3-24m-8 18-7-23m-8 14-9-23" />
        <path d="m42 67-8 9m21-10-6 14m18-18-3 15m15-20 1 16m9-22 5 15m102 1 8 9m-21-10 6 14m-18-18 3 15m-15-20-1 16m-9-22-5 15" />
      </g>
      <g fill="#a14d45">
        <circle cx="113" cy="40" r="4" />
        <circle cx="127" cy="40" r="4" />
        <circle cx="120" cy="48" r="4" />
      </g>
      <path
        d="M120 66c-29-22-30 14 0 4 30 10 29-26 0-4Zm-3 4-9 19m15-19 9 19"
        stroke="#a14d45"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <g fill="#aa8045">
        <path d="m25 23 2 6 6 2-6 2-2 6-2-6-6-2 6-2Zm190 0 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" />
        <circle cx="65" cy="19" r="2" />
        <circle cx="175" cy="19" r="2" />
      </g>
    </svg>
  );
}
