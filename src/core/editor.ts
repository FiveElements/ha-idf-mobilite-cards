import { t } from '../localize';
import type { HaFormSchema } from './ha-types';
import { PLATFORM } from './resolve';
import { THEMES } from './types';

/**
 * L'éditeur visuel passe par `getConfigForm` : Home Assistant rend lui-même
 * le formulaire `ha-form` décrit ici. Aucun élément d'éditeur à
 * maintenir, et les sélecteurs natifs (appareil, nombre, interrupteur) sont
 * ceux que l'utilisateur connaît déjà.
 */
export interface ConfigForm {
  schema: HaFormSchema[];
  computeLabel: (s: HaFormSchema) => string;
  computeHelper: (s: HaFormSchema) => string | undefined;
  /**
   * Appelé par Home Assistant avant d'ouvrir l'éditeur visuel : s'il lève,
   * l'éditeur bascule en YAML et affiche le message, au lieu de présenter un
   * formulaire qui ne sait pas représenter la configuration.
   */
  assertConfig?: (config: Record<string, unknown>) => void;
}

/**
 * Le sélecteur d'arrêt : un **appareil** de l'intégration, jamais une entité.
 * La carte retrouve elle-même le capteur « Prochain départ » de l'appareil.
 *
 * Seuls les appareils qui portent un capteur d'énumération de l'intégration
 * sont proposés : les appareils d'arrêt en ont depuis la v0.2 (état du
 * trafic, statut du prochain passage), l'appareil « API PRIM » jamais. Un
 * filtre sur l'horodatage ne suffirait pas : depuis la v0.5, l'appareil
 * « API PRIM » porte aussi un capteur horodaté (fin de synchronisation).
 */
export const deviceField = (multiple: boolean): HaFormSchema => ({
  name: 'device_id',
  required: true,
  selector: {
    device: {
      filter: { integration: PLATFORM },
      entity: { integration: PLATFORM, domain: 'sensor', device_class: 'enum' },
      multiple,
    },
  },
});

/** Le style ; absent, la carte prend l'écran en station (`dark`, voir `IdfBaseCard.theme`). */
export const themeField: HaFormSchema = {
  name: 'theme',
  default: 'dark',
  selector: {
    select: {
      mode: 'dropdown',
      options: THEMES.map((value) => ({ value, label: t(`editor.theme_${value}`) })),
    },
  },
};

export const textField = (name: string): HaFormSchema => ({ name, selector: { text: {} } });
// `fallback` est la valeur par défaut de la carte (`defaults()`), passée ici
// pour que l'éditeur montre ce que la carte applique réellement.
export const boolField = (name: string, fallback: boolean): HaFormSchema => ({
  name,
  default: fallback,
  selector: { boolean: {} },
});
export const numberField = (
  name: string,
  min: number,
  max: number,
  fallback: number
): HaFormSchema => ({
  name,
  default: fallback,
  selector: { number: { min, max, mode: 'box' } },
});
export const grid = (schema: HaFormSchema[]): HaFormSchema => ({ name: '', type: 'grid', schema });

/**
 * Le contrôle de l'éditeur des cartes à plusieurs arrêts : le sélecteur
 * d'appareils multiple lève une `TypeError` sur une chaîne et le champ
 * disparaît sans un mot. L'éditeur passe en YAML avec ce message ; la carte,
 * elle, accepte la chaîne.
 */
export const assertDeviceList = (config: Record<string, unknown>): void => {
  if (config.device_id !== undefined && !Array.isArray(config.device_id)) {
    throw new Error(t('editor.device_list'));
  }
};

/** Libellé d'un champ ; le nom du champ lui-même si le catalogue n'en a pas. */
export const computeLabel = (s: HaFormSchema): string => {
  const path = `editor.${s.name}`;
  const label = t(path);
  return label === path ? s.name : label;
};

/** Aide d'un champ, ou rien : un chemin de catalogue ne doit jamais s'afficher. */
export const computeHelper = (s: HaFormSchema): string | undefined => {
  const path = `editor.${s.name}_helper`;
  const helper = t(path);
  return helper === path ? undefined : helper;
};

export const configForm = (
  schema: HaFormSchema[],
  assertConfig: (config: Record<string, unknown>) => void
): ConfigForm => ({ schema, computeLabel, computeHelper, assertConfig });
