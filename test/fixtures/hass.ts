import type {
  DeviceRegistryEntry,
  EntityRegistryDisplayEntry,
  HassEntity,
  HomeAssistant,
} from '../../src/core/ha-types';

/**
 * Un `hass` synthétique. Les arrêts sont des arrêts publics centraux, les
 * identifiants d'entité sont inventés (`sensor.arret_demo_*`) : aucune
 * donnée ne vient d'une instance réelle.
 */
export interface EntitySpec {
  entity_id: string;
  device?: string;
  translation_key?: string;
  platform?: string;
  state?: string;
  attributes?: Record<string, unknown>;
  /** Au registre mais absente de hass.states. */
  unloaded?: boolean;
  /** Dans hass.states mais absente du registre (entité sans identifiant unique). */
  unregistered?: boolean;
}

/**
 * Deux entrées (deux clés API) : la première porte les arrêts et l'appareil
 * `dev_api`, la seconde l'appareil `dev_api_autre` et l'arrêt `dev_defense`.
 * Un appareil « API PRIM » se retrouve par l'entrée qu'il partage avec un arrêt.
 */
export const DEVICES: Record<string, DeviceRegistryEntry> = {
  dev_chatelet: {
    id: 'dev_chatelet',
    name: 'Châtelet - Les Halles',
    name_by_user: null,
    config_entries: ['entree_demo'],
  },
  dev_gare_de_lyon: {
    id: 'dev_gare_de_lyon',
    name: 'Gare de Lyon',
    name_by_user: null,
    config_entries: ['entree_demo'],
  },
  dev_defense: {
    id: 'dev_defense',
    name: 'La Défense',
    name_by_user: 'Bureau',
    config_entries: ['entree_autre'],
  },
  dev_vide: {
    id: 'dev_vide',
    name: 'Appareil sans capteur',
    name_by_user: null,
    config_entries: ['entree_demo'],
  },
  dev_api: { id: 'dev_api', name: 'API PRIM', name_by_user: null, config_entries: ['entree_demo'] },
  dev_api_autre: {
    id: 'dev_api_autre',
    name: 'API PRIM',
    name_by_user: null,
    config_entries: ['entree_autre'],
  },
};

export function makeHass(entities: EntitySpec[] = []): HomeAssistant {
  const registry: Record<string, EntityRegistryDisplayEntry> = {};
  const states: Record<string, HassEntity> = {};
  for (const e of entities) {
    if (!e.unregistered) {
      registry[e.entity_id] = {
        entity_id: e.entity_id,
        device_id: e.device,
        platform: e.platform ?? 'idf_mobilite',
        translation_key: e.translation_key ?? 'next_departure',
        has_entity_name: true,
        labels: [],
      };
    }
    if (!e.unloaded) {
      states[e.entity_id] = {
        entity_id: e.entity_id,
        state: e.state ?? '2026-12-12T09:05:00+00:00',
        attributes: e.attributes ?? {},
        last_changed: '2026-12-12T09:00:00+00:00',
        last_updated: '2026-12-12T09:00:00+00:00',
      };
    }
  }
  return {
    states,
    entities: registry,
    devices: { ...DEVICES },
    language: 'fr',
    // La forme RÉELLE : une préférence, pas un identifiant IANA. `'server'`
    // pour que les tests ne dépendent pas du fuseau de la machine.
    locale: { language: 'fr', time_zone: 'server' },
    config: { time_zone: 'Europe/Paris' },
  };
}
