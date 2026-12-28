import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { NierMenuItem } from "./NierLayout";
import { gridStep, type GridMove } from "./gridStep";
import { NierTrophy } from "./NierTrophy";

/** `covers` : jaquettes ; `tiles` : boutons puis tuiles ; `home` : dernier jeu en grand, puis une rangée. */
export interface NierGridView {
  kind: "covers" | "tiles" | "home";
  /** Boutons au-dessus des tuiles (`tiles`). */
  head?: number;
  /** Message sous les boutons, sans tuiles (`tiles`). */
  note?: string;
  /** Images d'une case, de la meilleure au repli ; demandées seulement pour les cases affichées. */
  images: (id: string) => string[];
  /** À droite du nom du jeu choisi (`covers`). */
  info?: (id: string) => string;
  /** Colonne de lettres (`covers`) : première case de chacune, ou rien ; `of` : la lettre d'une case. */
  letters?: { list: { label: string; id?: string }[]; of: (id: string) => string };
  /** Jeu en grand (`home`). */
  hero?: { title: string; meta: string; visual: ReactNode };
}

const COVER_COLUMNS = 7;
const TILE_COLUMNS = 6;
/** Ligne de jaquettes, écart compris, et taille d'une case (voir gridStyles). */
const COVER_PITCH = 256;
const COVER = { width: 140, height: 236 };
/** Marges de la zone qui défile : la place du curseur, et à droite celle des lettres. */
const COVERS_PAD = { x: 40, right: 84, y: 10 };
/** Lignes dessinées : celles de l'écran, une avant, une après. */
const COVER_ROWS = 5;
/** Une case qui ne fait que passer ne charge pas son image. */
const ARM_MS = 120;

export function nierGridMove(grid: NierGridView, index: number, move: GridMove, count: number): number {
  if (grid.kind === "covers") return gridStep(index, move, count, COVER_COLUMNS);
  if (grid.kind === "tiles") return gridStep(index, move, count, TILE_COLUMNS, [grid.head ?? 0]);
  return gridStep(index, move, count, Math.max(1, count), [1, 1]);
}

/** Première image qui se charge ; sinon `fallback`. */
export function NierImage({ sources, fallback }: { sources: string[]; fallback: ReactNode }) {
  const [failed, setFailed] = useState<string[]>([]);
  const src = sources.find((s) => !failed.includes(s));
  if (!src) return <>{fallback}</>;
  return <img src={src} alt="" draggable={false} onError={() => setFailed((f) => [...f, src])} />;
}

interface CellProps {
  item: NierMenuItem;
  selected: boolean;
  onSelect: (id: string) => void;
  onActivate: (id: string) => void;
}

const cellProps = ({ item, selected, onSelect, onActivate }: CellProps) => ({
  type: "button" as const,
  role: "option",
  "aria-selected": selected,
  "aria-label": item.label,
  onMouseEnter: () => onSelect(item.id),
  onClick: () => onActivate(item.id),
});

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Curseur d'une grille : un cadre qui respire et la flèche YoRHA, qui glissent d'une case à l'autre. */
function GridCursor({ box }: { box: Box | null }) {
  if (!box) return null;
  return <span className="nier-grid-cursor" aria-hidden="true" style={{ transform: `translate(${box.x}px, ${box.y}px)`, width: box.width, height: box.height }} />;
}

/** `named` : le nom du jeu sous l'image. */
function Cover({ images, named, ...cell }: CellProps & { images: (id: string) => string[]; named?: boolean }) {
  const { item } = cell;
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setArmed(true), ARM_MS);
    return () => clearTimeout(t);
  }, []);
  return (
    <button {...cellProps(cell)} className="nier-cover">
      <span className="nier-cover-art">
        <NierImage sources={armed ? images(item.id) : []} fallback={<span className="nier-cover-name">{item.label}</span>} />
        <span className="nier-cover-tags">
          {item.badge && (
            <span className="nier-cover-tag" data-alert={!!item.alert}>
              {item.badge}
            </span>
          )}
          {item.trophies && (
            <span className="nier-cover-tag nier-cover-trophies">
              <NierTrophy size={16} stroke={3} />
              {item.trophies}
            </span>
          )}
        </span>
      </span>
      {named && <span className="nier-cover-label">{item.label}</span>}
    </button>
  );
}

/** Bouton de menu : carré, libellé, texte à droite. */
export function NierButton({ big, ...cell }: CellProps & { big?: boolean }) {
  return (
    <button {...cellProps(cell)} className="nier-menu-item" data-big={!!big}>
      <span className="nier-menu-item-mark" aria-hidden="true" />
      <span className="nier-menu-item-label">{cell.item.label}</span>
      {cell.item.badge && <span className="nier-menu-item-badge">{cell.item.badge}</span>}
    </button>
  );
}

/** Garde la case choisie à l'écran (manette), dans une zone qui défile, et dit où elle est. */
function useKeepVisible(activeId: string | undefined, count: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<Box | null>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    const el = box?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!box || !el) return setAt(null);
    setAt({ x: el.offsetLeft, y: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight });
    // Marge : le cadre de la case dépasse de 9 px.
    const m = 10;
    box.scrollTop = Math.min(el.offsetTop - m, Math.max(box.scrollTop, el.offsetTop + el.offsetHeight + m - box.clientHeight));
    box.scrollLeft = Math.min(el.offsetLeft - m, Math.max(box.scrollLeft, el.offsetLeft + el.offsetWidth + m - box.clientWidth));
  }, [activeId, count]);
  return [ref, at] as const;
}

