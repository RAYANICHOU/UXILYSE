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
