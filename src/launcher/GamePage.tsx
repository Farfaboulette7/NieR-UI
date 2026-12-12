// Page d'un jeu au style NieR, glissée par-dessus le launcher.
// À gauche : les actions (Jouer, Informations, Succès, page Steam d'origine) ;
// à droite : l'image du jeu ou le contenu de l'entrée sélectionnée.
import { Navigation, useParams } from "@decky/ui";
import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { NierGameDetail, NierHint, NierLayout, NierOptionList, NierStatus, type NierButton } from "../nier-ui";
import { gameCollections, hasSteamGridDb, setInCollection, steamGridDbRoute } from "./collections";
import { playSfx } from "./audio";
import { stepIndex, type NierAction, type NierActionHandler } from "./GamepadRoot";
import { formatSize, t } from "./i18n";
import { launcherState, takeLaunchedFromNier } from "./launcherState";
import { formatLastPlayed, formatPlaytime, getGame, launchGame, type SteamGame } from "./steamLibrary";
import { useBattery, useBluetooth, useClock, useWifi } from "./useSystemStatus";

/**
 * Page d'un jeu Steam : celle de Steam, sauf juste après un lancement depuis NieRDeck.
 * Steam l'ouvre alors par-dessus NieRDeck ; on y revient aussitôt (la page NieR du jeu,
 * ou sa page Farfa project, y est restée ouverte).
 */
export function GamePageSwitch({ original }: { original: ReactNode }) {
  const { appid } = useParams<{ appid: string }>();
  const [back] = useState(() => takeLaunchedFromNier(Number(appid)));
  useEffect(() => {
    if (back) Navigation.NavigateBack();
  }, [back]);
  return back ? null : <>{original}</>;
}

// ───────────── Page NieR ─────────────

/** Le jeu, relu régulièrement (temps de jeu et dernière session changent après une partie). */
function useGame(appid: number): SteamGame | null {
  const [game, setGame] = useState(() => getGame(appid));
  useEffect(() => {
    setGame(getGame(appid));
    const iv = setInterval(() => setGame(getGame(appid)), 5000);
    return () => clearInterval(iv);
  }, [appid]);
  return game;
}

type ItemId = "play" | "collections" | "artwork" | "steam";

/** Ouvre la page Steam d'origine d'un jeu. */
export function openOriginalPage(appid: number) {
  Navigation.Navigate(`/library/app/${appid}`);
}

export interface GamePanelProps {
  appid: number;
  /** B : retour à l'écran précédent. */
  onBack: () => void;
  /** « Page Steam d'origine » et « Installer ». */
  onOriginal: () => void;
  /** Reçoit le gestionnaire manette de la page, à appeler par l'écran qui la contient. */
  actionRef: MutableRefObject<NierActionHandler | null>;
  /** Ajouté au pied de page, après les aides STEAM / ··· (morceau en cours...). */
  footerExtra?: ReactNode;
}

/**
 * Contenu de la page d'un jeu, sans écran autour : affiché seul (route Steam)
 * ou glissé par-dessus le launcher.
 */
