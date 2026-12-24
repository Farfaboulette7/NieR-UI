// Trophées (Trophies.tsx du launcher) : les défis de l'administrateur, avec la photo du moment.
// Rien à voir avec les succès RetroAchievements (page « Succès »). Demander une validation se fait
// sans clavier : étape, puis capture. Le recadrage de la photo et la gestion se font sur PC.
import { callable, toaster } from "@decky/api";
import { DialogButton, Focusable, ModalRoot, showModal } from "@decky/ui";
import type { ReactNode } from "react";
import { NierGameDetail, NierOptionList, type NierMenuItem, type NierOption } from "../nier-ui";
import { playSfx } from "../launcher/audio";
import type { TabView } from "../launcher/tabView";
import { isoDate, REVIEW_TITLE, scoreLine, scoresOf } from "./community";
import { locale } from "../launcher/i18n";
import { ct } from "./i18n";
import { duration, playtime } from "./social";
import { formatDate, imageUrl, notifyCatalogue, setOpenGame, setOpenList, useCatalogue, type CliResult } from "./store";

const call = callable<[args: (string | number)[]], CliResult<any>>("catalogue_call");
const callText = callable<[args: (string | number)[], text: string], CliResult<any>>("catalogue_call_text");
const errorText = (r: CliResult<unknown>) => r.message || r.error || "?";

interface Shot {
  id: number | null;
  file: string | null;
  url: string;
  mine: boolean;
  date: string;
}

interface Trophy {
  id: string;
  rom: number;
  game: string;
  title: string;
  description: string;
  steps: { id: string; text: string }[];
  archived: boolean;
}

interface Asked {
  shot: number | null;
  message?: string;
  decidedAt?: number;
}

interface StepState {
  valid?: Asked & { at: number };
  pending?: Asked;
  refused?: Asked;
}

interface Obtained {
  trophy: string;
  account: number;
  at: number;
  display: { step: string } | null;
  steps: { step: string; at: number; shot: number | null }[];
}

/** Derniers avis et derniers jeux de chacun ; un joueur qui masque ses statistiques n'y a pas de jeu. */
interface Activity {
  reviews: { key: number; romId: number; username: string; title: string; at: string; tags: string[]; content: string }[];
  players: { id: number; username: string; games: { romId: number; totalMs: number; last?: number }[] }[];
}

interface View {
  data: {
    me: number;
    trophies: Trophy[];
    obtained: Obtained[];
    mine: Record<string, { steps: Record<string, StepState>; obtained: { at: number; since: number } | null }>;
    players: { id: number; username: string }[];
    /** Absent : gestionnaire d'avant l'activité. */
    activity?: Activity;
  } | null;
  offline: boolean;
  waiting: { key: string; trophy: string; steps: { step: string; shot: number | null; file: string | null }[]; error: string | null }[];
  server: string;
}

let view: View | "loading" | { error: string } | undefined;
let readAt = 0;
let sending = false;
const STALE = 2 * 60_000;

const viewData = () => (view && typeof view === "object" && "waiting" in view ? view : null);

function receive(r: CliResult<any>) {
  if (r.data) {
    view = r.data as View;
    announce(view);
    void loadNames(view);
  } else if (!viewData()) view = { error: errorText(r) };
  notifyCatalogue();
}

async function load() {
  readAt = Date.now();
  if (!viewData()) view = "loading";
  receive(await call(["trophees"]));
}

/** Lit les trophées s'ils sont absents ou anciens. */
function fresh(): View | null {
  if (view !== "loading" && !sending && Date.now() - readAt > STALE) {
    readAt = Date.now();
    setTimeout(() => void load(), 0);
  }
  return viewData();
}

const SEEN_KEY = "nierdeck-trophies-seen";

