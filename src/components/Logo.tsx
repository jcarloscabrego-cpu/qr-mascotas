export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-bold tracking-tight ${className}`}>
      <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="#5fb89a" />
        <g fill="#0b2545">
          <circle cx="11" cy="11" r="3" />
          <circle cx="21" cy="11" r="3" />
          <circle cx="7.5" cy="17" r="2.5" />
          <circle cx="24.5" cy="17" r="2.5" />
          <path d="M16 15c-4 0-7.5 4.6-7.5 7.6 0 2 1.6 3 3.4 3 1.6 0 2.6-.8 4.1-.8s2.5.8 4.1.8c1.8 0 3.4-1 3.4-3C23.5 19.6 20 15 16 15z" />
        </g>
      </svg>
      <span>QR Mascotas</span>
    </span>
  );
}
