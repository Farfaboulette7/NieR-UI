// Screenshots d'un jeu (ScreenshotsTab.tsx du launcher) : celles du joueur, gardées sur ce Deck, et
// celles des trophées, gardées par RomM. Une capture se prend avec STEAM + R1 : le moteur la range à
// la fin de la partie, et ne l'envoie que pour un trophée. On peut aussi importer une image et supprimer les siennes.
import { callable, FileSelectionType, openFilePicker, toaster } from "@decky/api";
import { ConfirmModal, showModal } from "@decky/ui";
import type { ReactNode } from "react";
import { NierGameDetail, NierOptionList, type NierOption } from "../nier-ui";
import { playSfx } from "../launcher/audio";
import { ct } from "./i18n";
import { proposable, propose, shotWaiting } from "./trophies";
import { clearCache, formatDate, imageState, notifyCatalogue, onRefresh, type CliResult } from "./store";

const call = callable<[args: (string | number)[]], CliResult<any>>("catalogue_call");
const PER_PAGE = 12;

interface Shot {
  /** Identifiant RomM ; `null` : gardée sur ce Deck (`file`). */
  id: number | null;
  file: string | null;
  url: string;
  username: string | null;
  mine: boolean;
  date: string;
}

interface Gallery {
  shots: Shot[];
  offline: boolean;
  /** Seulement les miennes. */
  mine: boolean;
  page: number;
  busy: boolean;
}

const galleries: Record<number, Gallery | "loading" | { error: string }> = {};

const galleryOf = (romId: number) => {
  const g = galleries[romId];
  return g && typeof g === "object" && "shots" in g ? g : null;
};

/** Dernière lecture : relue au bout d'une minute, pour voir les captures des autres. */
const readAt: Record<number, number> = {};
const STALE = 60_000;
onRefresh(() => clearCache(readAt));

async function load(romId: number) {
  readAt[romId] = Date.now();
  const before = galleryOf(romId);
  if (!before) {
    galleries[romId] = "loading";
    notifyCatalogue();
  }
  const r = await call(["captures", romId]);
  galleries[romId] = r.data ? { mine: false, page: 0, ...before, ...r.data, busy: false } : { error: r.message || r.error || "?" };
  notifyCatalogue();
}

const keyOf = (s: Shot) => `shot:${s.id ?? s.file}`;

function shown(g: Gallery) {
  const all = g.shots.filter((s) => !g.mine || s.mine);
  const pages = Math.max(1, Math.ceil(all.length / PER_PAGE));
  const page = Math.min(g.page, pages - 1);
  return { pages, page, list: all.slice(page * PER_PAGE, (page + 1) * PER_PAGE) };
}

export function screenshotRows(romId: number): NierOption[] {
  const g = galleryOf(romId);
  if (!g) return typeof galleries[romId] === "object" ? [{ id: "retry", label: ct("scrRetry") }] : [];
  const { pages, page, list } = shown(g);
  const rows: NierOption[] = [
    { id: "import", label: g.busy ? ct("loading") : ct("scrImport") },
    { id: "mine", label: ct("scrMine"), badge: ct(g.mine ? "yes" : "no") },
    ...list.map((s) => ({ id: keyOf(s), label: s.mine ? ct("youName") : (s.username ?? ct("aPlayer")), badge: s.file ? ct(shotWaiting(s.file) ? "scrWaiting" : "scrLocal", { date: formatDate(s.date) }) : formatDate(s.date) })),
  ];
  if (page > 0) rows.push({ id: "newer", label: ct("scrNewer") });
  if (page < pages - 1) rows.push({ id: "older", label: ct("scrOlder"), badge: `${page + 1}/${pages}` });
  return rows;
}

export function screenshotsDetail(romId: number, row?: string): ReactNode {
  if (galleries[romId] === undefined || (Date.now() - (readAt[romId] ?? 0) > STALE && galleries[romId] !== "loading" && !galleryOf(romId)?.busy)) {
    readAt[romId] = Date.now();
    setTimeout(() => void load(romId), 0);
  }
  const g = galleries[romId];
  if (!g || g === "loading") return <NierGameDetail art={false} description={ct("loading")} />;
  if ("error" in g) {
    return <NierGameDetail art={false} actions={<NierOptionList options={screenshotRows(romId)} selectedId={row} />} description={ct("error", { error: g.error })} />;
  }
  const { list } = shown(g);
  const shot = list.find((s) => keyOf(s) === row) ?? list[0];
  const image = imageState(shot?.url);
  const help = [
    g.offline ? ct("scrOffline") : "",
    shot ? "" : ct(g.mine ? "scrEmptyMine" : "scrEmpty"),
    ct("scrHelp"),
  ].filter(Boolean);
  return (
    <NierGameDetail
      art={!!shot}
      image={image && image !== "loading" ? image : undefined}
      imageAlt={shot ? `${shot.username ?? ""} ${formatDate(shot.date)}` : undefined}
      actions={<NierOptionList options={screenshotRows(romId)} selectedId={row} />}
      description={help.join(" ")}
    />
  );
}

/** Lance une commande du moteur, puis relit la galerie. */
async function run(romId: number, name: string, args: (string | number)[]) {
  const g = galleryOf(romId);
  if (!g || g.busy) return;
  g.busy = true;
  notifyCatalogue();
  const r = await call(args);
  if (r.error) toaster.toast({ title: name, body: ct("error", { error: r.message || r.error }) });
  await load(romId);
}

export function activateScreenshotRow(romId: number, name: string, row: string) {
  if (row === "retry") {
    playSfx("confirm");
    return void load(romId);
  }
  const g = galleryOf(romId);
  if (!g || g.busy) return playSfx("unfocus");
  if (row === "import") {
    playSfx("confirm");
    void openFilePicker(FileSelectionType.FILE, "/home/deck", true, true, undefined, ["jpg", "jpeg", "png", "webp"])
      .then((file) => run(romId, name, ["captures-importer", romId, file.realpath]))
      .catch(() => undefined); // choix annulé
    return;
  }
  const step = row === "older" ? 1 : row === "newer" ? -1 : 0;
  if (step || row === "mine") {
    playSfx("confirm");
    if (step) g.page = shown(g).page + step;
    else Object.assign(g, { mine: !g.mine, page: 0 });
    return notifyCatalogue();
  }
  const shot = g.shots.find((s) => keyOf(s) === row);
  if (!shot?.mine) return playSfx("unfocus");
  playSfx("confirm");
  const canPropose = proposable(romId);
  showModal(
    <ConfirmModal
      strTitle={ct(canPropose ? "scrMineTitle" : "scrDelete")}
      strOKButtonText={ct("scrDelete")}
      strCancelButtonText={ct("cancel")}
      onOK={() => void run(romId, name, ["capture-supprimer", shot.id ?? shot.file ?? ""])}
      strMiddleButtonText={canPropose ? ct("trPropose") : undefined}
      onMiddleButton={canPropose ? () => void propose(romId, shot) : undefined}
    >
      {[canPropose && shot.file ? ct("scrProposeBody") : "", ct(shot.file ? "scrDeleteLocal" : "scrDeleteBody")].filter(Boolean).join(" ")}
    </ConfirmModal>,
  );
}

/** Une partie vient de finir : la galerie sera relue. */
export function forgetScreenshots(romId: number) {
  delete galleries[romId];
}
