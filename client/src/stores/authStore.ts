import { create } from 'zustand';
import { guestLogin, loadSession, saveSession, type GuestSession } from '../services/api';
import { resetSocket } from '../socket/socket';

interface AuthState {
  session: GuestSession | null;
  busy: boolean;
  login: (username: string) => Promise<GuestSession>;
  logout: () => void;
}

export const useAuth = create<AuthState>((set) => ({
  session: loadSession(),
  busy: false,
  login: async (username: string) => {
    set({ busy: true });
    try {
      const session = await guestLogin(username);
      resetSocket(); // pick up the new token on next connect
      set({ session });
      return session;
    } finally {
      set({ busy: false });
    }
  },
  logout: () => {
    saveSession(null);
    resetSocket();
    set({ session: null });
  },
}));
