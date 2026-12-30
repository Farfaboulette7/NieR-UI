// Styles de la page d'un jeu (NierPage).

export const NIER_PAGE_CSS = `
.nier-page {
  display: grid;
  grid-template-columns: 340px minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  gap: 24px;
  min-height: 0;
  padding: 14px var(--nier-gutter) 0;
}
.nier-page-visual {
  position: relative;
  align-self: center;
  height: min(100%, 460px);
}
.nier-page-visual > img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
/* 56 px à gauche : la place du curseur, devant les boutons. */
.nier-page-menu {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 13px;
  min-height: 0;
  padding: 0 4px 0 56px;
}
.nier-page-menu > p {
  margin: 0 0 4px;
  font-size: 21px;
  color: var(--nier-text-dim);
}
.nier-page-menu .nier-menu-item { flex: none; }
.nier-page-menu .nier-menu-item[data-big="true"] { margin-bottom: 8px; }
.nier-page-menu .nier-menu-item-label { flex: 1 0 auto; }
.nier-page-menu .nier-menu-item-badge {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.nier-page-part {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.nier-page-part .nier-grid-bar { margin: 0 4px 0 56px; }
.nier-page-part .nier-grid-filters { gap: 8px; }
.nier-page-part .nier-grid-filters .nier-tab { padding: 0 13px; }
.nier-page-content {
  flex: 1;
  min-height: 0;
  padding: 10px 4px 10px 56px;
  overflow-x: hidden;
  overflow-y: auto;
  scrollbar-width: none;
  animation: nier-detail-in var(--nier-normal) var(--nier-ease);
}
/* Le curseur YoRHA devant la ligne choisie, comme dans les menus. */
.nier-page-content .nier-option[data-selected="true"]::after,
.nier-detail-content .nier-option[data-selected="true"]::after {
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

/* ---------- Captures en cartes, 5 par ligne ---------- */
.nier-shots {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 20px 18px;
  margin: 18px 8px 22px 0; /* à droite : la place du cadre de la carte choisie */
}
.nier-root .nier-shot {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 0 0 6px;
  text-align: left;
  color: var(--nier-text);
  background-color: var(--nier-high-mid);
  box-shadow: var(--nier-drop) var(--nier-drop) 0 var(--nier-shadow);
  scroll-margin: 12px;
  transition: background-color var(--nier-fast) linear, color var(--nier-fast) linear;
}
.nier-root .nier-shot[aria-selected="true"] {
  color: var(--nier-on-low);
  background-color: var(--nier-low);
}
.nier-shot .nier-grid-cursor { inset: 0; }
.nier-shot .nier-grid-cursor::after { content: none; }
.nier-shot-art {
  aspect-ratio: 16 / 10;
  margin-bottom: 5px;
  background-color: var(--nier-mid);
}
.nier-shot-art img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.nier-shot-name,
.nier-shot-date {
  padding: 0 8px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 17px;
  line-height: 1.3;
}
.nier-shot-date { font-size: 16px; }

/* ---------- Capture agrandie : l'image, et ses détails à droite ---------- */
.nier-page[data-wide="true"] { grid-template-columns: minmax(0, 1fr); }
.nier-page[data-wide="true"] .nier-grid-bar { margin: 0 4px 0 0; }
.nier-page[data-wide="true"] .nier-page-content { padding-left: 0; }
/* 56 px : la place du curseur, devant les boutons. */
.nier-page[data-wide="true"] .nier-game-split {
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 56px;
}
.nier-page[data-wide="true"] .nier-game-split > .nier-game-art { aspect-ratio: 16 / 10; }
.nier-page[data-wide="true"] .nier-game-side { align-items: stretch; }
`;
