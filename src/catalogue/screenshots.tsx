// Screenshots d'un jeu (ScreenshotsTab.tsx du launcher) : celles du joueur, gardées sur ce Deck, et
// celles des trophées, gardées par RomM. Une capture se prend avec STEAM + R1 : le moteur la range à
// la fin de la partie, et ne l'envoie que pour un trophée. On peut aussi importer une image et supprimer les siennes.
import { callable, FileSelectionType, openFilePicker, toaster } from "@decky/api";
import { ConfirmModal, showModal } from "@decky/ui";
import type { ReactNode } from "react";
import { NierGameDetail, NierOptionList, NierShotGrid, SHOT_COLUMNS, type NierOption } from "../nier-ui";
import { playSfx } from "../launcher/audio";
import { locale } from "../launcher/i18n";
import type { PanelDef } from "../launcher/tabView";
import { ct } from "./i18n";
import { propose, shotWaiting, whyNotPropose } from "./trophies";
import { catalogueState, clearCache, formatDate, imageUrl, notifyCatalogue, onRefresh, type CliResult } from "./store";

const call = callable<[args: (string | number)[]], CliResult<any>>("catalogue_call");
/** Miniatures lues autour du curseur seulement : un jeu peut avoir des centaines de captures. */
const THUMBS_AROUND = 15;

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
  const open = openShot(romId)?.shot;
  galleries[romId] = r.data ? { ...before, ...r.data, busy: false } : { error: r.message || r.error || "?" };
  // Partie sur le serveur pour un trophée : la capture agrandie a changé d'identifiant, pas de date.
  const moved = open && !openShot(romId) && galleryOf(romId)?.shots.find((s) => s.mine && s.date === open.date);
  if (moved) viewed = { ...viewed, key: keyOf(moved) };
  notifyCatalogue();
}

const keyOf = (s: Shot) => `shot:${s.id ?? s.file}`;
const nameOf = (s: Shot) => (s.mine ? (catalogueState().status?.data?.username ?? s.username ?? ct("youName")) : (s.username ?? ct("aPlayer")));
const dayOf = (s: Shot) => new Date(s.date).toLocaleDateString(locale(), { dateStyle: "medium" });

/** Dernière capture ouverte : agrandie si `open`, sinon le curseur revient dessus. */
let viewed = { romId: 0, key: "", open: false };

function openShot(romId: number) {
  const g = galleryOf(romId);
  const at = viewed.open && viewed.romId === romId && g ? g.shots.findIndex((s) => keyOf(s) === viewed.key) : -1;
  return g && at >= 0 ? { shots: g.shots, at, shot: g.shots[at] } : null;
}

function view(romId: number, key: string, open: boolean) {
  viewed = { romId, key, open };
  notifyCatalogue();
}

/** B : referme la capture agrandie. false : les cartes étaient affichées. */
export function closeScreenshot(romId: number): boolean {
  if (!openShot(romId)) return false;
  view(romId, viewed.key, false);
  return true;
}

/** « Capture 2 sur 9 » quand elle est agrandie. */
export function screenshotTitle(romId: number): string | undefined {
  const o = openShot(romId);
  return o ? ct("scrTitle", { n: o.at + 1, total: o.shots.length }) : undefined;
}

export function screenshotRows(romId: number): NierOption[] {
  const o = openShot(romId);
  if (o) {
    const rows: NierOption[] = [{ id: "close", label: ct("scrAll") }];
    if (o.shot.mine) rows.push({ id: "propose", label: ct("trPropose") }, { id: "delete", label: ct("scrDelete") });
    return rows;
  }
  const g = galleryOf(romId);
  if (!g) return typeof galleries[romId] === "object" ? [{ id: "retry", label: ct("scrRetry") }] : [];
  return [{ id: "import", label: g.busy ? ct("loading") : ct("scrImport") }, ...g.shots.map((s) => ({ id: keyOf(s), label: nameOf(s) }))];
}

/** Déplacement dans l'onglet : les cartes, ou d'une capture agrandie à l'autre. */
export function screenshotPanel(romId: number): Partial<PanelDef> {
  if (!openShot(romId)) return { columns: SHOT_COLUMNS, initial: viewed.romId === romId ? viewed.key : undefined };
  return {
    sideHint: ct("scrOthers"),
    adjust: (_, delta) => {
      const o = openShot(romId);
      const next = o?.shots[o.at + delta];
      playSfx(next ? "move" : "unfocus");
      if (next) view(romId, keyOf(next), true);
      return true;
    },
  };
}