/** Notification pour chaque décision reçue depuis la dernière fois (par compte). */
function announce(v: View) {
  if (!v.data) return;
  const key = `${SEEN_KEY}|${v.server}|${v.data.me}`;
  const stored = localStorage.getItem(key);
  const at = (s: StepState) => Math.max(s.valid?.decidedAt ?? 0, s.refused?.decidedAt ?? 0);
  const last = Math.max(0, ...Object.values(v.data.mine).flatMap((p) => Object.values(p.steps).map(at)));
  localStorage.setItem(key, String(Math.max(last, Number(stored ?? 0))));
  // Première fois sur ce Deck : les décisions passées ne sont pas des nouvelles.
  if (stored === null) return;
  const seen = Number(stored);
  for (const t of v.data.trophies) {
    const p = v.data.mine[t.id];
    const news = Object.values(p?.steps ?? {}).filter((s) => at(s) > seen);
    if (!news.length) continue;
    const body = p.obtained && p.obtained.since > seen ? ct("trWon") : news.some((s) => s.refused) ? ct("trRefusedToast") : ct("trStepValid");
    toaster.toast({ title: t.title, body });
  }
}

// ───────────── Activité des joueurs ─────────────

/** Noms des jeux de l'activité (le gestionnaire ne donne que leur numéro), gardés pour le hors ligne. */
let names: Record<string, string> = {};

async function loadNames(v: View) {
  const key = `nierdeck-game-names|${v.server}`;
  names = JSON.parse(localStorage.getItem(key) ?? "{}");
  const a = v.data?.activity;
  const missing = [...new Set([...(a?.reviews ?? []), ...(a?.players ?? []).flatMap((p) => p.games)].map((x) => x.romId))].filter((id) => !names[id]);
  if (!missing.length || v.offline) return;
  const r = await call(["noms", ...missing]);
  if (!r.data) return;
  names = { ...names, ...r.data };
  localStorage.setItem(key, JSON.stringify(names));
  notifyCatalogue();
}

const ACTIVITY = ["acReviews", "acGames"] as const;
type ActivityItem = (typeof ACTIVITY)[number];

// Jeu sans nom (retiré de RomM, ou pas encore lu) : pas de ligne.
const reviewsOf = (v: View) => (v.data?.activity?.reviews ?? []).filter((r) => names[r.romId]);
const playersOf = (v: View) => (v.data?.activity?.players ?? []).map((p) => ({ ...p, games: p.games.filter((g) => names[g.romId]) })).filter((p) => p.games.length);

/** Lignes d'une entrée : identifiant → jeu à ouvrir. */
function activityRows(v: View | null, id?: string): Map<string, number> {
  if (v && id === "acReviews") return new Map(reviewsOf(v).map((r) => [`r:${r.key}`, r.romId]));
  if (v && id === "acGames") return new Map(playersOf(v).flatMap((p) => p.games.map((g) => [`g:${p.id}:${g.romId}`, g.romId] as const)));
  return new Map();
}

function activityDetail(v: View, id: ActivityItem, row?: string): ReactNode {
  if (id === "acGames") {
    return playersOf(v).map((p) => (
      <div key={p.id} style={{ marginBottom: 14 }}>
        <div className="nier-ach-progress-label">{p.username}</div>
        <NierOptionList
          options={p.games.map((g) => ({ id: `g:${p.id}:${g.romId}`, label: names[g.romId], badge: [playtime(g.totalMs), g.last ? ct("stLast", { d: duration(g.last) }) : ""].filter(Boolean).join(", ") }))}
          selectedId={row}
        />
      </div>
    ));
  }
  const list = reviewsOf(v);
  const r = list.find((x) => `r:${x.key}` === row) ?? list[0];
  return (
    <div>
      <NierOptionList options={list.map((x) => ({ id: `r:${x.key}`, label: names[x.romId], badge: x.username }))} selectedId={row} />
      {/* Texte d'un joueur : jamais lu comme du HTML. */}
      <p className="nier-game-description" style={{ margin: "6px 0 12px", whiteSpace: "pre-line" }}>
        {[`${r.username}, ${isoDate(r.at)}`, r.title === REVIEW_TITLE ? "" : r.title, scoreLine(scoresOf(r)), r.content].filter(Boolean).join("\n")}
      </p>
    </div>
  );
}

// ───────────── État d'un trophée ─────────────

const shotUrl = (v: View, shot: number | null | undefined) => (shot ? `${v.server}/api/screenshots/${shot}/content` : null);
const nameOf = (v: View, id: number) => (id === v.data?.me ? ct("youName") : (v.data?.players.find((p) => p.id === id)?.username ?? ct("aPlayer")));
const day = (secs: number) => new Date(secs * 1000).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" });

interface MyStep extends StepState {
  file?: string | null;
  error?: string | null;
}

