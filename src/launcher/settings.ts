import { callable } from "@decky/api";
import { useEffect, useState } from "react";

export type Lang = "fr" | "en";

/** Langue du Deck au premier lancement : français si le système l'est, sinon anglais. */
function defaultLang(): Lang {
  try {
    return String(navigator.language || "").toLowerCase().startsWith("fr") ? "fr" : "en";
  } catch {
    return "en";
  }
}

export interface NierSettings {
  /** Habiller au style NieR le menu Steam (gauche) et l'accès rapide (droite). */
  themeSteamMenus: boolean;
  /** Mode sombre : NieRDeck et les menus Steam habillés. */
  darkMode: boolean;
  /** Volume des bruitages, 0 à 100. */
  sfxVolume: number;
  /** Volume de la musique de fond, 0 à 100. */
  musicVolume: number;
  /** Musique de fond activée. */
  musicEnabled: boolean;
  /** Morceaux au hasard (sinon dans l'ordre de l'album). */
  musicShuffle: boolean;
  /** Dernier morceau joué (reprise quand la lecture aléatoire est coupée). */
  musicTrack: string;
  /** Langue de l'interface. */
  language: Lang;
}

const DEFAULTS: NierSettings = { themeSteamMenus: true, darkMode: false, sfxVolume: 60, musicVolume: 40, musicEnabled: true, musicShuffle: true, musicTrack: "", language: defaultLang() };

const backendGet = callable<[], Partial<NierSettings> | null>("get_settings");
const backendSet = callable<[settings: NierSettings], boolean>("set_settings");

let current: NierSettings = DEFAULTS;
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const getSettings = () => current;
export const nierTheme = () => (current.darkMode ? "dark" : "light");

/** Écoute les changements hors de React. Retourne la fonction de désabonnement. */
export function onSettingsChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function loadSettings() {
  try {
    const saved = await backendGet();
    if (saved) current = { ...DEFAULTS, ...saved };
  } catch (e) {
    console.error("[NieRDeck] lecture des réglages", e);
  } finally {
    loaded = true;
    emit();
  }
}

export function updateSettings(patch: Partial<NierSettings>) {
  current = { ...current, ...patch };
  emit();
  backendSet(current).catch((e) => console.error("[NieRDeck] écriture des réglages", e));
}

/** Réglages courants, et s'ils ont fini de charger. */
export function useSettings(): [NierSettings, boolean] {
  const [, setRev] = useState(0);
  useEffect(() => onSettingsChange(() => setRev((r) => r + 1)), []);
  return [current, loaded];
}
