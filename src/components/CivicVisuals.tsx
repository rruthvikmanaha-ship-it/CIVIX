/**
 * Minimal vector illustrations representing CIVIX digital citizen service
 * management, complaint routing, and verified community resolution.
 */

export function CivicHeroIllustration({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 360 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Subtle grid lattice */}
      <g stroke="#d5c9ea" strokeWidth="0.75" strokeDasharray="3 4" opacity="0.7">
        <line x1="20" y1="24" x2="340" y2="24" />
        <line x1="20" y1="64" x2="340" y2="64" />
        <line x1="20" y1="104" x2="340" y2="104" />
        <line x1="88" y1="8" x2="88" y2="120" />
        <line x1="184" y1="8" x2="184" y2="120" />
        <line x1="280" y1="8" x2="280" y2="120" />
      </g>

      {/* Connector pathways representing complaint routing */}
      <path
        d="M114 64 C138 64, 146 36, 170 36"
        stroke="#8d6fd9"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.6"
      />
      <path
        d="M114 64 C138 64, 146 64, 170 64"
        stroke="#5b32b8"
        strokeWidth="1.75"
        strokeLinecap="round"
        opacity="0.7"
      />
      <path
        d="M114 64 C138 64, 146 92, 170 92"
        stroke="#c04b8e"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.55"
      />
      <path
        d="M254 36 C272 36, 276 64, 294 64"
        stroke="#8d6fd9"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.5"
      />
      <path
        d="M254 64 L294 64"
        stroke="#5b32b8"
        strokeWidth="1.75"
        strokeLinecap="round"
        opacity="0.7"
      />
      <path
        d="M254 92 C272 92, 276 64, 294 64"
        stroke="#c04b8e"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.5"
      />

      {/* Left card: Citizen Service Intake */}
      <rect x="28" y="34" width="86" height="60" rx="8" fill="#ffffff" stroke="#d9cfec" />
      <rect x="40" y="46" width="22" height="22" rx="5" fill="#f1ecfb" />
      <path
        d="M46 57h10M51 52v10"
        stroke="#5b32b8"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <rect x="68" y="48" width="34" height="4.5" rx="2.25" fill="#322854" opacity="0.82" />
      <rect x="68" y="57" width="26" height="3.5" rx="1.75" fill="#8b82a8" opacity="0.7" />
      <rect x="40" y="76" width="62" height="4" rx="2" fill="#e6def5" />
      <rect x="40" y="76" width="44" height="4" rx="2" fill="#5b32b8" opacity="0.75" />

      {/* Center routing nodes: Departments & Review */}
      <rect x="170" y="24" width="84" height="24" rx="6" fill="#ffffff" stroke="#ddd3f0" />
      <circle cx="184" cy="36" r="4.5" fill="#efeaf9" stroke="#5b32b8" strokeWidth="1.25" />
      <rect x="194" y="33.5" width="46" height="5" rx="2.5" fill="#5f5580" opacity="0.75" />

      <rect x="170" y="52" width="84" height="24" rx="6" fill="#5b32b8" />
      <circle cx="184" cy="64" r="4.5" fill="#ffffff" opacity="0.95" />
      <path
        d="M182 64l1.4 1.4 2.8-2.8"
        stroke="#5b32b8"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="194" y="61.5" width="46" height="5" rx="2.5" fill="#ffffff" opacity="0.92" />

      <rect x="170" y="80" width="84" height="24" rx="6" fill="#ffffff" stroke="#efd4e5" />
      <circle cx="184" cy="92" r="4.5" fill="#fdf0f6" stroke="#be185d" strokeWidth="1.25" />
      <rect x="194" y="89.5" width="40" height="5" rx="2.5" fill="#8b456d" opacity="0.7" />

      {/* Right node: Verified Community Resolution */}
      <rect x="294" y="36" width="52" height="56" rx="10" fill="#ffffff" stroke="#cfe7d7" />
      <circle cx="320" cy="58" r="13" fill="#ecf7f0" stroke="#1a7a42" strokeWidth="1.5" />
      <path
        d="M314.5 58l3.7 3.7 7.3-7.4"
        stroke="#1a7a42"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="306" y="77" width="28" height="4" rx="2" fill="#1a7a42" opacity="0.55" />
    </svg>
  );
}

