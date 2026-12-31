export type GestureIllustrationKind =
  | 'point'
  | 'pinch'
  | 'pinch_hold'
  | 'two_finger'
  | 'open_palm';

interface GestureIllustrationProps {
  readonly kind: GestureIllustrationKind;
  readonly className?: string;
}

/**
 * Clean inline SVG hand-position illustrations in the PlayCam palette.
 * Communicates natural hand posture immediately without technical jargon.
 */
export function GestureIllustration({ kind, className = 'w-14 h-14' }: GestureIllustrationProps) {
  switch (kind) {
    case 'point':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          {/* Motion target ring */}
          <circle cx="32" cy="12" r="7" stroke="#D8794D" strokeWidth="1.5" strokeDasharray="3 2.5" />
          <circle cx="32" cy="12" r="2.2" fill="#D8794D" />
          {/* Palm base */}
          <path
            d="M23 36C23 32.5 26 30 30 30H39C42.5 30 45 32.8 45 36.2V42C45 48.5 39.8 53 33.2 53C26.8 53 22 48.5 22 42.5V39C22 37.2 22.5 36 23 36Z"
            fill="#24231F"
            stroke="#F1EDE4"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {/* Extended index finger */}
          <rect
            x="28.5"
            y="14"
            width="6.5"
            height="19"
            rx="3.25"
            fill="#24231F"
            stroke="#D8794D"
            strokeWidth="1.8"
          />
          {/* Curled fingers */}
          <path
            d="M35 32C36.8 32 38.2 33.4 38.2 35.2V37.5M38.2 33.2C40 33.2 41.4 34.6 41.4 36.4V38.2M41.4 34.5C43 34.5 44.3 35.8 44.3 37.4V39"
            stroke="#8B927E"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          {/* Tucked thumb */}
          <path
            d="M22.5 42C19.5 40 19.5 36.2 22.5 35.2L29 36.8"
            stroke="#F1EDE4"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'pinch':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          {/* Click contact burst */}
          <circle cx="24" cy="21" r="8" stroke="#C6D47B" strokeWidth="1.3" strokeOpacity="0.65" />
          <circle cx="24" cy="21" r="3" fill="#C6D47B" />
          {/* Palm base */}
          <path
            d="M25 36C25 32 28.5 29.5 33 29.5H40C44 29.5 47 32.5 47 36.5V43C47 49 41.8 53 35.5 53C29.5 53 25 48.5 25 43V36Z"
            fill="#24231F"
            stroke="#F1EDE4"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {/* Curved index finger meeting thumb */}
          <path
            d="M32 30C31.5 23 28.2 19 24.5 20.5"
            stroke="#D8794D"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M32 30C31.5 23 28.2 19 24.5 20.5"
            stroke="#171715"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeOpacity="0.2"
          />
          {/* Curved thumb meeting index */}
          <path
            d="M25.5 40C20.8 36 18.8 27 23.8 22"
            stroke="#F1EDE4"
            strokeWidth="5"
            strokeLinecap="round"
          />
          {/* Other fingers curled gently */}
          <path
            d="M37 29.5C37 23.5 39 21 41.2 21.5M42.2 31C42.5 26 44.5 24 46.5 24.8"
            stroke="#8B927E"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'pinch_hold':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          {/* Drag direction arrows */}
          <path
            d="M40 16H52M52 16L48 12M52 16L48 20"
            stroke="#C6D47B"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M17 16H8M8 16L12 12M8 16L12 20"
            stroke="#8B927E"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Held contact */}
          <circle cx="24" cy="24" r="6" fill="#C6D47B" fillOpacity="0.2" stroke="#C6D47B" strokeWidth="1.5" />
          <circle cx="24" cy="24" r="2.6" fill="#C6D47B" />
          {/* Palm */}
          <path
            d="M25 38C25 34.5 28.5 32 33 32H40C43.5 32 46.5 34.8 46.5 38.2V44C46.5 49.5 41.5 53.5 35.5 53.5C29.5 53.5 25 49.5 25 44V38Z"
            fill="#24231F"
            stroke="#F1EDE4"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M32 32.5C31.5 26 28.2 22.2 24.6 23.6"
            stroke="#D8794D"
            strokeWidth="4.8"
            strokeLinecap="round"
          />
          <path
            d="M25.5 41.5C21 37.5 19.2 29.8 23.8 25"
            stroke="#F1EDE4"
            strokeWidth="4.8"
            strokeLinecap="round"
          />
          <path
            d="M37 32C37.2 26.8 39 24.5 41 25M42 33.5C42.4 29 44 27.2 46 27.8"
            stroke="#8B927E"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'two_finger':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          {/* Vertical scroll arrows */}
          <path
            d="M50 18V46M50 18L46.5 21.5M50 18L53.5 21.5M50 46L46.5 42.5M50 46L53.5 42.5"
            stroke="#C6D47B"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Palm */}
          <path
            d="M18 37C18 33 21 30.5 25 30.5H34C38 30.5 40.5 33.2 40.5 36.8V43C40.5 49 35.5 53 29.2 53C23 53 18 48.8 18 43V37Z"
            fill="#24231F"
            stroke="#F1EDE4"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {/* Index finger */}
          <rect
            x="21.5"
            y="12"
            width="6"
            height="21"
            rx="3"
            fill="#24231F"
            stroke="#D8794D"
            strokeWidth="1.7"
          />
          {/* Middle finger */}
          <rect
            x="29.5"
            y="11"
            width="6"
            height="22"
            rx="3"
            fill="#24231F"
            stroke="#D8794D"
            strokeWidth="1.7"
          />
          {/* Curled ring/pinky */}
          <path
            d="M36 33.5C37.8 33.5 39 34.8 39 36.5V39M38.5 35.2C39.8 35.2 40.8 36.3 40.8 37.8V40"
            stroke="#8B927E"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          {/* Thumb across */}
          <path
            d="M18.5 41.5C15.5 39 16 35.5 19.2 35L25 36.8"
            stroke="#F1EDE4"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'open_palm':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          {/* Palm */}
          <path
            d="M20 35C20 31.8 22.8 29.5 26 29.5H38C41.5 29.5 44 32 44 35.5V42.5C44 48.8 38.8 53 32 53C25.2 53 20 48.8 20 42.5V35Z"
            fill="#24231F"
            stroke="#F1EDE4"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {/* 4 Extended fingers */}
          <rect x="21.5" y="16" width="4.8" height="16" rx="2.4" fill="#24231F" stroke="#C6D47B" strokeWidth="1.5" />
          <rect x="27.5" y="11" width="5" height="21" rx="2.5" fill="#24231F" stroke="#C6D47B" strokeWidth="1.5" />
          <rect x="33.8" y="13" width="4.9" height="19" rx="2.45" fill="#24231F" stroke="#C6D47B" strokeWidth="1.5" />
          <rect x="39.8" y="19" width="4.6" height="15" rx="2.3" fill="#24231F" stroke="#C6D47B" strokeWidth="1.5" />
          {/* Extended thumb */}
          <path
            d="M20.5 42L12.5 34C11.3 32.8 11.4 30.8 12.7 29.8C14 28.8 15.8 29 16.9 30.3L21 35"
            fill="#24231F"
            stroke="#C6D47B"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}
