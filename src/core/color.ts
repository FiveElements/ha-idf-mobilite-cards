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

/** Luminance relative WCAG d'une couleur hexadécimale déjà validée par `safeColor`. */
function luminance(hex: string): number {
  const h = hex.replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3').slice(1);
  const [r = 0, g = 0, b = 0] = [0, 2, 4].map((i) => {
    const c = Number.parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.040_45 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * La couleur du texte de l'indice : celle publiée si elle est valide, sinon
 * noir ou blanc, celui qui contraste le plus avec le fond. Un blanc imposé
 * sur un jaune de ligne (#FFCD00) tomberait à 1,5:1.
 */
export function lineTextColor(textColor: unknown, background: string): string {
  const published = safeColor(textColor, '');
  if (published) return published;
  // Blanc si son contraste (1,05 / (L + 0,05)) dépasse celui du noir ((L + 0,05) / 0,05).
  const l = luminance(background);
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.05 ? '#ffffff' : '#000000';
}
