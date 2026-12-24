// Onglet « Farfa project » : les jeux du serveur RomM de FarfaLauncher, par console. A sur un
// jeu ouvre sa page (gamePage.tsx : les onglets de la page de jeu du launcher). Et l'entrée
// Système → FarfaLauncher (serveur, jeton, moteur, sauvegardes).
// Même structure que les autres onglets (TabView) : NieRDeck dessine, ce module
// fournit le contenu.
import type { ReactNode } from "react";
import { NierGameDetail, NierOptionList, type NierMenuItem } from "../nier-ui";
import { playSfx } from "../launcher/audio";
import type { PanelDef, TabView } from "../launcher/tabView";
import { locale, t } from "../launcher/i18n";
import { ct, type CatKey } from "./i18n";
import { promptText } from "./prompt";
import { gamePageView, kindLabel } from "./gamePage";
import { checkRa, loadRa, openRaProfile, raState } from "./store";
import { myReportsView, myRequestsView, requestsCount, unreadReports } from "./community";
import { friendsPresent, friendsView, newVersion, statsView, versionsView } from "./social";
import { trophiesBadge, trophiesView } from "./trophies";
import { adjustLimit, downloadsCount, downloadsView, limitLabel } from "./extras";
import {
  CAT_KINDS,
  configure,
  consoleIcon,
  imageUrl,
  isNewGame,
  loadConsoles,
  loadList,
  logout,
  matchesKind,
  setOpenGame,
  setOpenList,
  stepKind,
  syncSaves,
  toggleFavorite,
  updateEngine,
  type CatGame,
  type CatKind,
  type catalogueState,
} from "./store";

type CatState = ReturnType<typeof catalogueState>;

const Text = ({ children }: { children: ReactNode }) => (
  <p className="nier-game-description" style={{ margin: "6px 0 12px" }}>
    {children}
  </p>
);

const listTitle = (cat: CatState, key: string) => {
  if (key === "installed") return ct("installed");
  if (key === "favorites") return ct("favorites");
  if (key.startsWith("search:")) return ct("searchResults", { term: key.slice(7) });
  const id = Number(key.slice(8));
  return id === -1 ? ct("recomps") : (cat.consoles?.find((c) => c.id === id)?.name ?? ct("games"));
};

/** Étiquette d'une jaquette : seulement ce qui distingue le jeu (installé, mise à jour, nouveau). */
function coverTag(cat: CatState, g: CatGame): Pick<NierMenuItem, "badge" | "alert"> {
  const p = cat.progress[g.id];
  if (p) return { badge: p.total > 0 ? `${Math.round((p.done / p.total) * 100)} %` : ct("badgeInstalling") };
  if (g.update) return { badge: ct("tagUpdate"), alert: true };
  if (g.installed) return { badge: ct("badgeInstalled") };
  return isNewGame(g) ? { badge: ct("badgeNew") } : {};
}

const message = (text: string): ReactNode => <NierGameDetail art={false} description={text} />;

const svgIcon = (d: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
    <path d={d} />
  </svg>
);
/** Tuiles sans image sur le serveur : une puce pour les recomps, un écran pour le reste. */
const RECOMP_ICON = svgIcon("M7 7h10v10H7zM9.5 7V3M14.5 7V3M9.5 21v-4M14.5 21v-4M7 9.5H3M7 14.5H3M21 9.5h-4M21 14.5h-4");
const SCREEN_ICON = svgIcon("M3 5h18v12H3zM12 17v3M8 20h8");

/** Page du jeu ouvert, glissée par-dessus la liste comme la page d'un jeu Steam ; null sinon. */
export function catalogueGameView(cat: CatState): TabView | null {
  const open = cat.openList;
  if (!open || cat.openGame == null) return null;
  const game = cat.lists[open]?.games.find((g) => g.id === cat.openGame);
  return gamePageView(cat, cat.openGame, game);
}

