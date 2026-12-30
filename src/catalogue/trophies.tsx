// Onglet Trophées (TrophiesTab.tsx du launcher) : les défis des joueurs, avec la photo du moment.
// Rien à voir avec les succès RetroAchievements (page « Succès »). Demander une validation se fait
// sans clavier : étape, puis capture. Le recadrage de la photo et la gestion se font sur PC.
import { callable, toaster } from "@decky/api";
import { DialogButton, Focusable, ModalRoot, NavEntryPositionPreferences, Navigation, showModal } from "@decky/ui";
import type { ReactNode } from "react";
import { NierGameDetail, NierOptionList, NierRank, NierTrophy, type NierField, type NierMenuItem, type NierOption, type NierRankId } from "../nier-ui";
import { playSfx } from "../launcher/audio";
import type { TabView } from "../launcher/tabView";
import { locale } from "../launcher/i18n";
import { ct, type CatKey } from "./i18n";
import { promptText } from "./prompt";
import { avatarOf } from "./social";
import { formatDate, imageUrl, notifyCatalogue, onRefresh, useCatalogue, type CatGame, type CliResult } from "./store";

const call = callable<[args: (string | number)[]], CliResult<any>>("catalogue_call");
const callText = callable<[args: (string | number)[], text: string], CliResult<any>>("catalogue_call_text");
/** Vidéos du dossier de NieRDeck ; ses enregistrements Steam y arrivent seuls (catalogue.py). */
const listVideos = callable<[], { videos: { path: string; name: string; size: number; rom: number | null; url: string | null }[]; preparing: number; full: boolean; failed: number }>("catalogue_videos");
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
  rank?: NierRankId | null;
  archived: boolean;
  author?: number | null;
  /** `player` : proposé par un joueur, « Proposé par » s'affiche. */
  origin?: "admin" | "player";
  archivedBy?: "admin" | "author";
  /** Empreinte du texte : changé entre-temps, le serveur refuse la modification. */
  print?: string;
  updatedAt?: number;
}

interface Asked {
  shot: number | null;
  /** Vidéo YouTube ; `videoComing` : encore en route. */
  video?: string;
  videoComing?: boolean;
  message?: string;
  by?: number;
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
  steps: { step: string; at: number; shot: number | null; video?: string }[];
}

/** Trophée proposé, ou modification d'un des siens (`trophy`). Une seule étape sans texte : pas d'étapes. */
interface Draft {
  id: string;
  trophy: string | null;
  /** Modification : empreinte (`print`) du trophée lu à l'ouverture. */
  seen?: string | null;
  rom: number | null;
  game: string;
  title: string;
  description: string;
  steps: { id?: string; text: string }[];
  rank?: NierRankId | null;
}

interface Proposal extends Draft {
  rom: number;
  status: "pending" | "refused" | "published";
  edit: boolean;
  message?: string;
  by?: number;
  decidedAt?: number;
}

/** Demande d'un joueur sur un trophée. `at` : date de l'étape déjà validée (nouvelle photo). */
interface Review {
  trophy: string;
  account: number;
  step: string;
  key?: string;
  shot: number | null;
  date: number;
  comment: string;
  sentAt: number;
  at: number | null;
  video?: string;
  videoComing?: boolean;
}

interface View {
  data: {
    /** Le serveur accepte les vidéos ; absent d'un ancien gestionnaire. */
    videos?: boolean;
    me: number;
    trophies: Trophy[];
    obtained: Obtained[];
    mine: Record<string, { steps: Record<string, StepState>; obtained: { at: number; since: number } | null }>;
    players: { id: number; username: string; avatar: boolean }[];
    /** Nombre de comptes ; absent d'un ancien gestionnaire. */
    accounts?: number;
    /** Absents d'un ancien gestionnaire, et des données gardées avant la 1.5.2 (voir `receive`). */
    admin: boolean;
    created: string[];
    toReview: Review[];
    reviewed: { at: number; by: number; account: number; trophy: string; action: string; message: string }[];
    lost: { at: number; trophy: string }[];
    proposals?: Proposal[];
  } | null;
  offline: boolean;
  waiting: { key: string; trophy: string; steps: { step: string; shot: number | null; file: string | null }[]; error: string | null }[];
  waitingProposals: (Draft & { rom: number; error: string | null })[];
  /** Mes vidéos en route vers YouTube ; absent d'un ancien moteur. */
  videos?: { key: string; trophy: string; size: number; sent: number; error: string | null }[];
  server: string;
}

let view: View | "loading" | { error: string } | undefined;
let readAt = 0;
let asked = 0;
let sending = false;
const STALE = 2 * 60_000;

onRefresh(() => (readAt = 0));

const viewData = () => (view && typeof view === "object" && "waiting" in view ? view : null);

function receive(r: CliResult<any>) {
  if (r.data) {
    const v = r.data as View;
    view = { ...v, waitingProposals: v.waitingProposals ?? [], data: v.data && { ...{ admin: false, created: [], toReview: [], reviewed: [], lost: [] }, ...v.data } };
    announce(view);
  } else if (!viewData()) view = { error: errorText(r) };
  notifyCatalogue();
}

async function load() {
  readAt = Date.now();
  // Une lecture lancée avant une action n'en écrase pas le résultat.
  const mine = ++asked;
  if (!viewData()) view = "loading";
  const r = await call(["trophees"]);
  if (mine === asked) receive(r);
}

