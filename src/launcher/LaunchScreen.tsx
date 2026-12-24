// Écran « Lancement en cours » : de l'appui sur Jouer jusqu'au démarrage du jeu.
// Composant global de Decky (routerHook.addGlobalComponent) : il reste affiché
// par-dessus tout, y compris quand Steam change de page au lancement, ce qui
// cache sa transition et son attente. Pendant ce temps, les écrans NieRDeck
// ignorent la manette (voir NierScreen) ; si le jeu tarde, B force son arrêt.
// Jeu du Catalogue : l'écran montre aussi les étapes du moteur avant la partie
// (téléchargement de Proton…), même lancé depuis Steam (alors seulement pendant une étape).
import { callable } from "@decky/api";
import { Router } from "@decky/ui";
import { useEffect, useState } from "react";
import { NierHint, NierLaunchOverlay } from "../nier-ui";
import { formatSize, t } from "./i18n";
import { nierTheme } from "./settings";

declare const SteamClient: any;
declare const appStore: any;

/** Étape écrite par `jouer` dans `sessions/<id>.lancement.json` ; got/total en octets (0 : inconnu). */
interface LaunchStep {
  kind: string;
  detail: string;
  got: number;
  total: number;
  at: number;
}

const launchStep = callable<[romId: number], LaunchStep | null>("catalogue_launch_step");
const STEP_POLL_MS = 1000;
const STEP_STALE_MS = 120_000;

interface Launch {
  appid: number;
  /** Identifiant attendu par les API de lancement (diffère de l'appid pour les raccourcis). */
  gameid: string;
  name: string;
  startedAt: number;
  /** Jeu du Catalogue : étapes du moteur suivies. */
  romId?: number;
  /** Lancé depuis Steam : l'écran ne paraît que pendant une étape du moteur. */
  quiet?: boolean;
}

let current: Launch | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Le jeu a démarré depuis ce délai : sa fenêtre est passée devant, l'écran peut partir. */
const AFTER_START_MS = 4000;
/** Le jeu tarde : B permet de forcer son arrêt (comme Steam). */
const CANCEL_AFTER_MS = 10_000;
/** Le jeu ne démarre pas (erreur, téléchargement requis...) : on rend la main. */
const GIVE_UP_MS = 90_000;
const FADE_MS = 400;

export function startLaunchScreen(appid: number, gameid: string, name: string) {
  current = { appid, gameid, name, startedAt: Date.now() };
  emit();
}

/** Le jeu s'est fermé (ou n'a pas démarré) : plus rien à attendre. */
export function endLaunchScreenFor(appid: number) {
  if (current?.appid === appid) endLaunchScreen();
}

/** Un jeu du Catalogue démarre (depuis NieRDeck ou Steam) : ses étapes sont suivies. */
export function followCatalogueLaunch(appid: number, romId: number) {
  if (current?.appid === appid) current = { ...current, romId };
  else {
    const o = appStore?.GetAppOverviewByAppID?.(appid);
    current = { appid, gameid: String(o?.m_gameid ?? o?.gameid ?? appid), name: o?.display_name ?? "", startedAt: Date.now(), romId, quiet: true };
  }
  emit();
}

function stepView(s: LaunchStep): { label: string; size?: string; progress?: number } {
  const known = s.total > 0;
  const size = known ? t("sizeOf", { got: formatSize(s.got), total: formatSize(s.total) }) : s.got > 0 ? formatSize(s.got) : undefined;
  const download = (name: string) =>
    known && s.got >= s.total ? { label: t("stepInstall", { name }) } : { label: t("stepDownload", { name }), size, progress: known ? s.got / s.total : undefined };
  switch (s.kind) {
    case "server":
      return { label: t("stepServer") };
    case "save":
      return { label: t("stepSave") };
    case "proton":
      return download(s.detail || "Proton");
    case "umu":
      return download("umu");
    case "prefix":
      return { label: t("stepPrefix") };
    case "client":
      return { label: t("stepClient"), size, progress: known ? Math.min(1, s.got / s.total) : undefined };
    default:
      return { label: t("stepPrepare") };
  }
}

export function endLaunchScreen() {
  if (!current) return;
  current = null;
  emit();
}

/** Un lancement est affiché : la manette ne doit plus agir sur le launcher. */
export const isLaunching = () => current !== null;

