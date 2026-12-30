// Page d'un jeu de l'onglet Farfa project : les onglets de la page de jeu de FarfaLauncher
// (Informations, Installation, Langue, Sauvegardes, Nouveautés, Médias, Classement), rangés en
// six groupes. A en ouvre un, puis agit sur une ligne (installer, choisir…) ; B revient en arrière.
import { toaster } from "@decky/api";
import type { ReactNode } from "react";
import { NierAchievementList, NierGameDetail, NierImage, NierMeter, NierOptionList, NierPeopleList, type NierField, type NierMenuItem, type NierOption } from "../nier-ui";
import { playSfx } from "../launcher/audio";
import { formatLastPlayed, getGame, launchGame } from "../launcher/steamLibrary";
import { openOriginalPage } from "../launcher/GamePage";
import { markLaunchedFromNier } from "../launcher/launcherState";
import type { PanelDef, TabView } from "../launcher/tabView";
import { ct, type CatKey } from "./i18n";
import { lang, locale } from "../launcher/i18n";
import { shortcutExists, shortcutGameId } from "./shortcuts";
import { prepareLaunch } from "./codMode";
import { CatBoxArt, hasBox } from "./boxArt";
import {
  activateReportRow,
  activateReviewRow,
  adjustReview,
  gameReportsDetail,
  reportDetail,
  reportRows,
  reviewAdjustable,
  reviewRows,
  reviewsDetail,
} from "./community";
import { choices, remap, sourceOf } from "./remap";
import { activateGameTrophy, closeGameTrophy, gameTrophies, gameTrophiesDetail, gameTrophyInitial, gameTrophyRows, gameTrophyTitle, pick, trophyCounts } from "./trophies";
import { activateScreenshotRow, closeScreenshot, screenshotPanel, screenshotRows, screenshotsDetail, screenshotTitle } from "./screenshots";
import {
  achievementsOf,
  controlsOf,
  loadAchievements,
  loadConsoles,
  loadControls,
  notifyCatalogue,
  openManual,
  resumeInstall,
  cancelInstall,
  askProgram,
  chooseExecutable,
  ensureShortcut,
  formatDate,
  imageUrl,
  install,
  loadDetails,
  offersOf,
  openHistory,
  pickVersion,
  setLanguage,
  setControlsScope,
  setOpenGame,
  setPadBinds,
  toggleFavorite,
  syncGame,
  uninstall,
  useWay,
  wayName,
  waysOf,
  type CatDetails,
  type CatGame,
  type CatOffer,
  type CatProgram,
  type catalogueState,
  type CatControls,
  type ControlsScope,
} from "./store";

declare const SteamClient: any;

type CatState = ReturnType<typeof catalogueState>;

const Text = ({ children }: { children: ReactNode }) => (
  <p className="nier-game-description" style={{ margin: "6px 0 12px", whiteSpace: "pre-line" }}>
    {children}
  </p>
);

const TARGETS: Record<string, string> = {
  Windows: "Windows",
  Linux: "Linux",
  Linux_Arch: "Linux (Arch)",
  SteamOS: "SteamOS",
  macOS_ARM: "macOS (Apple Silicon)",
  macOS_Intel: "macOS (Intel)",
};
const DECK = "SteamOS";

export const fullDetails = (cat: CatState, romId: number): CatDetails | undefined => {
  const d = cat.details[romId];
  return d && typeof d === "object" && "game" in d ? d : undefined;
};

export const isInstalled = (cat: CatState, romId: number, game?: CatGame) => {
  const d = fullDetails(cat, romId);
  // Page pas encore chargée : un raccourci Steam du Catalogue veut dire installé.
  return d ? !!d.installed : !!game?.installed || String(romId) in cat.shortcuts;
};

export function kindLabel(game: CatGame | undefined, d: CatDetails | undefined): string {
  if (d) {
    // Installé : la façon de jouer en service (recomp ou émulateur choisi).
    const active = waysOf(d).find((w) => w.active);
    if (active) return active.kind === "emulator" ? ct("kindEmulator", { name: wayName(d, active.kind, active.id) }) : `${ct("kindRecomp")} · ${wayName(d, active.kind, active.id)}`;
    if (d.installWith === "recomp") return d.game?.pc ? ct("kindPc") : ct("kindRecomp");
    if (d.installWith === "emulator") return ct("kindEmulator", { name: d.game?.emulator?.name ?? "" });
    return ct("kindNone");
  }
  if (!game) return "…";
  if (game.pc) return ct("kindPc");
  if (game.recomp) return ct("kindRecomp");
  if (game.emulator) return ct("kindEmulator", { name: game.emulator });
  return "…";
}

export function formatSize(bytes: number): string {
  const units = ["o", "Ko", "Mo", "Go", "To"];
  let v = Math.max(0, bytes);
  let i = 0;
  while (v >= 1000 && i < units.length - 1) {
    v /= 1000;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : 1).replace(".", ",")} ${units[i]}`;
}

export function formatPlaytime(ms: number): string {
  const min = Math.round(ms / 60000);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Notes de version en Markdown, lisibles en texte simple (sans tableaux, liens ni gras). */
function plainNotes(md: string): string {
  return md
    .split("\n")
    .filter((l) => !l.trim().startsWith("|"))
    .map((l) =>
      l
        .replace(/^#+\s*/, "")
        .replace(/^\s*[-*]\s+/, "• ")
        .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/\*\*|__|`/g, ""),
    )
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function repoHost(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return host === "github.com" ? "GitHub" : host;
  } catch {
    return url;
  }
}

// ───────────── Actions ─────────────

function playGame(cat: CatState, romId: number, retried = false) {
  const appid = cat.shortcuts[String(romId)];
  if (!appid || (!retried && !shortcutExists(appid))) {
    // Page Steam pas encore créée (installé avant le plugin…) ou supprimée dans Steam : créée, puis lancée.
    void ensureShortcut(romId).then(() => cat.shortcuts[String(romId)] && playGame(cat, romId, true));
    return;
  }
  const game = getGame(appid);
  if (game) launchGame(game);
  else {
    void prepareLaunch(appid, fullDetails(cat, romId)?.game?.name ?? "").then((go) => {
      if (!go) return;
      try {
        markLaunchedFromNier(appid);
        SteamClient.Apps.RunGame(shortcutGameId(appid), "", -1, 100);
      } catch {
        toaster.toast({ title: "NieRDeck", body: ct("playFailed") });
      }
    });
  }
}

