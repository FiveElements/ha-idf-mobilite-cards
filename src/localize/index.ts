import fr from './fr.json';

type Dict = { [k: string]: string | Dict };

const CATALOG: Dict = fr;

/**
 * Résout un chemin pointé dans le catalogue. Rend le chemin lui-même si rien
 * n'est trouvé — une chaîne manquante doit être visible, pas silencieuse.
 * Seules les clés propres comptent : `constructor.name` ne doit pas lire
 * le prototype de l'objet (« Object »).
 *
 * Un seul catalogue, en français : ces cartes affichent l'offre d'un réseau
 * francilien, et le public visé lit le français. Toutes les chaînes vivent
 * quand même ici plutôt que dans les gabarits, pour qu'une seconde langue ne
 * demande qu'un fichier de plus.
 */
export function t(path: string, vars?: Record<string, string | number>): string {
  const found = path
    .split('.')
    .reduce<string | Dict | undefined>(
      (acc, part) =>
        acc === undefined || typeof acc === 'string' || !Object.hasOwn(acc, part)
          ? undefined
          : acc[part],
      CATALOG
    );
  if (typeof found !== 'string') return path;
  if (!vars) return found;
  return found.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/**
 * Accord en nombre, à la française : 0 et 1 sont au singulier.
 * Le catalogue porte deux clés, `<chemin>_one` et `<chemin>_other`.
 */
export function tn(path: string, n: number, vars?: Record<string, string | number>): string {
  return t(`${path}_${Math.abs(n) < 2 ? 'one' : 'other'}`, { n, ...vars });
}
