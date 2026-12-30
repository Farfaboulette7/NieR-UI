/** Dernier numéro d'avant le 30/12/2026 : NieRDeck suivait FarfaLauncher, puis est reparti de 1.0.0. */
const LAST_OLD = "1.5.6";

const versionParts = (v: string) => v.split(".").map((p) => parseInt(p, 10) || 0);

/** `latest` (tag, sans le v) est-elle à proposer à la place de `current` ? */
export function isNewer(latest: string, current: string): boolean {
  if (latest === LAST_OLD) return false;
  const a = versionParts(latest);
  const b = versionParts(current);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  }
  // 1.0.0 remplace l'essai 1.0.0-test1.
  return current.includes("-") && !latest.includes("-");
}
