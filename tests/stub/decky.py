"""Faux module decky pour les tests."""
import logging, tempfile
logger = logging.getLogger("t")
DECKY_PLUGIN_SETTINGS_DIR = tempfile.mkdtemp()
DECKY_PLUGIN_RUNTIME_DIR = tempfile.mkdtemp()
DECKY_USER_HOME = tempfile.mkdtemp()
events = []
async def emit(name, *a): events.append((name, a))