/** B pendant le lancement : arrête le jeu s'il tarde. true si l'arrêt a été demandé. */
export function cancelLaunchIfSlow(): boolean {
  if (!current || Date.now() - current.startedAt < CANCEL_AFTER_MS) return false;
  const { gameid } = current;
  try {
    SteamClient?.Apps?.CancelLaunch?.(gameid);
  } catch (e) {
    console.error("[NieRDeck] annulation du lancement", e);
  }
  try {
    SteamClient?.Apps?.TerminateApp?.(gameid, false);
  } catch (e) {
    console.error("[NieRDeck] arrêt du jeu", e);
  }
  endLaunchScreen();
  return true;
}

function runningAppid(): number | null {
  try {
    const app: any = Router.MainRunningApp;
    return app ? Number(app.appid) : null;
  } catch {
    return null;
  }
}

/** Une boîte de dialogue Steam est ouverte (choix de version, nuage Steam...) : elle doit rester visible. */
function dialogOpen(doc: Document | undefined): boolean {
  return !!doc?.querySelector(".ModalOverlayContent .DialogContent");
}

export function LaunchScreen() {
  const [launch, setLaunch] = useState<Launch | null>(current);
  const [closing, setClosing] = useState(false);
  const [slow, setSlow] = useState(false);
  const [doc, setDoc] = useState<Document>();
  const [step, setStep] = useState<LaunchStep | null>(null);

  useEffect(() => {
    const l = () => setLaunch(current);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);

  // Surveille le démarrage du jeu.
  useEffect(() => {
    if (!launch) return;
    setClosing(false);
    setSlow(false);
    setStep(null);
    let startedAt = 0;
    // Étape en cours du moteur, et combien de relevés de suite l'ont vue.
    let live: LaunchStep | null = null;
    let seen = 0;
    let lastPoll = 0;
    let polling = false;
    const poll = (now: number) => {
      if (launch.romId == null || polling || now - lastPoll < STEP_POLL_MS) return;
      polling = true;
      lastPoll = now;
      launchStep(launch.romId)
        .then((s) => {
          // Ignorés : le fichier d'un `jouer` arrêté avant ce lancement, et une étape figée
          // depuis 2 min (le moteur ne répond plus) pour ne pas couvrir Steam pour toujours.
          live = s && s.at * 1000 >= launch.startedAt - 5000 && Date.now() - s.at * 1000 < STEP_STALE_MS ? s : null;
          seen = live ? seen + 1 : 0;
          // Lancé depuis Steam : rien pour une étape brève (moins de deux relevés).
          if (live && (!launch.quiet || seen >= 2)) setStep(live);
          else if (!live && !launch.quiet) setStep(null);
        })
        .catch(() => {})
        .finally(() => (polling = false));
    };
    const iv = setInterval(() => {
      const now = Date.now();
      poll(now);
      // Le moteur prépare encore la partie : le jeu n'a pas démarré, même si Steam le dit lancé.
      if (live) startedAt = 0;
      else if (runningAppid() != null && !startedAt) startedAt = now;
      setSlow(!launch.quiet && !startedAt && now - launch.startedAt >= CANCEL_AFTER_MS);
      const finished = launch.quiet ? (seen > 0 || now - launch.startedAt > AFTER_START_MS) && !live : (startedAt && now - startedAt > AFTER_START_MS) || now - launch.startedAt > GIVE_UP_MS;
      const done = (!live && finished) || dialogOpen(doc);
      if (done) {
        clearInterval(iv);
        setClosing(true);
        setTimeout(() => current === launch && endLaunchScreen(), FADE_MS);
      }
    }, 250);
    return () => clearInterval(iv);
  }, [launch, doc]);

  if (!launch || (launch.quiet && !step)) return null;
  return (
    <div
      ref={(el) => {
        if (el && el.ownerDocument !== doc) setDoc(el.ownerDocument);
      }}
      style={{ display: "contents" }}
    >
      <NierLaunchOverlay
        theme={nierTheme()}
        heading={t("launchingHeading")}
        title={launch.name}
        closing={closing}
        hint={slow ? <NierHint button="B" label={t("forceQuit")} /> : undefined}
        step={step ? stepView(step) : undefined}
      />
    </div>
  );
}
