import { RESOURCE_TYPES, emptyResources } from '@catan/shared';
import type { ResourceBundle, ResourceType } from '@catan/shared';

export const totalOf = (b: ResourceBundle): number =>
  RESOURCE_TYPES.reduce((sum, r) => sum + b[r], 0);

export const canAfford = (hand: ResourceBundle, cost: Partial<ResourceBundle>): boolean =>
  RESOURCE_TYPES.every((r) => hand[r] >= (cost[r] ?? 0));

export const addResources = (hand: ResourceBundle, delta: Partial<ResourceBundle>): void => {
  for (const r of RESOURCE_TYPES) hand[r] += delta[r] ?? 0;
};

export const subtractResources = (hand: ResourceBundle, delta: Partial<ResourceBundle>): void => {
  for (const r of RESOURCE_TYPES) hand[r] -= delta[r] ?? 0;
};

export const isSubset = (sub: ResourceBundle, of: ResourceBundle): boolean =>
  RESOURCE_TYPES.every((r) => sub[r] <= of[r]);

export const cloneBundle = (b: ResourceBundle): ResourceBundle => ({ ...b });

/** Flatten a bundle into a list of resource types, one entry per card */
export const bundleToCards = (b: ResourceBundle): ResourceType[] => {
  const cards: ResourceType[] = [];
  for (const r of RESOURCE_TYPES) for (let i = 0; i < b[r]; i++) cards.push(r);
  return cards;
};

export const describeBundle = (b: ResourceBundle): string =>
  RESOURCE_TYPES.filter((r) => b[r] > 0)
    .map((r) => `${b[r]} ${r}`)
    .join(', ') || 'nothing';

export { emptyResources };