/** Où en est le joueur ; une demande pas encore reçue par le serveur compte comme en attente. */
function myStep(v: View, t: Trophy, step: string): MyStep {
  const known = v.data?.mine[t.id]?.steps[step] ?? {};
  for (const w of v.waiting) {
    const s = w.trophy === t.id && w.steps.find((x) => x.step === step);
    if (s) return { ...known, refused: undefined, pending: { shot: s.shot }, file: s.file, error: w.error };
  }
  return known;
}

const openSteps = (v: View, t: Trophy) => (t.archived ? [] : t.steps.filter((s) => !myStep(v, t, s.id).valid));

function badgeOf(v: View, t: Trophy): string | undefined {
  if (v.data?.mine[t.id]?.obtained) return "✓";
  const steps = t.steps.map((s) => myStep(v, t, s.id));
  if (steps.some((s) => s.error)) return ct("trNotSent");
  if (steps.some((s) => s.refused)) return ct("trRefused");
  if (steps.some((s) => s.pending)) return ct("trPending");
  const done = steps.filter((s) => s.valid).length;
  return done ? `${done}/${steps.length}` : undefined;
}

/** Lignes d'un trophée : demander, mes étapes, puis ceux qui l'ont. */
function rowsOf(v: View, t: Trophy): NierOption[] {
  const rows: NierOption[] = [];
  const obtained = !!v.data?.mine[t.id]?.obtained;
  if (sending) rows.push({ id: "ask", label: ct("sending") });
  else if (obtained || openSteps(v, t).length) rows.push({ id: "ask", label: ct(obtained ? "trNewPhoto" : "trAsk") });
  for (const w of v.waiting) if (w.trophy === t.id && w.error) rows.push({ id: `forget:${w.key}`, label: ct("trForget"), badge: ct("trNotSent") });
  for (const s of t.steps) {
    const m = myStep(v, t, s.id);
    const badge = m.pending ? ct("trPending") : m.refused ? ct("trRefused") : m.valid ? day(m.valid.at) : undefined;
    if (t.steps.length > 1 || badge) rows.push({ id: `step:${s.id}`, label: s.text || ct("youName"), badge, active: !!m.valid });
  }
  for (const o of v.data?.obtained ?? []) if (o.trophy === t.id && o.account !== v.data?.me) rows.push({ id: `by:${o.account}`, label: nameOf(v, o.account), badge: day(o.at) });
  return rows;
}

/** Photo du cadre d'un joueur : la sienne, sinon celle de la dernière étape. */
const framed = (o: Obtained | undefined) => (o?.steps.find((s) => s.step === o.display?.step && s.shot) ?? [...(o?.steps ?? [])].reverse().find((s) => s.shot))?.shot;

function trophyDetail(v: View, t: Trophy, row?: string): ReactNode {
  const owner = row?.startsWith("by:") ? Number(row.slice(3)) : v.data?.me;
  const m = row?.startsWith("step:") ? myStep(v, t, row.slice(5)) : undefined;
  const won = v.data?.obtained.find((o) => o.trophy === t.id && o.account === owner);
  const shown = m?.pending ?? m?.refused ?? m?.valid;
  const url = m?.pending && m.file ? `capture:${m.file}` : shotUrl(v, shown ? shown.shot : framed(won));
  const image = imageUrl(url);
  const error = v.waiting.find((w) => w.trophy === t.id && w.error)?.error;
  const answer = m?.refused?.message || m?.valid?.message;
  const text = [t.description, won ? ct("trWonOn", { name: nameOf(v, won.account), date: day(won.at) }) : "", answer ? ct("trAnswer", { text: answer }) : "", error ?? "", v.offline ? ct("trOffline") : ""];
  return (
    <div>
      <NierGameDetail
        art={!!url}
        image={image}
        imageAlt={t.title}
        compact
        actions={<NierOptionList options={rowsOf(v, t)} selectedId={row} />}
        fields={[{ label: ct("trGame"), value: t.game || "—" }]}
      />
      {/* Texte de l'administrateur : jamais lu comme du HTML. */}
      <p className="nier-game-description" style={{ margin: "6px 0 12px", whiteSpace: "pre-line" }}>
        {text.filter(Boolean).join("\n\n")}
      </p>
    </div>
  );
}

