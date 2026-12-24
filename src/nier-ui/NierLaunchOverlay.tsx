import type { ReactNode } from "react";
import { NIER_CHROME_CSS } from "./chromeStyles";
import { NIER_FONTS_CSS } from "./fonts";
import { nierTokensCss, type NierTheme } from "./tokens";
import { NIER_OVERLAY_CSS } from "./overlayStyles";
import { NierEmblem } from "./NierEmblem";

const STYLES = NIER_FONTS_CSS + NIER_CHROME_CSS + NIER_OVERLAY_CSS;

/**
 * Écran « lancement en cours », posé au-dessus de tout (y compris des pages
 * Steam) : fond flouté, emblème, nom du jeu et barre de progression animée.
 */
export function NierLaunchOverlay({
  heading,
  title,
  closing = false,
  hint,
  step,
  theme,
}: {
  heading: string;
  theme?: NierTheme;
  title: string;
  /** Étape en cours (téléchargement de Proton…) : texte, taille, et avancée de 0 à 1 si connue. */
  step?: { label: string; size?: string; progress?: number };
  /** Disparition en fondu. */
  closing?: boolean;
  /** Aide affichée sous la barre (ex. « B : forcer l'arrêt »). */
  hint?: ReactNode;
}) {
  return (
    <div className="nier-launch" data-closing={closing}>
      <style>{nierTokensCss(".nier-launch", theme) + STYLES}</style>
      <div className="nier-launch-panel">
        <NierEmblem className="nier-launch-emblem" />
        <div className="nier-launch-text">
          <div className="nier-launch-heading">{heading}</div>
          <div className="nier-launch-title">{title}</div>
          <div className="nier-launch-bar" data-known={step?.progress != null}>
            <span style={step?.progress != null ? { width: `${Math.round(step.progress * 100)}%` } : undefined} />
          </div>
          {step && (
            <div className="nier-launch-step">
              <span>{step.label}</span>
              {step.size && <span className="nier-launch-size">{step.size}</span>}
            </div>
          )}
          {hint && <div className="nier-launch-hint">{hint}</div>}
        </div>
      </div>
    </div>
  );
}