/** Exécutables proposés quand l'installation attend ce choix. */
function pendingExes(cat: CatState, romId: number): string[] {
  const d = fullDetails(cat, romId);
  return d?.installed && !d.installed.executable ? (d.installed.pendingCandidates ?? []) : [];
}

/** Libellé de la première entrée du menu, comme « Jouer » / « Installer » sur la page Steam. */
function playLabel(cat: CatState, romId: number, game?: CatGame): string {
  if (cat.progress[romId]?.phase === "paused") return ct("actionResume");
  if (cat.progress[romId]) return ct("actionCancel");
  if (pendingExes(cat, romId).length) return ct("actionChooseExe");
  return isInstalled(cat, romId, game) ? ct("actionPlay") : ct("actionInstall");
}

/** A sur la première entrée : agit tout de suite, comme sur la page Steam. */
function playActivate(cat: CatState, romId: number, game?: CatGame) {
  const p = cat.progress[romId];
  if (p?.phase === "paused") {
    playSfx("confirm");
    return void resumeInstall(romId);
  }
  if (p) {
    if (p.phase === "cancel") return;
    playSfx("confirm");
    return void cancelInstall(romId);
  }
  if (isInstalled(cat, romId, game)) {
    playSfx("launch");
    return playGame(cat, romId);
  }
  const d = fullDetails(cat, romId);
  if (d && !d.canInstall) return playSfx("unfocus");
  playSfx("confirm");
  void install(romId);
}

/** La vraie page Steam du raccourci (la page NieR d'un jeu Farfa renvoie à celle-ci). */
function openSteamPage(cat: CatState, romId: number) {
  const appid = cat.shortcuts[String(romId)];
  if (appid) return openOriginalPage(appid);
  void ensureShortcut(romId).then(() => {
    const id = cat.shortcuts[String(romId)];
    if (id) openOriginalPage(id);
  });
}

function pageError(cat: CatState, romId: number): string | undefined {
  const failed = cat.details[romId];
  return failed && typeof failed === "object" && "error" in failed ? ct("error", { error: failed.error }) : undefined;
}

function progressMeter(cat: CatState, romId: number) {
  const p = cat.progress[romId];
  if (!p) return null;
  return <NierMeter label={ct(`phase_${p.phase}` as CatKey) ?? p.phase} value={p.total > 0 ? Math.round((p.done / p.total) * 100) : 0} mutedLabel="…" />;
}

// ───────────── Installation : recomp ou émulateur ─────────────

const offerRow = (o: CatOffer) => `offer:${o.kind}:${o.id}`;

/** Ce que « Jouer » lance, sinon ce que le launcher conseille. */
function defaultOffer(d: CatDetails | undefined, offers: CatOffer[]): CatOffer | undefined {
  const active = waysOf(d).find((w) => w.active);
  if (active) return offers.find((o) => o.kind === active.kind && o.id === active.id);
  if (d?.installWith === "emulator") return offers.find((o) => o.kind === "emulator" && o.id === d.game?.emulator?.id);
  return offers.find((o) => o.kind === "recomp" && o.id === d?.game?.recompId) ?? offers.find((o) => o.available) ?? offers[0];
}

function offerLabel(d: CatDetails | undefined, o: CatOffer): NierOption {
  const way = waysOf(d).find((w) => w.kind === o.kind && w.id === o.id);
  const tags = [
    o.advice ? ct("tagAdvice") : "",
    way?.active ? ct("tagActive") : way ? ct("tagInstalled") : "",
    !o.available ? ct("tagUnavailable") : "",
  ].filter(Boolean);
  const kind = o.kind === "recomp" ? ct("modeRecomp") : ct("modeEmu");
  return { id: offerRow(o), label: `${kind} · ${o.name}`, badge: tags.join(" · ") || undefined, active: !!way?.active };
}

function installRows(cat: CatState, romId: number): NierOption[] {
  if (cat.progress[romId]) return [];
  const d = fullDetails(cat, romId);
  return offersOf(d).map((o) => offerLabel(d, o));
}

/** Ce que fait A sur une recomp ou un émulateur, et le texte qui l'annonce. */
function offerAction(cat: CatState, romId: number, d: CatDetails | undefined, o: CatOffer): { hint: string; run: () => void } | null {
  if (cat.progress[romId]) return null;
  const ways = waysOf(d);
  const way = ways.find((w) => w.kind === o.kind && w.id === o.id);
  const active = ways.find((w) => w.active);
  if (way?.active) return null;
  if (way) return { hint: ct("offerUse", { name: o.name }), run: () => void useWay(romId, o.kind, o.id) };
  if (!o.available) return null;
  const run = () => void install(romId, o.kind === "emulator" ? o.id : "", o.kind === "recomp" ? o.id : "");
  if (!d?.installed) return { hint: ct("offerNew", { name: o.name }), run };
  // Recomp partagée par plusieurs jeux : pas d'installation à côté.
  if (o.kind === "recomp" && d.game?.runtime) return null;
  if (!d.installed.executable) return null;
  return { hint: ct("offerAdd", { name: o.name, others: active ? wayName(d, active.kind, active.id) : ct("installed") }), run };
}

