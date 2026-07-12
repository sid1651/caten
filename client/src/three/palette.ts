import type { PlayerColor, TerrainType } from '@catan/shared';

export const TERRAIN_TOP: Record<TerrainType, string> = {
  forest: '#2d6a3f',
  hills: '#b0603a',
  pasture: '#7cb356',
  fields: '#d9b44a',
  mountains: '#8d939e',
  desert: '#dcc084',
};

export const TERRAIN_SIDE: Record<TerrainType, string> = {
  forest: '#4a3b28',
  hills: '#5a3a28',
  pasture: '#4a3b28',
  fields: '#5c4a2a',
  mountains: '#3f4550',
  desert: '#8a7548',
};

export const PLAYER_COLOR_HEX: Record<PlayerColor, string> = {
  red: '#d84a45',
  blue: '#3f7fd2',
  orange: '#ef9427',
  white: '#e8e4da',
};

export const WATER_COLOR = '#173d5c';
export const SAND_COLOR = '#c9ae74';
