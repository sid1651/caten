import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import { env } from './config/env';
import { authRouter } from './routes/auth';
import { connectMongo } from './services/persistence';
import { registerSockets } from './socket/index';
import { roomManager } from './services/rooms';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function main(): Promise<void> {
  const app = express();
  app.use(cors({ origin: env.clientOrigin }));
  app.use(express.json({ limit: '50kb' }));

  app.use('/api/auth', authRouter);
  app.get('/api/health', (_req, res) => {
    res.json({ success: true, data: { status: 'ok', uptime: process.uptime() } });
  });
  // Lightweight room existence probe for a friendlier join screen
  app.get('/api/rooms/:code', (req, res) => {
    const room = roomManager.get(String(req.params.code));
    if (!room) {
      res.status(404).json({ success: false, code: 'ROOM_NOT_FOUND', message: 'Room not found' });
      return;
    }
    res.json({ success: true, data: room.view() });
  });

  if (env.nodeEnv === 'production') {
    const clientDist = path.resolve(__dirname, '../../client/dist');
    app.use(express.static(clientDist));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const io = new Server(server, {
    cors: { origin: env.clientOrigin },
    pingInterval: 10000,
    pingTimeout: 8000,
  });

  registerSockets(io);
  await connectMongo();

  server.listen(env.port, () => {
    console.log(`[server] listening on http://localhost:${env.port}`);
  });
}

void main();
