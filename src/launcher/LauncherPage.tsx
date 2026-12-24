import { Navigation, Router } from "@decky/ui";
import { toaster } from "@decky/api";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { nierGridMove, NierGameDetail, NierHint, NierImage, NierIntro, NierLayout, NierMeter, NierOptionList, NierSlideOver, NierStatus, type NierGridView, type NierMenuItem, type NierOption } from "../nier-ui";
import { currentTrackId, loadMedia, playSfx, playTrack, useMedia, useNowPlaying, type NowPlaying } from "./audio";
import { MusicFooter } from "./MusicFooter";
import { GamePanel, openOriginalPage } from "./GamePage";
import { setupNierSounds, useSfxSetup } from "./sfxSetup";
import { setAirplaneMode, setBluetooth, setBrightness, setWifi, useSteamSystem, useStorage, type SteamSystemState, type StorageDrive } from "./steamSystem";
import { hasSteamGridDb } from "./collections";
import { formatSize, LANGS, t, type StringKey } from "./i18n";
import { launcherState } from "./launcherState";
import { stepIndex, type NierAction, type NierActionHandler } from "./GamepadRoot";
import { NierScreen } from "./NierScreen";
import type { TabView } from "./tabView";
import { ManualReader, manualAction } from "../catalogue/ManualReader";
import { activateSupportRow, supportDetail, supportInfo, supportRows } from "../catalogue/extras";
import { catalogueSettingsDetail, catalogueSettingsId, catalogueSettingsItem, catalogueSettingsPanel, catalogueGameView, catalogueView, gamesCount, isSocialList, socialView } from "../catalogue/CatalogueTab";
import { ct } from "../catalogue/i18n";
import { catalogueReady, loadDetails, loadSheet, manualState, setOpenGame, setOpenList, useCatalogue } from "../catalogue/store";
import { CatBoxArt, hasBox } from "../catalogue/boxArt";
import { fullDetails, gamePageView } from "../catalogue/gamePage";
import { readRightStick, useRightStick } from "./rightStick";
import { updateSettings, useSettings, type NierSettings } from "./settings";
import {
  formatLastPlayed,
  formatPlaytime,
  launchGame,
  libraryDiagnostic,
  useSteamLibrary,
  type SteamCollection,
  type SteamGame,
} from "./steamLibrary";
import { getUpdateStatus, installUpdate, type UpdateStatus } from "./Updates";
import { useBattery, useBluetooth, useClock, useWifi } from "./useSystemStatus";

// Côté Decky : cette page possède l'état, les données et l'entrée manette ;
// nier-ui ne fait que dessiner. Affichée à la place de l'accueil Steam.

const TABS: { id: TabId; label: () => string }[] = [
  { id: "recent", label: () => t("tabHome") },
  { id: "games", label: () => t("tabGames") },
  { id: "social", label: () => ct("tabSocial") },
  // Réglages et musiques de fond.
  { id: "system", label: () => t("tabSettings") },
];
type TabId = "recent" | "games" | "social" | "system";

type SteamSub = "library" | "collections";
const STEAM_SUBS: SteamSub[] = ["library", "collections"];

// Sélection mémorisée : on la retrouve en revenant d'une autre page Steam.
const remembered: { tabId: TabId; musicOpen: boolean; steamSub: SteamSub; items: Record<string, string | undefined>; collectionId?: string; farfaPage: { tab: TabId; romId: number } | null } = {
  tabId: "recent",
  musicOpen: false,
  steamSub: "library",
  items: {},
  farfaPage: null,
};

// L'animation d'ouverture (emblème YoRHa) se joue au démarrage, puis à chaque
// sortie de veille si le launcher est à l'écran.
let introPlayed = false;
/** Écart entre deux tours d'une minuterie d'une seconde qui trahit une mise en veille. */
const SLEEP_GAP_MS = 8000;

declare const SteamClient: any;

/** Course du stick droit (degrés de rightStick) pour passer à la lettre suivante. */
const LETTER_DEG = 25;

