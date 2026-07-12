import type {
  DevCardType,
  PlayerColor,
  ResourceBundle,
  ResourceType,
  TerrainType,
} from './types';

export const RESOURCE_TYPES: ResourceType[] = ['wood', 'brick', 'sheep', 'wheat', 'ore'];

export const TERRAIN_RESOURCE: Record<TerrainType, ResourceType | null> = {
  forest: 'wood',
  hills: 'brick',
  pasture: 'sheep',
  fields: 'wheat',
  mountains: 'ore',
  desert: null,
};

/** Standard base-game tile composition (19 tiles) */
export const TILE_COMPOSITION: TerrainType[] = [
  ...Array<TerrainType>(4).fill('forest'),
  ...Array<TerrainType>(4).fill('fields'),
  ...Array<TerrainType>(4).fill('pasture'),
  ...Array<TerrainType>(3).fill('hills'),
  ...Array<TerrainType>(3).fill('mountains'),
  'desert',
];

/** Standard number tokens (18, desert gets none) */
export const NUMBER_TOKENS: number[] = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];

/** Pips shown under a token — probability weight out of 36 */
export const TOKEN_PIPS: Record<number, number> = {
  2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1,
};

export const PLAYER_COLORS: PlayerColor[] = ['red', 'blue', 'orange', 'white'];

export const COLOR_HEX: Record<PlayerColor, string> = {
  red: '#e2504c',
  blue: '#3b82d6',
  orange: '#f59e2b',
  white: '#e8e4da',
};

export const BUILDING_COSTS: Record<'road' | 'settlement' | 'city' | 'devCard', Partial<ResourceBundle>> = {
  road: { wood: 1, brick: 1 },
  settlement: { wood: 1, brick: 1, sheep: 1, wheat: 1 },
  city: { ore: 3, wheat: 2 },
  devCard: { sheep: 1, wheat: 1, ore: 1 },
};

export const PIECE_LIMITS = { roads: 15, settlements: 5, cities: 4 } as const;

/** 25-card development deck */
export const DEV_DECK_COMPOSITION: Record<DevCardType, number> = {
  knight: 14,
  roadBuilding: 2,
  yearOfPlenty: 2,
  monopoly: 2,
  victoryPoint: 5,
};

/** 9 standard harbors: 4 generic 3:1 + one 2:1 per resource */
export const HARBOR_COMPOSITION: ('generic' | ResourceType)[] = [
  'generic', 'generic', 'generic', 'generic',
  'wood', 'brick', 'sheep', 'wheat', 'ore',
];

export const VICTORY_POINTS_TO_WIN = 10;
export const MIN_LONGEST_ROAD = 5;
export const MIN_LARGEST_ARMY = 3;
export const DISCARD_THRESHOLD = 7;

export const EMPTY_RESOURCES: ResourceBundle = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };

export const emptyResources = (): ResourceBundle => ({ ...EMPTY_RESOURCES });

export const RESOURCE_LABEL: Record<ResourceType, string> = {
  wood: 'Wood',
  brick: 'Brick',
  sheep: 'Sheep',
  wheat: 'Wheat',
  ore: 'Ore',
};

export const TERRAIN_LABEL: Record<TerrainType, string> = {
  forest: 'Forest',
  hills: 'Hills',
  pasture: 'Pasture',
  fields: 'Fields',
  mountains: 'Mountains',
  desert: 'Desert',
};

export const DEV_CARD_LABEL: Record<DevCardType, string> = {
  knight: 'Knight',
  roadBuilding: 'Road Building',
  yearOfPlenty: 'Year of Plenty',
  monopoly: 'Monopoly',
  victoryPoint: 'Victory Point',
};

/** How long a disconnected player's seat is reserved (ms) */
export const RECONNECT_GRACE_MS = 5 * 60 * 1000;