function installDetail(cat: CatState, romId: number, row?: string): ReactNode {
  const d = fullDetails(cat, romId);
  const g = d?.game;
  if (!d) return <NierGameDetail art={false} description={ct("loading")} />;
  const offers = offersOf(d);
  const progress = progressMeter(cat, romId);
  // Jeu PC : pas de choix, son type et Proton.
  if (!offers.length) {
    const fields: NierField[] = [{ label: ct("kind"), value: kindLabel(undefined, d) }];
    if (d.installed?.pc?.proton) fields.push({ label: ct("fProton"), value: d.installed.pc.proton.version ?? ct("protonDefault") });
    if (d.installed) fields.push({ label: ct("fLocation"), value: d.installed.gameDir });
    return <NierGameDetail art={false} actions={progress} fields={fields} />;
  }
  const o = offers.find((x) => offerRow(x) === row) ?? defaultOffer(d, offers) ?? offers[0];
  const ways = waysOf(d);
  const way = ways.find((w) => w.kind === o.kind && w.id === o.id);
  const active = ways.find((w) => w.active);
  const romBytes = (g?.romFiles ?? []).reduce((n: number, f: any) => n + (f.size ?? 0), 0);
  const fields: NierField[] = [
    { label: ct("fMode"), value: `${o.kind === "recomp" ? ct("modeRecomp") : ct("modeEmu")} · ${o.name}` },
    { label: ct("fServerVersion"), value: o.version || ct("unknown") },
    { label: ct("fInstalledVersion"), value: way ? (way.version ?? ct("unknown")) : ct("notInstalledShort") },
  ];
  if (way) fields.push({ label: ct("fLocation"), value: (way as any).gameDir ?? "—" });
  else if (o.available) fields.push({ label: ct("fDownload"), value: `${formatSize(o.size + romBytes)}${d.installed?.executable ? ` ${ct("romKept")}` : ""}` });
  if (way?.active && d.installed?.executable) fields.push({ label: ct("fExecutable"), value: d.installed.executable });
  fields.push({ label: ct("fPlatforms"), value: o.systems.length ? o.systems.map((s) => (s === DECK ? `${TARGETS[s] ?? s} ✓` : (TARGETS[s] ?? s))).join(", ") : "—" });
  const sources = [o.repo ? ct("sourceRepo", { host: repoHost(o.repo), name: o.name }) : null].filter(Boolean).join(" · ");
  if (sources) fields.push({ label: ct("fSources"), value: sources });
  const shaders = cat.sheets[romId];
  const sh = o.kind === "emulator" && typeof shaders === "object" ? shaders.shaders?.[o.id] : undefined;
  if (sh) {
    const last = sh.sessions[sh.sessions.length - 1]?.added ?? 0;
    fields.push({ label: ct("fShaders"), value: `${sh.count.toLocaleString(locale())}${sh.players.length > 1 ? ` · ${ct("shaderPlayers", { n: sh.players.length })}` : ""} · +${last}` });
  }
  const notes: string[] = [];
  if (!o.available) notes.push(ct("offerUnavailable", { name: o.name, systems: o.systems.map((s) => TARGETS[s] ?? s).join(", ") || "—" }));
  if (o.configMissing.length) notes.push(ct("offerConfig", { name: o.name, items: o.configMissing.join(", ") }));
  if (o.advice) notes.push(o.advice);
  if (active) notes.push(ct("offerActive", { name: wayName(d, active.kind, active.id) }));
  const action = offerAction(cat, romId, d, o);
  if (action) notes.push(action.hint);
  return (
    <div>
      <NierGameDetail
        art={false}
        actions={
          <>
            {progress}
            <NierOptionList options={installRows(cat, romId)} selectedId={row} />
          </>
        }
        fields={fields}
      />
      <Text>{row ? notes.join("\n") : ct("installDesc")}</Text>
    </div>
  );
}

// ───────────── Langue ─────────────

function languageRows(cat: CatState, romId: number): NierOption[] {
  const lang = cat.languages[romId]?.language;
  if (!lang) return [];
  return [
    { id: "lang:fr", label: ct("langFr"), active: lang === "fr" },
    { id: "lang:en", label: ct("langEn"), active: lang === "en" },
  ];
}

// ───────────── Sauvegardes ─────────────

function savesRows(cat: CatState, romId: number): NierOption[] {
  const d = fullDetails(cat, romId);
  if (!d?.installed?.executable || d.installed.saves?.off) return [];
  const h = cat.history?.romId === romId ? cat.history : null;
  const versions: NierOption[] = (h?.versions ?? []).map((v) => ({
    id: `restore:${v.version}`,
    label: h?.confirm === v.version ? ct("historyConfirm", { date: formatDate(v.savedAt) }) : ct("historyRow", { date: formatDate(v.savedAt), device: v.device || ct("unknownDevice") }),
  }));
  return [{ id: "sync", label: ct("rowSyncGame") }, ...versions];
}

function savesDetail(cat: CatState, romId: number, row?: string): ReactNode {
  const d = fullDetails(cat, romId);
  const inst = d?.installed;
  if (!inst?.executable) return <NierGameDetail art={false} description={ct("notInstalledHint")} />;
  // Historique lu à la première visite de l'onglet.
  if (!inst.saves?.off && cat.history?.romId !== romId) setTimeout(() => void openHistory(romId), 0);
  const h = cat.history?.romId === romId ? cat.history : null;
  const dir = inst.saves?.off ? ct("savesOff") : (inst.saves?.dir ?? ct("savesUnknown"));
  const historyText = h?.error ? ct("error", { error: h.error }) : !h?.versions ? ct("loading") : h.versions.length ? ct("historyDesc") : ct("historyEmpty");
  return (
    <div>
      <NierGameDetail art={false} fields={[{ label: ct("fSaves"), value: dir }]} actions={<NierOptionList options={savesRows(cat, romId)} selectedId={row} />} />
      <Text>{`${ct("savesDesc")}\n\n${historyText}`}</Text>
    </div>
  );
}

// ───────────── Succès (AchievementsTab du launcher) ─────────────

const AWARDS: Record<string, CatKey> = {
  mastered: "awardMastered",
  completed: "awardCompleted",
  "beaten-hardcore": "awardBeatenHardcore",
  "beaten-softcore": "awardBeaten",
};

const awardText = (award: string | null) => (award && AWARDS[award] ? ct(AWARDS[award]) : "");

function achievementsBadge(romId: number): string | undefined {
  const a = achievementsOf(romId);
  if (!a || a === "loading") return undefined;
  return a.linked ? `${a.earned}/${a.total}` : String(a.total);
}

/** Badges lus autour du curseur seulement : un jeu peut avoir plus de 200 succès. */
const BADGES_AROUND = 10;