export function LauncherPage() {
  const time = useClock();
  const battery = useBattery();
  const wifi = useWifi();
  const bluetooth = useBluetooth();
  const library = useSteamLibrary();
  const [settings] = useSettings();
  // Clé de l'animation : la changer la rejoue depuis le début.
  const [intro, setIntro] = useState<number | null>(() => (introPlayed ? null : 0));
  useEffect(() => {
    introPlayed = true;
    // Sortie de veille. Steam la signale (pas toujours au plugin), et les minuteries
    // s'arrêtent pendant la veille : un grand saut entre deux tours la trahit aussi.
    let lastWake = 0;
    const replay = () => {
      // Pas pendant un jeu (le launcher n'est pas visible), ni deux fois pour le même réveil.
      if (Router.MainRunningApp || Date.now() - lastWake < 10_000) return;
      lastWake = Date.now();
      setIntro(Date.now());
    };
    let reg: any = null;
    try {
      reg = SteamClient?.System?.RegisterForOnResumeFromSuspend?.(replay);
    } catch (e) {
      console.error("[NieRDeck] sortie de veille", e);
    }
    // Pendant un jeu, Steam ralentit aussi les minuteries : un saut juste après une
    // partie n'est pas un réveil.
    let lastTick = Date.now();
    let wasRunning = !!Router.MainRunningApp;
    const tick = setInterval(() => {
      const now = Date.now();
      const running = !!Router.MainRunningApp;
      if (now - lastTick > SLEEP_GAP_MS && !running && !wasRunning) replay();
      lastTick = now;
      wasRunning = running;
    }, 1000);
    return () => {
      clearInterval(tick);
      try {
        reg?.unregister?.();
      } catch {
        /* déjà libéré */
      }
    };
  }, []);

  const [tabId, setTabIdState] = useState(remembered.tabId);
  const [musicOpen, setMusicOpenState] = useState(remembered.musicOpen);
  const [steamSub, setSteamSubState] = useState<SteamSub>(remembered.steamSub);
  const [items, setItems] = useState(remembered.items);
  const [collectionId, setCollectionIdState] = useState(remembered.collectionId);
  // Catalogue FarfaLauncher : consoles et amis affichés seulement quand un serveur est réglé.
  const cat = useCatalogue();
  const catReady = catalogueReady();
  const tabs = TABS.filter((x) => x.id !== "social" || catReady).map((x) => ({ id: x.id, label: x.label() }));
  // Jeux hors Steam : ouverts depuis l'onglet Jeux, ou tout l'onglet sans serveur.
  const steamOpen = tabId === "games" && (!catReady || cat.openList === "steam");
  // Liste du serveur ouverte dans l'onglet affiché (Jeux et Amis ont chacun les leurs).
  const catList = catReady && !steamOpen && (tabId === "games" || tabId === "social") && isSocialList(cat.openList) === (tabId === "social") ? cat.openList : null;
  // Jeu FarfaLauncher ouvert depuis Récents ou Steam (son raccourci) : la même page que dans
  // Farfa project, pas celle d'un jeu Steam. Gardée hors du composant (retour après une partie).
  const [farfaPage, setFarfaPageState] = useState(remembered.farfaPage);
  const setFarfaPage = (p: { tab: TabId; romId: number } | null) => setFarfaPageState((remembered.farfaPage = p));
  const farfaRom = catReady && farfaPage && farfaPage.tab === tabId ? farfaPage.romId : null;
  // Page d'un jeu Farfa project : glissée par-dessus la liste, comme la page d'un jeu Steam.
  const catGame =
    catList && cat.openGame != null
      ? catalogueGameView(cat)
      : farfaRom != null
        ? { ...gamePageView(cat, farfaRom, undefined), back: () => true }
        : null;
  const catRom = catList ? cat.openGame : farfaRom;
  const steamKey = steamSub === "collections" && collectionId ? `collection:${collectionId}` : `steam:${steamSub}`;
  const baseKey = steamOpen ? steamKey : catList ? `catalogue:${catList}` : tabId === "system" && musicOpen ? "music" : tabId;
  const tabKey = catGame ? `${baseKey}:${catRom}` : baseKey;
  // Fermeture animée de la page du jeu Farfa project (elle repart vers la droite).
  const [catClosing, setCatClosing] = useState(false);
  // Page laissée ouverte avant le lancement d'un jeu : réaffichée sans animation.
  const catInstantFor = useRef(catRom);
  const closeCatGame = () => {
    catInstantFor.current = null;
    setCatClosing(false);
    if (farfaRom != null) setFarfaPage(null);
    else setOpenGame(null);
  };
  useEffect(() => {
    if (!catClosing) return;
    const t = setTimeout(closeCatGame, 600);
    return () => clearTimeout(t);
  }, [catClosing]);
  const setTabId = (id: TabId) => setTabIdState((remembered.tabId = id));
  const setMusicOpen = (open: boolean) => setMusicOpenState((remembered.musicOpen = open));
  const setSteamSub = (s: SteamSub) => setSteamSubState((remembered.steamSub = s));
  const setItemId = (id: string | undefined) => setItems((remembered.items = { ...remembered.items, [tabKey]: id }));
  const setCollectionId = (id: string | undefined) => setCollectionIdState((remembered.collectionId = id));

  const updates = useUpdateStatus(tabId === "system");
  const media = useMedia();
  const nowPlaying = useNowPlaying(tabId === "system" && musicOpen);
  const sfxSetup = useSfxSetup();
  const steamSystem = useSteamSystem(tabId === "system");
  const storage = useStorage(tabId === "system");
  // Liste de la zone de droite qui a la main (ex. les morceaux), et sa ligne sélectionnée.
  const [panel, setPanel] = useState<{ tabKey: string; itemId: string; row: string } | null>(null);

  // Page du jeu glissée par-dessus le launcher (sans changer de page Steam),
  // pour qu'elle arrive de la droite et reparte vers la droite.
  // Elle reste ouverte si Steam démonte le launcher (lancement d'un jeu) : au retour,
  // elle est réaffichée telle quelle, sans animation.
  const [overlay, setOverlayState] = useState<{ appid: number; closing: boolean; instant?: boolean } | null>(() =>
    launcherState.overlayAppid != null ? { appid: launcherState.overlayAppid, closing: false, instant: true } : null,
  );
  const setOverlay = (o: { appid: number; closing: boolean } | null) => {
    if (!o?.closing) launcherState.overlayAppid = o ? o.appid : null;
    setOverlayState(o);
  };
  const overlayAction = useRef<NierActionHandler | null>(null);
  const closeOverlay = () => {
    launcherState.overlayAppid = null;
    setOverlayState((o) => (o ? { ...o, closing: true } : o));
  };
  // Filet de sécurité si la fin d'animation n'arrive pas (fenêtre masquée...).
  useEffect(() => {
    if (!overlay?.closing) return;
    const t = setTimeout(() => setOverlay(null), 600);
    return () => clearTimeout(t);
  }, [overlay?.closing]);

  const openGame = (game: SteamGame) => {
    playSfx("open");
    // Raccourci d'un jeu FarfaLauncher : sa page Farfa project.
    const romId = catReady ? farfaRomOf(game.appid, cat.shortcuts) : null;
    if (romId != null) {
      setFarfaPage({ tab: tabId, romId });
      setOpenFarfaGame(romId);
      return;
    }
    setOverlay({ appid: game.appid, closing: false });
  };

  // ───── Contenu de l'onglet courant ─────
  let view: TabView;
  // B sur les jeux hors Steam : retour aux consoles (s'il y en a).
  const leaveSteam = catReady
    ? () => {
        playSfx("back");
        setOpenList(null);
        return true;
      }
    : undefined;
  if (tabId === "recent") {
    view = homeView(library.recent, library.error ?? t("noRecentGames"), openGame, cat);
  } else if (steamOpen && steamSub === "library") {
    view = gamesView(t("tabSteam"), library.owned, library.error ?? t("noGames"), openGame, leaveSteam);
  } else if (steamOpen) {
    const collection = library.collections.find((c) => c.id === collectionId);
    view = collection
      ? gamesView(collection.name, collection.games, t("emptyCollection"), openGame, () => {
          playSfx("back");
          setCollectionId(undefined);
          return true;
        })
      : {
          ...collectionsView(library.collections, (id) => {
            playSfx("confirm");
            setCollectionId(id);
          }),
          back: leaveSteam,
        };
  } else if (tabId === "games") {
    view = catalogueView(cat);
  } else if (tabId === "social" && catReady) {
    view = socialView(cat);
  } else if (musicOpen) {
    view = {
      ...musicView(settings, media, nowPlaying),
      back: () => {
        playSfx("back");
        setMusicOpen(false);
        return true;
      },
    };
  } else {
    view = systemView(settings, updates, media, sfxSetup, steamSystem, storage, cat, () => setMusicOpen(true));
  }
  // Sous la page du jeu Farfa project, la liste reste affichée telle quelle.
  const listView = view;
  const listCurrent = listView.items.find((i) => i.id === items[baseKey]) ?? listView.items[0];
  if (catGame) view = catGame;

  const current = view.items.find((i) => i.id === items[tabKey]) ?? view.items[0];
  const panelDef = current ? view.panel?.(current.id) : undefined;
  // Ligne disparue (« Installer » devenu « Annuler »...) : le curseur passe à la première.
  const panelRow =
    panel && panelDef && panel.tabKey === tabKey && panel.itemId === current?.id
      ? panelDef.rows.includes(panel.row)
        ? panel.row
        : panelDef.rows[0]
      : view.page?.open && panelDef
        ? (panelDef.rows.find((r) => r === panelDef.initial) ?? panelDef.rows[0])
        : undefined;
  const detail = view.detail(current?.id, panelRow);
  const hint = current && view.hint?.(current.id);

  // Pied de page : le morceau en cours mène à la liste des musiques, sur ce morceau.
  const showMusic = () => {
    if (overlay) closeOverlay();
    setPanel(null);
    setTabId("system");
    setMusicOpen(true);
    const playing = currentTrackId();
    if (playing) setItems((remembered.items = { ...remembered.items, music: `t:${playing}` }));
  };

  const stepSub = (delta: number) => {
    playSfx("tab");
    setPanel(null);
    view.sub?.step(delta);
  };

  const onPanelAction = (action: NierAction, repeat: boolean): boolean => {
    if (!panelDef || panelRow === undefined || !current) return false;
    const rows = panelDef.rows;
    switch (action) {
      case "up":
      case "down": {
        // Zone de droite sans lignes (notes, profil) : elle défile.
        if (panelDef.scroll) {
          (catGame ? catDetailRef : listDetailRef).current?.scrollBy({ top: action === "up" ? -90 : 90, behavior: repeat ? "auto" : "smooth" });
          return true;
        }
        const next = rows[stepIndex(Math.max(0, rows.indexOf(panelRow)), action === "up" ? -1 : 1, rows.length, !repeat)];
        if (next !== panelRow) playSfx("move");
        setPanel({ tabKey, itemId: current.id, row: next });
        return true;
      }
      case "confirm":
        if (!repeat) panelDef.activate(panelRow);
        return true;
      case "left":
      case "right":
        if (panelDef.adjust?.(panelRow, action === "left" ? -1 : 1)) return true;
        // Page d'un jeu : partie voisine, comme L2 / R2.
        if (view.page) {
          if (!repeat && view.sub) stepSub(action === "left" ? -1 : 1);
          return true;
        }
        if (action === "right") return true;
        playSfx("unfocus");
        setPanel(null);
        return true;
      case "back":
        playSfx("unfocus");
        setPanel(null);
        view.leave?.();
        return true;
      case "prevSub":
      case "nextSub":
        return !view.page;
      case "prevTab":
      case "nextTab":
        setPanel(null);
        return false;
      default:
        return true;
    }
  };

  const moveInGrid = (grid: NierGridView, move: "up" | "down" | "left" | "right"): boolean => {
    if (!current) return true;
    const next = view.items[nierGridMove(grid, view.items.indexOf(current), move, view.items.length)];
    if (next !== current) {
      playSfx("move");
      setItemId(next.id);
    }
    return true;
  };

  // Stick droit : lettre suivante / précédente d'une longue liste.
  const jumping = !!view.jump && !overlay && !catGame;
  const jumpBy = useRef<(delta: number) => void>(() => {});
  jumpBy.current = (delta) => {
    const id = current && view.jump?.(current.id, delta);
    if (!id || id === current.id) return;
    playSfx("move");
    setItemId(id);
  };
  useRightStick(jumping);
  useEffect(() => {
    if (!jumping) return;
    let pushed = 0;
    const iv = setInterval(() => {
      const move = readRightStick()?.drx;
      // Stick relâché : le reste d'un petit mouvement ne compte pas pour le suivant.
      pushed = move ? pushed + move : 0;
      if (Math.abs(pushed) < LETTER_DEG) return;
      jumpBy.current(pushed > 0 ? 1 : -1);
      pushed = 0;
    }, 60);
    return () => clearInterval(iv);
  }, [jumping]);

  const onAction = (action: NierAction, repeat: boolean): boolean => {
    // Livret ouvert en plein écran : il prend toutes les commandes.
    if (manualState()) return manualAction(action, repeat);
    if (overlay) return overlay.closing || (overlayAction.current?.(action, repeat) ?? true);
    if (catGame && catClosing) return true;
    if (panelRow !== undefined && onPanelAction(action, repeat)) return true;
    // → entre dans le panneau, sauf sur un item réglable (volume) où il sert à régler.
    if (current && panelDef?.rows.length && (action === "confirm" || (action === "right" && !view.adjustable?.(current.id)))) {
      playSfx("focus");
      setPanel({ tabKey, itemId: current.id, row: panelDef.initial ?? panelDef.rows[0] });
      return true;
    }
    const list = view.items;
    const index = current ? list.indexOf(current) : 0;
    switch (action) {
      case "up":
      case "down":
        if (view.grid) return moveInGrid(view.grid, action);
        // Boucle sur un appui simple ; s'arrête aux bords quand le bouton est maintenu.
        if (list.length) {
          const next = list[stepIndex(index, action === "up" ? -1 : 1, list.length, !repeat)];
          if (next !== current) playSfx("move");
          setItemId(next.id);
        }
        return true;
      case "prevSub":
      case "nextSub": {
        // Onglet Steam : Bibliothèque | Collections (la sélection de chacun est gardée).
        if (steamOpen && !catGame) {
          playSfx("tab");
          setSteamSub(STEAM_SUBS[stepIndex(STEAM_SUBS.indexOf(steamSub), action === "prevSub" ? -1 : 1, STEAM_SUBS.length, true)]);
          return true;
        }
        // Autre barre au-dessus de la liste (filtres du Catalogue).
        if (!view.sub) return false;
        stepSub(action === "prevSub" ? -1 : 1);
        return true;
      }
      case "secondary": {
        if (current && view.secondary) view.secondary(current.id);
        return true;
      }
      case "prevTab":
      case "nextTab": {
        // Page d'un jeu : pas d'onglets, comme sur la page d'un jeu Steam.
        if (catGame) return true;
        // Le serveur peut disparaître (déconnexion) pendant que l'onglet Amis est ouvert.
        const t = Math.max(0, tabs.findIndex((x) => x.id === tabId));
        playSfx("tab");
        setTabId(tabs[stepIndex(t, action === "prevTab" ? -1 : 1, tabs.length, true)].id);
        return true;
      }
      case "confirm":
        if (current) view.activate(current.id);
        return true;
      case "back":
        if (catGame) {
          // La page du jeu repart vers la droite, puis se ferme.
          playSfx("close");
          setCatClosing(true);
          return true;
        }
        return view.back?.() ?? false; // sur l'accueil, Steam garde la main
      case "left":
      case "right": {
        if (!current) return true;
        if (view.grid) return moveInGrid(view.grid, action);
        view.adjust?.(current.id, action === "left" ? -1 : 1);
        return true;
      }
      default:
        return true;
    }
  };

  const musicFooter = <MusicFooter onClick={showMusic} />;
  const listDetailRef = useRef<HTMLDivElement>(null);
  const catDetailRef = useRef<HTMLDivElement>(null);
  const panelFooter = (
    <>
      <NierHint button="UPDOWN" label={panelDef?.browseOnly || panelDef?.scroll ? t("browse") : t("choose")} />
      {panelRow !== undefined && panelDef?.adjustable?.(panelRow) ? (
        <NierHint button="LEFTRIGHT" label={t("adjust")} />
      ) : panelDef?.browseOnly || (panelDef?.scroll && panelDef.rows[0] === "scroll") ? null : (
        <NierHint button="A" label={t("confirm")} />
      )}
      <NierHint button="B" label={t("back")} />
    </>
  );
  // Sous la page d'un jeu Farfa project : la liste, sans curseur dans la zone de droite.
  const listDetail = catGame ? listView.detail(listCurrent?.id) : detail;
  const manual = manualState();
  const listHint = catGame ? listCurrent && listView.hint?.(listCurrent.id) : hint;
  const listPanelRow = catGame ? undefined : panelRow;

  return (
    // Plein écran, sous les autres pages Steam (z-index bas).
    <NierScreen zIndex={1} onAction={onAction}>
      <NierLayout
        tabs={tabs}
        activeTabId={tabId}
        onTabChange={(id) => setTabId(id as TabId)}
        status={<NierStatus time={time} battery={battery} wifi={wifi} bluetooth={bluetooth} />}
        menuTitle={listView.menuTitle}
        subTabs={
          steamOpen
            ? { labels: [t("tabLibrary"), t("tabCollections")], active: STEAM_SUBS.indexOf(steamSub), onChange: (i) => setSteamSub(STEAM_SUBS[i]) }
            : listView.sub && { labels: listView.sub.labels, active: listView.sub.active, onChange: (i) => listView.sub!.step(i - listView.sub!.active) }
        }
        grid={listView.grid}
        menuItems={listView.items}
        activeItemId={listCurrent?.id}
        onItemSelect={catGame ? () => {} : setItemId}
        onItemActivate={catGame ? undefined : listView.activate}
        detailTitle={listDetail.title}
        detailFocused={listPanelRow !== undefined}
        detailRef={listDetailRef}
        footerStart={!listView.grid && musicFooter}
        footer={
          listPanelRow !== undefined ? (
            panelFooter
          ) : (
            <>
              {listCurrent && listView.adjustable?.(listCurrent.id) && <NierHint button="LEFTRIGHT" label={t("adjust")} />}
              {listHint && <NierHint button="A" label={listHint} />}
              {listCurrent && listView.secondaryHint?.(listCurrent.id) && <NierHint button="X" label={listView.secondaryHint(listCurrent.id)!} />}
              {listCurrent && listView.jumpHint && <NierHint button="RSTICK" label={listView.jumpHint} />}
              {listView.grid && !listView.jump && settings.musicEnabled && <NierHint button="Y" label={t("music")} />}
              {listView.back && <NierHint button="B" label={t("back")} />}
            </>
          )
        }
      >
        {listDetail.content}
      </NierLayout>
      {intro !== null && <NierIntro key={intro} onDone={() => setIntro(null)} />}
      {catGame && (
        // Même présentation que la page d'un jeu Steam (GamePanel) : nom du jeu en titre, pas d'onglets.
        <NierSlideOver key={catRom ?? undefined} closing={catClosing} instant={catInstantFor.current === catRom} onClosed={closeCatGame}>
          <NierLayout
            title={catGame.title}
            status={<NierStatus time={time} battery={battery} wifi={wifi} bluetooth={bluetooth} />}
            menuTitle={catGame.menuTitle}
            subTabs={catGame.sub && { labels: catGame.sub.labels, active: catGame.sub.active, onChange: (i) => stepSub(i - catGame.sub!.active) }}
            page={catGame.page}
            menuItems={catGame.items}
            activeItemId={current?.id}
            onItemSelect={setItemId}
            onItemActivate={catGame.activate}
            detailTitle={detail.title}
            detailFocused={panelRow !== undefined}
            detailRef={catDetailRef}
            footerStart={musicFooter}
            footer={
              panelRow !== undefined ? (
                panelFooter
              ) : (
                <>
                  {current && catGame.secondaryHint?.(current.id) && <NierHint button="X" label={catGame.secondaryHint(current.id)!} />}
                  {hint && <NierHint button="A" label={hint} />}
                  <NierHint button="B" label={t("back")} />
                </>
              )
            }
          >
            {detail.content}
          </NierLayout>
        </NierSlideOver>
      )}
      {manual && <ManualReader view={manual} status={<NierStatus time={time} battery={battery} wifi={wifi} bluetooth={bluetooth} />} footerStart={musicFooter} />}
      {overlay && (
        <NierSlideOver closing={overlay.closing} instant={overlay.instant} onClosed={() => setOverlay(null)}>
          <GamePanel
            appid={overlay.appid}
            onBack={closeOverlay}
            onOriginal={() => openOriginalPage(overlay.appid)}
            actionRef={overlayAction}
            footerExtra={<MusicFooter onClick={showMusic} />}
          />
        </NierSlideOver>
      )}
    </NierScreen>
  );
}

