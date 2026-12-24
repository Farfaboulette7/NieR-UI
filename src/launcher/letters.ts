// Lettres d'une liste de jeux : la colonne de droite et les sauts du stick droit.
import type { NierGridView } from "../nier-ui";
import type { TabView } from "./tabView";

const LETTERS = ["#", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];

/** Lettre d'un nom (letterOf du launcher) : sa première lettre sans accent, sinon « # ». */
function letterOf(name: string): string {
  const c = name.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").charAt(0).toUpperCase();
  return c >= "A" && c <= "Z" ? c : "#";
}

export function lettersNav(games: { id: string; name: string }[]): { letters: NierGridView["letters"]; jump: NonNullable<TabView["jump"]> } {
  const first = new Map<string, string>();
  const byId = new Map<string, string>();
  for (const { id, name } of games) {
    const l = letterOf(name);
    byId.set(id, l);
    if (!first.has(l)) first.set(l, id);
  }
  const list = LETTERS.map((label) => ({ label, id: first.get(label) }));
  const of = (id: string) => byId.get(id) ?? "#";
  return {
    letters: { list, of },
    jump: (from, delta) => {
      const present = list.filter((l) => l.id);
      const at = present.findIndex((l) => l.label === of(from));
      return present[(at + delta + present.length) % present.length]?.id;
    },
  };
}