// ───────────── Demande ─────────────

/** Fenêtre de choix à la manette ; `null` : annulé. Un seul choix possible : pas de question. */
function pick<T>(title: string, options: { label: string; value: T; url?: string }[], ask = options.length > 1): Promise<T | null> {
  if (!ask) return Promise.resolve(options[0]?.value ?? null);
  return new Promise((resolve) => {
    let done = false;
    const finish = (v: T | null) => {
      if (!done) resolve(v);
      done = true;
    };
    function Picker({ closeModal }: { closeModal?: () => void }) {
      return (
        <ModalRoot closeModal={closeModal} onCancel={() => finish(null)}>
          <div style={{ fontSize: 20, fontWeight: 600, marginBottom: 12 }}>{title}</div>
          <Focusable style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {options.map((o, i) => (
              <DialogButton
                key={i}
                onClick={() => {
                  finish(o.value);
                  closeModal?.();
                }}
              >
                {o.url && <Picture url={o.url} />}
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

/** Miniature d'une capture dans la fenêtre de choix (hors de l'arbre de NieRDeck). */
function Picture({ url }: { url: string }) {
  useCatalogue();
  const src = imageUrl(url);
  return src ? <img src={src} alt="" style={{ display: "block", maxHeight: 130, margin: "0 auto 6px" }} /> : null;
}

async function send(t: Trophy, step: string, shot: Shot) {
  sending = true;
  notifyCatalogue();
  const date = Math.floor(new Date(shot.date).getTime() / 1000);
  const steps = [{ step, shot: shot.id, file: shot.id ? null : shot.file, date, comment: "" }];
  const r = await callText(["trophee-demander"], JSON.stringify({ trophy: t.id, steps }));
  sending = false;
  readAt = Date.now();
  receive(r);
  const kept = viewData()?.waiting.find((w) => w.trophy === t.id);
  const error = r.error ? errorText(r) : kept?.error;
  toaster.toast({ title: t.title, body: error ? ct("error", { error }) : ct(kept ? "trKept" : "trSent") });
}

/** Étape, puis capture du joueur. */
async function ask(v: View, t: Trophy) {
  const steps = v.data?.mine[t.id]?.obtained ? t.steps : openSteps(v, t);
  const step = await pick(t.title, steps.map((s) => ({ label: s.text, value: s.id })));
  if (!step) return;
  const r = await call(["captures", t.rom]);
  const shots: Shot[] = (r.data?.shots ?? []).filter((s: Shot) => s.mine);
  if (!shots.length) return void toaster.toast({ title: t.title, body: r.error ? ct("error", { error: errorText(r) }) : ct("trNoShot") });
  // shortcut: les 20 dernières captures, à paginer si un joueur en cherche une plus ancienne.
  const shot = await pick(ct("trPickShot"), shots.slice(0, 20).map((s) => ({ label: formatDate(s.date), value: s, url: `${s.url}#mini` })), true);
  if (shot) await send(t, step, shot);
}

/** Trophées pour lesquels une capture de ce jeu peut être proposée. */
export function proposable(romId: number): boolean {
  const v = fresh();
  return !!v?.data?.trophies.some((t) => t.rom === romId && openSteps(v, t).length > 0);
}

/** « Proposer pour un trophée », depuis Screenshots : trophée, puis étape. */
export async function propose(romId: number, shot: Shot) {
  const v = viewData();
  if (!v?.data || sending) return;
  const trophies = v.data.trophies.filter((t) => t.rom === romId && openSteps(v, t).length > 0);
  const t = await pick(ct("trPropose"), trophies.map((x) => ({ label: x.title, value: x })), true);
  if (!t) return;
  const step = await pick(t.title, openSteps(v, t).map((s) => ({ label: myStep(v, t, s.id).pending ? ct("trReplace", { step: s.text || t.title }) : s.text || t.title, value: s.id })), t.steps.length > 1);
  if (step) await send(t, step, shot);
}

// ───────────── Listes ─────────────

const find = (v: View | null, id?: string) => v?.data?.trophies.find((t) => `t:${t.id}` === id);

function activate(t: Trophy, row: string) {
  const v = viewData();
  if (!v || sending) return playSfx("unfocus");
  if (row === "ask") {
    playSfx("confirm");
    return void ask(v, t);
  }
  if (row.startsWith("forget:")) {
    playSfx("confirm");
    return void call(["trophee-oublier", row.slice(7)]).then(load);
  }
  playSfx("unfocus");
}

function message(): string {
  if (view === undefined || view === "loading") return ct("loading");
  if ("error" in view) return ct("error", { error: view.error });
  return ct(view.data ? "trNone" : "trUnavailable");
}

/** Nombre de trophées obtenus, pour l'entrée de l'onglet. */
export function trophiesBadge(): string | undefined {
  const d = fresh()?.data;
  return d?.trophies.length ? `${Object.values(d.mine).filter((p) => p.obtained).length}/${d.trophies.length}` : undefined;
}

export function trophiesView(): TabView {
  const v = fresh();
  // Par jeu, dans l'ordre des trophées choisi par l'administrateur.
  // Archivé : seulement chez ceux qui l'ont ou l'avaient commencé.
  const shown = v?.data?.trophies.filter((t) => !t.archived || v.data!.mine[t.id]) ?? [];
  const list = [...new Set(shown.map((t) => t.rom))].flatMap((rom) => shown.filter((t) => t.rom === rom));
  return {
    menuTitle: ct("trophies"),
    items: [
      ...list.map((t): NierMenuItem => ({ id: `t:${t.id}`, label: t.title, badge: badgeOf(v!, t), muted: !v!.data!.mine[t.id]?.obtained })),
      ...ACTIVITY.filter((id) => activityRows(v, id).size).map((id): NierMenuItem => ({ id, label: ct(id) })),
    ],
    detail: (id, row) => {
      if (v && activityRows(v, id).size) return { title: ct(id as ActivityItem), content: activityDetail(v, id as ActivityItem, row) };
      const t = find(v, id);
      return t && v ? { title: t.title, content: trophyDetail(v, t, row) } : { title: ct("trophies"), content: <NierGameDetail art={false} description={message()} /> };
    },
    activate: () => undefined,
    panel: (id) => {
      const games = activityRows(v, id);
      if (games.size) {
        return {
          rows: [...games.keys()],
          activate: (row) => {
            playSfx("confirm");
            setOpenGame(games.get(row) ?? null);
          },
        };
      }
      const t = find(v, id);
      const rows = t && v ? rowsOf(v, t).map((r) => r.id) : [];
      return t && rows.length ? { rows, activate: (row) => activate(t, row) } : undefined;
    },
    hint: (id) => (find(v, id) ? ct("openGame") : activityRows(v, id).size ? ct("achBrowse") : undefined),
    back: () => {
      playSfx("back");
      setOpenList(null);
      return true;
    },
  };
}

/** Page d'un jeu : ses trophées. A en ouvre la demande. */
export const gameTrophies = (romId: number) => fresh()?.data?.trophies.filter((t) => t.rom === romId) ?? [];

export function gameTrophyRows(romId: number): NierOption[] {
  const v = viewData();
  return v ? gameTrophies(romId).map((t) => ({ id: `t:${t.id}`, label: t.title, badge: badgeOf(v, t) })) : [];
}

export function gameTrophiesDetail(romId: number, row?: string): ReactNode {
  const v = viewData();
  const t = find(v, row) ?? gameTrophies(romId)[0];
  if (!v || !t) return <NierGameDetail art={false} description={message()} />;
  const winners = v.data!.obtained.filter((o) => o.trophy === t.id);
  const url = shotUrl(v, framed(winners.find((o) => o.account === v.data!.me) ?? winners[0]));
  return (
    <NierGameDetail
      art={!!url}
      image={imageUrl(url)}
      imageAlt={t.title}
      compact
      actions={<NierOptionList options={gameTrophyRows(romId)} selectedId={row} />}
      fields={winners.map((o) => ({ label: nameOf(v, o.account), value: day(o.at) }))}
      description={[t.description, winners.length ? "" : ct("trNobody")].filter(Boolean).join(" ")}
    />
  );
}

export function activateGameTrophy(row: string) {
  const v = viewData();
  const t = find(v, row);
  if (!v || !t || sending || !(openSteps(v, t).length || v.data?.mine[t.id]?.obtained)) return playSfx("unfocus");
  activate(t, "ask");
}
