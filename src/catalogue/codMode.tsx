// Mode d'un Call of Duty, choisi à « Jouer » comme sur le launcher PC (Campagne, Multijoueur,
// Zombies ; en ligne ou en LAN pour Plutonium). Le choix part dans les options du raccourci
// Steam (« jouer <id> --mode … »), qui le gardent aussi pour un lancement depuis Steam.
import { DialogButton, Focusable, ModalRoot, showModal } from "@decky/ui";
import { callable } from "@decky/api";
import { catalogueState } from "./store";
import { ct } from "./i18n";

declare const SteamClient: any;

interface ModeInfo {
  mode: "sp" | "mp" | "zm";
  label: string;
  plutonium: boolean;
}

interface Choice {
  mode: ModeInfo["mode"];
  online: boolean;
}

const backendCall = callable<[args: (string | number)[]], { data?: ModeInfo[]; error?: string }>("catalogue_call");

const LAST_KEY = "nierdeck-cod-mode";

function lastChoice(romId: number): Choice | null {
  try {
    return JSON.parse(localStorage.getItem(LAST_KEY) ?? "{}")[romId] ?? null;
  } catch {
    return null;
  }
}

function rememberChoice(romId: number, c: Choice) {
  try {
    const all = JSON.parse(localStorage.getItem(LAST_KEY) ?? "{}");
    all[romId] = c;
    localStorage.setItem(LAST_KEY, JSON.stringify(all));
  } catch {
    /* rien : le choix sera seulement redemandé */
  }
}

/** Jeu du Catalogue lancé par ce raccourci (appid Steam), s'il y en a un. */
function romOfShortcut(appid: number): number | null {
  const entry = Object.entries(catalogueState().shortcuts).find(([, a]) => a === appid);
  return entry ? Number(entry[0]) : null;
}

function pickMode(name: string, modes: ModeInfo[], last: Choice | null): Promise<Choice | null> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (c: Choice | null) => {
      if (done) return;
      done = true;
      resolve(c);
    };
    const options: { label: string; choice: Choice }[] = modes.flatMap((m) =>
      m.plutonium
        ? [
            { label: `${m.label} — ${ct("codOffline")}`, choice: { mode: m.mode, online: false } },
            { label: `${m.label} — ${ct("codOnline")}`, choice: { mode: m.mode, online: true } },
          ]
        : [{ label: m.label, choice: { mode: m.mode, online: false } }],
    );
    const isLast = (c: Choice) => !!last && last.mode === c.mode && last.online === c.online;
    const focused = options.some((o) => isLast(o.choice)) ? options.findIndex((o) => isLast(o.choice)) : 0;
    function Picker({ closeModal }: { closeModal?: () => void }) {
      return (
        <ModalRoot closeModal={closeModal} onCancel={() => finish(null)}>
          <div style={{ fontSize: 20, fontWeight: 600, marginBottom: 6 }}>{ct("codModeTitle", { name })}</div>
          {modes.some((m) => m.plutonium) && <div style={{ fontSize: 13, opacity: 0.8, marginBottom: 12 }}>{ct("codModeHelp")}</div>}
          <Focusable style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {options.map((o, i) => (
              <DialogButton
                key={i}
                preferredFocus={i === focused}
                onClick={() => {
                  finish(o.choice);
                  closeModal?.();
                }}
              >
                {o.label}
              </DialogButton>
            ))}
          </Focusable>
        </ModalRoot>
      );
    }
    showModal(<Picker />, undefined, { fnOnClose: () => finish(null) });
  });
}

/**
 * Avant de lancer un raccourci : pour un Call of Duty, demande le mode et le pose dans les
 * options du raccourci. `false` : le joueur a annulé, ne rien lancer.
 */
export async function prepareLaunch(appid: number, name: string): Promise<boolean> {
  const romId = romOfShortcut(appid);
  if (romId == null) return true;
  let modes: ModeInfo[] = [];
  try {
    modes = (await backendCall(["modes", romId]))?.data ?? [];
  } catch (e) {
    console.error("[NieRDeck] modes du jeu", e);
  }
  if (!modes.length) return true;
  const choice = modes.length === 1 && !modes[0].plutonium ? { mode: modes[0].mode, online: false } : await pickMode(name, modes, lastChoice(romId));
  if (!choice) return false;
  rememberChoice(romId, choice);
  const options = `jouer ${romId} --mode ${choice.mode}${choice.online ? " --en-ligne" : ""}`;
  try {
    SteamClient.Apps.SetShortcutLaunchOptions(appid, options);
  } catch (e) {
    console.error("[NieRDeck] options du raccourci", e);
  }
  return true;
}