export function GamePanel({ appid, onBack, onOriginal, actionRef, footerExtra }: GamePanelProps) {
  const time = useClock();
  const battery = useBattery();
  const wifi = useWifi();
  const bluetooth = useBluetooth();
  const game = useGame(appid);
  const [itemId, setItemIdState] = useState<ItemId>("play");
  // La zone de droite a la main : haut/bas la font défiler, B ou gauche rend la main au menu.
  const [panelFocus, setPanelFocus] = useState(false);
  const detailRef = useRef<HTMLDivElement>(null);
  // Collection sous le curseur, quand la liste des collections a la main.
  const [collectionRow, setCollectionRow] = useState<string | null>(null);
  const [, setRev] = useState(0);
  const setItemId = (id: ItemId) => {
    setItemIdState(id);
    setPanelFocus(false);
  };

  // Jeu inconnu de la bibliothèque (bêta, jeu non possédé…) : la page Steam saura mieux faire.
  // Il ne reste pas glissé sur le launcher, sinon le retour le renverrait aussitôt vers Steam (boucle).
  useEffect(() => {
    if (!game) {
      if (launcherState.overlayAppid === appid) launcherState.overlayAppid = null;
      onOriginal();
    }
  }, [game === null, appid]);
  if (!game) {
    actionRef.current = null;
    return null;
  }

  const collections = gameCollections(appid);
  const memberCount = collections.filter((c) => c.member).length;

  const items: { id: ItemId; label: string; badge?: string; hint?: string }[] = [
    { id: "play", label: game.installed ? t("play") : t("install"), hint: game.installed ? t("launch") : t("install") },
    // Catégories Steam du jeu, modifiables comme dans Steam.
    { id: "collections", label: t("collectionsItem"), hint: t("edit"), badge: memberCount ? String(memberCount) : undefined },
    // Avec le plugin SteamGridDB : son écran de choix des images.
    ...(hasSteamGridDb() ? [{ id: "artwork" as const, label: t("editArtwork"), hint: t("open") }] : []),
    { id: "steam", label: t("steamPage"), hint: t("open") },
  ];
  const current = items.find((i) => i.id === itemId) ?? items[0];

  const activate = (id: ItemId) => {
    if (id === "play") {
      if (game.installed) {
        playSfx("launch");
        launchGame(game);
      } else {
        playSfx("confirm");
        onOriginal(); // le bouton Installer est sur la page Steam
      }
    } else if (id === "steam") {
      playSfx("confirm");
      onOriginal();
    } else if (id === "artwork") {
      playSfx("confirm");
      Navigation.Navigate(steamGridDbRoute(appid));
    } else {
      if (id === "collections") setCollectionRow(collections[0]?.id ?? null);
      setItemIdState(id);
      if (!panelFocus) playSfx("focus");
      setPanelFocus(true);
    }
  };
  const browsable = current.id === "collections";

  const toggleCollection = (id: string) => {
    const c = collections.find((x) => x.id === id);
    if (!c || c.dynamic) return;
    if (setInCollection(id, appid, !c.member)) {
      playSfx(c.member ? "toggleOff" : "toggleOn");
      setRev((r) => r + 1);
    }
  };

  actionRef.current = (action: NierAction, repeat: boolean): boolean => {
    // Liste des collections : haut/bas choisit, A ajoute ou retire le jeu.
    if (panelFocus && current.id === "collections" && collections.length) {
      const index = Math.max(0, collections.findIndex((c) => c.id === collectionRow));
      switch (action) {
        case "up":
        case "down": {
          const next = collections[stepIndex(index, action === "up" ? -1 : 1, collections.length, !repeat)];
          if (next.id !== collectionRow) playSfx("move");
          setCollectionRow(next.id);
          return true;
        }
        case "confirm":
          if (!repeat) toggleCollection(collections[index].id);
          return true;
        case "left":
        case "back":
          playSfx("unfocus");
          setPanelFocus(false);
          return true;
        default:
          return true;
      }
    }
    if (panelFocus) {
      switch (action) {
        case "up":
        case "down":
          detailRef.current?.scrollBy({ top: action === "up" ? -90 : 90, behavior: repeat ? "auto" : "smooth" });
          return true;
        case "left":
        case "back":
          playSfx("unfocus");
          setPanelFocus(false);
          return true;
        default:
          return true;
      }
    }
    const index = items.indexOf(current);
    switch (action) {
      case "up":
      case "down":
      {
        const next = items[stepIndex(index, action === "up" ? -1 : 1, items.length, !repeat)];
        if (next !== current) playSfx("move");
        setItemId(next.id);
        return true;
      }
      case "confirm":
        activate(current.id);
        return true;
      case "right":
        if (browsable) activate(current.id);
        return true;
      case "back":
        playSfx("close");
        onBack();
        return true;
      default:
        return true;
    }
  };

  const heroes = game.heroes.concat(game.banners);
  let detail: ReactNode;
  if (current.id === "collections") {
    detail = (
      <div>
        <p className="nier-game-description" style={{ marginBottom: 14 }}>
          {collections.length ? t("collectionsHelp") : t("noCollections")}
        </p>
        <NierOptionList
          options={collections.map((c) => ({
            id: c.id,
            label: c.name,
            active: c.member,
            badge: c.dynamic ? t("collectionAuto") : c.member ? t("inCollection") : undefined,
          }))}
          selectedId={panelFocus ? (collectionRow ?? undefined) : undefined}
          onActivate={toggleCollection}
        />
      </div>
    );
  } else if (current.id === "artwork") {
    detail = <NierGameDetail image={heroes} description={t("editArtworkDesc")} />;
  } else if (current.id === "steam") {
    detail = (
      <NierGameDetail
        image={heroes}
        description={t("steamPageDesc")}
      />
    );
  } else {
    detail = (
      <NierGameDetail
        image={heroes}
        imageAlt={game.name}
        fields={[
          { label: t("playtime"), value: formatPlaytime(game.playtime) },
          { label: t("lastSession"), value: formatLastPlayed(game.lastPlayed) },
          { label: t("size"), value: game.installed ? formatSize(game.sizeOnDisk) : "—" },
          { label: t("status"), value: game.installed ? t("installed") : t("notInstalled") },
        ]}
      />
    );
  }

  const confirmHint: { button: NierButton; label: string } | null = current.hint ? { button: "A", label: current.hint } : null;

  return (
    <NierLayout
      title={game.name}
      status={<NierStatus time={time} battery={battery} wifi={wifi} bluetooth={bluetooth} />}
      menuTitle={t("gameMenu")}
      menuItems={items.map(({ id, label, badge }) => ({ id, label, badge }))}
      activeItemId={current.id}
      onItemSelect={(id) => id !== current.id && setItemId(id as ItemId)}
      onItemActivate={(id) => activate(id as ItemId)}
      detailTitle={current.id === "play" ? game.name : current.label}
      detailFocused={panelFocus}
      detailRef={detailRef}
      footerStart={
        <>
          <NierHint button="STEAM" label={t("menu")} />
          <NierHint button="QAM" label={t("quickAccess")} />
          <NierHint button="VIEW" label={t("steamHome")} />
          {footerExtra}
        </>
      }
      footer={
        panelFocus && current.id === "collections" ? (
          <>
            <NierHint button="UPDOWN" label={t("choose")} />
            <NierHint button="A" label={t("addRemove")} />
            <NierHint button="B" label={t("gameMenu")} />
          </>
        ) : panelFocus ? (
          <>
            <NierHint button="UPDOWN" label={t("scroll")} />
            <NierHint button="B" label={t("gameMenu")} />
          </>
        ) : (
          <>
            {confirmHint && <NierHint button={confirmHint.button} label={confirmHint.label} />}
            <NierHint button="B" label={t("back")} />
          </>
        )
      }
    >
      {detail}
    </NierLayout>
  );
}
