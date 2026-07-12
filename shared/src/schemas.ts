import { z } from 'zod';

// Zod schemas used by the server to validate every client payload before it
// touches the game engine.

export const resourceTypeSchema = z.enum(['wood', 'brick', 'sheep', 'wheat', 'ore']);
export const playerColorSchema = z.enum(['red', 'blue', 'orange', 'white']);
export const gameModeSchema = z.union([z.literal(3), z.literal(4)]);

export const resourceBundleSchema = z.object({
  wood: z.number().int().min(0).max(50),
  brick: z.number().int().min(0).max(50),
  sheep: z.number().int().min(0).max(50),
  wheat: z.number().int().min(0).max(50),
  ore: z.number().int().min(0).max(50),
});

const idSchema = z.string().min(1).max(64).regex(/^[\w:-]+$/);
export const roomCodeSchema = z.string().regex(/^[A-Z0-9]{6}$/);

export const createRoomSchema = z.object({ mode: gameModeSchema });
export const joinRoomSchema = z.object({ roomCode: roomCodeSchema });
export const selectColorSchema = z.object({ color: playerColorSchema });
export const readySchema = z.object({ ready: z.boolean() });

export const vertexActionSchema = z.object({ vertexId: idSchema });
export const edgeActionSchema = z.object({ edgeId: idSchema });
export const tileActionSchema = z.object({ tileId: idSchema });
export const stealSchema = z.object({ targetPlayerId: idSchema });
export const discardSchema = z.object({ resources: resourceBundleSchema });

export const createTradeSchema = z.object({
  give: resourceBundleSchema,
  want: resourceBundleSchema,
  toPlayerId: idSchema.nullable(),
});
export const tradeIdSchema = z.object({ tradeId: idSchema });
export const counterTradeSchema = z.object({
  tradeId: idSchema,
  give: resourceBundleSchema,
  want: resourceBundleSchema,
});
export const bankTradeSchema = z.object({
  give: resourceTypeSchema,
  want: resourceTypeSchema,
});

export const playDevCardSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('knight') }),
  z.object({ type: z.literal('roadBuilding') }),
  z.object({
    type: z.literal('yearOfPlenty'),
    resources: z.tuple([resourceTypeSchema, resourceTypeSchema]),
  }),
  z.object({ type: z.literal('monopoly'), resource: resourceTypeSchema }),
]);

export const usernameSchema = z
  .string()
  .trim()
  .min(2)
  .max(20)
  .regex(/^[\p{L}\p{N} _.-]+$/u, 'Username contains invalid characters');

export const guestAuthSchema = z.object({
  username: usernameSchema,
  avatar: z.string().max(8).optional(),
});
