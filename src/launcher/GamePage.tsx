// Page d'un jeu au style NieR, glissée par-dessus le launcher.
// À gauche : la jaquette ; à droite : les actions, ou la liste des collections.
import { Navigation, useParams } from "@decky/ui";
import { useEffect, useState, type MutableRefObject, type ReactNode } from "react";
import { NierHint, NierImage, NierLayout, NierOptionList, NierStatus } from "../nier-ui";
import { gameCollections, hasSteamGridDb, setInCollection, steamGridDbRoute } from "./collections";
import { playSfx } from "./audio";
import { stepIndex, type NierAction, type NierActionHandler } from "./GamepadRoot";
import { formatSize, t } from "./i18n";
import { launcherState, takeLaunchedFromNier } from "./launcherState";
import { formatLastPlayed, formatPlaytime, getGame, launchGame, type SteamGame } from "./steamLibrary";
import { useBattery, useBluetooth, useClock, useWifi } from "./useSystemStatus";
import { nierTheme } from "./settings";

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
  /** Au début du pied de page (morceau en cours...). */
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
  // La liste des collections est ouverte à la place des boutons.
  const [panelFocus, setPanelFocus] = useState(false);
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
      setCollectionRow(collections[0]?.id ?? null);
      setItemIdState(id);
      playSfx("open");
      setPanelFocus(true);
    }
  };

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
    if (panelFocus) {
      const index = Math.max(0, collections.findIndex((c) => c.id === collectionRow));
      switch (action) {
        case "up":
        case "down": {
          if (!collections.length) return true;
          const next = collections[stepIndex(index, action === "up" ? -1 : 1, collections.length, !repeat)];
          if (next.id !== collectionRow) playSfx("move");
          setCollectionRow(next.id);
          return true;
        }
        case "confirm":
          if (!repeat && collections.length) toggleCollection(collections[index].id);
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
      case "back":
        playSfx("close");
        onBack();
        return true;
      default:
        return true;
    }
  };

  // Au milieu d'une phrase : « hier », pas « Hier ».
  const last = formatLastPlayed(game.lastPlayed).replace(/^./, (c) => c.toLowerCase());
  const meta = [
    game.playtime > 0 ? t("homePlayed", { time: formatPlaytime(game.playtime), last }) : game.lastPlayed ? t("homeLast", { last }) : "",
    !game.installed ? t("notInstalled") : game.sizeOnDisk ? formatSize(game.sizeOnDisk) : "",
  ];

  return (
    <NierLayout
      theme={nierTheme()}
      title={game.name}
      status={<NierStatus time={time} battery={battery} wifi={wifi} bluetooth={bluetooth} />}
      menuTitle={panelFocus ? t("collectionsItem") : ""}
      menuItems={items.map(({ id, label, badge }) => ({ id, label, badge }))}
      activeItemId={current.id}
      onItemSelect={(id) => id !== current.id && setItemId(id as ItemId)}
      onItemActivate={(id) => activate(id as ItemId)}
      page={{
        visual: <NierImage key={appid} sources={game.covers.concat(game.heroes, game.banners)} fallback={null} />,
        meta: meta.filter(Boolean).join(", "),
        open: panelFocus,
      }}
      footerStart={footerExtra}
      footer={
        <>
          {panelFocus && <NierHint button="UPDOWN" label={t("choose")} />}
          {panelFocus ? <NierHint button="A" label={t("addRemove")} /> : current.hint && <NierHint button="A" label={current.hint} />}
          <NierHint button="B" label={t("back")} />
        </>
      }
    >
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
        selectedId={collectionRow ?? undefined}
        onActivate={toggleCollection}
      />
    </NierLayout>
  );
}
