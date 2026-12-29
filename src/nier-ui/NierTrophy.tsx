export type NierRankId = "C" | "B" | "A" | "S";

/** Le contour en tirets, posés un par un : `strokeDasharray` les superpose aux angles. */
const DASHES = "M14 8.9 14 7 15.9 7 M17.6 7 20.7 7 M22.4 7 25.6 7 M27.3 7 30.4 7 M32.1 7 34 7 34 8.9 M34 10.6 34 14.4 M34 16.1 34 18 33 19.6 M32.1 21.1 29.9 24.9 M29 26.4 28 28 24.9 28 M23.1 28 20 28 19 26.4 M18.1 24.9 15.8 21.1 M15 19.6 14 18 14 16.1 M14 14.4 14 10.6 M11.5 10 7 10 7 12.2 M7 13.8 7 16 8.6 17.4 M9.9 18.5 12.7 20.9 M36.5 10 41 10 41 12.2 M41 13.8 41 16 39.4 17.4 M38.1 18.5 35.3 20.9 M24 30.2 24 32.8 M17 36.6 17 35 18.9 35 M20.6 35 23.1 35 M24.9 35 27.4 35 M29.1 35 31 35 31 36.6 M31 38.4 31 40 29.1 40 M27.4 40 24.9 40 M23.1 40 20.6 40 M18.9 40 17 40 17 38.4 M12 43 15.4 43 M17.1 43 20.6 43 M22.3 43 25.7 43 M27.4 43 30.9 43 M32.6 43 36 43 M24 11.8 27.3 16 24 20.9 20.7 16z";

/** La coupe de FarfaLauncher (`TrophyIcon` de Trophies.tsx), dans la couleur du texte courant. `dashed` : pas encore obtenu. */
export function NierTrophy({ size, stroke = 1.5, dashed = false }: { size: number; stroke?: number; dashed?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={stroke}>
      <path d={dashed ? DASHES : "M14 7h20v11l-6 10h-8l-6-10z M14 10H7v6l7 6 M34 10h7v6l-7 6 M24 28v7 M17 35h14v5H17z M12 43h24"} />
      {!dashed && <path d="M24 11l4 5-4 6-4-6z" fill="currentColor" stroke="none" />}
    </svg>
  );
}

/** Lettre du rang, avec son cri si `word`. Sans `won` : pas de couleur. */
export const NierRank = ({ rank, won = false, word }: { rank: NierRankId; won?: boolean; word?: string }) => (
  <span className="nier-rank" data-rank={won ? rank : undefined}>
    <span className="nier-rank-letter">{rank}</span>
    {word}
  </span>
);

/** Ce qui remplace le petit carré d'une ligne. */
export interface NierRowMark {
  /** Trophée du joueur : la coupe pleine, ou en tirets tant qu'il ne l'a pas. */
  trophy?: "won" | "open";
  rank?: NierRankId;
  /** Joueur : sa photo, sinon son initiale. */
  face?: { name: string; url?: string };
}

export function NierMark({ trophy, rank, face }: NierRowMark) {
  if (face) return <span className="nier-row-mark" aria-hidden="true">{face.url ? <img src={face.url} alt="" /> : [...face.name][0]?.toUpperCase()}</span>;
  return (
    <span className="nier-row-mark" data-trophy={trophy} data-rank={trophy === "won" ? rank : undefined} aria-hidden="true">
      <NierTrophy size={34} stroke={trophy === "won" ? 2.6 : 2} dashed={trophy !== "won"} />
    </span>
  );
}
