// Entrée « Farfa project » dans le menu STEAM (fenêtre « MainMenu_… »), sous Magasin :
// elle ouvre NieRDeck. Steam n'offre pas d'API pour ce menu : on enveloppe le composant
// qui rend ses entrées (repéré à ses clés stables « home », « store »...) et on ajoute
// une copie de l'entrée Magasin qui mène à notre page. Le reste du menu est intact.
import { createElement } from "react";
import { NIER_ROUTE } from "./launcherState";
import { steamDocuments } from "./steamMenuTheme";

const KEY = "nierdeck";
const LABEL = "Farfa project";
/** Le menu peut être recréé par Steam : on vérifie l'enveloppe régulièrement. */
const CHECK_MS = 2000;

/** Icône du plugin (même tracé que dans la liste des plugins de Decky). */
export const NierIcon = () => (
  <svg width="1em" height="1em" viewBox="0 0 24 24" fill="currentColor">
    <path d="M2 12 8 6l14 6-14 6Zm6-1.4a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8Z" />
  </svg>
);

type Render = ((props: any) => any) & { nierOriginal?: Render };

/** Entrées rendues par le composant du menu : le premier enfant de sa racine. */
const entriesOf = (out: any): any[] | null => {
  const list = out?.props?.children?.[0];
  return Array.isArray(list) ? list : null;
};

function withFarfaEntry(original: Render): Render {
  const patched: Render = (props) => {
    const out = original(props);
    try {
      const entries = entriesOf(out);
      const i = entries?.findIndex((e) => e?.key === "store") ?? -1;
      if (entries && i >= 0 && !entries.some((e) => e?.key === KEY)) {
        const store = entries[i];
        entries.splice(
          i + 1,
          0,
          createElement(store.type, {
            ...store.props,
            key: KEY,
            route: NIER_ROUTE,
            routeState: undefined,
            label: LABEL,
            icon: <NierIcon />,
            featureForParentalControl: undefined,
            routeForParentalControl: undefined,
          }),
        );
      }
    } catch (e) {
      console.error("[NieRDeck] entrée du menu STEAM", e);
    }
    return out;
  };
  patched.nierOriginal = original;
  return patched;
}

/** Fibre React du composant qui rend les entrées du menu STEAM, ou null. */
function menuFiber(): any {
  for (const doc of steamDocuments()) {
    const root = doc.querySelector("#MainNavMenuContainer [role='menu']") ?? doc.querySelector("#MainNavMenuContainer");
    if (!root) continue;
    const fiberKey = Object.keys(root).find((k) => k.startsWith("__reactFiber"));
    let f = fiberKey ? (root as any)[fiberKey] : null;
    for (let depth = 0; f && depth < 15; depth++, f = f.return) {
      // Le composant du menu rend un Focusable de Steam (pas directement un élément DOM).
      if (typeof f.type !== "function" || typeof f.child?.type === "string") continue;
      const entries = entriesOf({ props: f.child?.memoizedProps });
      if (entries?.some((e) => e?.key === "store")) return f;
    }
  }
  return null;
}

// React rend une fibre avec son `type` (recopié d'une version à l'autre), et ne la compare au
// composant d'origine que par `elementType` : changer `type` seul garde l'enveloppe au rendu suivant.
function setType(f: any, type: Render) {
  f.type = type;
  if (f.alternate) f.alternate.type = type;
}

let timer: ReturnType<typeof setInterval> | null = null;

function ensurePatched() {
  try {
    const f = menuFiber();
    if (f && !f.type.nierOriginal) setType(f, withFarfaEntry(f.type));
  } catch (e) {
    console.error("[NieRDeck] menu STEAM introuvable", e);
  }
}

/** Ajoute (ou retire) l'entrée Farfa project ; elle apparaît à la prochaine ouverture du menu. */
export function setFarfaMenuEntry(on: boolean) {
  if (timer) clearInterval(timer);
  timer = null;
  if (on) {
    ensurePatched();
    timer = setInterval(ensurePatched, CHECK_MS);
    return;
  }
  try {
    const f = menuFiber();
    if (f?.type.nierOriginal) setType(f, f.type.nierOriginal);
  } catch (e) {
    console.error("[NieRDeck] retrait de l'entrée du menu STEAM", e);
  }
}
