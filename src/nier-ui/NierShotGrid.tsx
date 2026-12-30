import { useEffect, useRef } from "react";
import { NierImage } from "./NierGrid";

export interface NierShotCard {
  id: string;
  /** Miniature ; absente tant qu'elle se charge. */
  image?: string;
  name: string;
  date: string;
}

interface Props {
  shots: NierShotCard[];
  selectedId?: string;
  onActivate: (id: string) => void;
}

/** Cartes par ligne (voir pageStyles). */
export const SHOT_COLUMNS = 5;

/** Captures en petites cartes : l'image, le joueur et le jour. */
export function NierShotGrid({ shots, selectedId, onActivate }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [selectedId]);
  return (
    <div className="nier-shots" role="listbox" ref={ref}>
      {shots.map((s) => (
        <button key={s.id} type="button" role="option" className="nier-shot" aria-selected={s.id === selectedId} aria-label={`${s.name}, ${s.date}`} onClick={() => onActivate(s.id)}>
          {s.id === selectedId && <span className="nier-grid-cursor" aria-hidden="true" />}
          <span className="nier-shot-art">
            <NierImage key={s.image} sources={s.image ? [s.image] : []} fallback={null} />
          </span>
          <span className="nier-shot-name">{s.name}</span>
          <span className="nier-shot-date">{s.date}</span>
        </button>
      ))}
    </div>
  );
}
