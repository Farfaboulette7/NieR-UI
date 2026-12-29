// Styles du Layout NieR. Injectés via <NierStyles /> plutôt qu'importés en .css :
// le bundler Decky (@decky/rollup) ne gère pas les feuilles CSS, et une chaîne
// fonctionne à l'identique dans n'importe quel autre hôte React.

// Pictogrammes repris de YoRHA-UI-BetterDiscord/assets/extras, utilisés comme
// masques : leur couleur suit donc var(--nier-ink) dans les deux thèmes.
const svg = (s: string) => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;

const SELECTOR = svg(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 367.705 234.894"><path d="m0 117.447 90.7 90.7 272.151-90.7L90.7 26.747Zm105.983 0a17.3 17.3 0 1 1-17.3-17.3 17.3 17.3 0 0 1 17.3 17.3m234.676 117.448v-27.046h27.046v27.046zm0-207.848V.001h27.046v27.046z"/></svg>'
);

const BORDER = svg(
  '<svg xmlns="http://www.w3.org/2000/svg" width="64.932" height="15.759" viewBox="0 0 64.932 15.759"><line y1="0.5" x2="64.932" y2="0.5" stroke="#000"/><rect x="55.072" y="0.959" width="9.86" height="4.762"/><ellipse cx="23.12" cy="6.041" rx="2.308" ry="2.365"/><ellipse cx="31.809" cy="6.041" rx="2.308" ry="2.365"/><ellipse cx="27.465" cy="13.394" rx="2.308" ry="2.365"/></svg>'
);

