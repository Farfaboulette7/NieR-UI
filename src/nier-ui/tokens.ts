// Design tokens YoRHA, extraits de :
//  - YoRHA-UI-BetterDiscord (src/light.scss, src/dark.scss, src/vars/vars.scss)
//  - yorha-master (dist/yorha.css : fond quadrillé, ombres, encres)
// Les variables sont posées sur `.nier-root` (et non `:root`) pour ne jamais
// déborder sur l'interface Steam et rester portables vers d'autres hôtes.
// `nierTokensCss(sélecteur)` permet de les poser sur d'autres éléments
// (ex. des menus de l'hôte qu'on veut habiller au style NieR).

export type NierTheme = "light" | "dark";

const LIGHT = `
  /* Palette (thème clair = menus du jeu) */
  --nier-high: #dad4bb;          /* beige principal (fond des panneaux) */
  --nier-high-mid: #b7b19c;      /* fond des boutons / items au repos */
  --nier-mid: #979381;           /* lignes secondaires, texte atténué */
  --nier-low: #57544a;           /* encre : texte, remplissage sélection */
  --nier-ink: #48463d;           /* pictogrammes (curseur, ornements) */
  --nier-alert: #cd664d;         /* rouge/orange d'alerte */
  /* Texte atténué et texte d'alerte : --nier-mid et --nier-alert ne passent pas 4,5:1. */
  --nier-text-dim: #5a5749;
  --nier-alert-text: #8b3e2c;
  /* Rangs des trophées : les couleurs de FarfaLauncher (nier.css). */
  --nier-rank-c: #445a41;
  --nier-rank-b: #37536b;
  --nier-rank-a: #6d4a0c;
  --nier-rank-s: #8c2440;

  --nier-high-trans: rgba(218, 212, 187, 0.8);
  --nier-low-trans: rgba(87, 84, 74, 0.6);
  --nier-mid-trans: rgba(151, 147, 129, 0.5);
  --nier-alert-trans: rgba(205, 102, 77, 0.7);

  /* Fond tactique quadrillé (yorha-master) */
  --nier-bg: #d1cdb7;
  --nier-grid-line: #ccc8b1;
  --nier-grid-size: 5px;
  --nier-surface: #dcd8c0;
  --nier-shadow: #bab5a1;
  --nier-text: #454138;
  --nier-on-low: #e6e1ca;        /* texte sur un fond d'encre */
  --nier-knob: #dad4bb;          /* bouton d'un interrupteur : clair dans les deux modes */
  /* Image « à l'encre » : jaquettes et consoles qui n'ont pas le curseur. */
  --nier-ink-filter: grayscale(1) sepia(0.38) contrast(0.82) brightness(1.04);

  /* Typographie : graisse normale, l'écran du Deck est petit */
  --nier-font: "nier-ui-sans", "Helvetica Neue", Helvetica, Arial, sans-serif;
  --nier-weight: 400;
  --nier-tracking: 0.03rem;
  --nier-tracking-wide: 0.1rem;
  --nier-tracking-title: 0.5rem;

  /* Formes : angles vifs, ombre portée décalée sans flou (mixin boxify) */
  --nier-drop: 3px;
  --nier-line: 1px;

  /* Mouvement : transitions courtes et nettes */
  --nier-fast: 0.12s;
  --nier-normal: 0.2s;
  --nier-ease: cubic-bezier(0.2, 0, 0, 1);

  /* Mise en page (écran Steam Deck 1280x800) */
  --nier-gutter: 40px;
  --nier-menu-width: 424px;
`;

/** Mode sombre : le papier de nuit de FarfaLauncher (src/theme/nier.css). « high » (papier) devient
 *  sombre et « low » (encre) devient claire. Texte atténué et alerte éclaircis : 4,5:1 sur un bouton. */
const DARK = `
  --nier-high: #2a2923;
  --nier-high-mid: #3a3830;
  --nier-mid: #8f8b78;
  --nier-low: #cdc7ae;
  --nier-ink: #d6d0b6;
  --nier-alert: #d9785f;
  --nier-text-dim: #b0ab95;
  --nier-alert-text: #e8937c;
  --nier-rank-c: #9db892;
  --nier-rank-b: #8fb4cf;
  --nier-rank-a: #dcb15c;
  --nier-rank-s: #e2677f;

  --nier-high-trans: rgba(42, 41, 35, 0.86);
  --nier-low-trans: rgba(205, 199, 174, 0.6);
  --nier-mid-trans: rgba(143, 139, 120, 0.4);

  --nier-bg: #1c1b17;
  --nier-grid-line: #22211c;
  --nier-surface: #23221d;
  --nier-shadow: #0d0c0a;
  --nier-text: #d6d0b6;
  --nier-on-low: #1c1b17;
  --nier-ink-filter: grayscale(1) sepia(0.38) brightness(0.72);
`;

export const nierTokensCss = (selector: string, theme: NierTheme = "light") => `${selector} {${LIGHT}${theme === "dark" ? DARK : ""}}`;

export const NIER_TOKENS_CSS = nierTokensCss(".nier-root") + `.nier-root[data-nier-theme="dark"] {${DARK}}`;