function achievementsDetail(romId: number, row?: string): ReactNode {
  const a = achievementsOf(romId);
  if (!a || a === "loading") return <NierGameDetail art={false} description={ct("loading")} />;
  const sel = row?.startsWith("ach:") ? Number(row.slice(4)) : 0;
  const near = (i: number) => Math.abs(i - sel) <= BADGES_AROUND || (!row && i < 2 * BADGES_AROUND);
  const lines: string[] = [];
  if (a.linked) {
    const award = awardText(a.award);
    lines.push(
      [ct("achSummary", { earned: a.earned, total: a.total, points: a.earnedPoints, totalPoints: a.totalPoints }), a.earnedHardcore ? ct("achHardcore", { n: a.earnedHardcore }) : "", award]
        .filter(Boolean)
        .join(" · "),
    );
    if (a.lastUnlock) lines.push(ct("achLast", { date: formatDate(a.lastUnlock) }));
    if (!a.progressKnown) lines.push(ct("achUnknown"));
  } else lines.push(ct("achNotLinked"));
  const friends = a.friends ?? [];
  return (
    <div>
      <Text>{lines.join("\n")}</Text>
      {friends.length > 0 && (
        <NierPeopleList
          heading={ct("achFriends")}
          items={friends.map((f) => ({
            id: String(f.id),
            name: f.username,
            status: [`${f.earned} / ${f.total}`, awardText(f.award), f.last ? ct("achLast", { date: formatDate(f.last) }) : ""].filter(Boolean).join(" · "),
          }))}
        />
      )}
      <NierAchievementList
        unlocked={a.linked ? a.earned : 0}
        total={a.linked ? a.total : 0}
        progressLabel={ct("achTitle")}
        selectedId={row}
        items={a.achievements.map((x, i) => {
          const when = x.unlockedHardcore
            ? ct("achUnlockedHardcore", { date: formatDate(x.unlockedHardcore) })
            : x.unlocked
              ? ct("achUnlocked", { date: formatDate(x.unlocked) })
              : "";
          return {
            id: `ach:${i}`,
            name: x.title,
            description: [x.description, when].filter(Boolean).join(" · "),
            achieved: !!x.unlocked,
            note: ct("achPoints", { n: x.points }),
            icon: near(i) ? imageUrl(x.unlocked ? x.badgeUrl : (x.badgeLockUrl ?? x.badgeUrl)) : undefined,
          };
        })}
      />
    </div>
  );
}

// ───────────── Contrôles (onglet Contrôles du launcher) ─────────────

const DECK_BUTTONS: Record<string, string> = {
  south: "A",
  east: "B",
  west: "X",
  north: "Y",
  lb: "L1",
  rb: "R1",
  lt: "L2",
  rt: "R2",
  ls: "L3",
  rs: "R3",
  select: "View ⧉",
  start: "Menu ☰",
  mode: "STEAM",
  l4: "L4",
  l5: "L5",
  r4: "R4",
  r5: "R5",
};

/** Nom d'une source du launcher (`south`, `lx-`, `key:KeyW`…) sur le Deck. */
function deckSource(source: string): string {
  const en = lang() === "en";
  if (DECK_BUTTONS[source]) return DECK_BUTTONS[source];
  const arrows: Record<string, string> = { up: "↑", down: "↓", left: "←", right: "→" };
  if (arrows[source]) return `${en ? "D-pad" : "Croix"} ${arrows[source]}`;
  const stick = /^([lr])([xy])([+-])$/.exec(source);
  if (stick) {
    const [, side, axis, sign] = stick;
    const dir = axis === "x" ? (sign === "-" ? "←" : "→") : sign === "-" ? "↑" : "↓";
    const name = side === "l" ? (en ? "Left stick" : "Stick gauche") : en ? "Right stick" : "Stick droit";
    return `${name} ${dir}`;
  }
  if (source.startsWith("key:")) return `${en ? "Key" : "Touche"} ${source.slice(4).replace(/^Key|^Digit/, "")}`;
  if (source.startsWith("mouse:")) return `${en ? "Mouse" : "Souris"} ${source.slice(6)}`;
  return source;
}

function controlsDetail(cat: CatState, romId: number, row?: string): ReactNode {
  if (!fullDetails(cat, romId)?.installed?.executable) return <NierGameDetail art={false} description={ct("ctlNotInstalled")} />;
  const c = controlsOf(romId);
  if (c === undefined) setTimeout(() => void loadControls(romId), 0);
  if (!c || c === "loading") return <NierGameDetail art={false} description={ct("loading")} />;
  if ("error" in c) return <NierGameDetail art={false} description={ct("error", { error: c.error })} />;
  const fields: NierField[] = [{ label: ct("ctlPlayers"), value: c.ports ? String(c.ports) : ct("ctlPlayersAuto") }];
  if (c.emulator) fields.push({ label: ct("ctlEmulator"), value: c.emulator });
  const buttons = controlRows(romId);
  return (
    <div>
      <NierGameDetail art={false} fields={fields} />
      {buttons.length > 0 ? (
        <>
          <div className="nier-ach-progress-label">{ct("ctlButtons")}</div>
          <NierOptionList options={buttons} selectedId={row} />
        </>
      ) : (
        <Text>{ct("ctlNoButtons")}</Text>
      )}
    </div>
  );
}

/** Boutons de la console pour le joueur 1 (la manette du Deck) : réglage du launcher, sinon celui par défaut. */
function controlRows(romId: number): NierOption[] {
  const c = controlsOf(romId);
  if (!c || c === "loading" || "error" in c || !c.buttons.length) return [];
  const mine = c.binds[0]?.pad ?? {};
  // Les raccourcis d'abord : les boutons de la console sont nombreux.
  const buttons = [...c.buttons.filter((b) => b.hotkey), ...c.buttons.filter((b) => !b.hotkey)];
  return [
    { id: "ctl:scope", label: ct("ctlScope"), badge: scopeLabel(c.scope, c) },
    ...buttons.map((b) => {
      const source = sourceOf(b, mine);
      const name = source ? deckSource(source) : ct("ctlNone");
      return { id: `btn:${b.id}`, label: buttonLabel(c, b), badge: source !== b.pad ? ct("ctlRemapped", { button: name }) : name };
    }),
    { id: "ctl:reset", label: ct("ctlReset") },
  ];
}

const HOTKEY_LABEL: Record<string, CatKey> = { menu: "ctlMenu", fast: "ctlFast", "save-state": "ctlSaveState", "load-state": "ctlLoadState" };
/** Le moteur nomme les boutons en français. « Croix » est la croix directionnelle, ou le ✕ des PlayStation. */
const EN_BUTTON: [RegExp, string][] = [
  [/^(Croix|Flèche)(?= )/, "D-pad"],
  [/^Croix$/, "Cross"],
  [/^Rond$/, "Circle"],
  [/^Carré$/, "Square"],
  [/^Clic stick gauche$/, "Left stick click"],
  [/^Clic stick droit$/, "Right stick click"],
  [/^Stick G(?= )/, "Left stick"],
  [/^Stick D(?= )/, "Right stick"],
  [/^Secouer$/, "Shake"],
  [/^Pointeur/, "Pointer"],
  [/^Échanger les écrans$/, "Swap screens"],
];
const buttonLabel = (c: CatControls, b: { id: string; label: string; hotkey?: boolean }) => {
  if (b.hotkey && HOTKEY_LABEL[b.id]) return ct(HOTKEY_LABEL[b.id]);
  const name = lang() === "en" ? EN_BUTTON.reduce((n, [fr, en]) => n.replace(fr, en), b.label) : b.label;
  return `${c.console ?? "GameCube"} ${name}`;
};