export const NIER_LAYOUT_CSS = `
.nier-root {
  --nier-cursor-mask: ${SELECTOR};
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr) auto;
  /* Une colonne bornée à l'écran : un long titre ne peut pas élargir la page. */
  grid-template-columns: minmax(0, 1fr);
  background-color: var(--nier-bg);
  background-image:
    linear-gradient(to right, var(--nier-grid-line) 1px, transparent 1px),
    linear-gradient(to bottom, var(--nier-grid-line) 1px, transparent 1px);
  background-size: var(--nier-grid-size) var(--nier-grid-size);
  color: var(--nier-text);
  font-family: var(--nier-font);
  font-weight: var(--nier-weight);
  letter-spacing: var(--nier-tracking);
  user-select: none;
  isolation: isolate; /* le fond animé (z-index -1) reste au-dessus du quadrillage */
}

/* ---------- Fond animé (NierBackdrop) ---------- */
.nier-backdrop {
  position: absolute;
  inset: 0;
  z-index: -1;
  overflow: hidden;
  pointer-events: none;
}
.nier-backdrop svg {
  position: absolute;
  overflow: visible;
  fill: none;
  stroke: var(--nier-low);
  stroke-opacity: 0.3;
  stroke-width: 1.4;
  will-change: transform;
  animation: nier-turn linear infinite;
}
.nier-backdrop-ticks { stroke-dasharray: 1.5 22; stroke-width: 6; stroke-opacity: 0.2; }
.nier-backdrop-gap { stroke-dasharray: 420 60 140 60; stroke-opacity: 0.22; }
.nier-backdrop i {
  position: absolute;
  height: 1px;
  background: var(--nier-low);
  opacity: 0.28;
  transform-origin: 0 50%;
  will-change: transform;
  animation: nier-breathe ease-in-out infinite alternate;
}
/* Écran recouvert par une page : plus rien n'y bouge. */
.nier-root:has(~ .nier-slide-over) *,
.nier-root:has(~ .nier-slide-over) *::before,
.nier-root:has(~ .nier-slide-over) *::after { animation-play-state: paused; }
@keyframes nier-turn { to { transform: rotate(360deg); } }
@keyframes nier-breathe {
  from { transform: scaleX(0.82); }
  to   { transform: scaleX(1.04); }
}

.nier-root *, .nier-root *::before, .nier-root *::after { box-sizing: border-box; }

/* Boutons : reset commun aux onglets et items (:where : les tailles de chaque bouton l'emportent) */
:where(.nier-root) button {
  font: inherit;
  letter-spacing: inherit;
  color: inherit;
  border: 0;
  border-radius: 0;
  outline: none;
  margin: 0;
  cursor: pointer;
  -webkit-appearance: none;
  appearance: none;
}

/* ---------- En-tête : onglets, ou titre de la page ---------- */
.nier-header {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 14px;
  height: 74px;
  padding: 0 var(--nier-gutter);
}
.nier-header-status {
  flex-shrink: 0;
  margin-left: auto;
}
.nier-title {
  margin: 0;
  min-width: 0;
  /* Un nom de jeu peut être long : une ligne, coupée proprement. */
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 32px;
  font-weight: 400;
}
.nier-tabs {
  display: flex;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

/* Remplissage qui balaie de gauche à droite (button:after de yorha-master),
   fait en background-size pour éviter un pseudo-élément de plus. */
.nier-tab,
.nier-menu-item {
  position: relative;
  background-color: var(--nier-high-mid);
  background-image: linear-gradient(var(--nier-low), var(--nier-low));
  background-repeat: no-repeat;
  background-size: 0% 100%;
  color: var(--nier-text);
  transition:
    background-size var(--nier-normal) var(--nier-ease),
    color var(--nier-fast) linear,
    box-shadow var(--nier-fast) linear;
}
.nier-tab {
  min-width: 122px;
  height: 48px;
  padding: 0 20px;
  font-size: 21px;
  text-align: center;
}
/* Filets haut/bas qui encadrent l'élément actif */
.nier-tab::before,
.nier-menu-item::before {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  border: solid var(--nier-low);
  border-width: 0;
  transition: top var(--nier-normal) var(--nier-ease), bottom var(--nier-normal) var(--nier-ease);
  pointer-events: none;
}
.nier-tab[aria-selected="true"],
.nier-tab:focus-visible,
.nier-menu-item[aria-selected="true"],
.nier-menu-item:focus-visible {
  background-size: 100% 100%;
  color: var(--nier-on-low);
  box-shadow: var(--nier-drop) var(--nier-drop) 0 var(--nier-shadow);
}
.nier-tab[aria-selected="true"]::before,
.nier-menu-item[aria-selected="true"]::before {
  top: -4px;
  bottom: -4px;
  border-width: var(--nier-line) 0;
}

/* Ornement sous l'en-tête (nier_border.svg en frise) */
.nier-rule {
  height: 16px;
  margin: 0 var(--nier-gutter);
  background-color: var(--nier-ink);
  -webkit-mask: ${BORDER} round left top / auto 16px;
  mask: ${BORDER} round left top / auto 16px;
  opacity: 0.8;
}

/* ---------- Corps : menu gauche + détail droite ---------- */
.nier-body {
  display: grid;
  grid-template-columns: var(--nier-menu-width) minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  column-gap: 20px;
  min-height: 0;
  padding: 18px var(--nier-gutter) 0;
}

.nier-body[data-bar="true"] {
  grid-template-rows: auto minmax(0, 1fr);
  padding-top: 0;
}
.nier-body > .nier-grid-bar {
  grid-column: 1 / -1;
  margin: 4px 0 0;
}

.nier-menu {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.nier-menu-list {
  position: relative; /* référence des offsetTop pour le défilement auto */
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 0;
  padding: 6px 6px 8px 46px; /* marge gauche : place du curseur */
  list-style: none;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--nier-low) transparent;
}
/* Espaces des lignes non dessinées d'une longue liste : l'écart (gap) est déjà dans leur hauteur. */
.nier-menu-spacer {
  flex: none;
  pointer-events: none;
}
.nier-menu-spacer[data-edge="before"] {
  margin-bottom: -12px;
}
.nier-menu-spacer[data-edge="after"] {
  margin-top: -12px;
}
.nier-menu-item {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  min-height: 54px;
  padding: 0 18px;
  font-size: 22px;
  text-align: left;
}
.nier-menu-item[data-big="true"] {
  min-height: 66px;
  font-size: 27px;
}
/* Petit carré plein à gauche de chaque entrée */
.nier-menu-item-mark {
  flex: none;
  width: 10px;
  height: 10px;
  background-color: currentColor;
}
/* Sous-titre d'une partie de la liste : plus d'air au-dessus qu'en dessous, et un filet. */
.nier-menu-section {
  display: flex;
  justify-content: space-between;
  gap: 14px;
  margin: 14px 0 12px;
  padding-bottom: 5px;
  border-bottom: var(--nier-line) solid var(--nier-low);
  font-size: 19px;
  color: var(--nier-text);
}
.nier-menu-list > li:first-child > .nier-menu-section { margin-top: 0; }
.nier-menu-section > span:first-child {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.nier-menu-section > span + span { flex: none; }
/* Couleur d'un rang ; sans rang, l'encre. */
[data-rank="C"] { --rank: var(--nier-rank-c); }
[data-rank="B"] { --rank: var(--nier-rank-b); }
[data-rank="A"] { --rank: var(--nier-rank-a); }
[data-rank="S"] { --rank: var(--nier-rank-s); }
/* Coupe ou photo de joueur, sur toute la hauteur de la ligne. Trophée obtenu : un bloc de couleur (inversé sous le curseur). */
.nier-row-mark {
  flex: none;
  align-self: stretch;
  display: grid;
  place-items: center;
  width: 54px;
  margin-left: -18px;
  overflow: hidden;
  transition: color var(--nier-fast) linear, background-color var(--nier-fast) linear;
}
.nier-option .nier-row-mark { width: 50px; margin-left: -16px; }
.nier-row-mark > img { width: 100%; height: 54px; object-fit: cover; }
.nier-option .nier-row-mark > img { height: 50px; }
.nier-row-mark[data-trophy="won"] {
  color: var(--nier-on-low);
  background-color: var(--rank, var(--nier-low));
}
.nier-menu-item[aria-selected="true"] .nier-row-mark[data-trophy="won"],
.nier-option[data-selected="true"] .nier-row-mark[data-trophy="won"] {
  color: var(--rank, var(--nier-low));
  background-color: var(--nier-high);
}
/* Rang : la lettre dans son carré, en couleur une fois le trophée obtenu. */
.nier-rank {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 10px;
}
.nier-rank-letter {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  font-size: 18px;
  line-height: 1;
  box-shadow: inset 0 0 0 1px currentColor;
}
.nier-rank[data-rank] { color: var(--rank); }
.nier-rank[data-rank] .nier-rank-letter {
  color: var(--nier-on-low);
  background-color: var(--rank);
  box-shadow: none;
}
.nier-menu-item[aria-selected="true"] .nier-rank[data-rank] .nier-rank-letter,
.nier-option[data-selected="true"] .nier-rank[data-rank] .nier-rank-letter {
  color: var(--rank);
  background-color: var(--nier-high);
}
.nier-menu-item-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.nier-menu-item-note {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 16px;
  line-height: 1.2;
}
.nier-menu-item-badge {
  flex: none;
  max-width: 50%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 19px;
}
/* Curseur YoRHA (nier-selector.svg) qui oscille devant l'item actif */
.nier-menu-item[aria-selected="true"]::after {
  content: "";
  position: absolute;
  left: -46px;
  top: 50%;
  width: 36px;
  height: 23px;
  background-color: var(--nier-ink);
  -webkit-mask: var(--nier-cursor-mask) no-repeat center / contain;
  mask: var(--nier-cursor-mask) no-repeat center / contain;
  animation: nier-cursor 1.4s ease-in-out infinite;
}

.nier-detail {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-left: var(--nier-line) solid var(--nier-mid-trans);
}
/* Jeu non installé : repère creux (une opacité rendrait le nom illisible). */
.nier-menu-item[data-muted="true"] .nier-menu-item-mark {
  background: none;
  box-shadow: inset 0 0 0 1px currentColor;
}
.nier-menu {
  transition: opacity var(--nier-fast) linear;
}
.nier-body:has(.nier-detail[data-focused="true"]) .nier-menu {
  opacity: 0.5;
}
/* Un seul curseur : il passe à droite avec la main. */
.nier-body:has(.nier-detail[data-focused="true"]) .nier-menu-item::after { display: none; }
.nier-detail-header {
  margin: 0;
  padding: 8px 4px 8px 56px;
  font-size: 26px;
  font-weight: 400;
}
.nier-detail-content {
  flex: 1;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  scrollbar-width: none;
  padding: 1px 4px 14px 56px; /* marge gauche : place du curseur */
  animation: nier-detail-in var(--nier-normal) var(--nier-ease);
}

/* ---------- Pied : aides de commandes ---------- */
.nier-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 24px;
  min-width: 0;
  white-space: nowrap;
  margin: 0 var(--nier-gutter);
  padding: 10px 0 16px;
  font-size: 18px;
}
.nier-footer-group {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  gap: 28px;
}
/* Trop d'aides pour la largeur : on resserre par paliers (posé par NierLayout),
   la hauteur du pied ne change jamais. */
.nier-footer[data-compact="1"] .nier-footer-group { gap: 18px; }
.nier-footer[data-compact="2"] .nier-footer-group { gap: 12px; }
.nier-footer[data-compact="2"] { font-size: 14px; }
.nier-footer[data-compact="2"] .nier-hint { gap: 6px; }
.nier-footer[data-compact="3"] .nier-footer-group { gap: 12px; }
.nier-footer[data-compact="3"] { font-size: 14px; }
.nier-footer[data-compact="3"] .nier-hint { gap: 6px; }
/* Dernier palier : les aides de Steam (Menu, Accès rapide) ne gardent que leur touche. */
.nier-footer[data-compact="3"] .nier-footer-group:first-child .nier-hint-label { display: none; }
.nier-footer[data-compact="3"] .nier-now-playing-info { width: 160px; }

/* ---------- Animations ---------- */
@keyframes nier-cursor {
  0%, 100% { transform: translate(0, -50%); }
  50%      { transform: translate(5px, -50%); }
}
@keyframes nier-detail-in {
  from { opacity: 0; transform: translateX(-8px); }
  to   { opacity: 1; transform: none; }
}

@media (prefers-reduced-motion: reduce) {
  .nier-root *, .nier-root *::before, .nier-root *::after {
    animation: none !important;
    transition: none !important;
  }
}
`;