export function CivicSidebarGraphic({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 180 78"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Clean concentric service network lines */}
      <circle cx="90" cy="40" r="32" stroke="#d8ccec" strokeWidth="1" strokeDasharray="3 3" />
      <circle cx="90" cy="40" r="20" stroke="#cbbbe8" strokeWidth="1" />

      {/* Connecting spokes */}
      <line x1="42" y1="40" x2="70" y2="40" stroke="#8a6bd6" strokeWidth="1.25" opacity="0.7" />
      <line x1="110" y1="40" x2="138" y2="40" stroke="#c25293" strokeWidth="1.25" opacity="0.65" />
      <line x1="90" y1="10" x2="90" y2="20" stroke="#8a6bd6" strokeWidth="1.25" opacity="0.6" />
      <line x1="90" y1="60" x2="90" y2="70" stroke="#8a6bd6" strokeWidth="1.25" opacity="0.6" />

      {/* Central verified civic hub */}
      <rect x="75" y="25" width="30" height="30" rx="8" fill="#5b32b8" />
      <path
        d="M84 40l4 4 8-8.5"
        stroke="#ffffff"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Satellite citizen/department/field nodes */}
      <circle cx="38" cy="40" r="6" fill="#ffffff" stroke="#5b32b8" strokeWidth="1.5" />
      <circle cx="142" cy="40" r="6" fill="#ffffff" stroke="#be185d" strokeWidth="1.5" />
      <circle cx="90" cy="9" r="4" fill="#ffffff" stroke="#7c56d4" strokeWidth="1.35" />
      <circle cx="90" cy="71" r="4" fill="#ffffff" stroke="#1a7a42" strokeWidth="1.35" />
    </svg>
  );
}

export function CivicAuthIllustration({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 380 124"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {/* Background surface cards representing structured complaint workflow */}
      <rect x="8" y="16" width="110" height="92" rx="9" fill="#ffffff" stroke="#ded5ee" />
      <rect x="20" y="28" width="44" height="5" rx="2.5" fill="#5b32b8" opacity="0.85" />
      <rect x="20" y="39" width="76" height="4" rx="2" fill="#d8d0e8" />
      <rect x="20" y="48" width="60" height="4" rx="2" fill="#e6dff2" />
      <rect x="20" y="64" width="86" height="1" fill="#efeaf7" />
      <rect x="20" y="75" width="86" height="5" rx="2.5" fill="#f1ecfb" />
      <rect x="20" y="75" width="54" height="5" rx="2.5" fill="#5b32b8" opacity="0.7" />
      <rect x="20" y="88" width="40" height="4" rx="2" fill="#9a91b8" opacity="0.65" />

      <path d="M122 62h16" stroke="#7c56d4" strokeWidth="1.5" strokeDasharray="3 3" />

      {/* Middle: Departmental Dispatch */}
      <rect x="142" y="16" width="96" height="92" rx="9" fill="#ffffff" stroke="#ded5ee" />
      <rect x="154" y="28" width="72" height="18" rx="4" fill="#f6f2fc" />
      <circle cx="164" cy="37" r="3.5" fill="#5b32b8" />
      <rect x="172" y="34.5" width="42" height="5" rx="2.5" fill="#322854" opacity="0.75" />

      <rect x="154" y="53" width="72" height="18" rx="4" fill="#fdf2f7" />
      <circle cx="164" cy="62" r="3.5" fill="#be185d" />
      <rect x="172" y="59.5" width="38" height="5" rx="2.5" fill="#7c335a" opacity="0.75" />

      <rect x="154" y="78" width="72" height="18" rx="4" fill="#eef8f1" />
      <circle cx="164" cy="87" r="3.5" fill="#1a7a42" />
      <rect x="172" y="84.5" width="44" height="5" rx="2.5" fill="#166534" opacity="0.75" />

      <path d="M242 62h16" stroke="#1a7a42" strokeWidth="1.5" strokeDasharray="3 3" opacity="0.65" />

      {/* Right: Evidence & Feedback */}
      <rect x="262" y="16" width="110" height="92" rx="9" fill="#ffffff" stroke="#d5e9dc" />
      <circle cx="317" cy="48" r="16" fill="#ecf7f0" stroke="#1a7a42" strokeWidth="1.5" />
      <path
        d="M310.5 48l4.2 4.2 8.8-8.9"
        stroke="#1a7a42"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="282" y="75" width="70" height="5" rx="2.5" fill="#1f4d32" opacity="0.75" />
      <rect x="294" y="87" width="46" height="4" rx="2" fill="#82a891" opacity="0.75" />
    </svg>
  );
}
