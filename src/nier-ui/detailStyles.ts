// Fiche de la zone de détail : visuel, tableau d'infos, description.

export const NIER_DETAIL_CSS = `
.nier-game {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.nier-game-art {
  position: relative;
  aspect-ratio: 460 / 215; /* format "header" des capsules Steam */
  background-color: var(--nier-mid-trans);
  overflow: hidden;
}
.nier-game-art[data-compact="true"] {
  aspect-ratio: auto;
  height: 210px;
}
/* L'image entière (bannière large, jaquette verticale…), sur un fond flou d'elle-même. */
.nier-game-art img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
.nier-game-art-image {
  object-fit: contain;
}
/* Étiquette en bas à droite du visuel (provenance d'un jeu…). */
.nier-game-art-tag {
  position: absolute;
  right: 10px;
  bottom: 10px;
  z-index: 2;
  padding: 3px 10px;
  font-size: 14px;
  letter-spacing: var(--nier-tracking-wide);
  color: var(--nier-high);
  background: var(--nier-low);
  box-shadow: 0 0 0 1px var(--nier-high-trans);
}
.nier-game-art-backdrop {
  object-fit: cover;
  transform: scale(1.15);
  filter: blur(18px) grayscale(0.35);
  opacity: 0.55;
}
.nier-game-art::before {
  z-index: 1;
}
/* Sans visuel : hachures fines + libellé, comme un écran de données vide */
.nier-game-art[data-empty="true"] {
  display: grid;
  place-items: center;
  background-image: repeating-linear-gradient(
    -45deg,
    transparent 0 6px,
    var(--nier-mid-trans) 6px 7px
  );
  color: var(--nier-text-dim);
  font-size: 14px;
  letter-spacing: var(--nier-tracking-wide);
  text-transform: uppercase;
}
/* Trophée sans photo : la coupe, en sombre une fois obtenu. */
.nier-game-art[data-trophy][data-empty="true"] { height: 128px; }
.nier-game-art[data-trophy="won"][data-empty="true"] {
  color: var(--nier-on-low);
  background-color: var(--rank, var(--nier-low));
}
.nier-game-art[data-trophy="won"][data-rank] { outline: 3px solid var(--rank); }
.nier-game-art[data-trophy="won"] .nier-game-art-tag {
  color: var(--nier-on-low);
  background: var(--rank, var(--nier-low));
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 18px;
  letter-spacing: var(--nier-tracking);
  text-transform: none;
}
/* Image et texte côte à côte : les boutons restent à l'écran. */
.nier-game-split {
  display: grid;
  grid-template-columns: 300px 1fr;
  align-items: start;
  gap: 22px;
}
.nier-game-split > .nier-game-art[data-trophy][data-compact] { height: 169px; } /* photo ou coupe : même hauteur */
.nier-game-side {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
  overflow-wrap: anywhere;
}
.nier-game-about {
  margin: 0;
  font-size: 17px;
  line-height: 1.45;
  white-space: pre-line;
  color: var(--nier-text-dim);
}
.nier-game-answers { display: grid; }
.nier-game-answers > p {
  grid-area: 1 / 1;
  color: var(--nier-text);
}
.nier-game-answers > [data-shown="false"] { visibility: hidden; }
/* Coins de visée aux quatre angles */
.nier-game-art::before {
  content: "";
  position: absolute;
  inset: 6px;
  pointer-events: none;
  background:
    linear-gradient(var(--nier-low), var(--nier-low)) left top / 14px 1px,
    linear-gradient(var(--nier-low), var(--nier-low)) left top / 1px 14px,
    linear-gradient(var(--nier-low), var(--nier-low)) right top / 14px 1px,
    linear-gradient(var(--nier-low), var(--nier-low)) right top / 1px 14px,
    linear-gradient(var(--nier-low), var(--nier-low)) left bottom / 14px 1px,
    linear-gradient(var(--nier-low), var(--nier-low)) left bottom / 1px 14px,
    linear-gradient(var(--nier-low), var(--nier-low)) right bottom / 14px 1px,
    linear-gradient(var(--nier-low), var(--nier-low)) right bottom / 1px 14px;
  background-repeat: no-repeat;
}

.nier-game-fields {
  display: grid;
  grid-template-columns: auto 1fr;
  margin: 0;
  font-size: 19px;
}
.nier-game-fields dt,
.nier-game-fields dd {
  margin: 0;
  padding: 6px 10px;
  border-bottom: var(--nier-line) solid var(--nier-mid-trans);
}
.nier-game-fields dt {
  color: var(--nier-text-dim);
  letter-spacing: var(--nier-tracking-wide);
  padding-right: 32px;
}

/* ---------- Succès ---------- */
.nier-ach {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.nier-ach-progress-label {
  display: flex;
  justify-content: space-between;
  margin-bottom: 6px;
  font-size: 18px;
  letter-spacing: var(--nier-tracking-wide);
}
.nier-ach-progress-bar {
  height: 10px;
  padding: 2px;
  border: var(--nier-line) solid var(--nier-low);
}
.nier-ach-progress-fill {
  height: 100%;
  background-color: var(--nier-low);
}
.nier-ach-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.nier-ach-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 6px 10px;
  border-bottom: var(--nier-line) solid var(--nier-mid-trans);
}
.nier-ach-item[data-achieved="false"] .nier-ach-icon {
  opacity: 0.4;
  filter: grayscale(1);
}
.nier-ach-item[data-selected="true"] {
  opacity: 1;
  background-color: var(--nier-low);
  color: var(--nier-on-low);
}
.nier-ach-item[data-selected="true"] .nier-ach-desc,
.nier-ach-item[data-selected="true"] .nier-ach-note {
  color: var(--nier-high);
}
.nier-ach-icon {
  flex: none;
  width: 40px;
  height: 40px;
  background-color: var(--nier-mid-trans);
}
/* Pas d'image (messages, avis) : pas de case vide. */
.nier-ach-icon:empty {
  display: none;
}
.nier-ach-icon img {
  width: 100%;
  height: 100%;
  display: block;
  filter: sepia(0.35);
}
.nier-ach-item[data-achieved="false"] .nier-ach-icon img {
  filter: grayscale(1);
}
.nier-ach-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.nier-ach-name {
  font-size: 19px;
}
/* Petit texte secondaire : graisse normale, plus lisible à distance de console portable. */
.nier-ach-desc,
.nier-ach-note {
  font-weight: 400;
}
.nier-ach-desc {
  white-space: pre-line;
  font-size: 17px;
  color: var(--nier-text-dim);
}
.nier-ach-note {
  flex: none;
  font-size: 17px;
  color: var(--nier-text-dim);
}

/* ---------- Jauge (volume) ---------- */
.nier-meter + .nier-meter {
  margin-top: 22px;
}
.nier-meter-cells {
  display: flex;
  gap: 6px;
}
.nier-meter-cell {
  flex: 1;
  height: 22px;
  border: var(--nier-line) solid var(--nier-low);
  transition: background-color var(--nier-fast) linear;
}
.nier-meter-cell[data-on="true"] {
  background-color: var(--nier-low);
}
.nier-meter + .nier-options {
  margin-top: 12px;
}
.nier-option .nier-meter-cells {
  flex: none;
  width: 250px;
}
.nier-option .nier-meter-cell {
  height: 16px;
  border-color: currentColor;
}
.nier-option .nier-meter-cell[data-on="true"] { background-color: currentColor; }
/* Largeur fixe : la jauge ne bouge pas quand « 100 % » devient « 90 % ». */
.nier-option .nier-meter-cells + .nier-option-badge {
  width: 64px;
  text-align: right;
}
.nier-gauge { margin-bottom: 16px; }
/* Avatar et chiffres d'un joueur, côte à côte. */
.nier-profile {
  display: flex;
  align-items: center;
  gap: 24px;
  margin-bottom: 14px;
}
.nier-profile > img {
  flex: none;
  width: 150px;
  height: 150px;
  object-fit: cover;
}
.nier-profile > .nier-game { flex: 1; }

/* ---------- Liste de choix (zone de droite) ---------- */
.nier-options {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 5px 0;
  list-style: none;
}
.nier-option {
  position: relative;
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  min-height: 50px;
  padding: 0 16px;
  font-size: 20px;
  text-align: left;
  color: var(--nier-text);
  background-color: var(--nier-high-mid);
  transition: background-color var(--nier-fast) linear, color var(--nier-fast) linear;
}
.nier-option[data-selected="true"] {
  background-color: var(--nier-low);
  color: var(--nier-on-low);
  box-shadow: var(--nier-drop) var(--nier-drop) 0 var(--nier-shadow);
}
.nier-option[data-selected="true"]::before {
  content: "";
  position: absolute;
  inset: -4px 0;
  border: solid var(--nier-low);
  border-width: var(--nier-line) 0;
  pointer-events: none;
}
.nier-option-mark {
  flex: none;
  width: 10px;
  height: 10px;
  border: var(--nier-line) solid currentColor;
}
.nier-option[data-active="true"] .nier-option-mark {
  background-color: currentColor;
}
.nier-option-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.nier-option-badge {
  flex: none;
  font-size: 18px;
}
.nier-game + .nier-options { margin-top: 12px; }

.nier-game-description {
  margin: 0;
  font-size: 20px;
  line-height: 1.45;
}
`;
