import type { ReactNode, Ref } from "react";
import type { NierMenuItem } from "./NierLayout";
import { NierButton } from "./NierGrid";

/** Page d'un jeu : le visuel reste à gauche ; à droite, les boutons ou la partie ouverte. */
export interface NierPageView {
  visual: ReactNode;
  /** Sous le titre : favori, temps de jeu, état. */
  meta: string;
  /** Au-dessus des boutons (installation en cours, erreur). */
  status?: ReactNode;
  /** Partie ouverte : son contenu (`children` de NierLayout) remplace les boutons. */
  open?: boolean;
  /** Partie ouverte sur toute la largeur, sans le visuel (capture agrandie). */
  wide?: boolean;
}

interface Props {
  page: NierPageView;
  /** Titre ou onglets de la partie ouverte. */
  bar: ReactNode;
  items: NierMenuItem[];
  activeId?: string;
  onSelect: (id: string) => void;
  onActivate: (id: string) => void;
  contentKey?: string;
  contentRef?: Ref<HTMLDivElement>;
  children?: ReactNode;
}

export function NierPage({ page, bar, items, activeId, onSelect, onActivate, contentKey, contentRef, children }: Props) {
  return (
    <main className="nier-page" data-wide={!!page.wide}>
      {!page.wide && <div className="nier-page-visual">{page.visual}</div>}
      {page.open ? (
        <section className="nier-page-part">
          {bar}
          {/* La clé rejoue l'animation d'entrée, et remonte en haut, à chaque partie. */}
          <div className="nier-page-content" key={contentKey} ref={contentRef}>
            {children}
          </div>
        </section>
      ) : (
        <div className="nier-page-menu" role="listbox">
          <p>{page.meta}</p>
          {page.status}
          {items.map((item, i) => (
            <NierButton key={item.id} item={item} selected={item.id === activeId} onSelect={onSelect} onActivate={onActivate} big={i === 0} />
          ))}
        </div>
      )}
    </main>
  );
}