/** Écrans de l'onglet Amis ; les autres listes ouvertes sont dans l'onglet Jeux. */
const SOCIAL_VIEWS: Record<string, () => TabView> = {
  friends: friendsView,
  trophies: trophiesView,
  stats: statsView,
  // Messages du joueur : ses signalements (discussions avec le support) et ses demandes de jeux.
  "my-reports": myReportsView,
  "my-requests": myRequestsView,
  versions: versionsView,
};
export const isSocialList = (key: string | null) => !!key && key in SOCIAL_VIEWS;

/** Onglet Jeux : consoles, puis jeux de la console ouverte (la page du jeu est à part). */
export function catalogueView(cat: CatState): TabView {
  if (!cat.consoles) setTimeout(() => void loadConsoles(), 0);
  const open = isSocialList(cat.openList) ? null : cat.openList;
  if (open === "downloads") return downloadsView();
  if (open) {
    const list = cat.lists[open];
    // Liste vidée (jeu installé ou désinstallé) : relue.
    if (!list) setTimeout(() => void loadList(open), 0);
    // Filtre de la liste (Tous / Installés / Recomp / Émulation), comme la bibliothèque du launcher.
    const games = (list?.games ?? []).filter((g) => matchesKind(g, cat.kind));
    const find = (id?: string) => games.find((g) => `g:${g.id}` === id);
    return {
      menuTitle: `${listTitle(cat, open)}${games.length ? `, ${gamesCount(games.length)}` : ""}${list?.loading && games.length ? "…" : ""}`,
      items: games.map((g): NierMenuItem => ({ id: `g:${g.id}`, label: `${cat.favorites.has(g.id) ? "★ " : ""}${g.name}`, ...coverTag(cat, g) })),
      grid: {
        kind: "covers",
        images: (id) => [imageUrl(find(id)?.coverUrl)].filter(Boolean) as string[],
        info: (id) => {
          const g = find(id);
          return g ? [g.releaseYear, kindLabel(g, undefined)].filter(Boolean).join(", ") : "";
        },
      },
      sub: {
        labels: CAT_KINDS.map((k) => ct(KIND_LABEL[k])),
        active: CAT_KINDS.indexOf(cat.kind),
        step: (delta) => stepKind(delta),
      },
      // Stick droit : lettre précédente / suivante (« # » : chiffres et autres alphabets).
      jump: (id, delta) => {
        const g = find(id);
        if (!g || !games.length) return undefined;
        const present = LETTERS.filter((l) => games.some((x) => letterOf(x.name) === l));
        const at = present.indexOf(letterOf(g.name));
        const next = present[(at + delta + present.length) % present.length];
        const target = games.find((x) => letterOf(x.name) === next);
        return target ? `g:${target.id}` : undefined;
      },
      jumpHint: ct("letterHint"),
      secondary: (id) => {
        const g = find(id);
        if (!g) return;
        playSfx(cat.favorites.has(g.id) ? "toggleOff" : "toggleOn");
        void toggleFavorite(g.id, g.name);
      },
      secondaryHint: (id) => {
        const g = find(id);
        // Court, le pied de page est plein ; l'étoile et la notification disent l'état.
        return g ? ct("favoriteAdd") : undefined;
      },
      detail: () => ({
        title: listTitle(cat, open),
        content: message(
          list?.loading || !list
            ? ct("loading")
            : list.error
              ? ct("error", { error: list.error })
              : cat.kind !== "all" && list.games.length
                ? ct("emptyKind", { kind: ct(KIND_LABEL[cat.kind]) })
                : ct("empty"),
        ),
      }),
      activate: (id) => {
        const game = find(id);
        if (!game) return;
        playSfx("confirm");
        setOpenGame(game.id);
      },
      hint: () => ct("openGame"),
      back: () => {
        playSfx("back");
        setOpenList(null);
        return true;
      },
    };
  }

  const consoles = cat.consoles ?? [];
  const head: NierMenuItem[] = [
    { id: "search", label: ct("search") },
    { id: "installed", label: ct("installed"), badge: cat.status?.data?.installed ? String(cat.status.data.installed) : undefined },
    { id: "favorites", label: ct("favorites"), badge: cat.favorites.size ? String(cat.favorites.size) : undefined },
    { id: "steam", label: t("tabSteam") },
    // File des téléchargements, seulement quand il y en a.
    ...(downloadsCount() ? [{ id: "downloads", label: ct("downloads"), badge: String(downloadsCount()) }] : []),
  ];
  const find = (id: string) => consoles.find((c) => `console:${c.id}` === id);
  return {
    menuTitle: "",
    items: [
      ...head,
      ...consoles.map((c) => ({
        id: `console:${c.id}`,
        label: c.id === -1 ? ct("recomps") : c.name,
        badge: gamesCount(c.romCount),
        icon: c.id === -1 ? RECOMP_ICON : SCREEN_ICON,
      })),
    ],
    grid: {
      kind: "tiles",
      head: head.length,
      images: (id) => {
        const c = find(id);
        const icon = c && consoleIcon(c);
        return icon ? [icon] : [];
      },
      // Pas encore de consoles : dire pourquoi, sous les boutons.
      note: consoles.length ? undefined : cat.consolesError ? ct("error", { error: cat.consolesError }) : cat.consoles ? ct("noConsoles") : ct("loading"),
    },
    detail: () => ({ title: "", content: null }),
    activate: (id) => {
      playSfx("confirm");
      if (id === "search") void promptText(ct("searchTitle"), ct("searchLabel")).then((term) => term && setOpenList(`search:${term}`));
      else setOpenList(id);
    },
    hint: () => ct("openGame"),
  };
}

