# NieRDeck

Plugin Decky Loader pour le mode Gaming du Steam Deck : un launcher au style des menus YoRHA de
NieR:Automata. L'onglet Catalogue installe les jeux du serveur RomM via le moteur
`FarfaLauncherDeck`, publié avec chaque release de FarfaLauncher. Dépôt
`github.com/Farfaboulette7/NieR-UI`, branche `main`.

Stack : TypeScript + React 18, compilé par `@decky/rollup`. Backend Python `main.py` et
`catalogue.py`, exécuté par Decky.

## Avant de commencer : toujours les dernières sources

Ce dépôt est modifié depuis deux PC : le PC Windows de l'utilisateur et son CachyOS. Avant de
lire ou de modifier le code, **toujours** lancer `git fetch origin`, puis
`git pull --rebase --autostash`. Le moteur `FarfaLauncherDeck` vient de `../FarfaLauncher` :
rattraper aussi ce dépôt-là. En cas de conflit : s'arrêter et demander à l'utilisateur. Rester sur
`main`. À la fin d'une tâche : commiter, puis proposer de pousser, en respectant la règle de
publication ci-dessous (un push sur `main` publie). Pour un commit qui ne touche que la
documentation, mettre `[skip ci]` dans son message : GitHub ne lance alors pas `release.yml`, et
aucun `.N` n'est publié.

## Commandes

```bash
npm run typecheck     # tsc --noEmit (vérifié)
npm run build         # rollup → dist/
```

## Publication

