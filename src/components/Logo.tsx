export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect x="0.75" y="0.75" width="30.5" height="30.5" rx="6" fill="#132530" stroke="#2A4450" strokeWidth="1.5" />
      <path d="M8 9.5h18M8 16h18M8 22.5h18" stroke="#2A4450" strokeWidth="1" strokeLinecap="round" />
      <path d="M12.5 5.5v21" stroke="#FF7A7A" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="20.5" cy="9.5" r="2.6" fill="none" stroke="#A7B8BE" strokeWidth="1.4" />
      <circle cx="20.5" cy="16" r="2.6" fill="#F4D35E" />
      <circle cx="20.5" cy="22.5" r="2.6" fill="none" stroke="#A7B8BE" strokeWidth="1.4" />
    </svg>
  )
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="brand">
      <LogoMark size={compact ? 28 : 34} />
      <span>
        <span className="brand-word">Margin</span>
        {!compact && <span className="brand-sub">CBSE 11–12 tracker</span>}
      </span>
    </span>
  )
}
