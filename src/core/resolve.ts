import type { EntityRegistryDisplayEntry, HassEntity, HomeAssistant } from './ha-types';
import { isRecord, parseStop, str } from './parse';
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
  return stopIndex(hass.entities).get(deviceId);
}

// L'index appareil → capteur, calculé une fois par version du registre.
// Home Assistant remplace l'objet `hass.entities` quand le registre change,
// et le garde tel quel sinon : sa référence suffit comme clé. Sans l'index,
// chaque rendu de chaque carte parcourrait tout le registre, par appareil.
const indexes = new WeakMap<HomeAssistant['entities'], Map<string, string>>();

/** Une entrée du registre est-elle un capteur « Prochain départ » d'un appareil d'arrêt ? */
const isStopEntry = (
  e: EntityRegistryDisplayEntry
): e is EntityRegistryDisplayEntry & { device_id: string } =>
  Boolean(e.device_id) &&
  e.platform === PLATFORM &&
  e.translation_key === STOP_KEY &&
  e.entity_id.startsWith('sensor.');

function stopIndex(entities: HomeAssistant['entities']): Map<string, string> {
  let index = indexes.get(entities);
  if (!index) {
    index = new Map();
    for (const e of Object.values(entities)) {
      if (isStopEntry(e) && !index.has(e.device_id)) {
        index.set(e.device_id, e.entity_id);
      }
    }
    indexes.set(entities, index);
  }
  return index;
}

/** Le premier appareil d'arrêt du registre : sert à pré-remplir une carte neuve. */
export function firstStopDevice(hass: HomeAssistant | undefined): string | undefined {
  if (!hass) return undefined;
  return Object.values(hass.entities).find(isStopEntry)?.device_id;
}

/**
 * Une entrée propre d'un registre, jamais une propriété héritée : un
 * identifiant `constructor` ou `__proto__` venu du YAML doit être
 * « introuvable », pas une fonction d'`Object`.
 */
const own = <T>(record: Record<string, T>, id: string): T | undefined =>
  Object.hasOwn(record, id) ? record[id] : undefined;

const firstFilled = (...values: (string | null | undefined)[]): string | undefined =>
  values.find((v): v is string => typeof v === 'string' && v.trim() !== '');

/**
 * Un identifiant explicite désigne-t-il bien un capteur « Prochain départ » ?
 * Le registre le dit s'il connaît l'entité ; sinon ses attributs
 * (`idf_mobilite`, que publie l'intégration, ou `departures`). Sans ce
 * contrôle, `entity: sensor.…_minutes_until_next` deviendrait en silence
 * « Aucun départ prévu » au lieu de « Arrêt introuvable ». Hors registre,
 * seul `unavailable` dispense des attributs : un capteur à `unknown` garde
 * les siens.
 */
function isStopEntity(
  entry: EntityRegistryDisplayEntry | undefined,
  entity: HassEntity | undefined
): boolean {
  if (entry?.platform !== undefined || entry?.translation_key !== undefined) {
    return entry.platform === PLATFORM && entry.translation_key === STOP_KEY;
  }
  if (!entity || entity.state === 'unavailable') return true;
  const a = entity.attributes;
  return isRecord(a) && (a.idf_mobilite === true || Object.hasOwn(a, 'departures'));
}

const stripSuffix = (name: string): string =>
  name.replace(/\s*(?:[-–—:]\s*)?(?:Prochain départ|Next departure)$/i, '').trim();

/**
 * Résout la configuration en une liste d'arrêts, sans doublon.
 *
 * `device_id`, s'il est renseigné, prime : `entity` et `entities` sont
 * alors ignorés. L'éditeur visuel ne montre que l'appareil ; si une surcharge
 * YAML oubliée passait devant, changer d'arrêt dans l'éditeur resterait sans
 * effet, sans rien qui dise pourquoi. Les identifiants explicites ne servent
 * que sans appareil. Avec `discover`, une configuration sans l'un ni l'autre
 * suit tous les arrêts de l'intégration.
 */
export function resolveStops(
  hass: HomeAssistant,
  config: IdfCardConfig,
  { discover = false }: { discover?: boolean } = {}
): StopView[] {
  const refs: {
    ref: string;
    entityId: string | undefined;
    deviceId: string | undefined;
    explicit: boolean;
  }[] = [];
  let devices = configuredDevices(config);
  // `discover` (carte « Info trafic réseau ») : sans appareil ni identifiant
  // configuré, tous les appareils d'arrêt du registre, par la même table que
  // `stopEntityOfDevice`. Les autres cartes exigent toujours un arrêt.
  if (discover && devices.length === 0 && configuredEntities(config).length === 0) {
    devices = [...stopIndex(hass.entities).keys()];
  }
  for (const dev of devices) {
    refs.push({
      ref: dev,
      entityId: stopEntityOfDevice(hass, dev),
      deviceId: dev,
      explicit: false,
    });
  }
  if (devices.length === 0) {
    for (const id of configuredEntities(config)) {
      refs.push({
        ref: id,
        entityId: id,
        deviceId: own(hass.entities, id)?.device_id,
        explicit: true,
      });
    }
  }

  const seen = new Set<string>();
  const out: StopView[] = [];
  for (const { ref, entityId, deviceId, explicit } of refs) {
    const key = entityId ?? `device:${ref}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const device = deviceId ? own(hass.devices, deviceId) : undefined;
    const entry = entityId === undefined ? undefined : own(hass.entities, entityId);
    const entity = entityId === undefined ? undefined : own(hass.states, entityId);
    if (!entityId || (!entry && !entity) || (explicit && !isStopEntity(entry, entity))) {
      const name = firstFilled(device?.name_by_user, device?.name) ?? ref;
      out.push({ ref, entityId, status: 'missing', pending: false, name, data: undefined });
      continue;
    }
    // Des attributs qui ne sont pas un objet : capteur sans état exploitable.
    const attributes = isRecord(entity?.attributes) ? entity.attributes : undefined;
    const data = entity ? parseStop(entity) : undefined;
    const friendly = attributes ? stripSuffix(str(attributes.friendly_name)) : '';
    // Le nom donné par l'utilisateur à l'appareil d'abord, puis celui de
    // l'arrêt publié par l'intégration.
    const name =
      firstFilled(device?.name_by_user, data?.stopName, device?.name, friendly) ?? entityId;
    // `unknown` n'est pas une absence ici : le capteur vaut `unknown` dès
    // qu'aucun départ n'est prévu, et ses attributs restent exploitables.
    const usable =
      entity !== undefined &&
      attributes !== undefined &&
      entity.state !== 'unavailable' &&
      !(ABSENT_STATES.has(entity.state) && !Object.hasOwn(attributes, 'departures'));
    out.push({
      ref,
      entityId,
      status: usable ? 'ok' : 'unavailable',
      pending: entity === undefined,
      name,
      data: usable ? data : undefined,
    });
  }
  return out;
}
