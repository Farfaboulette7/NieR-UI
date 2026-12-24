import { DropdownItem, PanelSection, PanelSectionRow, staticClasses, ToggleField } from "@decky/ui";
import { definePlugin, routerHook } from "@decky/api";
import { useEffect, useRef, useState } from "react";
import { stopMusic } from "./launcher/audio";
import { LaunchScreen } from "./launcher/LaunchScreen";
import { GamePageSwitch } from "./launcher/GamePage";
import { HomeSwitch } from "./launcher/HomeSwitch";
import { LauncherPage } from "./launcher/LauncherPage";
import { NIER_ROUTE } from "./launcher/launcherState";
import { NierIcon, setFarfaMenuEntry } from "./launcher/steamMainMenu";
import { getSettings, loadSettings, nierTheme, onSettingsChange, updateSettings, useSettings } from "./launcher/settings";
import { LANGS, t } from "./launcher/i18n";
import { notifyIfUpdateAvailable, UpdatesSection } from "./launcher/Updates";
import { registerSteamDocument, setSteamMenuTheme, themedWindows } from "./launcher/steamMenuTheme";
import { bindCatalogueEvents, loadCatalogue } from "./catalogue/store";
import { bindSaveWatch } from "./catalogue/saveWatch";
import { bindPresence } from "./catalogue/social";

const HOME_ROUTE = "/library/home";
const GAME_ROUTE = "/library/app/:appid";

/** Liste des fenêtres habillées, rafraîchie tant que le panneau est ouvert. */
function useThemedWindows(): string {
  const [list, setList] = useState(() => themedWindows().join(", "));
  useEffect(() => {
    const iv = setInterval(() => setList(themedWindows().join(", ")), 1000);
    return () => clearInterval(iv);
  }, []);
  return list;
}

function QuickAccessPanel() {
  const [settings, loaded] = useSettings();
  const windows = useThemedWindows();
  // Ce panneau est affiché dans la fenêtre d'accès rapide : on la signale au thème.
  const anchor = useRef<HTMLDivElement>(null);
  useEffect(() => registerSteamDocument(anchor.current?.ownerDocument), []);
  return (
    <>
    <PanelSection>
      <div ref={anchor} style={{ display: "none" }} />
      <PanelSectionRow>
        <ToggleField
          label={t("themeSteam")}
          description={
            settings.themeSteamMenus
              ? t("themedWindows", { list: windows || t("themedNone") })
              : t("themeSteamDesc")
          }
          checked={settings.themeSteamMenus}
          disabled={!loaded}
          onChange={(on) => updateSettings({ themeSteamMenus: on })}
        />
      </PanelSectionRow>
      <PanelSectionRow>
        <DropdownItem
          label={t("language")}
          rgOptions={LANGS.map((l) => ({ data: l.id, label: l.label }))}
          selectedOption={settings.language}
          disabled={!loaded}
          onChange={(o) => updateSettings({ language: o.data })}
        />
      </PanelSectionRow>
    </PanelSection>
    <UpdatesSection />

    </>
  );
}

export default definePlugin(() => {
  // Le thème des menus suit le réglage (et attend qu'il soit chargé).
  let menuTheme = "";
  const syncMenuTheme = () => {
    const on = getSettings().themeSteamMenus;
    const wanted = `${on} ${nierTheme()}`;
    if (wanted === menuTheme) return;
    menuTheme = wanted;
    setSteamMenuTheme(on, nierTheme());
  };
  const stopSync = onSettingsChange(syncMenuTheme);
  void loadSettings();
  // Catalogue FarfaLauncher : état du moteur et installations en cours.
  const unbindCatalogue = bindCatalogueEvents();
  // Sauvegardes des jeux du Catalogue : fermeture, mise en veille, réveil.
  const unbindSaveWatch = bindSaveWatch();
  // NieRDeck ouvert : présent pour les amis, comme le launcher ouvert.
  const unbindPresence = bindPresence();
  void loadCatalogue();
  // Laisse Steam finir de démarrer avant d'interroger GitHub.
  const updateTimer = setTimeout(() => void notifyIfUpdateAvailable(), 15_000);

  // Écran de lancement d'un jeu, par-dessus toutes les pages Steam.
  routerHook.addGlobalComponent("NieRDeckLaunch", LaunchScreen);
  // NieRDeck a sa page, ouverte par « Farfa project » dans le menu STEAM ; l'accueil reste celui de Steam.
  routerHook.addRoute(NIER_ROUTE, () => <LauncherPage />, { exact: true });
  setFarfaMenuEntry(true);

  // Accueil Steam, laissé tel quel : ⧉ y ouvre NieRDeck.
  const homePatch = routerHook.addPatch(HOME_ROUTE, (props: any) => {
    try {
      const original = props.children;
      if (original != null && original?.type !== HomeSwitch) props.children = <HomeSwitch original={original} />;
    } catch (e) {
      console.error("[NieRDeck] patch de l'accueil", e);
    }
    return props;
  });

  // Page d'un jeu : celle de Steam, sauf au lancement depuis NieRDeck (retour à NieRDeck).
  const gamePatch = routerHook.addPatch(GAME_ROUTE, (props: any) => {
    try {
      const original = props.children;
      if (original != null && original?.type !== GamePageSwitch) props.children = <GamePageSwitch original={original} />;
    } catch (e) {
      console.error("[NieRDeck] patch de la page de jeu", e);
    }
    return props;
  });

  return {
    name: "NieRDeck",
    titleView: <div className={staticClasses.Title}>NieRDeck</div>,
    content: <QuickAccessPanel />,
    icon: <NierIcon />,
    onDismount() {
      stopSync();
      unbindCatalogue();
      unbindSaveWatch();
      unbindPresence();
      clearTimeout(updateTimer);
      setSteamMenuTheme(false);
      stopMusic();
      setFarfaMenuEntry(false);
      routerHook.removeRoute(NIER_ROUTE);
      routerHook.removePatch(HOME_ROUTE, homePatch);
      routerHook.removePatch(GAME_ROUTE, gamePatch);
      routerHook.removeGlobalComponent("NieRDeckLaunch");
    },
  };
});