interface GridProps {
  grid: NierGridView;
  items: NierMenuItem[];
  activeId?: string;
  onSelect: (id: string) => void;
  onActivate: (id: string) => void;
}

function Covers({ grid, items, activeId, onSelect, onActivate }: GridProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [first, setFirst] = useState(0);
  const [width, setWidth] = useState(0);
  const index = Math.max(0, items.findIndex((i) => i.id === activeId));
  const row = Math.floor(index / COVER_COLUMNS);
  const rows = Math.ceil(items.length / COVER_COLUMNS);
  const measure = () => ref.current && setFirst(Math.max(0, Math.floor(ref.current.scrollTop / COVER_PITCH) - 1));
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const top = row * COVER_PITCH;
    const low = top + COVER_PITCH - el.clientHeight;
    // Saut de plus d'une ligne vers le bas (lettre) : la ligne arrive en haut.
    el.scrollTop = low - el.scrollTop > COVER_PITCH ? top : Math.min(top, Math.max(el.scrollTop, low));
    setWidth(el.clientWidth);
    measure();
  }, [row, rows]);
  const active = items[index];
  const letter = grid.letters?.of(active.id);
  const step = (width - COVERS_PAD.x - COVERS_PAD.right - COVER.width) / (COVER_COLUMNS - 1);
  // Liste raccourcie (filtre) : la fenêtre ne dépasse pas la fin.
  const from = Math.max(0, Math.min(first, rows - COVER_ROWS)) * COVER_COLUMNS;
  return (
    <>
      <div className="nier-covers" role="listbox" ref={ref} onScroll={measure}>
        <div style={{ position: "relative", height: rows * COVER_PITCH }}>
          <div className="nier-covers-window" style={{ transform: `translateY(${(from / COVER_COLUMNS) * COVER_PITCH}px)` }}>
            {items.slice(from, from + COVER_ROWS * COVER_COLUMNS).map((item) => (
              <Cover key={item.id} item={item} selected={item === active} images={grid.images} named onSelect={onSelect} onActivate={onActivate} />
            ))}
          </div>
          <GridCursor box={width ? { x: COVERS_PAD.x + (index % COVER_COLUMNS) * step, y: COVERS_PAD.y + row * COVER_PITCH, ...COVER } : null} />
        </div>
      </div>
      {grid.letters && (
        <div className="nier-letters">
          {grid.letters.list.map(({ label, id }) => (
            <button key={label} type="button" aria-current={label === letter} disabled={!id} onClick={() => id && onSelect(id)}>
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="nier-grid-info">
        <strong>{active.label}</strong>
        <span>{grid.info?.(active.id)}</span>
      </div>
    </>
  );
}

function Tiles({ grid, items, activeId, onSelect, onActivate }: GridProps) {
  const [ref, at] = useKeepVisible(activeId, items.length);
  const head = grid.head ?? 0;
  const cell = (item: NierMenuItem) => ({ item, selected: item.id === activeId, onSelect, onActivate });
  return (
    <div className="nier-tiles" role="listbox" ref={ref}>
      <GridCursor box={at} />
      <div className="nier-tiles-head">
        {items.slice(0, head).map((item) => (
          <NierButton key={item.id} {...cell(item)} />
        ))}
      </div>
      {grid.note && <p className="nier-game-description">{grid.note}</p>}
      <div className="nier-tiles-grid">
        {items.slice(head).map((item, i) => (
          <button key={item.id} {...cellProps(cell(item))} className="nier-menu-item nier-tile" style={{ animationDelay: `${i * 18}ms` }}>
            <span className="nier-tile-icon">
              <NierImage sources={grid.images(item.id)} fallback={item.icon} />
            </span>
            <span className="nier-tile-text">
              <strong>{item.label}</strong>
              <span>{item.badge}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Home({ grid, items, activeId, onSelect, onActivate }: GridProps) {
  const [ref, at] = useKeepVisible(activeId, items.length);
  const cell = (item: NierMenuItem) => ({ item, selected: item.id === activeId, onSelect, onActivate });
  return (
    <div className="nier-home" role="listbox">
      <div className="nier-home-hero">
        <div className="nier-home-visual">{grid.hero?.visual}</div>
        <div className="nier-home-text">
          <h1>{grid.hero?.title}</h1>
          <p>{grid.hero?.meta}</p>
          {items.slice(0, 2).map((item, i) => (
            <NierButton key={item.id} {...cell(item)} big={i === 0} />
          ))}
        </div>
      </div>
      <div className="nier-home-row" ref={ref}>
        <GridCursor box={at} />
        {items.slice(2).map((item) => (
          <Cover key={item.id} {...cell(item)} images={grid.images} />
        ))}
      </div>
    </div>
  );
}

const KINDS = { covers: Covers, tiles: Tiles, home: Home };

export function NierGrid(props: GridProps) {
  const Kind = KINDS[props.grid.kind];
  return <Kind {...props} />;
}
