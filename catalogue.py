# Module « Catalogue » de NieRDeck : les jeux du serveur RomM de FarfaLauncher.
#
# Tout le travail (liste des jeux, installation avec les réglages de chaque recomp
# ou émulateur, sauvegardes) est fait par FarfaLauncherDeck, le moteur de
# FarfaLauncher sans interface, publié avec chaque version du launcher. Ce
# module le télécharge, l'appelle et relaie ses réponses (lignes JSON) à
# l'interface.
#
# Le jeton RomM est saisi sur le Deck et transmis au programme par son entrée
# standard : il n'est jamais renvoyé à l'interface ni écrit dans les journaux.

import asyncio
import base64
import contextlib
import glob
import hashlib
import html
import re
import json
import os
import shutil
import signal
import stat
import tempfile
import time

import decky

CLI_NAME = "FarfaLauncherDeck-linux-x86_64"
LAUNCHER_REPO = "Farfaboulette7/FarfaLauncher"
# Commandes de lecture appelables directement par l'interface.
READ_COMMANDS = {"info", "consoles", "jeux", "recherche", "installes", "jeu", "executables", "modes", "synchroniser", "historique",
                 "resultat", "reveil", "favoris", "fiche", "succes", "compte-ra", "commandes",
                 "rapport-fichiers", "mes-rapports", "support", "avis", "captures", "trophees", "signalements", "mes-demandes",
                 "amis", "stats", "classement"}
WRITE_COMMANDS = {"desinstaller", "choisir", "programme", "deconnexion", "utiliser", "langue", "restaurer", "veille", "favori",
                  "plantage", "avis-supprimer", "captures-importer", "capture-supprimer", "trophee-oublier", "trophee-video-reessayer", "trophee-video-oublier", "trophee-retirer", "trophee-archiver", "presence", "presence-quitter", "hors-ligne", "stats-masquees", "commandes-portee"}
# Commandes qui reçoivent un texte saisi par le joueur sur leur entrée standard.
TEXT_COMMANDS = {"commandes-regler", "signaler", "repondre-rapport", "avis-publier", "rapports-vus", "demander", "trophee-demander", "trophee-proposer", "trophee-creer", "trophee-decider"}
TIMEOUT = 180
# Pages de livret rendues en PNG (pdftoppm, fourni par SteamOS), gardées au plus.
MANUAL_PAGES_KEPT = 300
# Longueur maximale d'une ligne JSON du moteur (une fiche de jeu PC peut peser plusieurs Mo).
LINE_LIMIT = 64 * 1024 * 1024
# Vidéos que le moteur accepte pour un trophée (videos.rs de FarfaLauncher).
VIDEO_FILES = (".mp4", ".mkv", ".webm", ".mov", ".m4v", ".avi", ".wmv", ".flv")
# Place à laisser libre sur le disque en préparant une vidéo.
VIDEO_MARGIN = 2 * 1024**3
# Steam garde l'image et le son à part, en morceaux de 3 s : ffmpeg les réunit sans rien réencoder.
JOIN = 'exec nice -n 19 ffmpeg -v error -nostdin -y -i <(cat init-stream0.m4s chunk-stream0-*.m4s) -i <(cat init-stream1.m4s chunk-stream1-*.m4s) -map 0:v -map 1:a -c copy -f mp4 "$1"'


def cli_path() -> str:
    """Programme FarfaLauncherDeck, dans les données du plugin (lancé aussi par Steam)."""
    return os.path.join(decky.DECKY_PLUGIN_RUNTIME_DIR, "bin", CLI_NAME)


def _env() -> dict:
    # Même dossier de configuration que lors d'un lancement par Steam (~/.config/farfalauncherdeck).
    env = dict(os.environ)
    env["HOME"] = decky.DECKY_USER_HOME
    env.pop("LD_LIBRARY_PATH", None)
    env.pop("LD_PRELOAD", None)
    return env


def videos_dir() -> str:
    """Le seul dossier où NieRDeck propose des vidéos : ses enregistrements Steam y arrivent en mp4."""
    return os.path.join(decky.DECKY_USER_HOME, "Videos", "NieRDeck")


def _folder_size(folder: str) -> int:
    return sum(e.stat().st_size for e in os.scandir(folder) if e.is_file())


def _recordings_path() -> str:
    return os.path.join(decky.DECKY_PLUGIN_SETTINGS_DIR, "enregistrements.json")


def _shortcuts_path() -> str:
    return os.path.join(decky.DECKY_PLUGIN_SETTINGS_DIR, "catalogue.json")


