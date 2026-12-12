interface CustomCardEntry {
  type: string;
  name: string;
  description: string;
  preview?: boolean;
  documentationURL?: string;
}

declare global {
  interface Window {
    customCards?: CustomCardEntry[];
  }
}

export const DOCS = 'https://fiveelements.github.io/ha-idf-mobilite-cards/';

/**
 * Définit la balise et l'annonce au sélecteur de cartes de Home Assistant.
 * Une balise déjà définie (ressource chargée deux fois) n'est pas redéfinie :
 * le navigateur lèverait, et toutes les cartes suivantes manqueraient.
 */
export function defineCard(
  tag: string,
  ctor: CustomElementConstructor,
  name: string,
  description: string
): void {
  if (!customElements.get(tag)) {
    customElements.define(tag, ctor);
  } else {
    console.warn(
      `[idf-mobilite-cards] la balise <${tag}> est déjà définie : cette copie est ignorée. Vérifiez les ressources du tableau de bord.`
    );
  }
  window.customCards = window.customCards ?? [];
  if (!window.customCards.some((c) => c.type === tag)) {
    window.customCards.push({
      type: tag,
      name,
      description,
      preview: true,
      documentationURL: DOCS,
    });
  }
}