const scopeLabel = (scope: ControlsScope, c: CatControls) =>
  scope === "jeu" ? ct("ctlScopeGame") : scope === "tous" ? ct("ctlScopeAll", { console: c.console ?? "GameCube" }) : ct("ctlScopeEmulator", { name: c.emulator ?? "" });

async function activateControl(romId: number, row: string) {
  const c = controlsOf(romId);
  if (!c || c === "loading" || "error" in c) return;
  playSfx("confirm");
  if (row === "ctl:reset") return setPadBinds(romId, {});
  if (row === "ctl:scope") {
    const scopes: ControlsScope[] = ["jeu", "emulateur", "tous"];
    const scope = await pick(ct("ctlScope"), scopes.map((s) => ({ label: scopeLabel(s, c), value: s, focused: s === c.scope })));
    if (scope && scope !== c.scope) setControlsScope(romId, scope);
    return;
  }
  const button = c.buttons.find((b) => `btn:${b.id}` === row);
  if (!button) return;
  const mine = c.binds[0]?.pad ?? {};
  const now = sourceOf(button, mine);
  const options = choices(c.buttons, mine, button).map(({ source, user }) => ({
    label: user ? ct("ctlUsed", { button: deckSource(source), use: buttonLabel(c, user) }) : deckSource(source),
    value: source,
    focused: source === now,
  }));
  if (button.hotkey) options.unshift({ label: ct("ctlNone"), value: "", focused: !now });
  const source = await pick(ct("ctlPick", { name: buttonLabel(c, button) }), options, true, ct(button.hotkey ? "ctlPickHotkey" : "ctlPickButton"));
  if (source !== null && source !== now) setPadBinds(romId, remap(c.buttons, mine, button, source));
}

// ───────────── La page ─────────────

type PageItem =
  | "play"
  | "programs"
  | "exe"
  | "info"
  | "install"
  | "language"
  | "saves"
  | "achievements"
  | "controls"
  | "report"
  | "news"
  | "media"
  | "ranking"
  | "trophies"
  | "screenshots"
  | "reviews"
  | "gameReports"
  | "steam"
  | "uninstall";

/** Boutons de la page, et les parties que chacun ouvre (onglets L2 / R2). */
const GROUPS: { id: string; label: CatKey; parts: PageItem[] }[] = [
  { id: "programs", label: "groupPrograms", parts: ["programs"] },
  { id: "version", label: "groupVersion", parts: ["install", "exe", "language"] },
  { id: "saves", label: "pageSaves", parts: ["saves"] },
  { id: "community", label: "groupCommunity", parts: ["achievements", "reviews", "ranking", "gameReports"] },
  { id: "infos", label: "groupInfos", parts: ["info", "media", "screenshots", "news"] },
  { id: "trophies", label: "trophies", parts: ["trophies"] },
  { id: "manage", label: "groupManage", parts: ["controls", "report", "steam", "uninstall"] },
];

/** Programmes à lancer à côté du jeu : son launcher, un deuxième jeu, un artbook… */
const otherPrograms = (cat: CatState, romId: number) => (cat.programs[romId] ?? []).filter((p) => !p.current && p.role !== "other");

/** Le launcher du jeu se reconnaît mieux ainsi que par le nom de son fichier. */
function programName(p: CatProgram, all: CatProgram[]): string {
  return p.role === "launcher" && all.filter((o) => o.role === "launcher").length === 1 ? ct("gameLauncher") : p.label;
}

/** Parties qui ont quelque chose à montrer pour ce jeu. */
function availableParts(cat: CatState, romId: number, game?: CatGame): Set<PageItem> {
  const d = fullDetails(cat, romId);
  const sheet = cat.sheets[romId];
  const installed = isInstalled(cat, romId, game);
  const parts = new Set<PageItem>(["info", "ranking", "screenshots", "reviews", "gameReports"]);
  const add = (when: unknown, ...items: PageItem[]) => when && items.forEach((i) => parts.add(i));
  add(pendingExes(cat, romId).length, "play");
  // Serveur éteint : rien à installer ni à mettre à jour.
  add(!d?.offline, "install");
  add(cat.languages[romId]?.language, "language");
  add(d?.installed?.executable, "saves", "controls");
  add(installed && otherPrograms(cat, romId).length, "programs");
  add(installed && (cat.programs[romId]?.length ?? 0) > 1, "exe");
  // Succès : seulement pour un jeu qui en a (comme l'onglet du launcher).
  const ach = achievementsOf(romId);
  add(ach && ach !== "loading", "achievements");
  // « Signaler un problème », comme sous le bouton Jouer du launcher : jeu installé seulement.
  add(installed, "report");
  add(typeof sheet === "object" && sheet.changelog, "news");
  add(d?.game?.screenshotUrls?.length || d?.game?.manuals?.length, "media");
  add(gameTrophies(romId).length, "trophies");
  add(installed && !cat.progress[romId], "steam", "uninstall");
  return parts;
}

/** Partie ouverte de la page d'un jeu (null : ses boutons). */
let openPart: { romId: number; part: PageItem } | null = null;
function setOpenPart(romId: number, part: PageItem | null) {
  openPart = part && { romId, part };
  notifyCatalogue();
}

const ITEM_LABEL: Record<Exclude<PageItem, "play">, CatKey> = {
  programs: "groupPrograms",
  exe: "pageExe",
  info: "pageInfo",
  install: "pageInstall",
  language: "pageLanguage",
  saves: "pageSaves",
  achievements: "pageAchievements",
  controls: "pageControls",
  report: "pageReport",
  news: "pageNews",
  media: "pageMedia",
  ranking: "pageRanking",
  trophies: "trophies",
  screenshots: "pageScreenshots",
  reviews: "pageReviews",
  gameReports: "pageGameReports",
  steam: "actionSteamPage",
  uninstall: "actionUninstall",
};

