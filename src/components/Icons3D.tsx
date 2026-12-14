/**
 * Lightweight inline 3D glossy SVG miniature icons inspired by Kala Tactile 3D design.
 */

export function CalendarSun3DIcon({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id="kala-cal-bg" x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2D3832" />
          <stop offset="100%" stopColor="#141816" />
        </linearGradient>
        <linearGradient id="kala-cal-top" x1="4" y1="5" x2="28" y2="12" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#5EEAD4" />
          <stop offset="100%" stopColor="#4ADE80" />
        </linearGradient>
        <radialGradient id="kala-sun-glow" cx="50%" cy="40%" r="50%">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="100%" stopColor="#F59E0B" />
        </radialGradient>
      </defs>
      <rect x="3" y="5" width="26" height="23" rx="7" fill="url(#kala-cal-bg)" stroke="#37433C" strokeWidth="1" />
      <path d="M3 12C3 8.13401 6.13401 5 10 5H22C25.866 5 29 8.13401 29 12V13H3V12Z" fill="url(#kala-cal-top)" />
      <circle cx="16" cy="20" r="4.5" fill="url(#kala-sun-glow)" />
      <circle cx="14.5" cy="18.5" r="1.2" fill="#FFFFFF" fillOpacity="0.65" />
    </svg>
  );
}

export function CourseBookClock3DIcon({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 56 56" fill="none" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id="kala-book-cover" x1="8" y1="14" x2="42" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#065F46" />
        </linearGradient>
        <linearGradient id="kala-book-pages" x1="12" y1="36" x2="40" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E2E8F0" />
          <stop offset="100%" stopColor="#94A3B8" />
        </linearGradient>
        <radialGradient id="kala-clock-orb" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#A7F3D0" />
          <stop offset="45%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#064E3B" />
        </radialGradient>
      </defs>
      <rect x="8" y="20" width="32" height="26" rx="6" transform="rotate(-8 8 20)" fill="url(#kala-book-cover)" stroke="#6EE7B7" strokeOpacity="0.4" strokeWidth="1" />
      <rect x="11" y="37" width="27" height="6" rx="2.5" transform="rotate(-8 11 37)" fill="url(#kala-book-pages)" />
      <circle cx="37" cy="21" r="13" fill="url(#kala-clock-orb)" stroke="#A7F3D0" strokeOpacity="0.55" strokeWidth="1" />
      <circle cx="33" cy="16" r="3" fill="#FFFFFF" fillOpacity="0.35" />
      <path d="M37 15V21.5L41.5 23.5" stroke="#0A0C0B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function RoutineSpark3DIcon({ size = 48 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 56 56" fill="none" aria-hidden="true" className="shrink-0">
      <defs>
        <radialGradient id="kala-routine-orb" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#BFDBFE" />
          <stop offset="50%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </radialGradient>
      </defs>
      <rect x="8" y="10" width="40" height="36" rx="12" fill="#131F33" stroke="#60A5FA" strokeOpacity="0.35" />
      <circle cx="28" cy="28" r="12" fill="url(#kala-routine-orb)" />
      <path d="M29.5 19.5L22.5 29H28L26.5 36.5L33.5 27H28L29.5 19.5Z" fill="#EFF6FF" />
    </svg>
  );
}

export function StreakFlame3DIcon({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id="kala-bolt-3d" x1="8" y1="3" x2="24" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="50%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="28" height="28" rx="9" fill="#1F1B12" stroke="#FBBF24" strokeOpacity="0.35" />
      <path d="M17.5 6L10 17.5H16L14.5 26L22 14.5H16L17.5 6Z" fill="url(#kala-bolt-3d)" />
    </svg>
  );
}

export function TargetCheck3DIcon({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
      <defs>
        <radialGradient id="kala-target-3d" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#A7F3D0" />
          <stop offset="60%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#065F46" />
        </radialGradient>
      </defs>
      <rect x="2" y="2" width="28" height="28" rx="9" fill="#11221B" stroke="#4ADE80" strokeOpacity="0.35" />
      <circle cx="16" cy="16" r="8" fill="url(#kala-target-3d)" />
      <path d="M12.8 16.2L15 18.4L19.5 13.8" stroke="#0A0C0B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function UrgentPin3DIcon({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
      <defs>
        <radialGradient id="kala-coral-3d" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FECDD3" />
          <stop offset="55%" stopColor="#FB7185" />
          <stop offset="100%" stopColor="#9F1239" />
        </radialGradient>
      </defs>
      <rect x="2" y="2" width="28" height="28" rx="9" fill="#261418" stroke="#FB7185" strokeOpacity="0.35" />
      <circle cx="16" cy="16" r="7.5" fill="url(#kala-coral-3d)" />
      <path d="M16 12.5V16.5" stroke="#0A0C0B" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="16" cy="19.5" r="1.2" fill="#0A0C0B" />
    </svg>
  );
}

export function WarningFolder3DIcon({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id="kala-amber-3d" x1="8" y1="10" x2="24" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="55%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#92400E" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="28" height="28" rx="9" fill="#231D11" stroke="#FBBF24" strokeOpacity="0.35" />
      <path d="M8 12C8 10.8954 8.89543 10 10 10H13.5L15.5 12H22C23.1046 12 24 12.8954 24 14V20C24 21.1046 23.1046 22 22 22H10C8.89543 22 8 21.1046 8 20V12Z" fill="url(#kala-amber-3d)" />
    </svg>
  );
}

export function SafeTask3DIcon({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id="kala-safe-3d" x1="8" y1="8" x2="24" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A7F3D0" />
          <stop offset="100%" stopColor="#10B981" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="28" height="28" rx="9" fill="#11221B" stroke="#4ADE80" strokeOpacity="0.3" />
      <rect x="9" y="9" width="14" height="14" rx="4" fill="url(#kala-safe-3d)" />
      <path d="M13 16L15.2 18.2L19.5 13.8" stroke="#0A0C0B" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
