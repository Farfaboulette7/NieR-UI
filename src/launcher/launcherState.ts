// État du launcher qui survit à son démontage : Steam change de page au
// lancement d'un jeu (il ouvre /library/app/<id>), ce qui démonte NieRDeck.

/** Page de NieRDeck, ouverte par « Farfa project » dans le menu STEAM. */
export const NIER_ROUTE = "/nierdeck";

/** Délai pendant lequel Steam peut ouvrir la page d'un jeu lancé depuis NieRDeck. */
const LAUNCH_RETURN_MS = 60_000;

export const launcherState: {
  /** Jeu dont la page NieR est glissée par-dessus le launcher (null : aucune). */
  overlayAppid: number | null;
  /** Dernier jeu lancé depuis NieRDeck : Steam ouvre sa page, on revient à NieRDeck. */
  launched: { appid: number; at: number } | null;
} = { overlayAppid: null, launched: null };

/** À appeler au lancement d'un jeu depuis NieRDeck. */
export function markLaunchedFromNier(appid: number) {
  launcherState.launched = { appid, at: Date.now() };
}

/** Le jeu vient d'être lancé depuis NieRDeck (une seule fois : la page Steam reste accessible ensuite). */
export function takeLaunchedFromNier(appid: number): boolean {
  const l = launcherState.launched;
  if (!l || l.appid !== appid || Date.now() - l.at > LAUNCH_RETURN_MS) return false;
  launcherState.launched = null;
  return true;
}