/** Lance une commande qui renvoie les trophées à jour ; un refus relit ce qui est montré. */
async function run(title: string, args: (string | number)[], body?: unknown): Promise<CliResult<any>> {
  sending = true;
  asked++;
  notifyCatalogue();
  const r = await (body === undefined ? call(args) : callText(args, JSON.stringify(body)));
  sending = false;
  readAt = Date.now();
  receive(r);
  if (r.error) {
    toaster.toast({ title, body: ct("error", { error: errorText(r) }) });
    void load();
  }
  return r;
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

/** Notification pour ce qui est arrivé depuis la dernière fois (par compte). */
function announce(v: View) {
  if (!v.data) return;
  const { mine, trophies, lost, proposals = [], me } = v.data;
  const key = `${SEEN_KEY}|${v.server}|${me}`;
  const stored = localStorage.getItem(key);
  const at = (s: StepState) => Math.max(s.valid?.decidedAt ?? 0, s.refused?.decidedAt ?? 0);
  const steps = Object.values(mine).flatMap((p) => Object.values(p.steps).map(at));
  const last = Math.max(0, ...steps, ...proposals.map((p) => p.decidedAt ?? 0), ...lost.map((l) => l.at), ...reviewsOf(v).map((r) => r.sentAt));
  localStorage.setItem(key, String(Math.max(last, Number(stored ?? 0))));
  // Première fois sur ce Deck : ce qui est déjà arrivé n'est pas une nouvelle.
  if (stored === null) return;
  const seen = Number(stored);
  const tell = (title: string, body: string) => toaster.toast({ title, body, logo: <NierTrophy size={40} stroke={2} /> });
  const reviews = reviewsOf(v).filter((r) => r.sentAt > seen && r.account !== me);
  if (reviews.length > 1) tell(ct("trophies"), ct("trNewReviews", { n: reviews.length }));
  else for (const r of reviews) tell(trophyOf(v, r.trophy)?.title ?? "", ct("trNewReview", { name: nameOf(v, r.account) }));
  for (const t of trophies) {
    const p = mine[t.id];
    const news = Object.values(p?.steps ?? {}).filter((s) => at(s) > seen);
    if (news.length) tell(t.title, p.obtained && p.obtained.since > seen ? ct("trWon") : news.some((s) => s.refused) ? ct("trRefusedToast") : ct("trStepValid"));
    if (lost.some((l) => l.trophy === t.id && l.at > seen)) tell(t.title, ct("trLost"));
  }
  for (const p of proposals) {
    if (p.status === "pending" || (p.decidedAt ?? 0) <= seen || p.by === me) continue;
    tell(p.title, p.status === "refused" ? ct("trPropRefused") : ct(p.edit ? "trEditDone" : "trPublished"));
  }
}

// ───────────── Rangs ─────────────

/** Du plus simple au plus difficile. Un trophée d'avant la 1.5.6 n'a pas de rang : rien ne s'affiche. */
const RANKS: Record<NierRankId, { word: string; hint: CatKey }> = {
  C: { word: "Cool !", hint: "trRankC" },
  B: { word: "Badass !", hint: "trRankB" },
  A: { word: "Apocalyptic !", hint: "trRankA" },
  S: { word: "Savage !", hint: "trRankS" },
};
const EASY_FIRST = Object.keys(RANKS) as NierRankId[];
const HARD_FIRST = [...EASY_FIRST].reverse();

type Ranked = Pick<Trophy, "rank">;
/** Rang connu de cette version. */
const rankOf = (t: Ranked) => EASY_FIRST.find((r) => r === t.rank);
const rankLevel = (t: Ranked) => EASY_FIRST.indexOf(t.rank as NierRankId) + 1;
const countRank = (trophies: Ranked[], rank: NierRankId) => trophies.filter((t) => t.rank === rank).length;
/** Le cri seulement une fois le trophée obtenu. */
const rankField = (t: Ranked, won: boolean): NierField[] => {
  const rank = rankOf(t);
  return rank ? [{ label: ct("trRank"), value: <NierRank rank={rank} won={won} word={won ? RANKS[rank].word : undefined} /> }] : [];
};
/** Trophées d'un joueur, comptés par rang. */
const tally = (trophies: Ranked[]): NierField[] => {
  const none = trophies.filter((t) => !rankOf(t)).length;
  return [
    ...HARD_FIRST.map((rank) => {
      const n = countRank(trophies, rank);
      return { label: <NierRank rank={rank} won={n > 0} word={RANKS[rank].word} />, value: `${n}` };
    }),
    ...(none ? [{ label: ct("trNoRank"), value: `${none}` }] : []),
  ];
};

// ───────────── État d'un trophée ─────────────

const shotUrl = (v: View, shot: number | null | undefined) => (shot ? `${v.server}/api/screenshots/${shot}/content` : null);
const nameOf = (v: View, id: number) => v.data?.players.find((p) => p.id === id)?.username ?? ct("aPlayer");
const faceOf = (v: View, id: number) => ({ name: nameOf(v, id), url: avatarOf(id, !!v.data?.players.find((p) => p.id === id)?.avatar) });
const trophyOf = (v: View, id: string) => v.data?.trophies.find((t) => t.id === id);
/** Nom d'une étape ; vide pour un trophée d'une seule étape. */
const stepName = (t: Trophy, step: string) => (t.steps.length > 1 ? (t.steps.find((s) => s.id === step)?.text ?? ct("trGone")) : "");
/** Demandes qui attendent la réponse de ce compte sur ses créations. */
const reviewsOf = (v: View) => (v.data?.toReview ?? []).filter((r) => v.data!.created.includes(r.trophy) && trophyOf(v, r.trophy));
/** Les mêmes, pour la pastille de l'onglet ; les relit de temps en temps, même onglet fermé. */
export function trophiesToReview(): number {
  const v = fresh();
  return v ? reviewsOf(v).length : 0;
}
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

const won = (v: View, t: Trophy) => !!v.data?.mine[t.id]?.obtained;

function badgeOf(v: View, t: Trophy): string | undefined {
  if (won(v, t)) return ct("trHave");
  const steps = t.steps.map((s) => myStep(v, t, s.id));
  if (steps.some((s) => s.error)) return ct("trNotSent");
  if (steps.some((s) => s.refused)) return ct("trRefused");
  if (steps.some((s) => s.pending)) return ct("trPending");
  const done = steps.filter((s) => s.valid).length;
  return done ? `${done}/${steps.length}` : undefined;
}

/** Son auteur (un joueur) le modifie et l'archive ; un administrateur le fait sur PC. */
const owned = (v: View, t: Trophy) => !!v.data?.proposals && !v.data.admin && v.data.created.includes(t.id);

/** La ligne s'ouvre sur une photo et une vidéo. */
const withVideo = (badge: string, video: boolean) => (video ? `${badge}, ${ct("trVideoBadge")}` : badge);

/** Lignes d'un trophée : demander, mes étapes, ceux qui l'ont, puis le modifier. */
function rowsOf(v: View, t: Trophy): NierOption[] {
  const rows: NierOption[] = [];
  const obtained = won(v, t);
  if (sending) rows.push({ id: "ask", label: ct("sending") });
  else if (obtained || openSteps(v, t).length) rows.push({ id: "ask", label: ct(obtained ? "trNewPhoto" : "trAsk") });
  for (const w of v.waiting) if (w.trophy === t.id && w.error) rows.push({ id: `forget:${w.key}`, label: ct("trForget"), badge: ct("trNotSent") });
  for (const u of v.videos ?? []) {
    if (u.trophy !== t.id) continue;
    if (u.error) rows.push({ id: `vretry:${u.key}`, label: ct("trVideoRetry") });
    rows.push({ id: `vforget:${u.key}`, label: ct("trVideoForget"), badge: u.error ? ct("trVideoStopped") : `${u.size ? Math.floor((u.sent / u.size) * 100) : 0} %` });
  }
  for (const s of t.steps) {
    const m = myStep(v, t, s.id);
    const badge = m.pending ? ct("trPending") : m.refused ? ct("trRefused") : m.valid ? withVideo(day(m.valid.at), !!m.valid.video) : undefined;
    if (t.steps.length > 1 || badge) rows.push({ id: `step:${s.id}`, label: s.text || nameOf(v, v.data!.me), badge, active: !!m.valid });
  }
  for (const o of v.data?.obtained ?? []) if (o.trophy === t.id && o.account !== v.data?.me) rows.push({ id: `by:${o.account}`, label: nameOf(v, o.account), badge: withVideo(day(o.at), o.steps.some((s) => s.video)), face: faceOf(v, o.account) });
  const edit = myProposals(v).find((p) => p.trophy === t.id);
  if (owned(v, t) && !t.archived) rows.push({ id: "edit", label: ct("trEdit"), badge: edit && proposalBadge(edit) });
  if (owned(v, t) && (!t.archived || t.archivedBy !== "admin")) rows.push({ id: "archive", label: ct(t.archived ? "trRestore" : "trArchive") });
  return rows;
}

/** Qui a répondu, et son message. */
const answered = (v: View, a: { by?: number; message?: string }, accepted: boolean) =>
  [a.by ? ct(accepted ? "trValidBy" : "trRefusedBy", { name: nameOf(v, a.by) }) : "", a.message ? ct("trAnswer", { text: a.message }) : ""].filter(Boolean).join("\n");

/** Photo du cadre d'un joueur : la sienne, sinon celle de la dernière étape. */
const framed = (o: Obtained | undefined) => (o?.steps.find((s) => s.step === o.display?.step && s.shot) ?? [...(o?.steps ?? [])].reverse().find((s) => s.shot))?.shot;

/** Texte d'un joueur : jamais lu comme du HTML. */
const Text = ({ lines }: { lines: (string | undefined)[] }) => (
  <p className="nier-game-description" style={{ margin: "6px 0 12px", whiteSpace: "pre-line" }}>
    {lines.filter(Boolean).join("\n\n")}
  </p>
);

/** Photo d'une ligne : celle du joueur, ou de l'étape ; sinon la mienne. */
function photoOf(v: View, t: Trophy, row?: string) {
  const owner = row?.startsWith("by:") ? Number(row.slice(3)) : v.data?.me;
  const theirs = v.data?.obtained.find((o) => o.trophy === t.id && o.account === owner);
  const step = row?.startsWith("step:") ? myStep(v, t, row.slice(5)) : undefined;
  const asked = step?.pending ?? step?.refused ?? step?.valid;
  return { theirs, url: step?.pending && step.file ? `capture:${step.file}` : shotUrl(v, asked ? asked.shot : framed(theirs)) };
}

/** Vidéos d'une ligne : celle de l'étape, ou toutes celles du joueur pour ce trophée. */
function videosOf(v: View, t: Trophy, row: string): { label: string; id: string }[] {
  if (row.startsWith("step:")) {
    const m = myStep(v, t, row.slice(5));
    const id = m.pending ? m.pending.video : m.valid?.video;
    return id ? [{ label: ct("trVideo"), id }] : [];
  }
  const steps = photoOf(v, t, row).theirs?.steps ?? [];
  return steps.flatMap((s) => (s.video ? [{ label: [ct("trVideo"), stepName(t, s.step)].filter(Boolean).join(" : "), id: s.video }] : []));
}

/** Tout ce qui se lit est avant les boutons : dessous, une longue liste de joueurs le ferait sortir de l'écran.
 *  `shown` : ligne dont la photo s'affiche tant que la liste n'a pas la main. */
function trophyDetail(v: View, t: Trophy, row?: string, shown = row): ReactNode {
  const { theirs, url } = photoOf(v, t, shown);
  const error = v.waiting.find((w) => w.trophy === t.id && w.error)?.error;
  const rank = rankOf(t);
  const winners = (v.data?.obtained ?? []).filter((o) => o.trophy === t.id).length;
  const about = [
    t.game,
    winners ? `${ct("trWinners")} ${v.data?.accounts ? ct("trCount", { n: winners, total: v.data.accounts }) : winners}` : ct("trNobody"),
    t.origin === "player" && t.author ? `${ct("trBy")} ${nameOf(v, t.author)}` : "",
  ];
  const answers = t.steps.flatMap((s) => {
    const m = myStep(v, t, s.id);
    const text = m.refused ? answered(v, m.refused, false) : m.valid ? answered(v, m.valid, true) : "";
    return text ? [{ row: `step:${s.id}`, text }] : [];
  });
  const news = [error ?? "", ...(v.videos ?? []).filter((u) => u.trophy === t.id).map((u) => u.error ?? ct("trVideoSending")), v.offline ? ct("trOffline") : ""].filter(Boolean);
  return (
    <NierGameDetail
      trophy={theirs ? "won" : "open"}
      rank={rank}
      image={imageUrl(url)}
      imageAlt={t.title}
      imageTag={theirs && (theirs.account === v.data?.me ? ct("trHave") : nameOf(v, theirs.account))}
      compact
      side={
        <>
          {rank && <NierRank rank={rank} won={!!theirs} word={theirs && RANKS[rank].word} />}
          {t.description && <p className="nier-game-description">{t.description}</p>}
          <p className="nier-game-about">{about.filter(Boolean).join("\n")}</p>
          {/* Toutes au même endroit, une seule visible : la place est déjà prise, les boutons ne bougent pas. */}
          {answers.length > 0 && (
            <div className="nier-game-answers">
              {answers.map((a) => (
                <p key={a.row} className="nier-game-about" data-shown={a.row === shown}>
                  {a.text}
                </p>
              ))}
            </div>
          )}
        </>
      }
      actions={
        <>
          {news.length > 0 && <Text lines={news} />}
          <NierOptionList options={rowsOf(v, t)} selectedId={row} />
        </>
      }
    />
  );
}

// ───────────── Demande ─────────────

/** Fenêtre de choix à la manette ; `null` : annulé. Un seul choix possible : pas de question. */
export function pick<T>(title: string, options: { label: string; value: T; url?: string; big?: boolean; focused?: boolean }[], ask = options.length > 1, note = ""): Promise<T | null> {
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
          {note && <div style={{ marginBottom: 12, whiteSpace: "pre-line" }}>{note}</div>}
          <Focusable navEntryPreferPosition={NavEntryPositionPreferences.PREFERRED_CHILD} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {options.map((o, i) => (
              <DialogButton
                key={i}
                preferredFocus={o.focused}
                onClick={() => {
                  finish(o.value);
                  closeModal?.();
                }}
              >
                {o.url && <Picture url={o.url} height={o.big ? 380 : 130} />}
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
function Picture({ url, height }: { url: string; height: number }) {
  useCatalogue();
  const src = url.startsWith("http://127.0.0.1:") ? url : imageUrl(url);
  return src ? <img src={src} alt="" style={{ display: "block", maxWidth: "100%", maxHeight: height, margin: "0 auto 6px" }} /> : null;
}

/** Vidéo lue par YouTube, dans le navigateur de Steam. */
const watch = (id: string) => /^[\w-]{11}$/.test(id) && Navigation.NavigateToExternalWeb(`https://www.youtube.com/watch?v=${id}`);

/** Une photo en grand, et ses vidéos. */
async function showPhoto(title: string, url: string | null, videos: { label: string; id: string }[] = []) {
  const id = await pick(title, [{ label: ct("manualClose"), value: "", url: url ?? undefined, big: true }, ...videos.map((x) => ({ label: x.label, value: x.id, focused: x === videos[0] }))], true);
  if (id) watch(id);
}

/** Vidéo facultative d'une demande. `undefined` : demande annulée. */
async function pickVideo(v: View, rom: number): Promise<string | null | undefined> {
  if (!v.data?.videos) return null;
  const { videos, preparing, full, failed } = await listVideos();
  const note = [
    ct(videos.length ? "trVideoNote" : "trVideoNone"),
    preparing ? ct("trVideoPreparing") : "",
    full ? ct("trVideoFull") : "",
    failed ? ct("trVideoFailed") : "",
  ].filter(Boolean);
  // Celles de ce jeu d'abord. shortcut: les 20 premières, à paginer si un joueur en cherche une plus ancienne.
  const sorted = [...videos.filter((x) => x.rom === rom), ...videos.filter((x) => x.rom !== rom)].slice(0, 20);
  const options = sorted.map((x) => ({ label: `${x.name} (${Math.max(1, Math.round(x.size / 1e6))} ${ct("megabytes")})`, value: x.path, url: x.url ?? undefined }));
  const path = await pick(ct("trVideoAsk"), [{ label: ct("trVideoNo"), value: "", focused: true }, ...options], true, note.join("\n"));
  return path === null ? undefined : path || null;
}

/** Dit si c'est parti, gardé pour plus tard (`kept`) ou refusé. */
const told = (title: string, kept?: { error: string | null }) => toaster.toast({ title, body: kept?.error ? ct("error", { error: kept.error }) : ct(kept ? "trKept" : "trSent") });

async function send(v: View, t: Trophy, step: string, shot: Shot) {
  const video = await pickVideo(v, t.rom);
  if (video === undefined) return;
  const date = Math.floor(new Date(shot.date).getTime() / 1000);
  const steps = [{ step, shot: shot.id, file: shot.id ? null : shot.file, video, date, comment: "" }];
  const r = await run(t.title, ["trophee-demander"], { trophy: t.id, steps });
  if (!r.error) told(t.title, viewData()?.waiting.find((w) => w.trophy === t.id));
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
  if (shot) await send(v, t, step, shot);
}

/** Capture d'une demande pas encore partie. */
export const shotWaiting = (file: string) => !!viewData()?.waiting.some((w) => !w.error && w.steps.some((s) => s.file === file));

/** Trophées du jeu pour lesquels une capture peut être proposée. */
const proposable = (v: View, romId: number) => (v.data?.trophies ?? []).filter((t) => t.rom === romId && openSteps(v, t).length > 0);

/** Pourquoi une capture de ce jeu ne peut pas être proposée ; `undefined` : elle peut l'être. */
export function whyNotPropose(romId: number): string | undefined {
  const v = fresh();
  if (!v?.data) return message();
  if (proposable(v, romId).length) return undefined;
  return ct(v.data.trophies.some((t) => t.rom === romId && !t.archived) ? "trAllGame" : "trNoneGame");
}

/** « Proposer pour un trophée », depuis Screenshots : trophée, puis étape. */
export async function propose(romId: number, shot: Shot) {
  const v = viewData();
  if (!v?.data || sending) return;
  const t = await pick(ct("trPropose"), proposable(v, romId).map((x) => ({ label: x.title, value: x })), true);
  if (!t) return;
  const step = await pick(t.title, openSteps(v, t).map((s) => ({ label: myStep(v, t, s.id).pending ? ct("trReplace", { step: s.text || t.title }) : s.text || t.title, value: s.id })), t.steps.length > 1);
  if (step) await send(v, t, step, shot);
}

// ───────────── Proposer un trophée ─────────────

type MyProposal = Draft & { status: "pending" | "refused"; message?: string; by?: number; sent: boolean; local?: { error: string | null } };

/** Propositions du joueur en attente ou refusées. `sent` : une version est déjà sur le serveur. */
function myProposals(v: View): MyProposal[] {
  const sent = (v.data?.proposals ?? []).filter((p) => p.status !== "published") as (Proposal & { status: "pending" | "refused" })[];
  const local = v.waitingProposals.map((p) => ({ ...p, status: "pending" as const, sent: sent.some((s) => s.id === p.id), local: { error: p.error } }));
  return [...local, ...sent.filter((s) => !local.some((l) => l.id === s.id)).map((s) => ({ ...s, sent: true }))];
}

/** Un joueur propose, un administrateur publie directement. */
const canPropose = (v: View) => v.data?.admin || !!v.data?.proposals;
const newLabel = (v: View) => ct(v.data?.admin ? "trCreate" : "trSuggest");

/** Jeu cherché sur le serveur ; injoignable : parmi les jeux installés. */
async function pickGame(): Promise<{ rom: number; game: string } | null> {
  const term = await promptText(ct("trGame"), ct("searchLabel"));
  if (!term) return null;
  let r = await call(["recherche", term]);
  let games: CatGame[] = r.data?.games ?? [];
  if (r.error) {
    r = await call(["installes", "--resumes"]);
    games = ((r.data?.games ?? []) as CatGame[]).filter((g) => g.name.toLowerCase().includes(term.toLowerCase()));
  }
  if (!games.length) toaster.toast({ title: ct("trGame"), body: r.error ? ct("error", { error: errorText(r) }) : ct("empty") });
  const found = games.length ? await pick(ct("trWhichGame"), games.slice(0, 20).map((g) => ({ label: `${g.name} (${g.console})`, value: g })), true) : null;
  return found && { rom: found.id, game: found.name };
}

const NEW: Draft = { id: "", trophy: null, rom: null, game: "", title: "", description: "", steps: [{ text: "" }] };
/** Nouveau trophée pas fini : repris à la prochaine ouverture (écrire à la manette est long). */
let unfinished = NEW;

const isDraft = (d: Draft) => !d.id && !d.trophy;

async function write(start: Draft) {
  let d = start;
  while (true) {
    const v = viewData();
    if (!v || sending) return;
    if (isDraft(d)) unfinished = d;
    // Changé entre-temps : on montre la version actuelle avant d'aller plus loin.
    const now = d.trophy ? trophyOf(v, d.trophy) : undefined;
    if (now && d.seen && now.print !== d.seen) {
      const text = [now.title, now.description, now.rank ? `${ct("trRank")} : ${now.rank}` : "", now.steps.length > 1 ? now.steps.map((s, i) => `${i + 1}. ${s.text}`).join("\n") : ""].filter(Boolean).join("\n");
      const keep = await pick(ct("trEdit"), [{ label: ct("trKeepMine"), value: true }, { label: ct("trTakeLast"), value: false }], true, `${ct("trMoved")}\n\n${text}`);
      if (keep === null) return;
      // Une étape retirée entre-temps redevient une étape neuve.
      const steps = d.steps.map((s) => (now.steps.some((x) => x.id === s.id) ? s : { text: s.text }));
      d = keep ? { ...d, seen: now.print, steps } : { ...now, id: d.id, trophy: now.id, seen: now.print };
      continue;
    }
    const rank = rankOf(d);
    const direct = isDraft(d) && !!v.data?.admin;
    const stepped = d.steps.length > 1 || !!d.steps[0].text;
    // Pour éviter les doublons.
    const same = v.data?.trophies.filter((t) => t.rom === d.rom && t.id !== d.trophy && !t.archived).map((t) => t.title) ?? [];
    const short = (text: string) => (text.length > 60 ? `${text.slice(0, 60)}…` : text || "—");
    // Le jeu et le titre d'abord ; le reste se remplit dans l'ordre qu'on veut.
    const what =
      d.rom === null
        ? "game"
        : !d.title
          ? "title"
          : await pick<string>(
              direct ? ct("trCreate") : d.trophy ? ct("trEdit") : ct("trSuggest"),
              [
                // Trophée publié : son jeu ne change plus.
                ...(d.trophy ? [] : [{ label: `${ct("trGame")} : ${d.game}`, value: "game" }]),
                { label: `${ct("trTitle")} : ${d.title}`, value: "title" },
                { label: `${ct("trDescription")} : ${short(d.description)}`, value: "description" },
                { label: `${ct("trRank")} : ${rank ? `${rank}, ${RANKS[rank].word}` : "—"}`, value: "rank" },
                ...(stepped ? d.steps.map((s, i) => ({ label: ct("trStepN", { n: i + 1, text: short(s.text) }), value: `step:${i}` })) : []),
                ...(d.steps.length < 30 ? [{ label: ct(stepped ? "trAddStep" : "trSplit"), value: "add" }] : []),
                { label: ct(direct ? "trPublish" : "trSend"), value: "send" },
              ],
              true,
              same.length ? ct("trSame", { titles: same.join(", ") }) : "",
            );
    if (!what) return;
    if (what === "send") {
      if (stepped && d.steps.some((s) => !s.text)) {
        toaster.toast({ title: d.title, body: ct("trStepEmpty") });
        continue;
      }
      if (!rank) {
        toaster.toast({ title: d.title, body: ct("trRankEmpty") });
        continue;
      }
      const { rom, game, title, description, steps } = d;
      const r = direct
        ? await run(title, ["trophee-creer"], { rom, game, title, description, steps, rank })
        : await run(title, ["trophee-proposer"], { id: d.id, trophy: d.trophy, seen: d.seen ?? now?.print ?? null, rom, game, title, description, steps, rank });
      if (r.error) {
        if (isDraft(d)) return; // gardé dans `unfinished`
        await load(); // refusé : le texte reste ouvert, avec la dernière version sous les yeux
        continue;
      }
      if (isDraft(d)) unfinished = NEW;
      return direct ? void toaster.toast({ title, body: ct("trPublished") }) : told(title, viewData()?.waitingProposals.find((p) => (d.id ? p.id === d.id : p.title === title)));
    }
    if (what === "game") {
      const g = await pickGame();
      if (g) d = { ...d, ...g };
      else if (d.rom === null) return;
    } else if (what === "title") {
      const title = await promptText(ct("trTitle"), ct("trTitleHelp"), d.title, false, { max: 100 });
      if (title) d = { ...d, title };
      else if (!d.title) return;
    } else if (what === "rank") {
      const to = await pick(ct("trRank"), EASY_FIRST.map((r) => ({ label: `${r}, ${RANKS[r].word} ${ct(RANKS[r].hint)}`, value: r, focused: r === rank })), true);
      if (to) d = { ...d, rank: to };
    } else if (what === "description") {
      const description = await promptText(ct("trDescription"), ct("trDescriptionHelp"), d.description, false, { max: 1000, empty: true });
      if (description !== null) d = { ...d, description };
    } else {
      const kept = stepped ? d.steps : [];
      const i = what === "add" ? kept.length : Number(what.slice(5));
      const text = await promptText(ct("trStep"), ct("trStepHelp"), kept[i]?.text, false, { max: 200, empty: true });
      if (text === null) continue;
      // Le trophée d'une seule étape garde la sienne : la première écrite la remplit.
      const steps = text ? [...kept.slice(0, i), { ...d.steps[i], text }, ...kept.slice(i + 1)] : kept.filter((_, n) => n !== i);
      d = { ...d, steps: steps.length ? steps : [{ ...d.steps[0], text: "" }] };
    }
  }
}

// ───────────── À valider ─────────────

/** Message écrit pour une demande, gardé jusqu'à la réponse. */
const messages: Record<string, string> = {};
const reviewId = (r: Review) => `r:${r.account}:${r.step}:${r.trophy}`;

const reviewRows = (r: Review): NierOption[] =>
  sending
    ? [{ id: "wait", label: ct("sending") }]
    : [
        { id: "accept", label: ct("trAccept") },
        { id: "refuse", label: ct("trRefuse") },
        { id: "message", label: ct("trMessage"), badge: messages[r.key ?? ""] ? "✓" : undefined },
        { id: "photo", label: ct("trBig") },
        ...(r.video ? [{ id: "video", label: ct("trVideo") }] : []),
      ];

function reviewDetail(v: View, r: Review, row?: string): ReactNode {
  const t = trophyOf(v, r.trophy)!;
  const step = stepName(t, r.step);
  const message = messages[r.key ?? ""];
  return (
    <div>
      <NierGameDetail
        image={imageUrl(shotUrl(v, r.shot))}
        imageAlt={t.title}
        compact
        actions={
          <>
            {/* Avant les boutons : ce que dit le joueur se lit avant de répondre. */}
            <Text
              lines={[
                [ct("trWonOn", { name: nameOf(v, r.account), date: day(r.at ?? r.date) }), t.game, step].filter(Boolean).join(". "),
                r.comment && ct("trComment", { text: r.comment }),
                r.at !== null ? ct("trPhotoOnly") : "",
                r.videoComing ? ct("trVideoComing") : "",
                (t.updatedAt ?? 0) > r.sentAt ? ct("trChanged") : "",
                v.offline ? ct("trNeedServer") : "",
              ]}
            />
            <NierOptionList options={reviewRows(r)} selectedId={row} />
          </>
        }
      />
      <Text lines={[message && ct("trAnswer", { text: message }), t.description]} />
    </div>
  );
}

async function activateReview(r: Review, row: string) {
  const v = viewData();
  const t = v && trophyOf(v, r.trophy);
  if (!v || !t || sending) return playSfx("unfocus");
  const key = r.key ?? "";
  if (row === "photo") {
    playSfx("confirm");
    return void showPhoto(t.title, shotUrl(v, r.shot));
  }
  if (row === "video") {
    playSfx("confirm");
    return void watch(r.video ?? "");
  }
  if (row === "message") {
    playSfx("confirm");
    const text = await promptText(ct("trMessage"), ct("trMessageHelp"), messages[key], false, { max: 500, empty: true });
    if (text !== null) messages[key] = text;
    return notifyCatalogue();
  }
  // Hors ligne aux dernières nouvelles : on essaie quand même, le serveur est peut-être revenu.
  playSfx("confirm");
  const accept = row === "accept";
  const body = { account: r.account, step: r.step, key, shot: r.shot, accept, message: messages[key] ?? "", date: r.at ?? r.date };
  const done = await run(t.title, ["trophee-decider", t.id, v.data?.admin ? "admin" : "auteur"], body);
  if (!done.error) toaster.toast({ title: t.title, body: ct(accept ? "trAccepted" : "trDeclined", { name: nameOf(v, r.account) }) });
}

// ───────────── Mes propositions ─────────────

const proposalBadge = (p: MyProposal) => ct(p.local?.error ? "trNotSent" : p.status === "refused" ? "trRefused" : "trPending");
const proposalRows = (p: MyProposal): NierOption[] =>
  sending
    ? [{ id: "wait", label: ct("sending") }]
    : [
        { id: "write", label: ct(p.status === "refused" || p.local?.error ? "trFix" : "trEdit") },
        { id: "withdraw", label: ct("trWithdraw") },
      ];

function proposalDetail(v: View, p: MyProposal, row?: string): ReactNode {
  return (
    <div>
      <NierGameDetail
        art={false}
        actions={<NierOptionList options={proposalRows(p)} selectedId={row} />}
        fields={[
          { label: ct("trGame"), value: p.game || "—" },
          ...rankField(p, true),
          { label: ct("trState"), value: p.trophy && p.status === "pending" && !p.local?.error ? ct("trEditPending") : proposalBadge(p) },
        ]}
      />
      <Text
        lines={[
          p.local?.error ?? (p.local ? ct("trKept") : ""),
          p.status === "refused" ? answered(v, p, false) : "",
          p.description,
          p.steps.length > 1 ? p.steps.map((s, i) => `${i + 1}. ${s.text}`).join("\n") : "",
          p.sent && v.offline ? ct("trNeedServer") : "",
        ]}
      />
    </div>
  );
}

function activateProposal(p: MyProposal, row: string) {
  if (sending) return playSfx("unfocus");
  playSfx("confirm");
  if (row === "write") void write(p);
  else void run(p.title, ["trophee-retirer", p.id, p.sent ? "oui" : "non"]);
}

// ───────────── Listes ─────────────

async function activate(t: Trophy, row: string) {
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
  if (row.startsWith("vretry:") || row.startsWith("vforget:")) {
    playSfx("confirm");
    const [what, key] = row.split(":");
    const sure = what === "vretry" || (await pick(t.title, [{ label: ct("trVideoForget"), value: true }], true, ct("trVideoForgetNote")));
    return void (sure && call([what === "vretry" ? "trophee-video-reessayer" : "trophee-video-oublier", key]).then((r) => {
      if (r.error) toaster.toast({ title: t.title, body: ct("error", { error: errorText(r) }) });
      return load();
    }));
  }
  if (row === "archive") {
    playSfx("confirm");
    const to = t.archived ? "non" : "oui";
    const sure = t.archived || (await pick(t.title, [{ label: ct("trArchive"), value: true }], true, ct("trArchiveDesc")));
    return void (sure && run(t.title, ["trophee-archiver", t.id, to]));
  }
  if (row === "edit") {
    playSfx("confirm");
    // Une seule modification en attente par trophée : on reprend celle qui existe.
    return void write(myProposals(v).find((p) => p.trophy === t.id) ?? { ...t, id: "", trophy: t.id, seen: t.print });
  }
  const { url } = photoOf(v, t, row);
  if (url) {
    playSfx("confirm");
    return void showPhoto(row.startsWith("by:") ? `${t.title}, ${nameOf(v, Number(row.slice(3)))}` : t.title, url, videosOf(v, t, row));
  }
  playSfx("unfocus");
}

function message(none: CatKey = "trNone"): string {
  if (view === undefined || view === "loading") return ct("loading");
  if ("error" in view) return ct("error", { error: view.error });
  return ct(view.data ? none : "trUnavailable");
}

const SUBS = ["trAll", "trOthers", "trMine", "trCreations", "trHelp"] as const satisfies readonly CatKey[];
const HELP = ["trHelpShort", "trHelpShot", "trHelpWin", "trHelpRanks", "trHelpCreate", "trHelpReview", "trHelpMore"] as const satisfies readonly CatKey[];
let subAt = 0;
/** Chaque sous-onglet garde sa sélection. */
export const trophiesKey = () => `trophies:${SUBS[subAt]}${SUBS[subAt] === "trOthers" && openPlayer !== null ? `:${openPlayer}` : ""}`;

/** Une entrée de la liste : ce qu'elle montre, et ce que ses lignes font. */
interface Entry {
  item: NierMenuItem;
  title: string;
  content: (row?: string) => ReactNode;
  rows?: string[];
  /** Ligne choisie en entrant ; sinon la première. */
  initial?: string;
  activate?: (row: string) => void;
  /** Entrée sans lignes : ce que fait A dessus. */
  open?: () => void;
}

function trophyEntry(v: View, t: Trophy, item: Partial<NierMenuItem> = {}, shown?: string): Entry {
  const rows = rowsOf(v, t).map((r) => r.id);
  return {
    item: { id: `t:${t.id}`, label: t.title, badge: badgeOf(v, t), trophy: won(v, t) ? "won" : "open", rank: rankOf(t), ...item },
    title: t.title,
    content: (row) => trophyDetail(v, t, row, row ?? shown),
    rows,
    initial: rows.find((r) => r === shown && r.startsWith("by:")), // sa photo reste affichée ; le joueur lui-même n'a pas de ligne
    activate: (row) => void activate(t, row),
  };
}

/** Ouvre une partie de la liste par un sous-titre. */
function section(title: string, entries: Entry[], note = ""): Entry[] {
  return entries.map((e, i) => (i ? e : { ...e, item: { ...e.item, section: title, sectionNote: note } }));
}

const RECENT = 6;

/** Une ligne par joueur, même pour un trophée obtenu ensemble. Du plus récent au plus ancien : l'ordre du serveur. */
function recentEntries(v: View, max: number, player?: number): Entry[] {
  return v
    .data!.obtained.filter((o) => (player === undefined || o.account === player) && trophyOf(v, o.trophy))
    .slice(0, max)
    .map((o) => {
      const t = trophyOf(v, o.trophy)!;
      const who = player === undefined ? { note: nameOf(v, o.account), face: faceOf(v, o.account) } : {};
      return trophyEntry(v, t, { id: `l:${o.account}:${t.id}`, badge: undefined, trophy: "won", ...who }, `by:${o.account}`);
    });
}

/** Sections par jeu. Le compte porte sur tout le jeu, même quand la liste est filtrée. */
function byGame(v: View, trophies: Trophy[], all: Trophy[]): Entry[] {
  return [...new Set(trophies.map((t) => t.rom))].flatMap((rom) => {
    const list = trophies.filter((t) => t.rom === rom);
    const game = all.filter((t) => t.rom === rom);
    return section(
      list[0].game,
      list.map((t) => trophyEntry(v, t, { badge: won(v, t) ? undefined : badgeOf(v, t) })),
      ct("trCount", { n: game.filter((t) => won(v, t)).length, total: game.length }),
    );
  });
}

const SHOWN = ["trShowAll", "trShowLeft", "trShowWon"] as const satisfies readonly CatKey[];
const ORDERS = ["trByGame", "trHardFirst", "trEasyFirst"] as const satisfies readonly CatKey[];
let shownAs: (typeof SHOWN)[number] = "trShowAll";
let order: (typeof ORDERS)[number] = "trByGame";
/** Joueurs : par nom, ou par nombre de trophées de ce rang. */
let playerSort: NierRankId | null = null;

const sortable = () => SUBS[subAt] === "trAll" || (SUBS[subAt] === "trOthers" && openPlayer === null);

/** X : trier et filtrer. */
async function chooseSort() {
  if (!sortable()) return;
  playSfx("confirm");
  const mark = (on: boolean, label: string) => (on ? `${label} ✓` : label);
  if (SUBS[subAt] === "trOthers") {
    const to = await pick<NierRankId | "name">(
      ct("trSort"),
      [{ label: mark(!playerSort, ct("trByName")), value: "name" as const, focused: !playerSort }, ...HARD_FIRST.map((r) => ({ label: mark(playerSort === r, ct("trMostRank", { rank: r })), value: r, focused: playerSort === r }))],
    );
    if (to) playerSort = to === "name" ? null : to;
  } else {
    const to = await pick<() => void>(ct("trSortTitle"), [
      ...SHOWN.map((k) => ({ label: mark(shownAs === k, ct(k)), value: () => void (shownAs = k), focused: shownAs === k })),
      ...ORDERS.map((k) => ({ label: mark(order === k, ct(k)), value: () => void (order = k) })),
    ]);
    to?.();
  }
  notifyCatalogue();
}

/** Joueurs qui ont, ou qui ont créé, au moins un trophée. */
function playersOf(v: View) {
  const { players, obtained, trophies } = v.data!;
  const wanted = (p: { won: Obtained[] }) => (playerSort ? countRank(p.won.map((o) => trophyOf(v, o.trophy)!), playerSort) : 0);
  return players
    .map((p) => ({
      ...p,
      won: obtained.filter((o) => o.account === p.id && trophyOf(v, o.trophy)),
      created: trophies.filter((t) => t.origin === "player" && t.author === p.id && !t.archived),
    }))
    .filter((p) => p.won.length || p.created.length)
    .sort((a, b) => wanted(b) - wanted(a) || a.username.localeCompare(b.username, locale()));
}
type Player = ReturnType<typeof playersOf>[number];

/** Joueur ouvert dans « Chez les autres » ; `null` : la liste des joueurs. */
let openPlayer: number | null = null;

function playerEntry(v: View, p: Player): Entry {
  const trophies = p.won.map((o) => trophyOf(v, o.trophy)!);
  const last = p.won[0]; // du plus récent au plus ancien : l'ordre du serveur
  const avatar = avatarOf(p.id, p.avatar);
  return {
    item: { id: `j:${p.id}`, label: p.username, badge: playerSort ? `${countRank(trophies, playerSort)}` : p.won.length ? `${ct("trGot")} : ${p.won.length}` : undefined, rank: playerSort ?? undefined, trophy: playerSort && countRank(trophies, playerSort) ? "won" : undefined, face: faceOf(v, p.id) },
    title: p.username,
    content: () => (
      <div>
        <div className="nier-profile">
          {avatar && <img src={avatar} alt="" />}
          <NierGameDetail
            art={false}
            fields={[
              { label: ct("trGot"), value: `${p.won.length}` },
              { label: ct("trInUse"), value: `${p.created.length}` },
              ...(last ? [{ label: ct("trLast"), value: `${trophyOf(v, last.trophy)!.title}, ${day(last.at)}` }] : []),
            ]}
          />
        </div>
        {p.won.length > 0 && <NierGameDetail art={false} fields={tally(trophies)} />}
      </div>
    ),
    open: () => {
      playSfx("open");
      if (p.id === v.data!.me) subAt = SUBS.indexOf("trMine");
      else openPlayer = p.id;
      notifyCatalogue();
    },
  };
}

function newEntry(v: View): Entry[] {
  if (!canPropose(v)) return []; // gestionnaire trop ancien
  const label = newLabel(v);
  const rows = [{ id: "write", label: unfinished.title ? ct("trResume", { title: unfinished.title }) : label }];
  return section(ct("trNew"), [
    {
      item: { id: "new", label: `+ ${label}` },
      title: label,
      content: (row) => (
        <div>
          <NierGameDetail art={false} actions={<NierOptionList options={rows} selectedId={row} />} />
          <Text lines={[ct(v.data?.admin ? "trCreateDesc" : "trSuggestDesc")]} />
        </div>
      ),
      rows: ["write"],
      activate: () => {
        playSfx("confirm");
        void write(unfinished);
      },
    },
  ]);
}

function entriesOf(v: View): Entry[] {
  const data = v.data!;
  switch (SUBS[subAt]) {
    case "trAll": {
      // Archivé : seulement chez ceux qui l'ont ou l'avaient commencé.
      const shown = data.trophies.filter((t) => !t.archived || data.mine[t.id]);
      const list = shown.filter((t) => shownAs === "trShowAll" || (shownAs === "trShowWon") === won(v, t));
      // « Ordre du jeu » : celui choisi par l'administrateur. Sans rang : toujours à la fin.
      if (order !== "trByGame") list.sort((a, b) => Number(!rankLevel(a)) - Number(!rankLevel(b)) || (rankLevel(b) - rankLevel(a)) * (order === "trHardFirst" ? 1 : -1));
      // Filtre vide : une ligne quand même, sinon X ne répondrait plus.
      const text = ct(shownAs === "trShowWon" ? "trNoWon" : "trNoLeft");
      const none: Entry[] = shown.length && !list.length ? section(ct(shownAs), [{ item: { id: "none", label: "—", muted: true }, title: ct(shownAs), content: () => <Text lines={[text]} /> }]) : [];
      return [...section(ct("trLatest"), recentEntries(v, 2 * RECENT)), ...none, ...byGame(v, list, shown)];
    }
    case "trOthers": {
      const players = playersOf(v);
      if (!players.some((x) => x.id !== data.me)) return [];
      const p = players.find((x) => x.id === openPlayer);
      if (!p) return section(ct("trPlayers"), players.map((x) => playerEntry(v, x)), `${players.length}`);
      const theirs = p.won.map((o) => trophyEntry(v, trophyOf(v, o.trophy)!, { id: `o:${o.trophy}`, badge: undefined, trophy: "won" }, `by:${p.id}`));
      return [
        ...section(ct("trGotBy", { name: p.username }), theirs, `${theirs.length}`),
        ...section(ct("trCreatedBy", { name: p.username }), p.created.map((t) => trophyEntry(v, t)), `${p.created.length}`),
      ];
    }
    case "trMine": {
      const mine = data.trophies.filter((t) => won(v, t));
      const asked = data.trophies.flatMap((t) =>
        t.steps.flatMap((s) => {
          const m = myStep(v, t, s.id);
          if (!m.pending && !m.refused) return [];
          const name = stepName(t, s.id);
          return [trophyEntry(v, t, { id: `q:${t.id}:${s.id}`, label: name ? `${t.title} : ${name}` : t.title, badge: ct(m.error ? "trNotSent" : m.pending ? "trPending" : "trRefused"), trophy: "open" }, `step:${s.id}`)];
        }),
      );
      const ranks: Entry = {
        item: { id: "ranks", label: ct("trRanks"), badge: `${mine.length}` },
        title: ct("trRanks"),
        content: () => <NierGameDetail art={false} fields={tally(mine)} />,
      };
      return [
        ...(mine.length ? [ranks] : []),
        ...section(ct("trLatest"), recentEntries(v, RECENT, data.me)),
        ...byGame(v, mine, data.trophies.filter((t) => !t.archived || data.mine[t.id])),
        ...section(ct("trAsked"), asked, `${asked.length}`),
      ];
    }
    case "trCreations": {
      const created = data.trophies.filter((t) => data.created.includes(t.id));
      const reviews = reviewsOf(v).map((r): Entry => {
        const t = trophyOf(v, r.trophy)!;
        return {
          item: { id: reviewId(r), label: `● ${t.title}`, badge: nameOf(v, r.account) },
          title: t.title,
          content: (row) => reviewDetail(v, r, row),
          rows: reviewRows(r).map((x) => x.id),
          activate: (row) => void activateReview(r, row),
        };
      });
      const proposals = myProposals(v).map(
        (p): Entry => ({
          item: { id: `p:${p.id}`, label: p.title, badge: proposalBadge(p) },
          title: p.title,
          content: (row) => proposalDetail(v, p, row),
          rows: proposalRows(p).map((x) => x.id),
          activate: (row) => activateProposal(p, row),
        }),
      );
      const answers: Entry[] = data.reviewed.length
        ? [
            {
              item: { id: "answers", label: ct("trAnswers"), muted: true },
              title: ct("trAnswers"),
              content: () => (
                <Text
                  lines={data.reviewed.slice(0, 8).map((d) => `${day(d.at)} : ${trophyOf(v, d.trophy)?.title ?? ""}, ${nameOf(v, d.account)}. ${answered(v, d, d.action === "acceptée")}`)}
                />
              ),
            },
          ]
        : [];
      return [
        ...section(ct("trToReview"), reviews, `${reviews.length}`),
        ...newEntry(v),
        ...section(ct("trProposals"), proposals),
        ...section(ct("trInUse"), created.filter((t) => !t.archived).map((t) => trophyEntry(v, t, { badge: undefined }))),
        ...section(ct("trArchivedOnes"), created.filter((t) => t.archived).map((t) => trophyEntry(v, t, { badge: undefined, muted: true }))),
        ...section(ct("trHistory"), answers),
      ];
    }
    case "trHelp":
      return [];
  }
}

const helpEntries = (): Entry[] => HELP.map((k) => ({ item: { id: k, label: ct(k) }, title: ct(k), content: () => <Text lines={[ct(`${k}Text`)]} /> }));

/** Onglet Trophées : cinq parties (L2 / R2), comme sur le launcher. */
export function trophiesView(): TabView {
  const v = fresh();
  const list = SUBS[subAt] === "trHelp" ? helpEntries() : v?.data ? entriesOf(v) : [];
  const at = (id?: string) => list.find((e) => e.item.id === id);
  const n = v ? reviewsOf(v).length : 0;
  const none: CatKey = SUBS[subAt] === "trOthers" ? "trNoOthers" : SUBS[subAt] === "trMine" ? "trNoMine" : "trNone";
  return {
    menuTitle: "",
    sub: {
      labels: SUBS.map((k) => (k === "trCreations" && n ? `${ct(k)} ● ${n}` : ct(k))),
      active: subAt,
      step: (delta) => {
        openPlayer = null;
        subAt = (subAt + delta + SUBS.length) % SUBS.length;
        notifyCatalogue();
      },
    },
    items: list.map((e) => e.item),
    detail: (id, row) => {
      const e = at(id);
      return e ? { title: e.title, content: e.content(row) } : { title: ct("trophies"), content: <NierGameDetail trophy="open" compact description={message(none)} /> };
    },
    activate: (id) => at(id)?.open?.(),
    back:
      SUBS[subAt] === "trOthers" && openPlayer !== null
        ? () => {
            playSfx("back");
            openPlayer = null;
            notifyCatalogue();
            return true;
          }
        : undefined,
    panel: (id) => {
      const e = at(id);
      return e?.rows?.length && e.activate ? { rows: e.rows, initial: e.initial, activate: e.activate } : undefined;
    },
    secondary: () => void chooseSort(),
    secondaryHint: () => (sortable() ? ct("trSort") : undefined),
    hint: (id) => (at(id)?.rows?.length || at(id)?.open ? ct("openGame") : undefined),
  };
}

/** « obtenus/total » de chaque jeu qui a des trophées. Archivé : seulement si le joueur l'a ou l'avait commencé. */
export function trophyCounts(): Map<number, string> {
  const v = fresh();
  const counts = new Map<number, { won: number; total: number }>();
  for (const t of v?.data?.trophies ?? []) {
    if (t.archived && !v!.data!.mine[t.id]) continue;
    const c = counts.get(t.rom) ?? { won: 0, total: 0 };
    counts.set(t.rom, { won: c.won + (won(v!, t) ? 1 : 0), total: c.total + 1 });
  }
  return new Map([...counts].map(([rom, c]) => [rom, `${c.won}/${c.total}`]));
}

/** Page d'un jeu : ses trophées, ceux du joueur d'abord. Archivé : seulement si quelqu'un l'a. */
export const gameTrophies = (romId: number) => {
  const v = fresh();
  const data = v?.data;
  if (!data) return [];
  const list = data.trophies.filter((t) => t.rom === romId && (!t.archived || data.mine[t.id] || data.obtained.some((o) => o.trophy === t.id)));
  return [...list.filter((t) => won(v, t)), ...list.filter((t) => !won(v, t))];
};

/** Trophée ouvert sur la page d'un jeu ; refermé, le curseur revient sur sa ligne. */
let gameTrophy = { id: "", open: false };
const openGameTrophy = (romId: number) => (gameTrophy.open ? gameTrophies(romId).find((t) => t.id === gameTrophy.id) : undefined);

export const gameTrophyTitle = (romId: number) => openGameTrophy(romId)?.title;
export const gameTrophyInitial = (romId: number) => (openGameTrophy(romId) ? undefined : `t:${gameTrophy.id}`);

/** B : referme le trophée ouvert. false : la liste était affichée. */
export function closeGameTrophy(romId: number): boolean {
  if (!openGameTrophy(romId)) return false;
  gameTrophy = { ...gameTrophy, open: false };
  notifyCatalogue();
  return true;
}

export function gameTrophyRows(romId: number): NierOption[] {
  const v = viewData();
  if (!v) return [];
  const t = openGameTrophy(romId);
  return t ? rowsOf(v, t) : gameTrophies(romId).map((x) => ({ id: `t:${x.id}`, label: x.title, badge: badgeOf(v, x), trophy: won(v, x) ? "won" : "open", rank: rankOf(x) }));
}

export function gameTrophiesDetail(romId: number, row?: string): ReactNode {
  const v = viewData();
  const rows = gameTrophyRows(romId);
  const t = openGameTrophy(romId);
  if (v && t) return trophyDetail(v, t, row);
  return rows.length ? <NierOptionList options={rows} selectedId={row} /> : <NierGameDetail art={false} description={message()} />;
}

export function activateGameTrophy(romId: number, row: string) {
  const t = openGameTrophy(romId);
  if (t) return void activate(t, row);
  playSfx("open");
  gameTrophy = { id: row.slice(2), open: true };
  notifyCatalogue();
}
