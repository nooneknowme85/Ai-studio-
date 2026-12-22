import { GameMode } from '../types/game';

interface GameModeLogoProps {
  mode: GameMode;
  active?: boolean;
  className?: string;
}

export function GameModeLogo({ mode, active = false, className = 'w-11 h-11' }: GameModeLogoProps) {
  switch (mode) {
    case 'boss':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`boss-gold-${active ? 'a' : 'i'}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffe59e" />
              <stop offset="55%" stopColor="#d99b26" />
              <stop offset="100%" stopColor="#8d5d0c" />
            </linearGradient>
          </defs>
          {/* Heater Shield */}
          <path
            d="M24 6 L39 12 V23 C39 32.5 32.4 39.5 24 43 C15.6 39.5 9 32.5 9 23 V12 Z"
            fill={active ? '#1a202c' : '#131822'}
            stroke={`url(#boss-gold-${active ? 'a' : 'i'})`}
            strokeWidth="2.2"
          />
          {/* Inner Shield Rim */}
          <path
            d="M24 10 L35 14.5 V23 C35 30 30 35.5 24 38.5 C18 35.5 13 30 13 23 V14.5 Z"
            fill="none"
            stroke="#f0b949"
            strokeOpacity="0.32"
            strokeWidth="1"
          />
          {/* Central Greatsword */}
          <path d="M24 8 L27 25 L24 35 L21 25 Z" fill={`url(#boss-gold-${active ? 'a' : 'i'})`} />
          <path d="M16.5 25.5 H31.5" stroke="#fff3cf" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="24" cy="25.5" r="2.6" fill="#d94844" stroke="#ffe59e" strokeWidth="1" />
        </svg>
      );

    case 'range':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <defs>
            <radialGradient id={`range-orb-${active ? 'a' : 'i'}`} cx="38%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#d9fff0" />
              <stop offset="50%" stopColor="#48c78e" />
              <stop offset="100%" stopColor="#1b6b49" />
            </radialGradient>
          </defs>
          {/* Outer Target Rings */}
          <circle
            cx="24"
            cy="24"
            r="17"
            fill={active ? '#12221c' : '#111a18'}
            stroke="#34a876"
            strokeWidth="2"
            strokeOpacity="0.85"
          />
          <circle
            cx="24"
            cy="24"
            r="11.5"
            fill="none"
            stroke="#7ce8b6"
            strokeWidth="1.4"
            strokeDasharray="4 3"
            strokeOpacity="0.7"
          />
          {/* Sight Crosshairs */}
          <line x1="24" y1="4" x2="24" y2="11" stroke="#f0b949" strokeWidth="2" strokeLinecap="round" />
          <line x1="24" y1="37" x2="24" y2="44" stroke="#f0b949" strokeWidth="2" strokeLinecap="round" />
          <line x1="4" y1="24" x2="11" y2="24" stroke="#f0b949" strokeWidth="2" strokeLinecap="round" />
          <line x1="37" y1="24" x2="44" y2="24" stroke="#f0b949" strokeWidth="2" strokeLinecap="round" />
          {/* Glowing Arcane Sling Orb */}
          <circle cx="24" cy="24" r="6" fill={`url(#range-orb-${active ? 'a' : 'i'})`} />
          <circle cx="22.2" cy="22" r="1.7" fill="#ffffff" fillOpacity="0.8" />
        </svg>
      );

    case 'vault':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`vault-brass-${active ? 'a' : 'i'}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffe49e" />
              <stop offset="50%" stopColor="#c78a28" />
              <stop offset="100%" stopColor="#7a4f10" />
            </linearGradient>
          </defs>
          {/* Vault Wheel & Bolts */}
          <circle
            cx="24"
            cy="24"
            r="16.5"
            fill={active ? '#1d1a14' : '#161513'}
            stroke={`url(#vault-brass-${active ? 'a' : 'i'})`}
            strokeWidth="3"
          />
          <circle cx="24" cy="24" r="11" fill="#101319" stroke="#f0b949" strokeOpacity="0.4" strokeWidth="1.2" />
          {/* Radial Spoke Handles */}
          <line x1="24" y1="6" x2="24" y2="13" stroke="#f0b949" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="24" y1="35" x2="24" y2="42" stroke="#f0b949" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="6" y1="24" x2="13" y2="24" stroke="#f0b949" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="35" y1="24" x2="42" y2="24" stroke="#f0b949" strokeWidth="2.4" strokeLinecap="round" />
          {/* Glowing Keyhole Core */}
          <circle cx="24" cy="21.5" r="3.4" fill="#f0b949" />
          <path d="M22.2 23.5 L25.8 23.5 L26.6 31 H21.4 Z" fill="#f0b949" />
        </svg>
      );

    case 'defuse':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          {/* Housing Plate */}
          <rect
            x="6"
            y="8"
            width="36"
            height="32"
            rx="8"
            fill={active ? '#1b161b' : '#14151c'}
            stroke="#5a4552"
            strokeWidth="1.6"
          />
          {/* Braided Wires */}
          <path d="M9 17 C16 17, 19 15, 22 16.5" fill="none" stroke="#e85854" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M27 17 C31 18, 34 17, 39 17" fill="none" stroke="#e85854" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M9 24 C18 22, 30 26, 39 24" fill="none" stroke="#f0b949" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M9 31 C18 33, 30 29, 39 31" fill="none" stroke="#48c78e" strokeWidth="2.8" strokeLinecap="round" />
          {/* Brass Cutter Blades & Spark */}
          <path d="M20 11 L26 21 M28 11 L22 21" stroke="#ffe194" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="24.5" cy="16.5" r="2.2" fill="#8df0ff" />
        </svg>
      );

    case 'forge':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`forge-amber-${active ? 'a' : 'i'}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffe79e" />
              <stop offset="52%" stopColor="#f09b28" />
              <stop offset="100%" stopColor="#9c480f" />
            </linearGradient>
          </defs>
          {/* Glow Halo */}
          <circle cx="24" cy="24" r="18" fill={active ? '#24170f' : '#181414'} stroke="#d97b26" strokeOpacity="0.45" strokeWidth="1.6" />
          {/* Smithing Hammer (angled strike) */}
          <path d="M28 10 L35 17 L29 22 L22 15 Z" fill={`url(#forge-amber-${active ? 'a' : 'i'})`} stroke="#fff2cf" strokeWidth="1" />
          <path d="M25.5 18.5 L15 29" stroke="#d9c098" strokeWidth="2.8" strokeLinecap="round" />
          {/* Anvil Pedestal */}
          <path
            d="M11 27 H36 L33 32 H28 L30 37 H18 L20 32 H15 Z"
            fill="#2c3340"
            stroke="#f0b949"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {/* Molten Rune Sparks */}
          <circle cx="25" cy="23.5" r="2.2" fill="#fff4b8" />
          <circle cx="19.5" cy="20" r="1.4" fill="#ff9f43" />
          <circle cx="32.5" cy="22" r="1.3" fill="#ffd26a" />
        </svg>
      );

    case 'snakes':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`snake-gold-${active ? 'a' : 'i'}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffe59e" />
              <stop offset="100%" stopColor="#c78a22" />
            </linearGradient>
          </defs>
          {/* Temple Medallion */}
          <circle
            cx="24"
            cy="24"
            r="18"
            fill={active ? '#14221d' : '#12181c'}
            stroke="#369d6f"
            strokeOpacity="0.65"
            strokeWidth="1.6"
          />
          {/* Golden Ladder Rails & Rungs */}
          <line x1="15" y1="36" x2="21" y2="11" stroke={`url(#snake-gold-${active ? 'a' : 'i'})`} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="23" y1="37" x2="29" y2="12" stroke={`url(#snake-gold-${active ? 'a' : 'i'})`} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="16.5" y1="31" x2="24" y2="32" stroke="#ffe59e" strokeWidth="1.6" strokeLinecap="round" />
          <line x1="18" y1="24" x2="25.5" y2="25" stroke="#ffe59e" strokeWidth="1.6" strokeLinecap="round" />
          <line x1="19.8" y1="17" x2="27.2" y2="18" stroke="#ffe59e" strokeWidth="1.6" strokeLinecap="round" />
          {/* Coiled Emerald Serpent */}
          <path
            d="M 33 14 C 37 18, 25 22, 31 27 C 36 31, 29 36, 25 35"
            fill="none"
            stroke="#4cd495"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <circle cx="32.5" cy="13.5" r="2.8" fill="#5ee0a4" stroke="#11241c" strokeWidth="0.9" />
          <circle cx="33.4" cy="12.8" r="0.8" fill="#fff5be" />
        </svg>
      );

    case 'brew':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`brew-liquid-${active ? 'a' : 'i'}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#9cffd4" />
              <stop offset="55%" stopColor="#35c48b" />
              <stop offset="100%" stopColor="#16694a" />
            </linearGradient>
          </defs>
          {/* Apothecary Medallion */}
          <circle
            cx="24"
            cy="24"
            r="18"
            fill={active ? '#12211d' : '#11181c'}
            stroke="#42b886"
            strokeOpacity="0.6"
            strokeWidth="1.6"
          />
          {/* Flask Cork & Brass Neck */}
          <rect x="20.5" y="9" width="7" height="4" rx="1.2" fill="#d99b26" />
          <rect x="19" y="13" width="10" height="3.2" rx="1.4" fill="#ffe59e" />
          {/* Glass Flask Body */}
          <path
            d="M21 16.2 V21.2 L13 33.5 C11.8 35.4 13.1 38 15.4 38 H32.6 C34.9 38 36.2 35.4 35 33.5 L27 21.2 V16.2 Z"
            fill="#142329"
            stroke="#dbe8ec"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Swirling Emerald Elixir */}
          <path
            d="M15.4 30.2 L13.8 33.2 C12.9 34.9 14.1 36.8 15.8 36.8 H32.2 C33.9 36.8 35.1 34.9 34.2 33.2 L32.6 30.2 C28.2 28.4 19.8 32 15.4 30.2 Z"
            fill={`url(#brew-liquid-${active ? 'a' : 'i'})`}
          />
          {/* Bubbles & Star Spark */}
          <circle cx="20" cy="33.2" r="1.4" fill="#e8fff5" />
          <circle cx="26.5" cy="31.5" r="1.1" fill="#ffe59e" />
          <circle cx="23.5" cy="24.5" r="1.3" fill="#ffe59e" />
        </svg>
      );

    case 'slice':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          {/* Orchard Medallion */}
          <circle
            cx="24"
            cy="24"
            r="18"
            fill={active ? '#241815' : '#181415'}
            stroke="#eb6c5d"
            strokeOpacity="0.6"
            strokeWidth="1.6"
          />
          {/* Sliced Watermelon / Citrus Halves */}
          <path
            d="M11 26 A13 13 0 0 0 33 34 Z"
            fill="#e85854"
            stroke="#3bb373"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <circle cx="19" cy="29.5" r="1.1" fill="#1e1b17" />
          <circle cx="23.5" cy="31.5" r="1.1" fill="#1e1b17" />
          <circle cx="26.5" cy="29" r="1.1" fill="#1e1b17" />
          {/* Gleaming Chef Knife Cutting Diagonal */}
          <path
            d="M13 33 L32 14 L36 18 L21 31 Z"
            fill="#e9f2f7"
            stroke="#ffe59e"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <path d="M32 14 L38 8 L40.5 10.5 L34.5 16.5 Z" fill="#8b5a2b" stroke="#f0b949" strokeWidth="1" />
          {/* Golden Cut Flash */}
          <path d="M10 36 L39 9" stroke="#ffe59e" strokeWidth="1.8" strokeLinecap="round" strokeOpacity="0.85" />
        </svg>
      );

    case 'dash':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`dash-gold-${active ? 'a' : 'i'}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffe59e" />
              <stop offset="55%" stopColor="#e59c24" />
              <stop offset="100%" stopColor="#8c540b" />
            </linearGradient>
          </defs>
          {/* Canyon Track Medallion */}
          <circle
            cx="24"
            cy="24"
            r="18"
            fill={active ? '#1d1914' : '#151417'}
            stroke="#f0b949"
            strokeOpacity="0.58"
            strokeWidth="1.6"
          />
          {/* Perspective Viaduct Rails */}
          <line x1="11" y1="37" x2="20" y2="13" stroke="#d9b26f" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="37" y1="37" x2="28" y2="13" stroke="#d9b26f" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="18" y1="18" x2="30" y2="18" stroke="#997748" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="15.5" y1="25" x2="32.5" y2="25" stroke="#997748" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="13" y1="32" x2="35" y2="32" stroke="#997748" strokeWidth="2" strokeLinecap="round" />
          {/* Armored Minecart & Glowing Relic */}
          <path
            d="M15 21 H33 L30.5 31 H17.5 Z"
            fill={`url(#dash-gold-${active ? 'a' : 'i'})`}
            stroke="#fff2cf"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <polygon points="24,14 28.5,20 19.5,20" fill="#6bf0ff" stroke="#d9fbff" strokeWidth="1" />
          <circle cx="19" cy="33" r="2.3" fill="#2b3342" stroke="#ffe59e" strokeWidth="1.2" />
          <circle cx="29" cy="33" r="2.3" fill="#2b3342" stroke="#ffe59e" strokeWidth="1.2" />
        </svg>
      );

    case 'siege':
      return (
        <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
          <defs>
            <linearGradient id={`siege-stone-${active ? 'a' : 'i'}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#334155" />
            </linearGradient>
          </defs>
          {/* Bastion Medallion */}
          <circle
            cx="24"
            cy="24"
            r="18"
            fill={active ? '#141c29' : '#121620'}
            stroke="#60a5fa"
            strokeOpacity="0.62"
            strokeWidth="1.6"
          />
          {/* Turret Parapet & Battlements */}
          <path
            d="M13 18 H18 V21 H21.5 V18 H26.5 V21 H30 V18 H35 V25 L32.5 37 H15.5 L13 25 Z"
            fill={`url(#siege-stone-${active ? 'a' : 'i'})`}
            stroke="#e2e8f0"
            strokeOpacity="0.5"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Arcane Cannon Barrel & Gem Core */}
          <path d="M24 10 L27.5 19 H20.5 Z" fill="#f0b949" stroke="#fff4cc" strokeWidth="1.1" strokeLinejoin="round" />
          <circle cx="24" cy="27.5" r="4.2" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.4" />
          <circle cx="24" cy="27.5" r="1.7" fill="#ffffff" />
        </svg>
      );
  }
}
