interface BrandMarkProps {
  inverted?: boolean;
  onClick?: () => void;
}

export function BrandMark({ inverted = false, onClick }: BrandMarkProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C9A227]"
      aria-label="CERTI — Página Inicial"
    >
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1"
          y="1"
          width="30"
          height="30"
          rx="4"
          fill={inverted ? '#FFFFFF' : '#0A2540'}
          stroke="#C9A227"
          strokeWidth="1.5"
        />
        <path
          d="M10 9.5H22V12.5H13.5V19.5H22V22.5H10V9.5Z"
          fill={inverted ? '#0A2540' : '#FFFFFF'}
        />
        <rect x="17" y="14.5" width="5" height="3" fill="#C9A227" />
      </svg>
      <span
        className={`font-display text-xl font-bold tracking-tight ${
          inverted ? 'text-white' : 'text-[#0A2540]'
        }`}
      >
        CERTI
      </span>
    </button>
  );
}
