/**
 * Le sous-ensemble de l'objet `hass` que les cartes lisent.
 *
 * La méthode d'appel de service n'y figure **pas**, et c'est délibéré : les
 * cartes sont en lecture seule. Sans elle dans le type, un appel ne compile
 * pas ; `test/guards.test.ts` double cette garantie par une recherche de texte.
 */
export interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown>;
  last_changed: string;
  last_updated: string;
}

/** Une entrée de `hass.entities` (registre d'affichage des entités). */
export interface EntityRegistryDisplayEntry {
  entity_id: string;
  name?: string;
  device_id?: string;
  platform?: string;
  translation_key?: string;
  has_entity_name?: boolean;
  labels?: string[];
}

/** Une entrée de `hass.devices`. Seuls les champs lus par les cartes sont déclarés. */
export interface DeviceRegistryEntry {
  id: string;
  name: string | null;
  name_by_user: string | null;
  /**
   * Les entrées de configuration de l'appareil. Un arrêt et l'appareil
   * « API PRIM » de la même clé partagent la leur : c'est ainsi que la carte
   * de collecte retrouve le quota des arrêts qu'elle suit.
   */
  config_entries?: string[];
}

export interface HomeAssistant {
  states: Record<string, HassEntity>;
  entities: Record<string, EntityRegistryDisplayEntry>;
  devices: Record<string, DeviceRegistryEntry>;
  language: string;
  /**
   * `locale.time_zone` n'est **pas** un identifiant IANA : c'est une
   * préférence d'affichage, `'local'` (le fuseau du navigateur) ou
   * `'server'` (celui de l'instance, publié dans `config.time_zone`).
   * Voir `resolveTimeZone` dans `time.ts`.
   */
  locale?: { language?: string; time_zone?: string };
  /** Absent de certains contextes de rendu (aperçu d'éditeur) : optionnel. */
  config?: { time_zone?: string };
}

/** Un champ du formulaire `ha-form` rendu par `getConfigForm`. */
export interface HaFormSchema {
  name: string;
  required?: boolean;
  type?: 'grid' | 'expandable';
  selector?: Record<string, unknown>;
  schema?: HaFormSchema[];
  /**
   * La valeur appliquée quand l'option est absente. `ha-form` la passe comme
   * `placeholder` : sans elle, un interrupteur activé par défaut paraît éteint.
   */
  default?: unknown;
}
