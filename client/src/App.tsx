import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Landing } from './pages/Landing';
import { LobbyPage } from './pages/LobbyPage';
import { GamePage } from './pages/GamePage';
import { ToastStack } from './components/ui/primitives';
import { useAuth } from './stores/authStore';
import { useGame } from './stores/gameStore';

export default function App(): JSX.Element {
  const session = useAuth((s) => s.session);
  const room = useGame((s) => s.room);
  const init = useGame((s) => s.init);
  const navigate = useNavigate();
  const location = useLocation();

  // Connect the socket as soon as we have an identity
  useEffect(() => {
    if (session) init();
  }, [session, init]);

  // Route follows the authoritative room state
  useEffect(() => {
    if (!room) return;
    if (location.pathname === '/') return;
    const inGamePath = `/game/${room.roomCode}`;
    const lobbyPath = `/lobby/${room.roomCode}`;
    if ((room.status === 'in-game' || room.status === 'finished') && location.pathname !== inGamePath) {
      navigate(inGamePath);
    } else if (room.status === 'lobby' && location.pathname !== lobbyPath) {
      navigate(lobbyPath);
    }
  }, [room, navigate, location.pathname]);

  return (
    <>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/lobby/:code" element={<LobbyPage />} />
        <Route path="/game/:code" element={<GamePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <ToastStack />
    </>
  );
}