// ───────────── Vues des onglets ─────────────

/** Jeu RomM d'un raccourci Steam créé par FarfaLauncher (null : jeu Steam ou autre raccourci). */
function farfaRomOf(appid: number, shortcuts: Record<string, number>): number | null {
  const found = Object.entries(shortcuts).find(([, a]) => Number(a) === appid);
  return found ? Number(found[0]) : null;
}

/** Fiche et reste de la page d'un jeu ouvert hors de l'onglet Farfa project. */
function setOpenFarfaGame(romId: number) {
  void loadDetails(romId).then(() => void loadSheet(romId));
}

/** Accueil : le dernier jeu en grand (le relancer, ouvrir sa page), puis les autres. */
function homeView(games: SteamGame[], empty: string, open: (g: SteamGame) => void, cat: ReturnType<typeof useCatalogue>): TabView {
  const view = gamesView(t("recentlyPlayed"), games, empty, open);
  const [last, ...others] = games;
  if (!last) return view;
  const romId = farfaRomOf(last.appid, cat.shortcuts);
  // Jeu de FarfaLauncher : sa boîte 3D, une fois sa fiche lue.
  const game = romId != null ? fullDetails(cat, romId)?.game : undefined;
  if (romId != null && !cat.details[romId] && catalogueReady()) setTimeout(() => void loadDetails(romId), 0);
  // Au milieu d'une phrase : « hier », pas « Hier ».
  const played = formatLastPlayed(last.lastPlayed).replace(/^./, (c) => c.toLowerCase());
  return {
    ...view,
    menuTitle: "",
    items: [{ id: "resume", label: t("resume") }, { id: "page", label: t("gamePage") }, ...others.map((g) => ({ id: String(g.appid), label: g.name }))],
    grid: {
      ...view.grid!,
      kind: "home",
      hero: {
        title: last.name,
        meta: last.playtime > 0 ? t("homePlayed", { time: formatPlaytime(last.playtime), last: played }) : t("homeLast", { last: played }),
        visual: hasBox(game) ? <CatBoxArt key={romId} source={game} /> : <NierImage key={last.appid} sources={last.covers} fallback={null} />,
      },
    },
    activate: (id) => {
      if (id === "resume") {
        playSfx("launch");
        launchGame(last);
      } else if (id === "page") open(last);
      else view.activate(id);
    },
    hint: (id) => (id === "resume" ? t("resume") : t("open")),
  };
}

