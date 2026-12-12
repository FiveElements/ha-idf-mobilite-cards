/**
 * La couleur de ligne est la seule valeur venue du serveur qui atteigne un
 * attribut `style`. Une chaîne non filtrée pourrait y ajouter des
 * propriétés CSS arbitraires (`red; background: url(...)`) : seul
 * l'hexadécimal strict passe, sinon le repli.
 */
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export function safeColor(value: unknown, fallback: string): string {
  return typeof value === 'string' && HEX.test(value.trim()) ? value.trim() : fallback;
}

/** Gris neutre des lignes dont l'intégration ne publie pas la couleur. */
export const DEFAULT_LINE_COLOR = '#6e6e6e';
export const DEFAULT_LINE_TEXT = '#ffffff';
