interface BrandIconProps {
  size?: number;
  className?: string;
}

/**
 * Adaptive in-app CyberNotes brand mark.
 * Geometry is sanitized from C:/CyberGems/_Branding/svg/cybernotes.svg
 * (hidden checklist layer omitted) and reads decoupled --brand-* CSS tokens.
 */
export default function BrandIcon({ size = 22, className }: BrandIconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 1400 1400"
      fillRule="evenodd"
      clipRule="evenodd"
      aria-hidden="true"
      focusable="false"
      style={{ display: 'block', flexShrink: 0 }}
    >
      <path
        fill="var(--brand-base, #11161f)"
        d="M823 36l42 74 317 0c42,0 81,14 109,41 10,9 24,30 31,43 7,15 13,41 13,62l0 852c0,78 -63,122 -119,179 -60,59 -92,112 -186,112l-808 0c-90,0 -159,-60 -159,-146l0 -994c0,-88 66,-149 152,-149l319 0 65 -74 224 0z"
      />
      <path
        fill="var(--brand-mid, #249bb3)"
        d="M1050 1305l-21 0 0 -154c0,-36 25,-60 46,-60l169 0c0,47 -40,73 -85,119 -19,19 -85,95 -109,95zm-112 -170l0 170 -732 0c-37,0 -53,-31 -53,-70l0 -986c0,-30 19,-63 47,-63l302 0c0,52 36,71 87,71l218 0c52,0 86,-19 88,-71l302 0c29,0 47,34 47,69l0 742 -147 0c-92,0 -159,64 -159,138zm-436 -1043l-287 0c-86,0 -152,62 -152,151l0 1008c0,87 69,148 159,148l807 0c93,0 125,-53 186,-114 56,-57 119,-102 119,-181l0 -864c0,-21 -7,-47 -13,-62 -7,-14 -21,-35 -31,-45 -29,-26 -67,-41 -109,-41 -87,0 -199,0 -286,0 -1,-33 -51,-65 -97,-65 -66,0 -133,0 -199,0 -60,1 -96,26 -97,65z"
      />
      <path
        fill="var(--brand-line, #e6e8ec)"
        d="M331 517c0,30 13,53 49,53l636 0c67,0 67,-94 0,-94l-636 0c-24,0 -49,17 -49,41z"
      />
      <path
        fill="var(--brand-line, #e6e8ec)"
        d="M331 746c0,28 21,47 40,47l654 0c54,0 54,-91 0,-91l-654 0c-16,0 -40,16 -40,44z"
      />
      <path
        fill="var(--brand-line, #e6e8ec)"
        d="M331 965c0,31 13,53 49,53l328 0c67,0 66,-63 39,-83 -10,-8 -20,-11 -36,-11l-327 0c-17,0 -27,3 -37,11 -8,6 -16,17 -16,30z"
      />
      <rect
        fill="var(--brand-base, #11161f)"
        x="583"
        y="91"
        width="230"
        height="104"
        rx="38"
        ry="38"
      />
    </svg>
  );
}
