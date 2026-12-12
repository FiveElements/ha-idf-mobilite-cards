import { describe, expect, it } from 'vitest';
import { IdfMobiliteBoardCard } from '../src/cards/board';
import { IdfMobiliteCollectCard } from '../src/cards/collect';
import { IdfMobiliteLeaveCard } from '../src/cards/leave';
import { IdfMobiliteNetworkCard } from '../src/cards/network';
import { IdfMobiliteNextCard } from '../src/cards/next';
import { IdfMobiliteTrafficCard } from '../src/cards/traffic';
import type { HaFormSchema } from '../src/core/ha-types';

const flatten = (schema: HaFormSchema[]): HaFormSchema[] =>
  schema.flatMap((s) => (s.schema ? flatten(s.schema) : [s]));

describe('éditeur visuel', () => {
  it.each([
    ['tableau', IdfMobiliteBoardCard],
    ['tuile', IdfMobiliteNextCard],
    ['trafic', IdfMobiliteTrafficCard],
    ['collecte', IdfMobiliteCollectCard],
    ['partir maintenant', IdfMobiliteLeaveCard],
    ['info trafic réseau', IdfMobiliteNetworkCard],
  ] as const)('%s : chaque champ a un libellé du catalogue', (_name, card) => {
    const form = card.getConfigForm();
    for (const field of flatten(form.schema)) {
      expect(form.computeLabel(field), field.name).not.toBe(field.name);
    }
  });

  it('les options des listes déroulantes ont un libellé', () => {
    const form = IdfMobiliteBoardCard.getConfigForm();
    // Les options sont relues par sérialisation : le sélecteur n'est pas typé.
    const labels = [...JSON.stringify(form.schema).matchAll(/"label":"([^"]*)"/g)].map((m) => m[1]);
    expect(labels).toHaveLength(5);
    for (const label of labels) expect(label).not.toMatch(/^editor\./);
  });
});
