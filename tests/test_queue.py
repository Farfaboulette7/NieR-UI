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
    print("OK")
asyncio.run(main())
