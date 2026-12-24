import type { CSSProperties } from "react";

// Fond animé, repris de FarfaLauncher (src/components/Backdrop.tsx) : deux paires de cercles qui
// tournent et des lignes qui respirent, dans un repère de 1600 × 1000 étiré à l'écran. Chaque
// élément est son propre calque : la carte graphique le déplace sans rien redessiner.
const W = 1600;
const H = 1000;

const RINGS = [
  { cx: 0, cy: 0, radii: [540, 556], ticks: 524, r: 575, dur: 180 },
  { cx: 1780, cy: 1120, radii: [500, 516], ticks: 484, r: 536, dur: 220 },
];
const LINES = [
  { x1: 20, y1: 40, x2: 880, y2: 940, dur: 19, delay: 0 },
  { x1: 90, y1: 0, x2: 960, y2: 900, dur: 23, delay: 7 },
  { x1: 140, y1: 0, x2: 1000, y2: 880, dur: 17, delay: 3 },
  { x1: 780, y1: 10, x2: 1600, y2: 830, dur: 21, delay: 11 },
  { x1: 900, y1: 60, x2: 1600, y2: 760, dur: 25, delay: 5 },
  { x1: 910, y1: 210, x2: 1600, y2: 900, dur: 18, delay: 9 },
];
const pct = (v: number, of: number) => `${(v / of) * 100}%`;

export function NierBackdrop() {
  return (
    <div className="nier-backdrop" aria-hidden="true">
      {RINGS.map(({ cx, cy, radii, ticks, r, dur }, i) => (
        <svg
          key={cx}
          viewBox={`${-r} ${-r} ${2 * r} ${2 * r}`}
          style={{ left: pct(cx - r, W), top: pct(cy - r, H), width: pct(2 * r, W), height: pct(2 * r, H), animationDuration: `${dur}s`, animationDirection: i ? "reverse" : "normal" }}
        >
          {radii.map((radius) => (
            <circle key={radius} r={radius} />
          ))}
          {/* Graduations et cercle interrompu : c'est grâce à eux qu'on voit tourner. */}
          <circle className="nier-backdrop-ticks" r={ticks} />
          <circle className="nier-backdrop-gap" r={r - 1} />
        </svg>
      ))}
      {LINES.map(({ x1, y1, x2, y2, dur, delay }) => (
        <i
          key={x1}
          style={
            {
              left: pct(x1, W),
              top: pct(y1, H),
              width: pct(Math.hypot(x2 - x1, y2 - y1), W),
              rotate: `${Math.atan2(y2 - y1, x2 - x1)}rad`,
              animationDuration: `${dur}s`,
              animationDelay: `-${delay}s`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