export function screenshotsDetail(romId: number, name: string, row?: string): ReactNode {
  if (galleries[romId] === undefined || (Date.now() - (readAt[romId] ?? 0) > STALE && galleries[romId] !== "loading" && !galleryOf(romId)?.busy)) {
    readAt[romId] = Date.now();
    setTimeout(() => void load(romId), 0);
  }
  const g = galleries[romId];
  if (!g || g === "loading") return <NierGameDetail art={false} description={ct("loading")} />;
  const act = (id: string) => activateScreenshotRow(romId, name, id);
  if ("error" in g) {
    return <NierGameDetail art={false} actions={<NierOptionList options={screenshotRows(romId)} selectedId={row} onActivate={act} />} description={ct("error", { error: g.error })} />;
  }
  const o = openShot(romId);
  if (o) return shotDetail(romId, o.shot, act, row);
  const at = Math.max(0, g.shots.findIndex((s) => keyOf(s) === row));
  return (
    <div>
      <NierOptionList options={screenshotRows(romId).slice(0, 1)} selectedId={row} onActivate={act} />
      <NierShotGrid
        shots={g.shots.map((s, i) => ({ id: keyOf(s), name: nameOf(s), date: dayOf(s), image: Math.abs(i - at) <= THUMBS_AROUND ? imageUrl(`${s.url}#mini`) : undefined }))}
        selectedId={row}
        onActivate={act}
      />
      <p className="nier-game-description">{[g.offline ? ct("scrOffline") : "", g.shots.length ? "" : ct("scrEmpty"), ct("scrHelp")].filter(Boolean).join(" ")}</p>
    </div>
  );
}

/** Une capture agrandie : l'image entière, ses détails et ce qu'on peut en faire. */
function shotDetail(romId: number, shot: Shot, act: (row: string) => void, row?: string): ReactNode {
  // La miniature, déjà là, attend l'image entière.
  const image = imageUrl(shot.url) ?? imageUrl(`${shot.url}#mini`);
  const kept = !shot.file ? "scrOnServer" : shotWaiting(shot.file) ? "scrWaiting" : "scrLocal";
  return (
    <NierGameDetail
      image={image}
      imageAlt={`${nameOf(shot)}, ${formatDate(shot.date)}`}
      side={
        <>
          <NierGameDetail
            art={false}
            fields={[
              { label: ct("scrPlayer"), value: nameOf(shot) },
              { label: ct("scrDay"), value: dayOf(shot) },
              { label: ct("scrTime"), value: new Date(shot.date).toLocaleTimeString(locale(), { timeStyle: "short" }) },
              { label: ct("scrKept"), value: ct(kept) },
            ]}
          />
          <NierOptionList options={screenshotRows(romId)} selectedId={row} onActivate={act} />
          {row === "propose" && <p className="nier-game-about">{whyNotPropose(romId) ?? (shot.file ? ct("scrProposeBody") : "")}</p>}
        </>
      }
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
  if (row === "close") {
    playSfx("close");
    return void closeScreenshot(romId);
  }
  const shot = openShot(romId)?.shot;
  if (!shot) {
    playSfx("open");
    return view(romId, row, true);
  }
  if (row === "propose") {
    const why = whyNotPropose(romId);
    playSfx(why ? "unfocus" : "confirm");
    if (why) return void toaster.toast({ title: ct("trPropose"), body: why });
    return void propose(romId, shot).then(() => load(romId));
  }
  playSfx("confirm");
  showModal(
    <ConfirmModal
      strTitle={ct("scrDelete")}
      strOKButtonText={ct("scrDelete")}
      strCancelButtonText={ct("cancel")}
      onOK={() => void run(romId, name, ["capture-supprimer", shot.id ?? shot.file ?? ""])}
    >
      {ct(shot.file ? "scrDeleteLocal" : "scrDeleteBody")}
    </ConfirmModal>,
  );
}

/** Une partie vient de finir : la galerie sera relue. */
export function forgetScreenshots(romId: number) {
  delete galleries[romId];
}