const partLabel = (part: PageItem) => ct(part === "play" ? "actionChooseExe" : ITEM_LABEL[part]);

function rowsOf(cat: CatState, romId: number, game: CatGame | undefined, item: PageItem): NierOption[] {
  const d = fullDetails(cat, romId);
  switch (item) {
    case "play":
      // Seul cas où « Jouer » ouvre une liste : l'installation attend le choix de l'exécutable.
      return cat.progress[romId] ? [] : pendingExes(cat, romId).map((exe) => ({ id: `exe:${exe}`, label: exe }));
    case "programs":
      return otherPrograms(cat, romId).map((p) => ({ id: `run:${p.id}`, label: programName(p, cat.programs[romId]) }));
    case "exe":
      // Le chemin ; avec le nom si GOG lance deux fois le même programme.
      return (cat.programs[romId] ?? []).map((p, _, all) => ({
        id: `exe:${p.id}`,
        label: all.filter((o) => o.exe === p.exe).length > 1 ? `${p.label} · ${p.exe}` : p.exe,
        active: p.current,
        badge: p.current ? ct("exeCurrent") : undefined,
      }));
    case "install":
      return installRows(cat, romId);
    case "language":
      return languageRows(cat, romId);
    case "saves":
      return savesRows(cat, romId);
    case "media": {
      const manuals: unknown[] = d?.game?.manuals ?? [];
      return [
        ...manuals.map((_, i) => ({ id: `manual:${i}`, label: manuals.length > 1 ? ct("livretN", { n: i + 1 }) : ct("livret") })),
        ...(d?.game?.screenshotUrls ?? []).map((_: string, i: number) => ({ id: `shot:${i}`, label: ct("shotN", { n: i + 1 }) })),
      ];
    }
    case "controls":
      return controlRows(romId);
    case "trophies":
      return gameTrophyRows(romId);
    case "screenshots":
      return screenshotRows(romId);
    case "reviews":
      return reviewRows(romId);
    case "report":
      return reportRows(romId);
    case "achievements": {
      const a = achievementsOf(romId);
      return a && a !== "loading" ? a.achievements.map((_, i) => ({ id: `ach:${i}`, label: "" })) : [];
    }
    case "steam":
      return [
        { id: "steam:open", label: ct("actionOpenSteamPage") },
        { id: "steam:shortcut", label: ct("actionShortcut") },
      ];
    case "uninstall":
      // Le curseur arrive sur « Garder » : un appui de trop ne supprime rien.
      return [{ id: "uninstall:no", label: ct("uninstallKeep") }, { id: "uninstall:yes", label: ct("uninstallConfirm", { name: d?.game?.name ?? game?.name ?? "" }) }];
    default:
      return [];
  }
}

function activateRow(cat: CatState, romId: number, item: PageItem, row: string) {
  const d = fullDetails(cat, romId);
  if (item === "programs") {
    playSfx("launch");
    return void askProgram(romId, row.slice(4)).then((ok) => ok && playGame(cat, romId));
  }
  if ((item === "play" || item === "exe") && row.startsWith("exe:")) {
    playSfx("confirm");
    return void chooseExecutable(romId, row.slice(4));
  }
  if (item === "install") {
    const o = offersOf(d).find((x) => offerRow(x) === row);
    const action = o && offerAction(cat, romId, d, o);
    if (!action) return playSfx("unfocus");
    playSfx("confirm");
    return action.run();
  }
  if (item === "language" && row.startsWith("lang:")) {
    playSfx("confirm");
    return void setLanguage(romId, row.slice(5) as "fr" | "en");
  }
  if (item === "saves") {
    playSfx("confirm");
    if (row === "sync") return void syncGame(romId);
    if (row.startsWith("restore:")) return void pickVersion(romId, row.slice(8));
  }
  if (item === "steam") {
    playSfx("confirm");
    if (row === "steam:open") return openSteamPage(cat, romId);
    if (row === "steam:shortcut") return void ensureShortcut(romId, true);
  }
  if (item === "controls") return void activateControl(romId, row);
  if (item === "trophies") return activateGameTrophy(romId, row);
  if (item === "screenshots") return activateScreenshotRow(romId, d?.game?.name ?? "", row);
  if (item === "reviews") return activateReviewRow(romId, row);
  if (item === "report") return activateReportRow(romId, d?.game?.name ?? "", row);
  if (item === "media" && row.startsWith("manual:")) {
    playSfx("confirm");
    return openManual(romId, Number(row.slice(7)), d?.game?.name ?? "");
  }
  if (item === "uninstall") {
    playSfx(row === "uninstall:yes" ? "confirm" : "back");
    setOpenPart(romId, null);
    if (row === "uninstall:yes") void uninstall(romId);
  }
}

/** Visuel d'un jeu sans boîte : la jaquette, sinon la bannière du raccourci, sinon une capture. */
function heroImages(cat: CatState, romId: number, game?: CatGame): string[] {
  const d = fullDetails(cat, romId);
  const appid = cat.shortcuts[String(romId)];
  const steam = appid ? getGame(appid) : null;
  const shots: string[] = (d?.game?.screenshotUrls ?? []).map((u: string) => imageUrl(u)).filter(Boolean);
  const cover = imageUrl(d?.game?.coverUrl ?? game?.coverUrl);
  return [...(cover ? [cover] : []), ...(steam ? steam.covers.concat(steam.heroes, steam.banners) : []), ...shots];
}

/** Nom de la console ; le serveur donne parfois son code (« ngc »). */
const consoleName = (cat: CatState, code?: string) => cat.consoles?.find((c) => c.slug === code)?.name ?? code ?? "—";

/** Boîte 3D comme sur la fiche du launcher, sinon une image. */
function pageVisual(cat: CatState, romId: number, game?: CatGame): ReactNode {
  const g = fullDetails(cat, romId)?.game;
  const box = { boxFaces: g?.boxFaces ?? game?.boxFaces, box3dUrl: g?.box3dUrl ?? game?.box3dUrl, coverUrl: g?.coverUrl ?? game?.coverUrl };
  return hasBox(box) ? <CatBoxArt key={romId} source={box} page /> : <NierImage key={romId} sources={heroImages(cat, romId, game)} fallback={null} />;
}

