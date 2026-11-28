import { APP } from "./config.js";
import { viCompare } from "./util.js";

export const store = {
  backend: null,
  user: null,        // { uid, username }
  profile: null,     // users/{uid}
  players: [],
  matches: [],
  users: [],
  settings: { minMatches: 5 },
  loaded: { players: false, matches: false }
};

export const isAdmin = () => store.profile?.role === "admin" && store.profile?.status === "approved";

export function playersById() {
  const m = new Map();
  for (const p of store.players) m.set(p.id, p);
  return m;
}
export function pname(pid, map = playersById()) {
  return map.get(pid)?.name || "(đã xóa)";
}
export const sortedPlayers = (onlyActive = false) =>
  store.players.filter((p) => !onlyActive || p.active !== false).sort((a, b) => viCompare(a.name, b.name));

export function canEditMatch(m) {
  if (isAdmin()) return true;
  if (m.createdBy !== store.user?.uid) return false;
  return Date.now() - (m.createdAt || 0) < APP.selfEditMinutes * 60 * 1000;
}