const SOCIAL_DESC = { friends: "friendsDesc", trophies: "trophiesDesc", stats: "statsDesc", "my-reports": "myReportsDesc", "my-requests": "myRequestsDesc", versions: "versionsDesc" } as const;

/** Onglet Amis : amis, trophées, statistiques, messages et versions. */
export function socialView(cat: CatState): TabView {
  if (isSocialList(cat.openList)) return SOCIAL_VIEWS[cat.openList!]();
  const items: NierMenuItem[] = [
    { id: "friends", label: ct("friends"), badge: friendsPresent() ? `● ${friendsPresent()}` : undefined },
    { id: "trophies", label: ct("trophies"), badge: trophiesBadge() },
    { id: "stats", label: ct("stats") },
    { id: "my-reports", label: ct("myReports"), badge: unreadReports() ? `● ${unreadReports()}` : undefined },
    { id: "my-requests", label: ct("myRequests"), badge: requestsCount() ? String(requestsCount()) : undefined },
    { id: "versions", label: ct("versions"), badge: newVersion() ? ct("badgeNewVersion") : cat.status?.data?.version },
  ];
  return {
    menuTitle: ct("rootTitle"),
    items,
    detail: (id) => {
      const item = items.find((i) => i.id === id) ?? items[0];
      return { title: item.label, content: message(ct(SOCIAL_DESC[item.id as keyof typeof SOCIAL_DESC])) };
    },
    activate: (id) => {
      playSfx("confirm");
      setOpenList(id);
    },
    hint: () => ct("openGame"),
  };
}

export const gamesCount = (n: number) => ct(n > 1 ? "gamesCount" : "gameCount", { n: n.toLocaleString(locale()) });

const KIND_LABEL: Record<CatKind, CatKey> = { all: "kindAll", installed: "kindInstalled", recomp: "kindRecomp", emulation: "kindEmu" };

const LETTERS = ["#", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];

/** Lettre d'un nom (letterOf du launcher) : sa première lettre sans accent, sinon « # ». */
function letterOf(name: string): string {
  const c = name.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").charAt(0).toUpperCase();
  return c >= "A" && c <= "Z" ? c : "#";
}

// ───────────── Système → FarfaLauncher ─────────────

const SETTINGS_ROWS = ["server", "token", "update", "sync", "limit", "logout"] as const;
const ROW_LABEL: Record<(typeof SETTINGS_ROWS)[number], CatKey> = {
  server: "rowServer",
  token: "rowToken",
  update: "rowUpdate",
  sync: "rowSync",
  limit: "rowLimit",
  logout: "rowLogout",
};

