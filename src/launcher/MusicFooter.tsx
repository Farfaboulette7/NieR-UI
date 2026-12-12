// Rappel du morceau en cours dans le pied de page (Y : pause / lecture) ; un appui ouvre
// l'onglet Musique du launcher.
import { NierNowPlaying } from "../nier-ui";
import { useNowPlaying } from "./audio";
import { useSettings } from "./settings";

export function MusicFooter({ onClick }: { onClick?: () => void }) {
  const [settings] = useSettings();
  const now = useNowPlaying(true);
  if (!settings.musicEnabled || !now.track) return null;
  return (
    <NierNowPlaying title={now.track.title} progress={now.duration ? now.position / now.duration : 0} paused={now.paused} onClick={onClick} />
  );
}
