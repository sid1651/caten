import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { getBoardGraph } from '@catan/shared';
import type { Building, GameMode, Road } from '@catan/shared';
import { BoardScene } from '../three/BoardScene';
import { BoardStage } from '../three/BoardStage';
import { demoBoard } from '../three/demoBoard';
import { Modal } from '../components/ui/primitives';
import { IntroSplash } from '../components/IntroSplash';
import { useAuth } from '../stores/authStore';
import { useGame } from '../stores/gameStore';
import { toast } from '../stores/toastStore';

type Dialog = null | 'create' | 'join';

function useDemoPieces(): { buildings: Building[]; roads: Road[]; colors: Record<string, 'red' | 'blue' | 'orange'> } {
  return useMemo(() => {
    const graph = getBoardGraph();
    const center = graph.tiles.get('tile_q0_r0')!;
    const east = graph.tiles.get('tile_q1_r0')!;
    const north = graph.tiles.get('tile_q1_r-1')!;
    const buildings: Building[] = [
      { vertexId: center.vertices[0], playerId: 'a', kind: 'city' },
      { vertexId: center.vertices[3], playerId: 'b', kind: 'settlement' },
      { vertexId: east.vertices[1], playerId: 'c', kind: 'settlement' },
      { vertexId: north.vertices[2], playerId: 'a', kind: 'settlement' },
    ];
    const roads: Road[] = [
      { edgeId: center.edges[0], playerId: 'a' },
      { edgeId: center.edges[3], playerId: 'b' },
      { edgeId: center.edges[2], playerId: 'b' },
      { edgeId: east.edges[1], playerId: 'c' },
      { edgeId: north.edges[1], playerId: 'a' },
    ];
    return { buildings, roads, colors: { a: 'red', b: 'blue', c: 'orange' } };
  }, []);
}

const FEATURES = [
  {
    title: 'Living 3D Island',
    body: 'Nineteen handcrafted terrain tiles with swaying wheat, grazing sheep and snow-capped peaks — all rendered in real time.',
    icon: 'M12 2l8 4.5v9L12 20l-8-4.5v-9L12 2zm0 2.3L6 7.6v7l6 3.4 6-3.4v-7l-6-3.3z',
  },
  {
    title: 'Realtime Multiplayer',
    body: 'Rooms for exactly 3 or 4 players. Share a code, pick your color and every move syncs instantly for everyone.',
    icon: 'M16 11a4 4 0 10-4-4 4 4 0 004 4zm-8 1a3.5 3.5 0 10-3.5-3.5A3.5 3.5 0 008 12zm0 2c-2.7 0-6 1.3-6 4v2h7v-2a5.6 5.6 0 013-4.9A10.8 10.8 0 008 14zm8-1c-3 0-7 1.5-7 4.5V20h14v-2.5c0-3-4-4.5-7-4.5z',
  },
  {
    title: 'Deep Trading',
    body: 'Offer, counter and negotiate card trades in real time — or work the harbors for 3:1 and 2:1 bank rates.',
    icon: 'M7 4l-5 5 5 5v-3h8V8H7V4zm10 16l5-5-5-5v3H9v3h8v4z',
  },
  {
    title: 'Server-True Rules',
    body: 'Dice, resources, robber and victory are computed on an authoritative server. No client can cheat the island.',
    icon: 'M12 1l9 4v6c0 5.5-3.8 10.7-9 12-5.2-1.3-9-6.5-9-12V5l9-4zm0 2.2L5 6.3v4.7c0 4.5 3 8.8 7 10 4-1.2 7-5.5 7-10V6.3l-7-3.1z',
  },
];

const STEPS = [
  ['Found your first settlements', 'Place two settlements and roads during the opening draft — position is everything.'],
  ['Harvest the island', 'Each dice roll pays out resources to every settlement touching a matching tile.'],
  ['Trade and expand', 'Deal cards with rivals, build roads, settlements and cities, and invest in development cards.'],
  ['Reach ten points', 'Settlements, cities, Longest Road, Largest Army and hidden victory cards carry you to 10 VP.'],
];

