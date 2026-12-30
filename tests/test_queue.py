"""File des téléchargements (catalogue.py) avec un faux moteur : python3 tests/test_queue.py"""
import asyncio, os, sys
here = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(here, "stub"), os.path.dirname(here)]
sys.dont_write_bytecode = True
import decky, catalogue as c
orph = {}
c._orphan_installs = lambda: dict(orph)
calls = []
async def fake_run(args, **kw):
    calls.append(args)
    if args[0] == "installes": return {"data": {"games": [{"romId": 7}]}}
    if args[0] == "installer":
        paused = gate["pause"]; gate["pause"] = False
        await asyncio.sleep(0.2)
        return {"data": {"status": "paused"}} if paused else {"data": {}}
    return {}
c.run = fake_run
gate = {"pause": True}
async def names(args, **kw): return {"data": {"games": [{"romId": 10533, "name": "Pokémon: Rouge/2"}]}}
async def main():
    cat = c.Catalogue(lambda *a: None)
    # 1) pause puis reprise pendant l'arrêt : le jeu doit repartir
    await cat.install(5); await asyncio.sleep(0.05)
    await cat.pause(5); await cat.resume(5)
    await asyncio.sleep(0.6)
    assert calls.count(["installer", 5]) == 2, calls
    assert not cat._queue, cat._queue
    # 2) orphelin terminé : retiré de la file, pas relancé
    calls.clear(); decky.events.clear()
    cat._queue = [{"romId": 7, "paused": False}]
    orph[7] = 123; await cat.pump(); assert not calls
    del orph[7]; await cat.pump()
    assert ["installer", 7] not in calls, calls
    assert any(e[0] == "catalogue_done" and e[1][0].get("romId") == 7 and "error" not in e[1][0] for e in decky.events), decky.events
    # 3) serveur perdu : prévenu une seule fois, à son retour ; rien si le serveur répond déjà
    c.BACK_EVERY = 0.02
    answers = ["offline", "offline", True]
    async def info(args, **kw): return {"data": {"connected": answers.pop(0)}}
    c.run = info; decky.events.clear()
    c._note_offline({"error": "server_unreachable"}); c._note_offline({"data": {"offline": True}})
    await asyncio.wait_for(c._watch, 2)
    assert [e[0] for e in decky.events] == ["catalogue_back"] and not answers, (decky.events, answers)
    answers.append(True); decky.events.clear()
    c._note_offline({"error": "server_unreachable"}); await asyncio.wait_for(c._watch, 2)
    assert not decky.events, decky.events
    c._watch = None; c._note_offline({"data": {"connected": True}}); c._note_offline({"error": "cancelled"})
    assert c._watch is None
    # 4) vidéos des trophées : un seul envoi à la fois, arrêté pendant une partie, puis repris
    import json
    folder = os.path.join(decky.DECKY_USER_HOME, ".config", "farfalauncherdeck"); os.makedirs(folder, exist_ok=True)
    def waiting(*errors):
        with open(os.path.join(folder, "videos-trophees.json"), "w") as f: json.dump([{"error": e} for e in errors], f)
    class Proc:
        returncode = None
        def terminate(self): self.returncode = -15
    procs = []; games = {}
    c._engines = lambda command: dict(games)
    async def upload(args, on_proc=None, **kw):
        assert args == ["trophee-videos-envoyer"]
        procs.append(Proc()); on_proc(procs[-1])
        while procs[-1].returncode is None: await asyncio.sleep(0.01)
        return {}
    c.run = upload
    waiting("refusée"); cat.pump_videos(); await asyncio.sleep(0.03); assert not procs
    waiting("refusée", None); cat.pump_videos(); cat.pump_videos(); await asyncio.sleep(0.03); cat.pump_videos(); assert len(procs) == 1
    games[5] = 123; cat.pump_videos(); await asyncio.sleep(0.03); assert procs[0].returncode == -15 and cat._video_proc is None
    cat._video_at = 0; cat.pump_videos(); await asyncio.sleep(0.03); assert len(procs) == 1, "pendant une partie"
    games.clear(); cat.pump_videos(); await asyncio.sleep(0.03); assert len(procs) == 2
    procs[1].returncode = 0; await asyncio.sleep(0.03)
    cat.pump_videos(); await asyncio.sleep(0.03); assert len(procs) == 2, "attend avant de réessayer"
    # 5) enregistrements Steam : en mp4 dans le dossier fixe, une seule fois, seulement nos jeux
    import subprocess
    if not c.shutil.which("ffmpeg"):
        return print("OK, sans les enregistrements : ffmpeg absent")
    c.run = names; cat._register_file = lambda path: "http://" + path
    def record(gameid, clip):
        d = os.path.join(decky.DECKY_USER_HOME, ".local/share/Steam/userdata/1/gamerecordings/clips", clip, "video", f"fg_{gameid}_20261230_141911")
        os.makedirs(d); open(os.path.join(d, "..", "..", "thumbnail.jpg"), "wb").write(b"jpg")
        subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "testsrc=size=320x200:duration=7", "-f", "lavfi", "-i", "sine=duration=7", "-map", "0:v", "-map", "1:a",
                        "-c:a", "aac", "-f", "dash", "-seg_duration", "3", "session.mpd"], cwd=d, check=True)
        return d
    cat.set_shortcut(10533, 4097638569)
    first = record(4097638569 << 32 | 0x02000000, "clip_a"); record(620 << 32, "clip_steam")
    games[5] = 1; cat.pump_recordings(); assert cat._recording_job is None, "pendant une partie"
    waits = cat.videos(); assert waits["preparing"] == 1 and not waits["full"], waits
    games.clear(); margin, c.VIDEO_MARGIN = c.VIDEO_MARGIN, 2**60
    waits = cat.videos(); assert waits["full"] and cat._recording_job is None, "disque plein"
    c.VIDEO_MARGIN = margin; assert cat.videos()["preparing"] == 1
    await cat._recording_job
    seen = cat.videos(); video = seen["videos"][0]
    assert len(seen["videos"]) == 1 and video["rom"] == 10533 and video["name"].startswith("Pokémon Rouge 2") and video["url"] and not seen["preparing"], seen
    kinds = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,duration", "-of", "csv=p=0", video["path"]], capture_output=True, text=True).stdout.split()
    assert [k.split(",")[0] for k in kinds] == ["video", "audio"] and all(float(k.split(",")[1]) > 6.9 for k in kinds), kinds
    os.remove(video["path"]); cat.pump_recordings(); assert not cat.videos()["videos"], "effacée : ne revient pas"
    broken = record(4097638569 << 32, "clip_b"); os.truncate(os.path.join(broken, "init-stream0.m4s"), 0)
    cat.pump_recordings(); await cat._recording_job
    left = cat.videos(); assert left["failed"] == 1 and not left["videos"] and not left["full"] and os.path.exists(first), left
    print("OK")
asyncio.run(main())
