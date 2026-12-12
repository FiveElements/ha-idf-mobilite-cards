import type { HomeAssistant } from './ha-types';
import { parseStop, str } from './parse';
import type { IdfCardConfig, StopView } from './types';

export const PLATFORM = 'idf_mobilite';
/** La clé de traduction du capteur « Prochain départ », porteur de tous les attributs. */
export const STOP_KEY = 'next_departure';

const ABSENT_STATES = new Set(['unavailable', 'unknown']);

/** Les appareils configurés, qu'il y en ait un (chaîne) ou plusieurs (liste). */
export function configuredDevices(config: IdfCardConfig): string[] {
  const raw = config.device_id;
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return list.filter((d): d is string => typeof d === 'string' && d !== '');
}

/** Les identifiants d'entité explicites (`entities` puis `entity`). */
export function configuredEntities(config: IdfCardConfig): string[] {
  const list = [...(Array.isArray(config.entities) ? config.entities : [])];
  if (typeof config.entity === 'string' && config.entity) list.push(config.entity);
  return list.filter((e): e is string => typeof e === 'string' && e !== '');
}

/**
 * Le capteur « Prochain départ » d'un appareil d'arrêt, lu dans le
 * **registre** et jamais dans `hass.states` : une entité inscrite mais pas
 * encore chargée doit se résoudre, pour tomber en « indisponible » et non en
 * « introuvable ».
 */
export function stopEntityOfDevice(hass: HomeAssistant, deviceId: string): string | undefined {
  return Object.values(hass.entities).find(
    (e) =>
      e.device_id === deviceId &&
      e.platform === PLATFORM &&
      e.translation_key === STOP_KEY &&
      e.entity_id.startsWith('sensor.')
  )?.entity_id;
}

/** Le premier appareil d'arrêt du registre : sert à pré-remplir une carte neuve. */
export function firstStopDevice(hass: HomeAssistant | undefined): string | undefined {
  if (!hass) return undefined;
  return Object.values(hass.entities).find(
    (e) => e.platform === PLATFORM && e.translation_key === STOP_KEY && e.device_id
  )?.device_id;
}

const firstFilled = (...values: (string | null | undefined)[]): string | undefined =>
  values.find((v): v is string => typeof v === 'string' && v.trim() !== '');

const stripSuffix = (name: string): string =>
  name.replace(/\s*(?:[-–—:]\s*)?(?:Prochain départ|Next departure)$/i, '').trim();

/**
 * Résout la configuration en une liste d'arrêts, dans l'ordre : identifiants
 * explicites d'abord, appareils ensuite, sans doublon.
 */
export function resolveStops(hass: HomeAssistant, config: IdfCardConfig): StopView[] {
  const refs: { ref: string; entityId: string | undefined; deviceId: string | undefined }[] = [];
  for (const id of configuredEntities(config)) {
    refs.push({ ref: id, entityId: id, deviceId: hass.entities[id]?.device_id });
  }
  for (const dev of configuredDevices(config)) {
    refs.push({ ref: dev, entityId: stopEntityOfDevice(hass, dev), deviceId: dev });
  }

  const seen = new Set<string>();
  const out: StopView[] = [];
  for (const { ref, entityId, deviceId } of refs) {
    const key = entityId ?? `device:${ref}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const device = deviceId ? hass.devices[deviceId] : undefined;
    const known =
      entityId !== undefined &&
      (hass.entities[entityId] !== undefined || hass.states[entityId] !== undefined);
    if (!entityId || !known) {
      const name = firstFilled(device?.name_by_user, device?.name) ?? ref;
      out.push({ ref, entityId, status: 'missing', name, data: undefined });
      continue;
    }
    const entity = hass.states[entityId];
    const data = entity ? parseStop(entity) : undefined;
    const friendly = entity ? stripSuffix(str(entity.attributes.friendly_name)) : '';
    // Le nom donné par l'utilisateur à l'appareil d'abord, puis celui de
    // l'arrêt publié par l'intégration.
    const name =
      firstFilled(device?.name_by_user, data?.stopName, device?.name, friendly) ?? entityId;
    // `unknown` n'est pas une absence ici : le capteur vaut `unknown` dès
    // qu'aucun départ n'est prévu, et ses attributs restent exploitables.
    const usable =
      entity !== undefined &&
      entity.state !== 'unavailable' &&
      !(ABSENT_STATES.has(entity.state) && !('departures' in entity.attributes));
    out.push({
      ref,
      entityId,
      status: usable ? 'ok' : 'unavailable',
      name,
      data: usable ? data : undefined,
    });
  }
  return out;
}
