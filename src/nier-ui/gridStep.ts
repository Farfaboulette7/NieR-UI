// Déplacement du curseur dans une grille : des lignes de tête (boutons), puis des lignes de
// `columns` cases.
export type GridMove = "up" | "down" | "left" | "right";

/** Index atteint depuis `index` ; le même au bord. `head` : nombre de cases de chaque ligne de tête. */
export function gridStep(index: number, move: GridMove, count: number, columns: number, head: number[] = []): number {
  const rows: { start: number; size: number; head: boolean }[] = [];
  let start = 0;
  for (const size of head) {
    if (start < count) rows.push({ start, size: Math.min(size, count - start), head: true });
    start += size;
  }
  for (; start < count; start += columns) rows.push({ start, size: Math.min(columns, count - start), head: false });
  const at = rows.findIndex((r) => index < r.start + r.size);
  const row = rows[at];
  if (!row) return 0;
  if (move === "left" || move === "right") {
    const next = index + (move === "left" ? -1 : 1);
    // En tête on reste sur sa ligne ; dans la grille on passe à la ligne suivante, comme en lisant.
    const [min, max] = row.head ? [row.start, row.start + row.size - 1] : [rows.find((r) => !r.head)!.start, count - 1];
    return Math.max(min, Math.min(max, next));
  }
  const to = rows[at + (move === "up" ? -1 : 1)];
  if (!to) return index;
  const col = index - row.start;
  // Entre la tête et la grille, les largeurs diffèrent : la case la plus proche à l'œil.
  const target = row.head !== to.head && to.size <= 8 && row.size <= 8 ? Math.round((col * (to.size - 1)) / Math.max(1, row.size - 1)) : col;
  return to.start + Math.min(to.size - 1, target);
}