export const catalogueSettingsId = "farfalauncher";

export function catalogueSettingsItem(cat: CatState): NierMenuItem {
  const info = cat.status?.data;
  return {
    id: catalogueSettingsId,
    label: ct("settingsItem"),
    badge: cat.busy ? "…" : info?.connected === true ? ct("connected") : info?.serverUrl ? ct("notConnected") : undefined,
  };
}

/** Lignes RetroAchievements (comme la partie RetroAchievements des paramètres du launcher). */
const RA_ROWS = ["ra:link", "ra:check"] as const;

function raRows(): { id: string; label: string }[] {
  const { account, opened, checked } = raState();
  const linked = !!account && typeof account === "object" && "username" in account && !!account.username;
  return [
    { id: "ra:link", label: opened ? ct("raOpened") : linked ? ct("raChange") : ct("raLink") },
    { id: "ra:check", label: checked ? ct("raChecked") : ct("raCheck") },
  ];
}

function raValue(offline: boolean): string {
  const { account } = raState();
  if (offline) return ct("offline");
  if (account === undefined || account === "loading") return "…";
  if ("error" in account) return ct("raUnreadable");
  return account.username ?? ct("raNone");
}

export function catalogueSettingsDetail(cat: CatState, row?: string): ReactNode {
  const status = cat.status;
  const info = status?.data;
  const offline = info?.connected === "offline";
  if (raState().account === undefined && info?.connected === true) setTimeout(() => void loadRa(), 0);
  const connection =
    info?.connected === true ? `${ct("connected")}${info.username ? ` · ${info.username}` : ""}` : info?.connected === "offline" ? ct("offline") : ct("notConnected");
  return (
    <div>
      <NierGameDetail
        art={false}
        fields={[
          { label: ct("server"), value: info?.serverUrl ?? "—" },
          { label: ct("account"), value: connection },
          { label: ct("engine"), value: status?.cli ? (info?.version ?? "?") : ct("notInstalledEngine") },
          { label: ct("pendingSessions"), value: String(info?.pendingSessions ?? 0) },
          { label: ct("raAccount"), value: raValue(offline) },
        ]}
      />
      <NierOptionList
        options={[...SETTINGS_ROWS.map((r) => ({ id: r, label: ct(ROW_LABEL[r]), badge: r === "limit" ? limitLabel(info?.downloadLimitMb) : undefined })), ...raRows()]}
        selectedId={row}
      />
      <Text>{row?.startsWith("ra:") ? ct("raHelp") : row === "limit" ? ct("limitHelp") : (cat.busy ?? cat.notice ?? ct("settingsDesc"))}</Text>
    </div>
  );
}

export function catalogueSettingsPanel(cat: CatState): PanelDef {
  return {
    rows: [...SETTINGS_ROWS, ...RA_ROWS],
    adjust: (row, delta) => (row === "limit" ? adjustLimit(delta) : false),
    adjustable: (row) => row === "limit",
    activate: (row) => {
      if (row === "limit") return;
      if (row === "ra:link") {
        const { account } = raState();
        if (!account || typeof account !== "object" || !("profileUrl" in account) || !account.profileUrl) return playSfx("unfocus");
        playSfx("confirm");
        return openRaProfile();
      }
      if (row === "ra:check") {
        playSfx("confirm");
        return void checkRa();
      }
      if (cat.busy) return;
      playSfx("confirm");
      if (row === "server") {
        void promptText(ct("serverPrompt"), ct("serverLabel"), cat.status?.data?.serverUrl ?? "https://").then((url) => {
          if (url) void configure(url, "");
        });
      } else if (row === "token") {
        void promptText(ct("tokenPrompt"), ct("tokenLabel"), "", true).then((token) => {
          if (token) void configure("", token);
        });
      } else if (row === "update") void updateEngine();
      else if (row === "sync") void syncSaves();
      else if (row === "logout") void logout();
    },
  };
}