function playtimeText(cat: CatState, romId: number): string {
  const sheet = cat.sheets[romId];
  if (sheet === "loading" || (!sheet && !fullDetails(cat, romId))) return "…";
  if (!sheet || sheet.playtimeMs == null) return ct("unavailable");
  return sheet.playtimeMs === 0 ? ct("neverPlayed") : formatPlaytime(sheet.playtimeMs);
}

/** « Favori, 15 h 45 de jeu, installé ». */
function pageMeta(cat: CatState, romId: number, game?: CatGame): string {
  const d = fullDetails(cat, romId);
  const sheet = cat.sheets[romId];
  const played = typeof sheet === "object" && sheet.playtimeMs ? ct("metaPlayed", { time: formatPlaytime(sheet.playtimeMs) }) : "";
  const status = cat.progress[romId] ? ct("statusInstalling") : isInstalled(cat, romId, game) ? ct("statusInstalled") : d && !d.canInstall ? ct("kindNone") : ct("statusNotInstalled");
  const text = [cat.favorites.has(romId) ? ct("pageFavorite") : "", played, status].filter(Boolean).join(", ").toLowerCase();
  return `${cat.favorites.has(romId) ? "★ " : ""}${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

function pageDetail(cat: CatState, romId: number, game: CatGame | undefined, item: PageItem, row?: string): ReactNode {
  const d = fullDetails(cat, romId);
  const g = d?.game;
  const sheet = cat.sheets[romId];
  const sh = typeof sheet === "object" ? sheet : null;
  const error = pageError(cat, romId);
  if (error) return <Text>{error}</Text>;
  const cover = imageUrl(g?.coverUrl ?? game?.coverUrl);
  switch (item) {
    // Seulement quand l'installation attend le choix de l'exécutable.
    case "play":
      return (
        <div>
          <Text>{ct("chooseExeDesc")}</Text>
          <NierOptionList options={rowsOf(cat, romId, game, "play")} selectedId={row} />
        </div>
      );
    case "info": {
      if (!cat.consoles) setTimeout(() => void loadConsoles(), 0);
      const appid = cat.shortcuts[String(romId)];
      const steam = appid ? getGame(appid) : null;
      const fields: NierField[] = [
        { label: ct("fPlaytime"), value: playtimeText(cat, romId) },
        { label: ct("lastSession"), value: steam ? formatLastPlayed(steam.lastPlayed) : "—" },
        { label: ct("console"), value: consoleName(cat, g?.console || game?.console) },
      ];
      const year = g?.releaseYear ?? game?.releaseYear;
      if (year) fields.push({ label: ct("fRelease"), value: String(year) });
      if (g?.developers?.length) fields.push({ label: ct("fDev"), value: g.developers.join(", ") });
      if (g?.genres?.length) fields.push({ label: ct("fGenres"), value: g.genres.join(", ") });
      fields.push({ label: ct("kind"), value: kindLabel(game, d) });
      if (sh?.rommPage) fields.push({ label: ct("fSources"), value: `${ct("rommPage")} · ${sh.rommPage}` });
      return (
        <div>
          <NierGameDetail art={false} fields={fields} />
          {g?.summary && <Text>{g.summary}</Text>}
        </div>
      );
    }
    case "install":
      return installDetail(cat, romId, row);
    case "language":
      return (
        <div>
          <NierGameDetail art={false} actions={<NierOptionList options={languageRows(cat, romId)} selectedId={row} />} />
          <Text>{cat.languages[romId]?.language ? ct("langDesc") : ct("languageNone")}</Text>
        </div>
      );
    case "saves":
      return savesDetail(cat, romId, row);
    case "news": {
      const log = sh?.changelog;
      if (!log) return <NierGameDetail art={false} description={ct("noNews")} />;
      const date = log.date ? ` · ${formatDate(log.date)}` : "";
      return (
        <div>
          <Text>{`${ct("newsVersion", { kind: log.kind, name: log.name, version: log.version })}${date}`}</Text>
          <Text>{plainNotes(log.notes ?? "") || ct("noNews")}</Text>
        </div>
      );
    }
    case "media": {
      const shots: string[] = g?.screenshotUrls ?? [];
      const manuals: unknown[] = g?.manuals ?? [];
      if (!shots.length && !manuals.length) return <NierGameDetail art={false} description={ct("noShots")} />;
      const options = <NierOptionList options={rowsOf(cat, romId, game, "media")} selectedId={row} />;
      // Livret : la jaquette, et comment le lire.
      if (row?.startsWith("manual:") || (!row && !shots.length)) {
        return <NierGameDetail image={cover ? [cover] : []} imageAlt={g?.name} actions={options} description={ct("manualDesc")} />;
      }
      const i = row?.startsWith("shot:") ? Number(row.slice(5)) : 0;
      return <NierGameDetail image={imageUrl(shots[i] ?? shots[0])} imageAlt={g?.name} actions={options} />;
    }
    case "achievements":
      return achievementsDetail(romId, row);
    case "controls":
      return controlsDetail(cat, romId, row);
    case "report":
      return reportDetail(romId, row);
    case "trophies":
      return gameTrophiesDetail(romId, row);
    case "screenshots":
      return screenshotsDetail(romId, g?.name ?? game?.name ?? "", row);
    case "reviews":
      return reviewsDetail(romId, row);
    case "gameReports":
      return gameReportsDetail(romId);
    case "ranking": {
      if (sheet === "loading") return <NierGameDetail art={false} description={ct("loading")} />;
      const rows = sh?.ranking ?? [];
      if (!rows.length) return <NierGameDetail art={false} description={ct("noRanking")} />;
      return (
        <div>
          <NierGameDetail art={false} fields={rows.slice(0, 10).map((r, i) => ({ label: `${i + 1}. ${r.username}`, value: formatPlaytime(r.totalMs) }))} />
          <Text>{ct("rankingDesc")}</Text>
        </div>
      );
    }
    case "programs":
    case "exe":
      return (
        <NierGameDetail
          art={false}
          actions={<NierOptionList options={rowsOf(cat, romId, game, item)} selectedId={row} />}
          description={ct(item === "exe" ? "exeDesc" : "programsDesc")}
        />
      );
    case "steam":
      return (
        <NierGameDetail
          art={false}
          actions={<NierOptionList options={rowsOf(cat, romId, game, "steam")} selectedId={row} />}
          description={ct("steamPageDesc")}
        />
      );
    case "uninstall":
      return (
        <NierGameDetail
          art={false}
          actions={<NierOptionList options={rowsOf(cat, romId, game, "uninstall")} selectedId={row} />}
          description={ct("uninstallDesc")}
        />
      );
  }
}

/** Texte à droite d'un bouton : la façon de jouer, ou ce qu'on trouve dans le groupe. */
function groupBadge(cat: CatState, romId: number, id: string, parts: PageItem[]): string | undefined {
  if (id === "version") {
    const d = fullDetails(cat, romId);
    const lang = cat.languages[romId]?.language;
    return [defaultOffer(d, offersOf(d))?.name ?? (d ? kindLabel(undefined, d) : ""), lang ? ct(lang === "fr" ? "langFr" : "langEn") : ""].filter(Boolean).join(", ");
  }
  if (id === "programs") {
    const names = otherPrograms(cat, romId).map((p) => programName(p, cat.programs[romId]));
    return names.length > 2 ? `${names[0]}, +${names.length - 1}` : names.join(", ");
  }
  if (id === "trophies") return trophyCounts().get(romId);
  if (id === "saves") return fullDetails(cat, romId)?.installed?.saves?.off ? ct("savesOff") : undefined;
  return parts
    .slice(0, 2)
    .map((p) => (p === "achievements" ? `${partLabel(p)} ${achievementsBadge(romId) ?? ""}`.trim() : partLabel(p)))
    .join(", ");
}

/**
 * Page d'un jeu, glissée par-dessus le launcher : la boîte à gauche ; à droite « Jouer » et les
 * groupes, ou la partie ouverte (ses voisines du groupe en onglets).
 */
export function gamePageView(cat: CatState, romId: number, game: CatGame | undefined): TabView {
  if (!cat.details[romId]) setTimeout(() => void loadDetails(romId), 0);
  if (achievementsOf(romId) === undefined) setTimeout(() => void loadAchievements(romId), 0);
  const d = fullDetails(cat, romId);
  const name = d?.game?.name ?? game?.name ?? `#${romId}`;
  const available = availableParts(cat, romId, game);
  const favorite = () => {
    playSfx(cat.favorites.has(romId) ? "toggleOff" : "toggleOn");
    void toggleFavorite(romId, name);
  };
  const common = {
    title: name,
    // X : favori, depuis n'importe où sur la page.
    secondary: favorite,
    secondaryHint: () => ct(cat.favorites.has(romId) ? "favoriteRemove" : "favoriteAdd"),
    back: () => {
      playSfx("close");
      setOpenGame(null);
      return true;
    },
  };
  const page = { visual: pageVisual(cat, romId, game), meta: pageMeta(cat, romId, game) };

  // Partie disparue (jeu désinstallé…) : retour aux boutons.
  const part = openPart?.romId === romId && available.has(openPart.part) ? openPart.part : null;
  if (part) {
    const siblings = GROUPS.find((g) => g.parts.includes(part))?.parts.filter((p) => available.has(p)) ?? [part];
    const at = siblings.indexOf(part);
    const rows = rowsOf(cat, romId, game, part);
    // Capture agrandie : toute la largeur, sans les onglets voisins.
    const shot = part === "screenshots" ? screenshotTitle(romId) : undefined;
    const title = shot || (part === "trophies" && gameTrophyTitle(romId)) || partLabel(part);
    const offer = part === "install" ? defaultOffer(d, offersOf(d)) : undefined;
    return {
      ...common,
      menuTitle: siblings.length > 1 && !shot ? "" : title,
      sub:
        siblings.length > 1 && !shot
          ? { labels: siblings.map(partLabel), active: at, step: (delta) => setOpenPart(romId, siblings[(at + delta + siblings.length) % siblings.length]) }
          : undefined,
      items: [{ id: part, label: partLabel(part) }],
      page: { ...page, open: true, wide: !!shot },
      // Trophée ou capture ouverts : B revient d'abord à la liste.
      leave: () => void ((part === "trophies" && closeGameTrophy(romId)) || (part === "screenshots" && closeScreenshot(romId)) || setOpenPart(romId, null)),
      detail: (_, row) => ({ title, content: pageDetail(cat, romId, game, part, row) }),
      activate: () => {},
      panel: () =>
        rows.length
          ? ({
              rows: rows.map((r) => r.id),
              // Installation : le curseur arrive sur ce que « Jouer » lance (ou ce qui est conseillé).
              initial: part === "trophies" ? gameTrophyInitial(romId) : offer && offerRow(offer),
              activate: (row) => activateRow(cat, romId, part, row),
              browseOnly: part === "achievements",
              // Avis : ← → change la note, la difficulté, ou « terminé à ».
              adjust: part === "reviews" ? (row, delta) => adjustReview(romId, row, delta) : undefined,
              adjustable: part === "reviews" ? reviewAdjustable : undefined,
              ...(part === "screenshots" ? screenshotPanel(romId) : {}),
            } satisfies PanelDef)
          : { rows: ["scroll"], scroll: true, activate: () => {} },
    };
  }

  const error = pageError(cat, romId);
  const groups = GROUPS.map((g) => ({ ...g, parts: g.parts.filter((p) => available.has(p)) })).filter((g) => g.parts.length);
  return {
    ...common,
    menuTitle: "",
    items: [
      { id: "play", label: playLabel(cat, romId, game) },
      ...(error ? [] : groups).map((g): NierMenuItem => ({ id: g.id, label: ct(g.label), badge: groupBadge(cat, romId, g.id, g.parts) })),
    ],
    page: { ...page, status: error ? <Text>{error}</Text> : progressMeter(cat, romId) },
    detail: () => ({ title: name, content: null }),
    activate: (id) => {
      const first = groups.find((g) => g.id === id)?.parts[0];
      if (!first && !(pendingExes(cat, romId).length && !cat.progress[romId])) return playActivate(cat, romId, game);
      playSfx("open");
      setOpenPart(romId, first ?? "play");
    },
    hint: (id) => {
      if (id !== "play") return ct("hintOpen");
      const p = cat.progress[romId];
      if (p) return p.phase === "cancel" ? undefined : p.phase === "paused" ? ct("actionResume") : ct("hintCancel");
      if (pendingExes(cat, romId).length) return ct("choose");
      return isInstalled(cat, romId, game) ? ct("hintLaunch") : ct("actionInstall");
    },
  };
}
