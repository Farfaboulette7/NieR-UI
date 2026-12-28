// Styles des grilles (NierGrid) : accueil, consoles, jaquettes.

export const NIER_GRID_CSS = `
.nier-grid-body {
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.nier-grid-bar {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  height: 58px;
  margin: 4px var(--nier-gutter) 0;
}
.nier-grid-bar h2 {
  margin: 0;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 26px;
  font-weight: 400;
}
.nier-grid-filters {
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
}
.nier-grid-filters .nier-tab {
  min-width: 0;
  height: 44px;
  padding: 0 16px;
  font-size: 19px;
}
.nier-grid-message { padding: 24px var(--nier-gutter); }

/* ---------- Curseur : glisse d'une case à l'autre ---------- */
.nier-grid-cursor {
  position: absolute;
  left: 0;
  top: 0;
  z-index: 1;
  pointer-events: none;
  transition: transform 0.16s var(--nier-ease), width 0.16s var(--nier-ease), height 0.16s var(--nier-ease);
}
.nier-grid-cursor::before {
  content: "";
  position: absolute;
  inset: -9px;
  --c: linear-gradient(var(--nier-low), var(--nier-low));
  background:
    var(--c) left top / 26px 4px, var(--c) left top / 4px 26px,
    var(--c) right top / 26px 4px, var(--c) right top / 4px 26px,
    var(--c) left bottom / 26px 4px, var(--c) left bottom / 4px 26px,
    var(--c) right bottom / 26px 4px, var(--c) right bottom / 4px 26px;
  background-repeat: no-repeat;
  animation: nier-aim 1.4s ease-in-out infinite;
}
.nier-grid-cursor::after {
  content: "";
  position: absolute;
  left: -40px;
  top: 50%;
  width: 34px;
  height: 22px;
  background-color: var(--nier-ink);
  -webkit-mask: var(--nier-cursor-mask) no-repeat center / contain;
  mask: var(--nier-cursor-mask) no-repeat center / contain;
  animation: nier-cursor 1.4s ease-in-out infinite;
}
/* Jaquettes : assez petite pour tenir entre deux cases. */
.nier-covers .nier-grid-cursor::after {
  left: -29px;
  width: 24px;
}
/* Rangée de l'accueil : les jaquettes se touchent presque, le cadre suffit. */
.nier-home-row .nier-grid-cursor::after { content: none; }
@keyframes nier-aim {
  0%, 100% { transform: none; }
  50%      { transform: scale(0.965); }
}
@keyframes nier-float {
  0%, 100% { transform: translateY(2px); }
  50%      { transform: translateY(-4px); }
}
@keyframes nier-tile-in {
  from { opacity: 0; transform: translateY(14px); }
}

/* ---------- Jaquettes : à l'encre, sauf celle du jeu choisi ---------- */
.nier-root .nier-cover {
  position: relative;
  display: block;
  padding: 0;
  background-color: var(--nier-high-mid);
}
.nier-cover img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  filter: var(--nier-ink-filter);
}
.nier-cover[aria-selected="true"] img { filter: none; }
.nier-cover-art {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
}
.nier-cover-name {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  padding: 10px;
  overflow: hidden;
  overflow-wrap: anywhere;
  font-size: 18px;
  line-height: 1.25;
}
/* Étiquette à gauche, trophées à droite ; trop larges ensemble : les trophées gardent le coin, dessous. */
.nier-cover-tags {
  position: absolute;
  inset: auto 0 0 0;
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
}
.nier-cover-tag {
  max-width: 100%;
  padding: 5px 6px;
  font-size: 16px;
  line-height: 1.2;
  text-align: left;
  color: var(--nier-on-low);
  background-color: var(--nier-low);
}
.nier-cover-tag[data-alert="true"] { background-color: var(--nier-alert-text); }
.nier-cover-trophies {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  font-variant-numeric: tabular-nums;
}

.nier-covers {
  flex: 1;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  scrollbar-width: none;
}
.nier-covers-window {
  display: grid;
  grid-template-columns: repeat(7, 140px);
  grid-auto-rows: 236px;
  justify-content: space-between;
  row-gap: 20px;
  padding: 10px 84px 10px var(--nier-gutter);
}
/* Lettres, dans la marge de droite : discrètes, sauf celle du jeu choisi. */
.nier-letters {
  position: absolute;
  right: 14px;
  top: 62px; /* sous la barre du titre */
  bottom: 58px; /* au-dessus du nom du jeu */
  display: flex;
  flex-direction: column;
  width: 32px;
}
.nier-root .nier-letters button {
  flex: 1;
  min-height: 0;
  padding: 0;
  display: grid;
  place-items: center;
  font-size: 16px;
  line-height: 1;
  color: var(--nier-text);
  background: none;
  opacity: 0.45;
}
.nier-root .nier-letters button:disabled { opacity: 0.18; }
.nier-root .nier-letters button[aria-current="true"] {
  font-weight: 700;
  opacity: 1;
}
/* Cartes du launcher PC : l'image, le nom dessous, et l'encre qui balaie la carte choisie. */
.nier-root .nier-covers .nier-cover {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  min-width: 0;
  background-image: linear-gradient(var(--nier-low), var(--nier-low));
  background-repeat: no-repeat;
  background-size: 0% 100%;
  box-shadow: var(--nier-drop) var(--nier-drop) 0 var(--nier-shadow);
  transition: background-size var(--nier-normal) var(--nier-ease), color var(--nier-fast) linear;
}
.nier-root .nier-covers .nier-cover[aria-selected="true"] {
  background-size: 100% 100%;
  color: var(--nier-on-low);
}
.nier-covers .nier-cover-art { flex: 1; min-height: 0; }
.nier-covers .nier-cover-label {
  flex: none;
  width: 100%;
  padding: 0 8px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  text-align: left;
  font-size: 17px;
  line-height: 38px;
}
.nier-grid-info {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 32px;
  height: 58px;
  margin: 0 var(--nier-gutter);
  white-space: nowrap;
}
.nier-grid-info strong {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 30px;
  font-weight: 400;
}
.nier-grid-info span {
  flex: none;
  font-size: 20px;
  color: var(--nier-text-dim);
}

/* ---------- Consoles ---------- */
.nier-tiles {
  position: relative;
  flex: 1;
  min-height: 0;
  padding: 16px var(--nier-gutter) 10px;
  overflow-y: auto;
  scrollbar-width: none;
}
.nier-tiles-head {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: 28px;
  margin-bottom: 18px;
}
.nier-tiles-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  grid-auto-rows: 172px;
  gap: 18px 28px; /* 28 px : la flèche passe entre deux cartes */
}
.nier-root .nier-tile {
  flex-direction: column;
  gap: 6px;
  padding: 12px 8px 10px;
  text-align: center;
  box-shadow: var(--nier-drop) var(--nier-drop) 0 var(--nier-shadow);
  animation: nier-tile-in 0.26s var(--nier-ease) backwards;
}
.nier-root .nier-tile::before { content: none; }
.nier-tiles .nier-menu-item[aria-selected="true"]::after { content: none; }
.nier-tile-icon {
  flex: none;
  display: grid;
  place-items: center;
  width: 84px;
  height: 72px;
}
.nier-tile-icon img {
  width: 84px;
  height: 72px;
  object-fit: contain;
  filter: var(--nier-ink-filter);
}
.nier-tile[aria-selected="true"] .nier-tile-icon img { filter: none; }
/* Consoles noires sur carte sombre : éclaircies pour rester visibles. */
.nier-root[data-nier-theme="dark"] .nier-tile:not([aria-selected="true"]) .nier-tile-icon img {
  filter: grayscale(1) contrast(0.55) brightness(1.15) sepia(0.38);
}
.nier-tile[aria-selected="true"] .nier-tile-icon { animation: nier-float 2.4s ease-in-out infinite; }
.nier-tile-icon svg {
  width: 56px;
  height: 56px;
}
.nier-tile-text {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: center;
  width: 100%;
  min-width: 0;
}
.nier-tile-text strong {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  font-size: 20px;
  font-weight: 400;
  line-height: 1.1;
}
.nier-tile-text span { font-size: 17px; }

/* ---------- Accueil ---------- */
.nier-home {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-rows: minmax(0, 1fr) 220px;
}
.nier-home-hero {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr);
  align-items: center;
  gap: 86px;
  min-height: 0;
  padding: 16px var(--nier-gutter) 6px 50px;
}
.nier-home-visual {
  position: relative;
  height: 100%;
  min-height: 0;
}
.nier-home-visual > img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.nier-home-text h1 {
  margin: 0;
  max-width: 780px;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  font-size: 48px;
  font-weight: 400;
  line-height: 1.14;
  text-wrap: balance;
}
.nier-home-text p {
  margin: 12px 0 24px;
  font-size: 21px;
  color: var(--nier-text-dim);
}
.nier-home-text .nier-menu-item {
  width: 400px;
  margin-top: 16px;
}
.nier-home-row {
  position: relative;
  display: flex;
  gap: 18px;
  height: 220px;
  padding: 10px var(--nier-gutter);
  overflow-x: auto;
  scrollbar-width: none;
}
.nier-home-row .nier-cover {
  flex: none;
  height: 200px;
  min-width: 124px;
  max-width: 220px;
}
.nier-home-row .nier-cover img { width: auto; max-width: 220px; margin: 0 auto; }
.nier-home-row .nier-cover-name { width: 134px; }
`;
