// Styles des grilles (NierGrid) : accueil, consoles, jaquettes.

export const NIER_GRID_CSS = `
.nier-grid-body {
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
.nier-root .nier-cover[aria-selected="true"] {
  outline: 4px solid var(--nier-low);
  outline-offset: 5px;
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
.nier-cover-tag {
  position: absolute;
  left: 0;
  bottom: 0;
  max-width: 100%;
  padding: 5px 9px;
  font-size: 16px;
  line-height: 1.2;
  text-align: left;
  color: var(--nier-on-low);
  background-color: var(--nier-low);
}
.nier-cover-tag[data-alert="true"] { background-color: var(--nier-alert-text); }

.nier-covers {
  flex: 1;
  min-height: 0;
  margin: 0 calc(var(--nier-gutter) - 10px);
  overflow-x: hidden;
  overflow-y: auto;
  scrollbar-width: none;
}
.nier-covers-window {
  display: grid;
  grid-template-columns: repeat(7, 146px);
  grid-auto-rows: 236px;
  justify-content: space-between;
  row-gap: 20px;
  padding: 10px;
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
  gap: 14px;
  margin-bottom: 16px;
}
.nier-tiles-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  grid-auto-rows: 126px;
  gap: 14px;
}
.nier-root .nier-tile {
  gap: 16px;
  padding: 0 16px;
}
.nier-tiles .nier-menu-item[aria-selected="true"]::after { content: none; }
.nier-tile-icon {
  flex: none;
  display: grid;
  place-items: center;
  width: 88px;
  height: 92px;
}
.nier-tile-icon img {
  width: 88px;
  height: 92px;
  object-fit: contain;
  filter: var(--nier-ink-filter);
}
.nier-tile[aria-selected="true"] .nier-tile-icon img { filter: none; }
.nier-tile-icon svg {
  width: 56px;
  height: 56px;
}
.nier-tile-text { min-width: 0; }
.nier-tile-text strong {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  font-size: 22px;
  font-weight: 400;
  line-height: 1.15;
}
.nier-tile-text span { font-size: 18px; }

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
