const num = (v: string | undefined, fallback: number): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

export const env = {
  port: num(process.env.PORT, 4000),
  clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
  /** Optional — the game runs fully in memory without MongoDB */
  mongoUri: process.env.MONGODB_URI ?? '',
  jwtSecret: process.env.JWT_SECRET ?? 'dev-only-secret-change-in-production',
  nodeEnv: process.env.NODE_ENV ?? 'development',
};

if (env.nodeEnv === 'production' && env.jwtSecret === 'dev-only-secret-change-in-production') {
  throw new Error('JWT_SECRET must be set in production');
}
