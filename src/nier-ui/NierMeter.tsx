/** Dix cases, remplies selon value (0 à 100). */
export function NierCells({ value }: { value: number }) {
  const lit = Math.round(Math.max(0, Math.min(100, value)) / 10);
  return (
    <span className="nier-meter-cells" aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} className="nier-meter-cell" data-on={i < lit} />
      ))}
    </span>
  );
}

/** Jauge en segments (installation...). value de 0 à 100. */
export function NierMeter({ label, value, mutedLabel }: { label: string; value: number; mutedLabel: string }) {
  return (
    <div className="nier-meter">
      <div className="nier-ach-progress-label">
        <span>{label}</span>
        <span>{value === 0 ? mutedLabel : `${value} %`}</span>
      </div>
      <NierCells value={value} />
    </div>
  );
}

/** Barre fine et continue (disque, morceau en cours). */
export function NierGauge({ label, value, percent }: { label: string; value: string; percent: number }) {
  return (
    <div className="nier-gauge">
      <div className="nier-ach-progress-label">
        <span>{label}</span>
        <span>{value}</span>
      </div>
      <div className="nier-ach-progress-bar">
        <div className="nier-ach-progress-fill" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