export function Landing(): JSX.Element {
  const demo = useMemo(() => demoBoard(11), []);
  const pieces = useDemoPieces();
  const session = useAuth((s) => s.session);
  const login = useAuth((s) => s.login);
  const busy = useAuth((s) => s.busy);
  const createRoom = useGame((s) => s.createRoom);
  const joinRoom = useGame((s) => s.joinRoom);
  const navigate = useNavigate();

  const [dialog, setDialog] = useState<Dialog>(null);
  const [name, setName] = useState(session?.username ?? '');
  const [mode, setMode] = useState<GameMode>(4);
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const ensureSession = async (): Promise<boolean> => {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      toast('error', 'Pick a name with at least 2 characters');
      return false;
    }
    if (session && session.username === trimmed) return true;
    try {
      await login(trimmed);
      return true;
    } catch (e) {
      toast('error', (e as Error).message);
      return false;
    }
  };

  const handleCreate = async (): Promise<void> => {
    if (submitting || !(await ensureSession())) return;
    setSubmitting(true);
    try {
      const room = await createRoom(mode);
      navigate(`/lobby/${room.roomCode}`);
    } catch {
      /* toast already shown */
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoin = async (): Promise<void> => {
    const clean = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(clean)) {
      toast('error', 'Room codes are 6 letters/numbers');
      return;
    }
    if (submitting || !(await ensureSession())) return;
    setSubmitting(true);
    try {
      const room = await joinRoom(clean);
      navigate(`/lobby/${room.roomCode}`);
    } catch {
      /* toast already shown */
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-full">
      <IntroSplash />

      {/* Navbar */}
      <header className="fixed inset-x-0 top-0 z-40">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="glass flex items-center gap-2.5 rounded-2xl px-4 py-2">
            <HexLogo className="h-6 w-6" />
            <span className="font-display text-lg font-semibold tracking-wider gold-text">SETTLERS 3D</span>
          </div>
          <div className="glass flex items-center gap-3 rounded-2xl px-4 py-2">
            {session ? (
              <>
                <span className="text-lg leading-none">{session.avatar}</span>
                <span className="hidden text-sm font-medium text-slate-200 sm:block">{session.username}</span>
              </>
            ) : (
              <span className="text-sm text-slate-400">Guest explorer</span>
            )}
          </div>
        </div>
      </header>

      {/* Hero with cinematic board */}
      <section className="relative h-[92vh] min-h-[560px] w-full overflow-hidden">
        <div className="absolute inset-0">
          <BoardStage cinematic interactive={false}>
            <BoardScene
              board={demo}
              buildings={pieces.buildings}
              roads={pieces.roads}
              colors={pieces.colors}
            />
          </BoardStage>
        </div>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-night-900/60 via-transparent to-night-900" />

        <div className="relative z-10 flex h-full flex-col items-center justify-center px-4 text-center">
          <motion.p
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="mb-3 text-xs font-semibold uppercase tracking-[0.35em] text-gold-400/90 text-shadow"
          >
            An online strategy board game
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.28 }}
            className="font-display text-5xl font-bold leading-tight tracking-wide text-shadow sm:text-7xl"
          >
            <span className="gold-text">Claim the Island.</span>
            <br />
            <span className="text-slate-100">Outbuild Your Rivals.</span>
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.42 }}
            className="mt-5 max-w-xl text-balance text-sm text-slate-300/90 text-shadow sm:text-base"
          >
            Gather wood, brick, sheep, wheat and ore. Trade hard, build smart, and race three or four
            players to ten victory points on a living 3D island.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.56 }}
            className="mt-8 flex flex-col items-center gap-3 sm:flex-row"
          >
            <button type="button" className="btn-gold px-8 py-3 text-base" onClick={() => setDialog('create')}>
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
                <path d="M8 5v14l11-7L8 5z" />
              </svg>
              Play — Create Room
            </button>
            <button type="button" className="btn-ghost px-8 py-3 text-base" onClick={() => setDialog('join')}>
              Join with Code
            </button>
          </motion.div>
        </div>

        <div className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 animate-bounce text-slate-500">
          <svg viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6">
            <path d="M12 16l-6-6h12l-6 6z" />
          </svg>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <h2 className="text-center font-display text-3xl font-semibold gold-text sm:text-4xl">Forged for Strategists</h2>
        <p className="mx-auto mt-3 max-w-lg text-center text-sm text-slate-400">
          A faithful island-settling experience rebuilt as a cinematic multiplayer game — no downloads, no accounts.
        </p>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ delay: i * 0.08 }}
              className="glass-soft rounded-2xl p-6 transition-colors duration-200 hover:border-gold-500/30"
            >
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-gold-500/15 text-gold-400">
                <svg viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6">
                  <path d={f.icon} />
                </svg>
              </div>
              <h3 className="font-display text-lg font-semibold text-slate-100">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{f.body}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* How to play */}
      <section className="mx-auto max-w-4xl px-4 pb-20 sm:px-6">
        <h2 className="text-center font-display text-3xl font-semibold text-slate-100">How to Play</h2>
        <div className="mt-10 space-y-4">
          {STEPS.map(([title, body], i) => (
            <motion.div
              key={title}
              initial={{ opacity: 0, x: -24 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ delay: i * 0.06 }}
              className="glass-soft flex items-start gap-4 rounded-2xl p-5"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-gold-400 to-gold-600 font-display text-sm font-bold text-night-950">
                {i + 1}
              </span>
              <div>
                <h3 className="font-semibold text-slate-100">{title}</h3>
                <p className="mt-1 text-sm text-slate-400">{body}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Multiplayer callout */}
      <section className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
        <div className="glass relative overflow-hidden rounded-3xl p-10 text-center sm:p-14">
          <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-gold-500/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-night-600/40 blur-3xl" />
          <h2 className="font-display text-3xl font-semibold gold-text">Gather Your Table</h2>
          <p className="mx-auto mt-3 max-w-md text-sm text-slate-400">
            Create a 3- or 4-player room, send the code to your friends, and the island appears the moment
            everyone is ready.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button type="button" className="btn-gold px-8 py-3" onClick={() => setDialog('create')}>
              Create a Room
            </button>
            <button type="button" className="btn-ghost px-8 py-3" onClick={() => setDialog('join')}>
              I Have a Code
            </button>
          </div>
        </div>
        <p className="mt-10 text-center text-xs text-slate-600">
          Settlers 3D — a fan-built strategy game inspired by classic island-settling board games.
        </p>
      </section>

      {/* Create room dialog */}
      <Modal open={dialog === 'create'} onClose={() => setDialog(null)}>
        <h3 className="font-display text-xl font-semibold gold-text">Create a Room</h3>
        <p className="mt-1 text-sm text-slate-400">Choose your table size and banner name.</p>
        <label className="mt-5 block text-xs font-semibold uppercase tracking-wider text-slate-400" htmlFor="create-name">
          Your name
        </label>
        <input
          id="create-name"
          className="input mt-1.5"
          placeholder="e.g. Siddharth"
          value={name}
          maxLength={20}
          onChange={(e) => setName(e.target.value)}
        />
        <span className="mt-5 block text-xs font-semibold uppercase tracking-wider text-slate-400">Game mode</span>
        <div className="mt-1.5 grid grid-cols-2 gap-3">
          {([3, 4] as GameMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`cursor-pointer rounded-xl border p-4 text-center transition-all duration-200 ${
                mode === m
                  ? 'border-gold-400 bg-gold-500/10 shadow-glow'
                  : 'border-white/10 bg-white/5 hover:border-white/25'
              }`}
            >
              <span className="font-display text-2xl font-bold text-slate-100">{m}</span>
              <span className="block text-xs text-slate-400">players</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn-gold mt-6 w-full py-3"
          onClick={handleCreate}
          disabled={busy || submitting}
        >
          {submitting ? 'Creating…' : 'Create Room'}
        </button>
      </Modal>

      {/* Join room dialog */}
      <Modal open={dialog === 'join'} onClose={() => setDialog(null)}>
        <h3 className="font-display text-xl font-semibold gold-text">Join a Room</h3>
        <p className="mt-1 text-sm text-slate-400">Enter the 6-character code from your host.</p>
        <label className="mt-5 block text-xs font-semibold uppercase tracking-wider text-slate-400" htmlFor="join-name">
          Your name
        </label>
        <input
          id="join-name"
          className="input mt-1.5"
          placeholder="e.g. Siddharth"
          value={name}
          maxLength={20}
          onChange={(e) => setName(e.target.value)}
        />
        <label className="mt-4 block text-xs font-semibold uppercase tracking-wider text-slate-400" htmlFor="join-code">
          Room code
        </label>
        <input
          id="join-code"
          className="input mt-1.5 text-center font-display text-xl tracking-[0.4em]"
          placeholder="A7K92F"
          value={code}
          maxLength={6}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          onKeyDown={(e) => e.key === 'Enter' && void handleJoin()}
        />
        <button
          type="button"
          className="btn-gold mt-6 w-full py-3"
          onClick={handleJoin}
          disabled={busy || submitting}
        >
          {submitting ? 'Joining…' : 'Join Room'}
        </button>
      </Modal>
    </div>
  );
}

export function HexLogo({ className }: { className?: string }): JSX.Element {
  return (
    <svg viewBox="0 0 100 100" className={className}>
      <polygon points="50,6 90,28 90,72 50,94 10,72 10,28" fill="#cfa84e" />
      <polygon points="50,16 81,33 81,67 50,84 19,67 19,33" fill="#0a0e1c" />
      <polygon points="50,26 72,38 72,62 50,74 28,62 28,38" fill="#cfa84e" />
    </svg>
  );
}
