import { useState, type ReactNode } from "react";
import { NierTrophy, type NierRankId } from "./NierTrophy";

export interface NierField {
  label: ReactNode;
  value: ReactNode;
}

export interface NierGameDetailProps {
  /** URL(s) du visuel, essayées dans l'ordre ; sans visuel valide, un cadre hachuré s'affiche. */
  image?: string | string[];
  imageAlt?: string;
  /** Petite étiquette en bas à droite du visuel (provenance d'un jeu…). */
  imageTag?: string;
  /** Trophée : sans photo, la coupe dans un cadre bas ; obtenu, elle est à l'encre et `imageTag` s'affiche toujours. */
  trophy?: "won" | "open";
  /** Rang d'un trophée obtenu : la couleur du cadre et de l'étiquette. */
  rank?: NierRankId;
  /** false : pas de cadre d'image du tout (réglages, textes). */
  art?: boolean;
  /** Cadre d'image moins haut, pour laisser la place aux actions. */
  compact?: boolean;
  /** Texte à droite de l'image, alors plus petite. */
  side?: ReactNode;
  /** Contenu placé juste sous l'image (actions…), avant les champs. */
  actions?: ReactNode;
  fields?: NierField[];
  description?: string;
  /** Visuel dessiné à la place de l'image (boîte 3D : NierBoxArt), dans un cadre plus haut. */
  visual?: ReactNode;
}

/** Contenu type de la zone de droite. Les styles viennent de <NierStyles />. */
export function NierGameDetail({ image, imageAlt = "", imageTag, trophy, rank, art = true, compact = false, side, actions, fields = [], description, visual }: NierGameDetailProps) {
  const images = image ? (Array.isArray(image) ? image : [image]) : [];
  // Index de l'image en cours ; on passe à la suivante si elle ne charge pas.
  const [attempt, setAttempt] = useState({ key: images.join("|"), index: 0 });
  const key = images.join("|");
  const index = attempt.key === key ? attempt.index : 0;
  const src = images[index];

  return (
    <div className="nier-game">
      {art && visual != null && (
        <div className="nier-game-art" data-box="true" data-compact={compact}>
          {visual}
        </div>
      )}
      {art && visual == null && (
        <div className={side ? "nier-game-split" : undefined}>
          <div className="nier-game-art" data-empty={!src} data-trophy={trophy} data-rank={trophy === "won" ? rank : undefined} data-compact={compact}>
            {src ? (
              <>
                {/* Image entière dans le cadre, sur un fond flou d'elle-même (bannière, jaquette verticale…). */}
                <img className="nier-game-art-backdrop" src={src} alt="" aria-hidden="true" />
                <img className="nier-game-art-image" src={src} alt={imageAlt} onError={() => setAttempt({ key, index: index + 1 })} />
              </>
            ) : trophy ? (
              <NierTrophy size={88} dashed={trophy === "open"} />
            ) : (
              "No visual data"
            )}
            {imageTag && (src || trophy) && (
              <span className="nier-game-art-tag">
                {trophy === "won" && src && <NierTrophy size={22} stroke={2.6} />}
                {imageTag}
              </span>
            )}
          </div>
          {side && <div className="nier-game-side">{side}</div>}
        </div>
      )}

      {actions}

      {fields.length > 0 && (
        <dl className="nier-game-fields">
          {fields.map((f, i) => (
            <div key={i} style={{ display: "contents" }}>
              <dt>{f.label}</dt>
              <dd>{f.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {description && <p className="nier-game-description">{description}</p>}
    </div>
  );
}
