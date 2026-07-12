export interface GuestSession {
  token: string;
  userId: string;
  username: string;
  avatar: string;
}

const KEY = 'settlers3d.session';

// Identity is tab-scoped (sessionStorage) so several players can share one
// browser; localStorage keeps a fallback so a brand-new tab remembers the
// last used name. Refreshing a tab keeps its seat.
export function loadSession(): GuestSession | null {
  try {
    const raw = sessionStorage.getItem(KEY) ?? localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as GuestSession) : null;
  } catch {
    return null;
  }
}

export function saveSession(s: GuestSession | null): void {
  if (s) {
    sessionStorage.setItem(KEY, JSON.stringify(s));
    localStorage.setItem(KEY, JSON.stringify(s));
  } else {
    sessionStorage.removeItem(KEY);
    localStorage.removeItem(KEY);
  }
}

export async function guestLogin(username: string): Promise<GuestSession> {
  const prior = loadSession();
  // Keep the same userId only when re-using the same name; a new name in a
  // fresh tab becomes a distinct player.
  const reuse = prior && prior.username === username.trim() ? prior : null;
  const res = await fetch('/api/auth/guest', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(reuse ? { Authorization: `Bearer ${reuse.token}` } : {}),
    },
    body: JSON.stringify({ username }),
  });
  const json = (await res.json()) as
    | { success: true; data: GuestSession }
    | { success: false; message: string };
  if (!json.success) throw new Error(json.message);
  saveSession(json.data);
  return json.data;
}

export async function roomExists(code: string): Promise<boolean> {
  const res = await fetch(`/api/rooms/${encodeURIComponent(code)}`);
  return res.ok;
}