/** Onglet listant des jeux : A ouvre la page du jeu. */
function gamesView(title: string, games: SteamGame[], empty: string, open: (g: SteamGame) => void, back?: () => boolean): TabView {
  const find = (id?: string) => games.find((g) => String(g.appid) === id);
  return {
    menuTitle: `${title}${games.length ? `, ${gamesCount(games.length)}` : ""}`,
    items: games.map((g) => ({ id: String(g.appid), label: g.name })),
    grid: {
      kind: "covers",
      images: (id) => find(id)?.covers ?? [],
      info: (id) => formatPlaytime(find(id)?.playtime ?? 0),
    },
    detail: () => ({ title, content: <NierGameDetail art={false} description={empty} /> }),
    activate: (id) => {
      const game = find(id);
      if (game) open(game);
    },
    hint: () => t("open"),
    back,
  };
}

function collectionsView(collections: SteamCollection[], open: (id: string) => void): TabView {
  const find = (id?: string) => collections.find((c) => c.id === id);
  return {
    menuTitle: `${t("tabCollections")}${collections.length ? ` · ${collections.length}` : ""}`,
    items: collections.map((c) => ({ id: c.id, label: c.name, badge: String(c.games.length) })),
    detail: (id) => {
      const c = find(id);
      if (!c) return { title: t("tabCollections"), content: <NierGameDetail art={false} description={t("noCollections")} /> };
      const playtime = c.games.reduce((sum, g) => sum + g.playtime, 0);
      const recent = [...c.games].sort((x, y) => y.lastPlayed - x.lastPlayed)[0];
      return {
        title: c.name,
        content: (
          <NierGameDetail
            image={(recent ?? c.games[0])?.banners}
            imageAlt={c.name}
            fields={[
              { label: t("games"), value: String(c.games.length) },
              { label: t("installedCount"), value: String(c.games.filter((g) => g.installed).length) },
              { label: t("totalPlaytime"), value: formatPlaytime(playtime) },
              { label: t("lastPlayedGame"), value: recent && recent.lastPlayed ? recent.name : "—" },
            ]}
          />
        ),
      };
    },
    activate: open,
    hint: () => t("open"),
  };
}

