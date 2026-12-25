/** La coupe de FarfaLauncher (`TrophyIcon` de Trophies.tsx), dans la couleur du texte courant. */
export function NierTrophy({ size, stroke = 1.5 }: { size: number; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={stroke}>
      <path d="M14 7h20v11l-6 10h-8l-6-10z M14 10H7v6l7 6 M34 10h7v6l-7 6 M24 28v7 M17 35h14v5H17z M12 43h24" />
      <path d="M24 11l4 5-4 6-4-6z" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Repère d'un trophée obtenu, à la place du petit carré d'une ligne. */
export const NierWonMark = () => (
  <span className="nier-won-mark" aria-hidden="true">
    <NierTrophy size={34} stroke={2.6} />
  </span>
);
