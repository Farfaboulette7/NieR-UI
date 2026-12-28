// Page Contrôles : quel bouton du Deck peut servir à quoi, et l'échange quand il est déjà pris
// (comme ControlsTab.tsx du launcher). Sans import, pour les tests.

export interface PadButton {
  id: string;
  /** Source par défaut (vide : aucune). */
  pad: string;
  /** Raccourci de l'émulateur, lu par le moteur : boutons arrière permis, sticks non. */
  hotkey?: boolean;
}

const FRONT = ["south", "east", "west", "north", "lb", "rb", "lt", "rt", "ls", "rs", "select", "start", "up", "down", "left", "right"];
const STICKS = ["ly-", "ly+", "lx-", "lx+", "ry-", "ry+", "rx-", "rx+"];
/** Steam ne les transmet pas au jeu : seulement pour les raccourcis. */
const BACK = ["l4", "l5", "r4", "r5"];

type Binds = Record<string, string>;

// `mode` (STEAM) : seulement pour Home, dont c'est le bouton par défaut, sinon il ne pourrait pas y revenir.
const sourcesFor = (b: PadButton) => (b.hotkey ? [...BACK, ...FRONT] : [...FRONT, ...STICKS, ...(b.pad === "mode" ? ["mode"] : [])]);
export const sourceOf = (b: PadButton, mine: Binds) => mine[b.id] ?? b.pad;
const userOf = <B extends PadButton>(buttons: B[], mine: Binds, id: string, source: string) => buttons.find((b) => b.id !== id && sourceOf(b, mine) === source);

/** Sources proposées pour ce bouton. Celle d'un bouton du jeu est écartée quand rien ne peut lui être donné en échange. */
export function choices<B extends PadButton>(buttons: B[], mine: Binds, button: B): { source: string; user?: B }[] {
  const now = sourceOf(button, mine);
  return sourcesFor(button)
    .map((source) => ({ source, user: userOf(buttons, mine, button.id, source) }))
    .filter(({ user }) => !user || user.hotkey || sourcesFor(user).includes(now));
}

/** Réglages après le choix : deux boutons échangent leur place ; seuls les changements sont gardés. */
export function remap(buttons: PadButton[], mine: Binds, button: PadButton, source: string): Binds {
  const now = sourceOf(button, mine);
  const user = source ? userOf(buttons, mine, button.id, source) : undefined;
  const next = { ...mine, [button.id]: source };
  if (user) next[user.id] = sourcesFor(user).includes(now) ? now : "";
  for (const b of buttons) if (next[b.id] === b.pad) delete next[b.id];
  return next;
}