async def run(args: list, stdin: str | None = None, on_line=None, timeout: float = TIMEOUT, on_proc=None) -> dict:
    """Lance le programme ; renvoie {"data": ...} ou {"error": code, "message": ...}.
    `on_line` reçoit les autres lignes JSON (progression), `on_proc` le processus lancé."""
    path = cli_path()
    if not os.path.isfile(path):
        return {"error": "cli_missing", "message": "FarfaLauncherDeck n'est pas installé."}
    try:
        proc = await asyncio.create_subprocess_exec(
            path,
            *[str(a) for a in args],
            stdin=asyncio.subprocess.PIPE if stdin is not None else asyncio.subprocess.DEVNULL,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
            env=_env(),
            cwd=decky.DECKY_USER_HOME,
            # Une fiche de jeu PC liste tous ses fichiers sur une seule ligne (94 Ko pour
            # NieR:Automata) : la limite par défaut de 64 Ko la faisait échouer.
            limit=LINE_LIMIT,
        )
    except Exception as e:
        decky.logger.error(f"FarfaLauncherDeck impossible à lancer : {e}")
        return {"error": "cli_failed", "message": str(e)}
    if on_proc is not None:
        on_proc(proc)
    if stdin is not None:
        proc.stdin.write((stdin + "\n").encode("utf-8"))
        await proc.stdin.drain()
        proc.stdin.close()
    result = None

    async def read():
        nonlocal result
        while True:
            line = await proc.stdout.readline()
            if not line:
                break
            try:
                msg = json.loads(line)
            except Exception:
                continue
            kind = msg.get("type")
            if kind == "result":
                result = {"data": msg.get("data")}
            elif kind == "error":
                result = {"error": msg.get("code", "internal"), "message": msg.get("message", "")}
            elif on_line is not None:
                try:
                    await on_line(msg)
                except Exception:
                    pass

    try:
        await asyncio.wait_for(read(), timeout)
        await proc.wait()
    except asyncio.TimeoutError:
        proc.kill()
        return {"error": "timeout", "message": "FarfaLauncherDeck ne répond pas."}
    if result is None:
        return {"error": "cli_failed", "message": f"FarfaLauncherDeck s'est arrêté (code {proc.returncode})."}
    if "error" in result:
        decky.logger.warning(f"FarfaLauncherDeck {args[0] if args else ''} : {result['error']}")
    _note_offline(result)
    return result


# Serveur perdu : guetté jusqu'à son retour, puis l'interface relit tout (événement catalogue_back).
BACK_EVERY = 30
_watch = None


def _note_offline(result: dict):
    global _watch
    data = result.get("data")
    lost = result.get("error") == "server_unreachable" or (isinstance(data, dict) and (data.get("offline") is True or data.get("connected") == "offline"))
    if lost and (_watch is None or _watch.done()):
        _watch = asyncio.create_task(_wait_back())


async def _wait_back():
    # Déjà là : seule une partie du serveur ne répond pas, tout relire en boucle n'y changerait rien.
    if await _connected():
        return
    await asyncio.sleep(BACK_EVERY)
    while not await _connected():
        await asyncio.sleep(BACK_EVERY)
    await decky.emit("catalogue_back")


async def _connected() -> bool:
    """Le serveur répond (même s'il refuse le jeton)."""
    return ((await run(["info"], timeout=30)).get("data") or {}).get("connected") in (True, False)


def stop_watch():
    if _watch is not None:
        _watch.cancel()


