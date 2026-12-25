/** Logo Uxilyse : un U au bras décalé, terminé par un point d'accent. */
export function LumenMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M7 6v7.5a5 5 0 0 0 10 0v-3"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="17" cy="6" r="1.75" fill="var(--color-accent, currentColor)" />
    </svg>
  );
}

/** Mot « Uxilyse » aux angles légèrement arrondis, pour s'accorder au trait arrondi du symbole. */
function LumenWordmark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 142 56"
      role="img"
      aria-label="Uxilyse"
      className={className}
      style={{ overflow: "visible" }}
    >
      <text
        x="1"
        y="42"
        fontSize="40"
        fontWeight="560"
        letterSpacing="-1"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
        strokeLinecap="round"
        style={{ fontFamily: "var(--font-display)" }}
      >
        Uxilyse
      </text>
    </svg>
  );
}

/** Logo complet : symbole, filet de séparation, puis le mot. */
export function LumenLogo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 sm:gap-2.5 ${className}`}>
      <LumenMark className="size-7" />
      <span
        aria-hidden="true"
        className="h-6 w-px rounded-full bg-current opacity-30 max-sm:hidden"
      />
      <LumenWordmark className="h-7 w-auto" />
    </span>
  );
}