Chaque push sur `main` lance `.github/workflows/release.yml`. NieRDeck a **son propre
numéro** depuis le 2026-12-30 (demande de l'utilisateur) : reparti de `1.0.0`, puis `1.0.1`… sans rapport avec
celui de FarfaLauncher. Toujours nommer le projet avec le numéro : « NieRDeck 1.0.1 », « FarfaLauncher 1.5.7 ».
Monter `package.json` avant chaque push (`npm version X.Y.Z --no-git-tag-version`), sinon la version prend un
suffixe `.N`. Le workflow crée le tag `v<version>` et publie `NieRDeck.zip`. L'utilisateur met à jour depuis le
bouton du panneau d'accès rapide.
- Les tags `v1.1.2`, `v1.3.3` à `v1.3.9`, `v1.4.x` et `v1.5.x` sont pris par l'ancienne numérotation : ne pas les réutiliser.
- Un NieRDeck 1.5.6 ou plus ancien ne voit pas `1.0.x` comme une mise à jour : le réinstaller une fois par l'URL.
- Publier FarfaLauncher d'abord quand NieRDeck a besoin d'un moteur plus récent.
  Entre deux versions : commits en local, essais sur le Deck avec une version d'essai (ci-dessous).
  Ne jamais pousser ce qui ne compile pas.
- Après le push, vérifier le run :
  `curl https://api.github.com/repos/Farfaboulette7/NieR-UI/actions/runs?per_page=1`.
- Version de test sans release (vérifié le 2026-11-27) : les fichiers de
  `~/homebrew/plugins/NieRDeck/` appartiennent à `deck`. Les écraser (`cat nouveau > ancien` :
  `dist/index.js`, `catalogue.py`, `main.py`), mettre `package.json` à `X.Y.Z-testN` (sinon le frontal
  reste en cache), puis par CDP `DeckyBackend.call("loader/reload_plugin", "NieRDeck")` et passer par une
  autre page (`DFL.Navigation.Navigate("/library")` puis `/nierdeck`) pour remonter NieRDeck.
  `utilities/install_plugin` demande une confirmation à l'écran et restait bloqué au téléchargement.

## Architecture

- `src/nier-ui/` : couche visuelle **sans import Decky**, pour pouvoir la réutiliser ailleurs.
- Accueil, consoles et listes de jeux : grilles (`src/nier-ui/NierGrid.tsx`), demandées par `grid` dans un
  `TabView` ; le curseur s'y déplace avec `gridStep.ts` (`npm test`).
  Lettres des listes de jeux (colonne et stick droit) : `launcher/letters.ts` ; un coup de stick = un pas : `stickFlick.ts`.
  Fond animé : `NierBackdrop.tsx`, repris de FarfaLauncher ; seulement `transform`, en pause sous une page ouverte.
  Mode sombre : palette `DARK` de `tokens.ts` (celle de FarfaLauncher), choisie par `nierTheme()`
  (`settings.ts`) et passée aussi aux menus Steam (`steamMenuTheme.ts`). Page d'un jeu : `NierPage.tsx`, demandée par `page`
  (boutons, puis partie ouverte avec ses voisines en onglets L2 / R2). Réglages, Amis,
  collections : menu et zone de droite ; une entrée de Réglages est un groupe de lignes (`SettingGroup` dans
  `LauncherPage.tsx`), les parties d'Amis sont la liste `SOCIAL` de `CatalogueTab.tsx`.
- `src/launcher/` : données Steam, manette, audio, thème Steam, réglages, traductions (`i18n.ts`).
- `src/catalogue/` + `catalogue.py` : onglet Catalogue, qui appelle le moteur installé dans
  `~/homebrew/data/NieRDeck/bin/`.
- `src/catalogue/trophies.tsx` : onglet Trophées, cinq parties (`SUBS`), les mêmes que sur le launcher : liste à sous-titres (`section`), joueurs à ouvrir dans « Chez les autres » (`openPlayer`), demande avec capture,
  proposition (`promptText`, trophée pas fini repris), validation, archivage, aide courte. Commandes
  `trophees` et `trophee-…` du moteur : **moteur 1.5.2 ou plus** (1.5.6 pour envoyer un rang), donc publier le launcher avant. Pas de
  recadrage ni d'écran Admin sur le Deck. Coupe pleine ou en tirets, lettre du rang et photo d'un joueur devant une ligne : `NierMark` et `NierRank` (`NierTrophy.tsx`) ; couleurs `--nier-rank-*` de `tokens.ts`, les mêmes que sur le launcher, seulement une fois le trophée obtenu. X : trier et filtrer (`chooseSort`). Fonctionnement : `docs/trophees.md` de FarfaLauncher.
  `trophyCounts` : compteur « obtenus/total » des jaquettes et du bouton Trophées de la page d'un jeu.
- Page Contrôles (`gamePage.tsx`, `remap.ts`) : boutons et raccourcis de tous les émulateurs (menu L4,
  accéléré L5, états sans bouton par défaut, sauf Switch qui n'en a pas). Le moteur lit ces raccourcis sur la manette
  (`deck_buttons.rs`). Commandes `commandes-regler` et `commandes-portee` : **moteur plus récent que 1.5.4**.
- Rafraîchir (Réglages → FarfaLauncher) : `refreshAll` de `store.ts`. Un module qui garde des données lues en
  mémoire donne de quoi les oublier avec `onRefresh`. Serveur perdu : `catalogue.py` le guette et envoie
  `catalogue_back` à son retour, qui rafraîchit tout seul.
- `src/index.tsx` : point d'entrée (remplacement de l'accueil et de la page de jeu).

## Sur le Deck

- **Version de test isolée** : `python3 ../FarfaLauncher/scripts/version-de-test/deck.py` (après `npm run build`
  et la compilation du moteur) ; elle garde les vrais fichiers sur le Deck et les remet à la fermeture.
  `--remettre` les remet à la main.

- `ssh deck`. CEF : port 8081 (`http://<ip du deck>:8081/json`). Vérifier les internes de Steam
  par CDP (`Runtime.evaluate`) plutôt que deviner. Rappeler à l'utilisateur de couper
  « Allow Remote CEF Debugging » après.
- Réglages Decky : la variable est `DECKY_PLUGIN_SETTINGS_DIR` (`DECKY_SETTINGS_DIR` n'existe pas).
- Avancer étape par étape : livrer une étape, puis attendre sa validation avant la suivante.