// ───────────── Système : réglages de l'extension ─────────────

const TOGGLES: { id: "themeSteamMenus"; label: StringKey; description: StringKey }[] = [
  { id: "themeSteamMenus", label: "themeSteam", description: "themeSteamDesc" },
];

interface UpdateState {
  status: UpdateStatus | null;
  checking: boolean;
  error: string | null;
  check: () => Promise<void>;
}

function useUpdateStatus(enabled: boolean): UpdateState {
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const check = async () => {
    setChecking(true);
    setError(null);
    try {
      setStatus(await getUpdateStatus());
    } catch (e) {
      console.error("[NieRDeck] vérification des mises à jour", e);
      setError(String(e));
    } finally {
      setChecking(false);
    }
  };
  useEffect(() => {
    if (enabled && !status && !checking) void check();
  }, [enabled]);
  return { status, checking, error, check };
}



const VOLUME_STEP = 10;
const BRIGHTNESS_STEP = 0.05;
const formatTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const VOLUMES: { id: "sfxVolume" | "musicVolume"; label: StringKey; title: StringKey }[] = [
  { id: "sfxVolume", label: "sfxVolume", title: "sfxShort" },
  { id: "musicVolume", label: "musicVolume", title: "musicShort" },
];

type Media = ReturnType<typeof useMedia>;

