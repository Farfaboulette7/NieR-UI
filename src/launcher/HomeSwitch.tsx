import { GamepadButton, Navigation } from "@decky/ui";
import { useEffect, useRef, type ReactNode } from "react";
import { NIER_ROUTE } from "./launcherState";

/**
 * Accueil Steam (/library/home), laissé tel quel : ⧉ y ouvre NieRDeck. Steam envoie ses
 * boutons en événements DOM qui remontent depuis l'élément sélectionné (vgp_onbuttondown) :
 * un simple écouteur suffit, sans toucher à la navigation de l'accueil.
 */
export function HomeSwitch({ original }: { original: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onButton = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.button !== GamepadButton.SELECT || detail?.is_repeat) return;
      e.preventDefault();
      e.stopPropagation();
      Navigation.Navigate(NIER_ROUTE);
    };
    el.addEventListener("vgp_onbuttondown", onButton);
    return () => el.removeEventListener("vgp_onbuttondown", onButton);
  }, []);
  return (
    <div ref={ref} style={{ display: "contents" }}>
      {original}
    </div>
  );
}
