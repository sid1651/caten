import type { GameErrorCode } from '@catan/shared';

export class GameError extends Error {
  constructor(
    public code: GameErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'GameError';
  }
}

export const err = (code: GameErrorCode, message: string): never => {
  throw new GameError(code, message);
};