/** Titre de section dans la zone de droite. */
const Section = ({ children }: { children: ReactNode }) => <div className="nier-options-title">{children}</div>;
const Text = ({ children }: { children: ReactNode }) => (
  <p className="nier-game-description" style={{ margin: "6px 0 12px" }}>
    {children}
  </p>
);

/** Volume des bruitages ou de la musique, par pas de 10 %. */
function adjustVolume(settings: NierSettings, id: "sfxVolume" | "musicVolume", delta: number) {
  const value = Math.max(0, Math.min(100, settings[id] + delta * VOLUME_STEP));
  if (value !== settings[id]) {
    updateSettings({ [id]: value });
    playSfx(delta > 0 ? "volumeUp" : "volumeDown");
  }
}

const trackLabel = (x: { number: number | null; title: string }) => `${x.number != null ? `${String(x.number).padStart(2, "0")}. ` : ""}${x.title}`;

// ───────────── Musique : musiques de fond de NieRDeck ─────────────

/** Onglet Musique : réglages en tête de liste, puis les morceaux (A en joue un). */
function musicView(settings: NierSettings, media: Media, now: NowPlaying): TabView {
  const tracks = media?.music ?? [];
  // media vaut null tant que le backend n'a pas répondu : « chargement », pas « aucune musique ».
  const noMusic = media ? t("noMusic", { dir: media.musicDir ?? "~/Music/NieRDeck" }) : ct("loading");
  const playing = now.track;
  const items: NierMenuItem[] = [
    { id: "music", label: t("backgroundMusic"), badge: settings.musicEnabled ? t("on") : t("off") },
    { id: "shuffle", label: t("shuffle"), badge: settings.musicShuffle ? t("yes") : t("no") },
    { id: "musicVolume", label: t("musicVolume"), badge: settings.musicVolume ? `${settings.musicVolume} %` : t("muted") },
    ...(tracks.length
      ? tracks.map((x) => ({ id: `t:${x.id}`, label: trackLabel(x), badge: playing?.id === x.id ? (now.playing ? "▶" : "Ⅱ") : undefined }))
      : media
        ? [{ id: "reload", label: t("reloadMusic") }]
        : []),
  ];
  const progress = () => {
    const pct = now.duration ? Math.round((now.position / now.duration) * 100) : 0;
    return (
      <div className="nier-ach-progress">
        <div className="nier-ach-progress-label">
          <span>{playing && settings.musicEnabled ? trackLabel(playing) : t("musicDisabled")}</span>
          <span>{playing ? `${formatTime(now.position)} / ${formatTime(now.duration)}${now.playing ? "" : ` · ${t("paused")}`}` : ""}</span>
        </div>
        <div className="nier-ach-progress-bar">
          <div className="nier-ach-progress-fill" style={{ width: `${pct}%` }} />
        </div>
      </div>
    );
  };
  return {
    menuTitle: `${t("tabMusic")}${tracks.length ? ` · ${tracks.length}` : ""}`,
    items,
    detail: (id) => {
      if (!tracks.length) return { title: t("tabMusic"), content: <NierGameDetail art={false} description={noMusic} /> };
      const help =
        id === "music" ? t("musicToggleHelp") : id === "shuffle" ? t("shuffleHelp") : id === "musicVolume" ? t("volumeHelp") : t("tracksHelp", { n: tracks.length });
      return {
        title: id?.startsWith("t:") ? (tracks.find((x) => `t:${x.id}` === id)?.title ?? t("nowPlaying")) : t("nowPlaying"),
        content: (
          <div>
            {progress()}
            {id === "musicVolume" && <NierMeter label={t("musicVolume")} value={settings.musicVolume} mutedLabel={t("muted")} />}
            <Text>{help}</Text>
          </div>
        ),
      };
    },
    activate: (id) => {
      if (id === "music") {
        playSfx(settings.musicEnabled ? "toggleOff" : "toggleOn");
        updateSettings({ musicEnabled: !settings.musicEnabled });
      } else if (id === "shuffle") {
        playSfx(settings.musicShuffle ? "toggleOff" : "toggleOn");
        updateSettings({ musicShuffle: !settings.musicShuffle });
      } else if (id === "reload") {
        playSfx("confirm");
        void loadMedia(true);
      } else if (id.startsWith("t:")) {
        playSfx("confirm");
        playTrack(id.slice(2));
      }
    },
    adjust: (id, delta) => {
      if (id !== "musicVolume") return false;
      adjustVolume(settings, "musicVolume", delta);
      return true;
    },
    adjustable: (id) => id === "musicVolume",
    hint: (id) => (id === "musicVolume" ? undefined : id === "reload" ? t("reload") : t("choose")),
  };
}