class Catalogue:
    def __init__(self, register_file):
        # Sert un fichier local à l'interface (petit serveur HTTP de NieRDeck) ; renvoie son URL.
        self._register_file = register_file
        self._installs: dict = {}
        # Moteurs orphelins vus en cours (voir _finish_orphans).
        self._orphans_seen: set = set()
        self._queue: list = []
        self._load_queue()
        # Processus de chaque installation en cours (pour l'annuler).
        self._procs: dict = {}
        # Envoi des vidéos de trophées : processus, et heure du prochain essai.
        self._video_proc = None
        self._video_at = 0.0
        # Préparation des enregistrements Steam : tâche, ffmpeg, et ceux qui ont échoué (réessayés
        # au prochain démarrage).
        self._recording_job = None
        self._recording_proc = None
        self._recording_failed: set = set()
        # Livret → forme de ses pages (lue une fois par pdfinfo).
        self._pdf_shapes: dict = {}
        # (jeu, n° du livret) → réponse de `livret` (chemin du PDF en cache).
        self._manual_files: dict = {}

    async def status(self) -> dict:
        """Programme installé, sa version, et l'état de la connexion au serveur."""
        if not os.path.isfile(cli_path()):
            return {"cli": False, "cliPath": cli_path()}
        info = await run(["info"], timeout=30)
        return {"cli": True, "cliPath": cli_path(), **info}

    async def call(self, args: list) -> dict:
        if not args or args[0] not in READ_COMMANDS | WRITE_COMMANDS:
            return {"error": "internal", "message": "commande refusée"}
        return await run(args)

    async def call_text(self, args: list, text: str) -> dict:
        """Commande avec un texte du joueur (rapport, message, avis), passé par l'entrée standard."""
        if not args or args[0] not in TEXT_COMMANDS:
            return {"error": "internal", "message": "commande refusée"}
        return await run(args, stdin=str(text)[:64 * 1024], timeout=180)

    async def configure(self, server: str | None, token: str | None) -> dict:
        args = ["config"]
        if server:
            args += ["--serveur", server.strip()]
        if token:
            args.append("--jeton")
        return await run(args, stdin=token.strip() if token else None, timeout=60)

    # ───── file des téléchargements (comme Downloads.tsx du launcher) ─────
    # Un jeu à la fois. Chaque entrée : {"romId", "emulator", "recomp", "paused"}. La file est
    # gardée sur le disque : elle survit à un redémarrage du plugin (le moteur en cours aussi,
    # retrouvé dans /proc par _orphan_installs).

    def _queue_path(self) -> str:
        return os.path.join(decky.DECKY_PLUGIN_SETTINGS_DIR, "file-installations.json")

    def _load_queue(self):
        try:
            with open(self._queue_path(), "r", encoding="utf-8") as f:
                data = json.load(f)
            self._queue = [q for q in data if isinstance(q, dict) and isinstance(q.get("romId"), int)]
        except Exception:
            self._queue = []

    def _save_queue(self):
        try:
            os.makedirs(os.path.dirname(self._queue_path()), exist_ok=True)
            tmp = self._queue_path() + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(self._queue, f)
            os.replace(tmp, self._queue_path())
        except Exception as e:
            decky.logger.warning(f"file des téléchargements non écrite : {e}")

    def _running(self) -> set:
        orphans = set(_orphan_installs().keys())
        self._orphans_seen |= orphans
        return set(self._installs.keys()) | orphans

    def queue(self) -> list:
        """La file, dans l'ordre : le jeu en cours d'abord (`running`), puis ceux qui attendent."""
        running = self._running()
        out = [{"romId": r, "paused": False, "running": True} for r in sorted(running) if not any(q["romId"] == r for q in self._queue)]
        out += [{"romId": q["romId"], "paused": bool(q.get("paused")), "running": q["romId"] in running} for q in self._queue]
        out.sort(key=lambda q: not q["running"])
        return out

    async def _changed(self):
        self._save_queue()
        await decky.emit("catalogue_queue", self.queue())

    async def install(self, rom_id: int, emulator: str | None = None, recomp: str | None = None) -> bool:
        """Met le jeu dans la file ; il s'installe à son tour (événements catalogue_progress puis
        catalogue_done). `emulator` ou `recomp` : la façon de jouer choisie (sinon celle conseillée)."""
        if rom_id in self._running():
            return False
        found = next((q for q in self._queue if q["romId"] == rom_id), None)
        if found:
            # Déjà dans la file (en pause) : il reprend.
            found["paused"] = False
        else:
            self._queue.append({"romId": rom_id, "emulator": emulator, "recomp": recomp, "paused": False})
        await self._changed()
        await self.pump()
        return True

    async def pump(self):
        """Lance le premier jeu de la file qui n'est pas en pause, si rien ne s'installe."""
        if self._running():
            return
        await self._finish_orphans()
        nxt = next((q for q in self._queue if not q.get("paused")), None)
        if nxt is None:
            return
        rom_id = nxt["romId"]
        args = ["installer", rom_id]
        if nxt.get("emulator"):
            args += ["--emulateur", nxt["emulator"]]
        elif nxt.get("recomp"):
            args += ["--recomp", nxt["recomp"]]

        async def progress(msg):
            if msg.get("type") == "progress":
                await decky.emit("catalogue_progress", msg.get("data"))

        async def job():
            paused = False
            try:
                result = await run(args, on_line=progress, timeout=6 * 3600, on_proc=lambda p: self._procs.__setitem__(rom_id, p))
                # En pause : pause() a déjà posé le drapeau (une reprise faite pendant l'arrêt
                # du moteur l'a retiré, et le jeu repart alors au pump() ci-dessous).
                paused = (result.get("data") or {}).get("status") == "paused"
                if not paused:
                    self._queue = [q for q in self._queue if q["romId"] != rom_id]
                    await decky.emit("catalogue_done", {"romId": rom_id, **result})
            finally:
                self._installs.pop(rom_id, None)
                self._procs.pop(rom_id, None)
                await self._changed()
                await self.pump()

        self._installs[rom_id] = asyncio.get_running_loop().create_task(job())
        await self._changed()

    def _videos_waiting(self) -> bool:
        try:
            with open(os.path.join(decky.DECKY_USER_HOME, ".config", "farfalauncherdeck", "videos-trophees.json"), encoding="utf-8") as f:
                return any(not v.get("error") for v in json.load(f))
        except (OSError, ValueError):
            return False

    def stop_videos(self):
        """NieRDeck se ferme : sans lui, l'envoi ne s'arrêterait plus pour une partie."""
        if self._video_proc is not None and self._video_proc.returncode is None:
            self._video_proc.terminate()

    # ───── enregistrements de Steam (STEAM + A) → vidéos prêtes à envoyer ─────
    def _recordings(self) -> dict:
        """Enregistrements déjà préparés : nom chez Steam → { file, rom }. Une vidéo effacée par le
        joueur y reste, pour ne pas revenir."""
        try:
            with open(_recordings_path(), encoding="utf-8") as f:
                data = json.load(f)
            return data if isinstance(data, dict) else {}
        except (OSError, ValueError):
            return {}

    def _new_recordings(self) -> list:
        """Enregistrements à préparer, seulement ceux des jeux de NieRDeck : (nom, dossier, jeu RomM)."""
        root = os.path.join(decky.DECKY_USER_HOME, ".local", "share", "Steam", "userdata")
        roms = {appid: int(rom) for rom, appid in self.shortcuts().items()}
        done = self._recordings()
        found = []
        for folder in sorted(glob.glob(os.path.join(glob.escape(root), "*", "gamerecordings", "clips", "clip_*", "video", "*"))):
            # « fg_<jeu>_<date>_<heure> » ; un enregistrement coupé par une mise en veille en a plusieurs.
            m = re.fullmatch(r"[a-z]+_(\d+)_\d{8}_\d{6}", os.path.basename(folder))
            rom = roms.get(int(m.group(1)) >> 32) if m else None
            key = "/".join(folder.split(os.sep)[-3::2])
            if rom is not None and key not in done and key not in self._recording_failed:
                found.append((key, folder, rom))
        return found

    def pump_recordings(self):
        """Prépare les enregistrements finis, hors partie."""
        if self._recording_job is not None and not self._recording_job.done():
            return
        if _engines("jouer"):
            return
        os.makedirs(videos_dir(), exist_ok=True)
        # Sans la place, réessayé plus tard ; la liste le dit.
        todo = [r for r in self._new_recordings() if shutil.disk_usage(videos_dir()).free > _folder_size(r[1]) + VIDEO_MARGIN]
        if todo:
            self._recording_job = asyncio.get_running_loop().create_task(self._prepare(todo))

    def stop_recordings(self):
        if self._recording_job is not None:
            self._recording_job.cancel()
        if self._recording_proc is not None and self._recording_proc.returncode is None:
            self._recording_proc.kill()

    async def _prepare(self, todo: list):
        names = {g.get("romId"): g.get("name") for g in ((await run(["installes", "--resumes"], timeout=60)).get("data") or {}).get("games") or []}
        for key, folder, rom in todo:
            at = os.path.getmtime(folder)
            title = re.sub(r"\s+", " ", re.sub(r'[/\\:*?"<>|\x00-\x1f]', " ", names.get(rom) or "Partie")).strip(" .")[:80]
            base = f"{title} {time.strftime('%Y-%m-%d %Hh%M', time.localtime(at))}"
            name, n = f"{base}.mp4", 2
            while os.path.exists(os.path.join(videos_dir(), name)):
                name, n = f"{base} ({n}).mp4", n + 1
            part = os.path.join(videos_dir(), ".preparation.part")
            try:
                self._recording_proc = proc = await asyncio.create_subprocess_exec(
                    "bash", "-c", JOIN, "bash", part, cwd=folder, env=_env(),
                    stdin=asyncio.subprocess.DEVNULL, stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.PIPE)
                errors = (await proc.communicate())[1].decode("utf-8", "replace").strip()
                # Un morceau illisible n'arrête pas ffmpeg : la taille le montre.
                if proc.returncode != 0 or os.path.getsize(part) < _folder_size(folder) * 0.95:
                    raise OSError(errors[-300:] or f"code {proc.returncode}")
                os.utime(part, (at, at))
                os.replace(part, os.path.join(videos_dir(), name))
            except OSError as e:
                decky.logger.error(f"enregistrement {key} non préparé : {e}")
                self._recording_failed.add(key)
                with contextlib.suppress(OSError):
                    os.remove(part)
                continue
            self._note_recording(key, name, rom, os.path.join(folder, "..", "..", "thumbnail.jpg"))

    def _note_recording(self, key: str, name: str, rom: int, picture: str):
        with contextlib.suppress(OSError):
            os.makedirs(os.path.join(videos_dir(), ".images"), exist_ok=True)
            shutil.copyfile(picture, os.path.join(videos_dir(), ".images", name + ".jpg"))
        data = {**self._recordings(), key: {"file": name, "rom": rom}}
        tmp = _recordings_path() + ".tmp"
        os.makedirs(os.path.dirname(tmp), exist_ok=True)
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False)
        os.replace(tmp, _recordings_path())

    def videos(self) -> dict:
        """Vidéos du dossier, la plus récente d'abord, et ce qui n'y est pas encore."""
        self.pump_recordings()
        roms = {r.get("file"): r.get("rom") for r in self._recordings().values()}
        found = []
        with contextlib.suppress(OSError):
            for e in os.scandir(videos_dir()):
                if e.name.startswith(".") or not e.name.lower().endswith(VIDEO_FILES) or not e.is_file():
                    continue
                picture = os.path.join(videos_dir(), ".images", e.name + ".jpg")
                found.append({"path": e.path, "name": os.path.splitext(e.name)[0], "at": e.stat().st_mtime, "size": e.stat().st_size,
                              "rom": roms.get(e.name), "url": self._register_file(picture) if os.path.isfile(picture) else None})
        busy = bool(_engines("jouer")) or self._recording_job is not None and not self._recording_job.done()
        waiting = len(self._new_recordings())
        return {"videos": sorted(found, key=lambda v: -v["at"]), "preparing": waiting if busy else 0, "full": waiting > 0 and not busy, "failed": len(self._recording_failed)}

    def pump_videos(self):
        """Envoie les vidéos des trophées à part (des heures parfois) ; en pause pendant une partie.
        Arrêté n'importe quand, le moteur reprend ensuite où YouTube en était."""
        playing = bool(_engines("jouer"))
        if self._video_proc is not None:
            if playing:
                self.stop_videos()
            return
        if playing or time.monotonic() < self._video_at or not self._videos_waiting():
            return

        async def job():
            try:
                await run(["trophee-videos-envoyer"], timeout=48 * 3600, on_proc=lambda p: setattr(self, "_video_proc", p))
            finally:
                self._video_proc = None
                self._video_at = time.monotonic() + 120

        self._video_at = float("inf")  # jusqu'à la fin de celui-ci
        self._video_job = asyncio.get_running_loop().create_task(job())

    async def _finish_orphans(self):
        """Installations lancées avant un redémarrage du plugin et terminées depuis : elles
        quittent la file (sinon pump() les relancerait et tout serait retéléchargé)."""
        done = [q for q in self._queue if q["romId"] in self._orphans_seen and not q.get("paused")]
        self._orphans_seen.clear()
        if not done:
            return
        res = await run(["installes"], timeout=60)
        installed = {g.get("romId") for g in ((res.get("data") or {}).get("games") or [])}
        for q in done:
            self._queue = [x for x in self._queue if x["romId"] != q["romId"]]
            ok = q["romId"] in installed
            await decky.emit("catalogue_done", {"romId": q["romId"], "data": {}} if ok else {"romId": q["romId"], "error": "interrupted"})
        await self._changed()

    def _signal(self, rom_id: int, sig: int) -> bool:
        proc = self._procs.get(rom_id)
        if proc is not None and proc.returncode is None:
            proc.send_signal(sig)
            return True
        pid = _orphan_installs().get(rom_id)
        if pid is None:
            return False
        try:
            os.kill(pid, sig)
        except OSError:
            return False
        return True

    async def pause(self, rom_id: int) -> bool:
        """Pause : le téléchargement s'arrête, ce qui est déjà téléchargé reste pour la reprise."""
        found = next((q for q in self._queue if q["romId"] == rom_id), None)
        if found is None and rom_id in self._running():
            # Installation lancée avant un redémarrage du plugin : elle rejoint la file.
            found = {"romId": rom_id, "emulator": None, "recomp": None, "paused": True}
            self._queue.insert(0, found)
        if found is None:
            return False
        found["paused"] = True
        if rom_id in self._running():
            self._signal(rom_id, signal.SIGUSR2)
        await self._changed()
        if rom_id not in self._running():
            await self.pump()
        return True

    async def resume(self, rom_id: int) -> bool:
        found = next((q for q in self._queue if q["romId"] == rom_id), None)
        if found is None:
            return False
        found["paused"] = False
        await self._changed()
        await self.pump()
        return True

    async def move_first(self, rom_id: int) -> bool:
        """Passe en tête de la file (après le jeu en cours, qui n'est pas interrompu)."""
        found = next((q for q in self._queue if q["romId"] == rom_id), None)
        if found is None:
            return False
        self._queue.remove(found)
        running = [q for q in self._queue if q["romId"] in self._running()]
        rest = [q for q in self._queue if q["romId"] not in self._running()]
        self._queue = running + [found] + rest
        await self._changed()
        return True

    async def set_download_limit(self, mb: int) -> dict:
        """Limite de débit (Mo/s, 0 : aucune), appliquée aussi à l'installation en cours."""
        res = await run(["limite", max(0, int(mb))], timeout=30)
        if res.get("data") is not None:
            for rom_id in self._running():
                self._signal(rom_id, signal.SIGUSR1)
        return res

    async def cancel(self, rom_id: int) -> bool:
        """Annule une installation (en cours ou dans la file) : le moteur reçoit le signal d'arrêt
        et s'arrête proprement (comme « Annuler » dans le launcher)."""
        queued = any(q["romId"] == rom_id for q in self._queue)
        self._queue = [q for q in self._queue if q["romId"] != rom_id]
        if queued:
            await self._changed()
        if rom_id in self._running():
            decky.logger.info(f"installation du jeu {rom_id} annulée")
            return self._signal(rom_id, signal.SIGTERM)
        if queued:
            await decky.emit("catalogue_done", {"romId": rom_id, "error": "cancelled"})
        return queued

    def installing(self) -> list:
        return sorted(self._running())


    async def image(self, url: str) -> str | None:
        """Image du serveur RomM (avec le jeton), servie à l'interface par le serveur local."""
        res = await run(["image", url], timeout=60)
        path = (res.get("data") or {}).get(url)
        return self._register_file(path) if path and os.path.isfile(path) else None

    # ───── livrets PDF : le navigateur de Steam ne les affiche pas, on rend page par page ─────
    async def manual_page(self, rom_id: int, index: int, page: int, width: int) -> dict:
        """Page `page` (à partir de 1) du livret n° `index`, en PNG large de `width` pixels."""
        # Chemin du PDF gardé : tourner une page ne relance pas le moteur (qui relit le jeu au serveur).
        data = self._manual_files.get((int(rom_id), int(index)))
        if not data or not os.path.isfile(data.get("path") or ""):
            res = await run(["livret", int(rom_id), int(index)], timeout=600)
            data = res.get("data") or {}
            if not data.get("path") or not os.path.isfile(data["path"]):
                return {"error": res.get("error") or "manual", "message": res.get("message") or "Livret introuvable."}
            self._manual_files[(int(rom_id), int(index))] = data
        path = data["path"]
        if not shutil.which("pdftoppm") or not shutil.which("pdfinfo"):
            return {"error": "pdftoppm", "message": "pdftoppm manque sur ce Deck (paquet poppler de SteamOS)."}
        shapes = await self._pdf_pages(path)
        pages = len(shapes)
        if pages < 1:
            return {"error": "pdf", "message": "Livret illisible."}
        page = max(1, min(pages, int(page)))
        width = max(200, min(4000, int(width)))
        folder = os.path.join(decky.DECKY_PLUGIN_RUNTIME_DIR, "livrets")
        os.makedirs(folder, exist_ok=True)
        key = hashlib.sha1(path.encode("utf-8", "surrogateescape")).hexdigest()[:16]
        base = os.path.join(folder, f"{key}-{page}-{width}")
        out = base + ".png"
        if not os.path.isfile(out):
            proc = await asyncio.create_subprocess_exec(
                "pdftoppm", "-png", "-singlefile", "-f", str(page), "-l", str(page),
                "-scale-to-x", str(width), "-scale-to-y", "-1", path, base,
                stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.DEVNULL,
            )
            try:
                await asyncio.wait_for(proc.wait(), 60)
            except asyncio.TimeoutError:
                proc.kill()
            if not os.path.isfile(out):
                return {"error": "pdf", "message": f"Page {page} illisible."}
            self._prune_pages(folder)
        return {"data": {"url": self._register_file(out), "page": page, "pages": pages, "wide": shapes, "count": data.get("count", 1)}}

    async def _pdf_pages(self, path: str) -> list:
        """Forme de chaque page : True pour une page à l'italienne (plus large que haute)."""
        cached = self._pdf_shapes.get(path)
        if cached is not None:
            return cached
        # Pages vues dans les deux premiers passages (taille et rotation, page par page).
        proc = await asyncio.create_subprocess_exec(
            "pdfinfo", "-f", "1", "-l", "100000", path, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL,
        )
        try:
            out, _ = await asyncio.wait_for(proc.communicate(), 30)
        except asyncio.TimeoutError:
            proc.kill()
            return []
        sizes: dict = {}
        rotations: dict = {}
        total = 0
        for line in out.decode("utf-8", "replace").splitlines():
            if line.startswith("Pages:"):
                try:
                    total = int(line.split(":", 1)[1])
                except ValueError:
                    return []
                continue
            parts = line.split()
            # « Page    3 size: 594.96 x 841.92 pts (A4) », « Page    3 rot:  90 »
            if len(parts) >= 4 and parts[0] == "Page" and parts[1].isdigit():
                n = int(parts[1])
                try:
                    if parts[2] == "size:" and len(parts) >= 6:
                        sizes[n] = (float(parts[3]), float(parts[5]))
                    elif parts[2] == "rot:":
                        rotations[n] = int(float(parts[3])) % 180
                except ValueError:
                    pass
        shapes = []
        for n in range(1, total + 1):
            w, h = sizes.get(n, (1.0, 1.414))
            if rotations.get(n) == 90:
                w, h = h, w
            shapes.append(w > h)
        self._pdf_shapes[path] = shapes
        return shapes

    @staticmethod
    def _prune_pages(folder: str):
        try:
            files = sorted((os.path.join(folder, f) for f in os.listdir(folder)), key=os.path.getmtime)
            for f in files[:-MANUAL_PAGES_KEPT]:
                os.remove(f)
        except OSError:
            pass

    async def avatar(self, user_id: int) -> str | None:
        """Avatar RomM d'un joueur (servi par le gestionnaire), pour la liste des amis."""
        res = await run(["avatar", int(user_id)], timeout=30)
        path = (res.get("data") or {}).get("path")
        return self._register_file(path) if path and os.path.isfile(path) else None

    async def image_base64(self, url: str) -> dict | None:
        """Image en base64, pour les visuels d'un raccourci Steam."""
        res = await run(["image", url], timeout=60)
        path = (res.get("data") or {}).get(url)
        if not path or not os.path.isfile(path):
            return None
        with open(path, "rb") as f:
            head = f.read(12)
            f.seek(0)
            data = base64.b64encode(f.read()).decode("ascii")
        fmt = "png" if head.startswith(b"\x89PNG") else "jpg"
        return {"data": data, "format": fmt}

    # ───── raccourcis Steam des jeux installés (jeu RomM → appid du raccourci) ─────
    def shortcuts(self) -> dict:
        try:
            with open(_shortcuts_path(), "r", encoding="utf-8") as f:
                data = json.load(f)
            return data if isinstance(data, dict) else {}
        except Exception:
            return {}

    def launch_step(self, rom_id: int) -> dict | None:
        """Étape d'avant-partie écrite par `jouer` (téléchargement de Proton…), ou None."""
        path = os.path.join(decky.DECKY_USER_HOME, ".config", "farfalauncherdeck", "sessions", f"{int(rom_id)}.lancement.json")
        try:
            with open(path, "r", encoding="utf-8") as f:
                data = json.loads(f.read(4096))
        except Exception:
            return None
        return data if isinstance(data, dict) else None

    def set_shortcut(self, rom_id: int, appid: int | None) -> dict:
        data = self.shortcuts()
        if appid:
            data[str(rom_id)] = appid
        else:
            data.pop(str(rom_id), None)
        tmp = _shortcuts_path() + ".tmp"
        os.makedirs(os.path.dirname(tmp), exist_ok=True)
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(data, f)
        os.replace(tmp, _shortcuts_path())
        return data

    async def update_cli_if_newer(self) -> dict:
        """Met le moteur à jour quand FarfaLauncher a publié une version plus récente que la
        sienne (ou qu'il manque). Une version de test plus récente n'est jamais remplacée."""
        try:
            tag = await latest_tag(LAUNCHER_REPO)
        except Exception as e:
            return {"error": "update_failed", "message": str(e)}
        current = None
        if os.path.isfile(cli_path()):
            current = (await run(["version"], timeout=30)).get("data")
        if current and _version_key(tag) <= _version_key(str(current)):
            return {"data": {"version": current, "updated": False}}
        decky.logger.info(f"FarfaLauncherDeck {current or 'absent'} → {tag}")
        result = await self.update_cli()
        if "data" in result:
            result["data"]["updated"] = True
        return result

    # ───── mise à jour du programme depuis les releases du launcher ─────
    async def update_cli(self) -> dict:
        """Télécharge FarfaLauncherDeck de la dernière version de FarfaLauncher (curl :
        le Python de Decky n'a pas toujours les certificats pour joindre GitHub)."""
        try:
            # Liens directs des releases, sans l'API de GitHub (limitée à 60 appels par heure).
            tag = await latest_tag(LAUNCHER_REPO)
            dest = cli_path()
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            fd, tmp = tempfile.mkstemp(dir=os.path.dirname(dest))
            os.close(fd)
            try:
                await _curl(["-fsSL", "-o", tmp, f"https://github.com/{LAUNCHER_REPO}/releases/download/{tag}/{CLI_NAME}"], timeout=600)
            except Exception as e:
                os.remove(tmp)
                # curl -f : « The requested URL returned error: 404 » quand le fichier manque.
                if "404" in str(e):
                    return {"error": "not_published", "message": f"Pas de {CLI_NAME} dans la version {tag}."}
                raise
            os.chmod(tmp, os.stat(tmp).st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
            # Remplacé d'un coup : un jeu lancé garde l'ancien fichier ouvert.
            os.replace(tmp, dest)
            return {"data": {"version": tag}}
        except Exception as e:
            decky.logger.error(f"mise à jour de FarfaLauncherDeck impossible : {e}")
            return {"error": "update_failed", "message": str(e)}


def _orphan_installs() -> dict:
    """Moteurs `installer <id>` en cours. Ils survivent à un redémarrage du plugin (mise à jour), qui
    perd alors leur trace."""
    return _engines("installer")


def _engines(command: str) -> dict:
    """Moteurs `<command> <id>` en cours, lus dans /proc : {id du jeu: pid}."""
    found = {}
    exe = cli_path()
    try:
        pids = [p for p in os.listdir("/proc") if p.isdigit()]
    except OSError:
        return found
    for pid in pids:
        try:
            with open(f"/proc/{pid}/cmdline", "rb") as f:
                args = f.read().split(b"\0")
        except OSError:
            continue
        if len(args) >= 3 and args[0].decode("utf-8", "replace") == exe and args[1] == command.encode():
            try:
                found[int(args[2])] = int(pid)
            except ValueError:
                pass
    return found


def _version_key(v: str) -> tuple:
    """`v1.1.1` → (1, 1, 1, 1) ; une bêta (`1.2.0-beta.3`) passe avant la stable du même numéro."""
    v = v.strip().lstrip("v")
    base, _, pre = v.partition("-")
    nums = []
    for part in base.split("."):
        digits = "".join(c for c in part if c.isdigit())
        nums.append(int(digits) if digits else 0)
    while len(nums) < 3:
        nums.append(0)
    pre_num = int("".join(c for c in pre if c.isdigit()) or 0) if pre else 0
    return (*nums[:3], 0 if pre else 1, pre_num)


_NOTES_CACHE: dict = {}


def _version_tuple(tag: str):
    m = re.fullmatch(r"v?(\d+)\.(\d+)\.(\d+)", tag.strip())
    return tuple(int(x) for x in m.groups()) if m else None


def _html_lines(content: str) -> list:
    """Notes d'une release (HTML du flux Atom) en lignes : titres et texte, puces comprises."""
    text = html.unescape(content)
    text = re.sub(r"(?is)<h[1-6][^>]*>(.*?)</h[1-6]>", lambda m: "\n§" + m.group(1) + "\n", text)
    text = re.sub(r"(?is)<li[^>]*>", "\n• ", text)
    text = re.sub(r"(?is)<(br|/p|/li|/ul|p)[^>]*>", "\n", text)
    text = re.sub(r"<[^>]+>", "", text)
    out = []
    for line in text.splitlines():
        line = html.unescape(line).strip()
        if not line or line.startswith("Téléchargez"):
            continue
        out.append({"kind": "title", "text": line[1:].strip()} if line.startswith("§") else {"kind": "text", "text": line})
    return out


async def launcher_notes(current: str, limit: int = 5) -> list:
    """Notes des dernières versions stables du launcher (jusqu'à `current`), lues dans le flux
    Atom des releases (pas l'API de GitHub, limitée). Gardées une heure."""
    cached = _NOTES_CACHE.get("feed")
    if not cached or time.time() - cached[0] > 3600:
        raw = await _curl(["-fsSL", f"https://github.com/{LAUNCHER_REPO}/releases.atom"])
        cached = (time.time(), raw)
        _NOTES_CACHE["feed"] = cached
    # Pas de module XML dans le Python de Decky : le flux Atom est lu entrée par entrée.
    feed = cached[1].decode("utf-8", "replace")
    cur = _version_tuple(current.split("-")[0]) or (999, 0, 0)
    notes = []
    for entry in re.findall(r"(?s)<entry>(.*?)</entry>", feed):
        def field(name: str) -> str:
            m = re.search(rf"(?s)<{name}[^>]*>(.*?)</{name}>", entry)
            return m.group(1) if m else ""
        tag = field("id").rsplit("/", 1)[-1]
        v = _version_tuple(tag)
        if not v or v > cur:
            continue
        notes.append({
            "version": ".".join(map(str, v)),
            "date": field("updated"),
            "lines": _html_lines(field("content")),
            "_v": v,
        })
    notes.sort(key=lambda n: n["_v"], reverse=True)
    for n in notes:
        del n["_v"]
    return notes[:limit]


async def latest_tag(repo: str) -> str:
    """Tag de la dernière release, lu sur la redirection de github.com/<dépôt>/releases/latest
    (pas l'API de GitHub : 60 appels par heure pour toute la maison)."""
    out = await _curl(["-fsSIL", "-o", "/dev/null", "-w", "%{url_effective}", f"https://github.com/{repo}/releases/latest"])
    url = out.decode("utf-8", "replace").strip()
    if "/releases/tag/" not in url:
        raise RuntimeError(f"aucune release publiée ({url})")
    return url.rsplit("/releases/tag/", 1)[1]


async def _curl(args: list, timeout: float = 60) -> bytes:
    curl = shutil.which("curl") or "/usr/bin/curl"
    proc = await asyncio.create_subprocess_exec(curl, *args, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE, env=_env())
    out, err = await asyncio.wait_for(proc.communicate(), timeout)
    if proc.returncode != 0:
        raise RuntimeError(err.decode("utf-8", "replace").strip() or f"curl {proc.returncode}")
    return out