function systemView(
  settings: NierSettings,
  updates: UpdateState,
  media: Media,
  sfxSetup: ReturnType<typeof useSfxSetup>,
  system: SteamSystemState,
  storage: StorageDrive[],
  cat: ReturnType<typeof useCatalogue>,
  openMusic: () => void,
): TabView {
  const status = updates.status;
  const sfxFound = !!media && Object.keys(media.sfx).length > 0;
  const onOff = (v: boolean | null) => (v == null ? "—" : v ? t("on") : t("off"));

  // ───── Options NieRDeck : les trois interrupteurs ─────
  const optionRows: NierOption[] = TOGGLES.map((x) => ({ id: x.id, label: t(x.label), badge: settings[x.id] ? t("on") : t("off"), active: settings[x.id] }));
  const optionsDetail = (row?: string) => {
    const selected = TOGGLES.find((x) => x.id === row);
    return (
      <div>
        <NierOptionList options={optionRows} selectedId={row} />
        <Text>{selected ? t(selected.description) : t("optionsHelp")}</Text>
      </div>
    );
  };

  // ───── Volume : bruitages et musique, chacun sous son titre ─────
  const sfxStatus =
    sfxSetup.step === "installingLoader"
      ? t("sfxInstalling")
      : sfxSetup.step === "downloadingPack"
        ? t("sfxDownloading")
        : sfxSetup.step === "error"
          ? t("sfxError", { error: sfxSetup.error })
          : sfxFound
            ? t("sfxPackInUse", { name: media?.sfxPack ?? "Audio Loader" })
            : t("noSfx");
  const volumeRows = ["sfxVolume", ...(sfxFound ? [] : ["install"])];
  const volumeRow = (v: (typeof VOLUMES)[number]): NierOption => ({ id: v.id, label: t(v.label), badge: settings[v.id] ? `${settings[v.id]} %` : t("muted") });
  const volumeDetail = (row?: string) => (
    <div>
      <Section>{t("sfxShort")}</Section>
      <NierMeter label={t("sfxVolume")} value={settings.sfxVolume} mutedLabel={t("muted")} />
      <NierOptionList
        options={[volumeRow(VOLUMES[0]), ...(sfxFound ? [] : [{ id: "install", label: sfxSetup.loaderInstalled ? t("sfxDownloadPack") : t("sfxInstallAll") }])]}
        selectedId={row}
      />
      <Text>{sfxStatus}</Text>
    </div>
  );

  // ───── Paramètres Steam : réglages de base, puis les vrais paramètres ─────
  const steamRows = ["wifi", "bluetooth", "airplane", "brightness", "openSteam"];
  const brightnessPct = system.brightness == null ? null : Math.round(system.brightness * 100);
  const steamDetail = (row?: string) => (
    <div>
      {storage.length > 0 && <Section>{t("storage")}</Section>}
      {storage.map((d, i) => {
        const used = d.capacity - d.free;
        const pct = Math.round((used / d.capacity) * 100);
        return (
          <div key={i} className="nier-ach-progress" style={{ marginBottom: 10 }}>
            <div className="nier-ach-progress-label">
              <span>{d.label || (d.internal ? t("internalDrive") : t("sdCard"))}</span>
              <span>{t("storageFree", { free: formatSize(d.free), total: formatSize(d.capacity) })}</span>
            </div>
            <div className="nier-ach-progress-bar">
              <div className="nier-ach-progress-fill" style={{ width: `${pct}%` }} />
            </div>
          </div>
        );
      })}
      <Section>{t("connectivity")}</Section>
      <NierOptionList
        options={[
          { id: "wifi", label: "Wi-Fi", badge: onOff(system.wifi), active: !!system.wifi },
          { id: "bluetooth", label: "Bluetooth", badge: onOff(system.bluetooth), active: !!system.bluetooth },
          { id: "airplane", label: t("airplaneMode"), badge: onOff(system.airplane), active: !!system.airplane },
        ]}
        selectedId={row}
      />
      <Section>{t("display")}</Section>
      <NierMeter label={t("brightness")} value={brightnessPct ?? 0} mutedLabel="0 %" />
      <NierOptionList options={[{ id: "brightness", label: t("brightness"), badge: brightnessPct == null ? "—" : `${brightnessPct} %` }]} selectedId={row} />
      <Section>{t("steamSettings")}</Section>
      <NierOptionList options={[{ id: "openSteam", label: t("openSteamSettings") }]} selectedId={row} />
      <Text>{row === undefined ? t("steamSettingsHelp") : t("steamSettingsDesc")}</Text>
    </div>
  );

  return {
    menuTitle: t("settings"),
    items: [
      { id: "options", label: t("nierOptions") },
      { id: "volume", label: t("volume") },
      { id: "music", label: t("tabMusic"), badge: settings.musicEnabled ? t("on") : t("off") },
      { id: "language", label: t("language"), badge: LANGS.find((l) => l.id === settings.language)?.label },
      { id: "updates", label: t("updates"), badge: updates.checking ? "…" : status?.available ? `→ ${status.latest}` : status?.current },
      catalogueSettingsItem(cat),
      // Comme le launcher : la section n'existe que si le gestionnaire la fournit (soutien.json).
      ...(catalogueReady() && supportInfo() ? [{ id: "support", label: ct("supportProject") }] : []),
      { id: "steam", label: t("steamSettings") },
      { id: "diagnostic", label: t("diagnostic") },
    ],
    detail: (id, row) => {
      if (id === "options") return { title: t("nierOptions"), content: optionsDetail(row) };
      if (id === "music") return { title: t("tabMusic"), content: <Text>{t("tracksHelp", { n: media?.music.length ?? 0 })}</Text> };
      if (id === "volume") return { title: t("volume"), content: volumeDetail(row) };
      if (id === "steam") return { title: t("steamSettings"), content: steamDetail(row) };
      if (id === "support") return { title: ct("supportProject"), content: supportDetail(row) };
      if (id === "language") {
        return {
          title: t("language"),
          content: (
            <div>
              <Text>{t("languageDesc")}</Text>
              <NierOptionList options={LANGS.map((l) => ({ id: l.id, label: l.label, active: l.id === settings.language }))} selectedId={row} />
            </div>
          ),
        };
      }
      if (id === catalogueSettingsId) return { title: t("tabSystem"), content: catalogueSettingsDetail(cat, row) };
      if (id === "updates") {
        return {
          title: t("updates"),
          content: (
            <NierGameDetail
              art={false}
              fields={[
                { label: t("installedVersion"), value: status?.current ?? "…" },
                { label: t("latestVersion"), value: updates.checking ? t("checking") : (status?.latest ?? "—") },
              ]}
              description={
                updates.error
                  ? t("updateCheckFailed", { error: updates.error })
                  : status?.error
                    ? t("githubError", { error: status.error })
                    : status?.available
                      ? t("updateAvailable")
                      : t("upToDate")
              }
            />
          ),
        };
      }
      const d = libraryDiagnostic();
      return {
        title: t("diagnostic"),
        content: (
          <NierGameDetail
            art={false}
            fields={[
              { label: t("diagShortcuts"), value: d.shortcuts },
              { label: "Audio Loader", value: sfxSetup.loaderInstalled ? t("yes") : t("no") },
              { label: t("sfxShort"), value: media?.sfxPack ?? t("no") },
              { label: "SteamGridDB", value: hasSteamGridDb() ? t("yes") : t("no") },
            ]}
            description={t("diagnosticDesc")}
          />
        ),
      };
    },
    activate: (id) => {
      if (id === "music") {
        playSfx("confirm");
        openMusic();
      } else if (id === "updates") {
        playSfx("confirm");
        if (status?.available)
          installUpdate(status)
            .then(() => toaster.toast({ title: "NieRDeck", body: t("updateConfirmInDecky") }))
            .catch((e) => toaster.toast({ title: "NieRDeck", body: t("updateInstallFailed", { error: String(e) }) }));
        else void updates.check();
      }
    },
    panel: (id) => {
      if (id === catalogueSettingsId) return catalogueSettingsPanel(cat);
      if (id === "support") {
        const rows = supportRows().map((r) => r.id);
        return rows.length ? { rows, activate: activateSupportRow } : undefined;
      }
      if (id === "options") {
        return {
          rows: TOGGLES.map((x) => x.id),
          activate: (row) => {
            const toggle = TOGGLES.find((x) => x.id === row);
            if (!toggle) return;
            playSfx(settings[toggle.id] ? "toggleOff" : "toggleOn");
            updateSettings({ [toggle.id]: !settings[toggle.id] });
          },
        };
      }
      if (id === "volume") {
        return {
          rows: volumeRows,
          activate: (row) => {
            if (row !== "install") return;
            playSfx("confirm");
            void setupNierSounds();
          },
          adjust: (row, delta) => {
            if (row !== "sfxVolume") return false;
            adjustVolume(settings, row, delta);
            return true;
          },
          adjustable: (row) => row === "sfxVolume",
        };
      }
      if (id === "steam") {
        return {
          rows: steamRows,
          activate: (row) => {
            const flip = (v: boolean | null) => {
              playSfx(v ? "toggleOff" : "toggleOn");
              return !v;
            };
            if (row === "wifi") setWifi(flip(system.wifi));
            else if (row === "bluetooth") setBluetooth(flip(system.bluetooth));
            else if (row === "airplane") setAirplaneMode(flip(system.airplane));
            else if (row === "openSteam") {
              playSfx("confirm");
              Navigation.Navigate("/settings");
            }
          },
          adjust: (row, delta) => {
            if (row !== "brightness" || system.brightness == null) return false;
            setBrightness(system.brightness + delta * BRIGHTNESS_STEP);
            playSfx(delta > 0 ? "volumeUp" : "volumeDown");
            return true;
          },
          adjustable: (row) => row === "brightness",
        };
      }
      if (id === "language") {
        return {
          rows: LANGS.map((l) => l.id),
          initial: settings.language,
          activate: (row) => {
            playSfx("confirm");
            updateSettings({ language: row as NierSettings["language"] });
          },
        };
      }
      return undefined;
    },
    hint: (id) =>
      id === "updates"
          ? status?.available
            ? t("install")
            : t("check")
          : id === "music"
            ? t("open")
          : id === "diagnostic"
            ? undefined
            : t("choose"),
  };
}
