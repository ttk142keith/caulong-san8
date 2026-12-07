// Backend DEMO: lưu toàn bộ dữ liệu trong localStorage của trình duyệt.
// Chỉ dùng để xem thử giao diện trước khi cấu hình Firebase.
import { APP } from "./config.js";
import { SEED_MATCHES } from "./seed-data.js";

const KEY = "san8-demo-v2"; // v2: thêm trận mẫu chờ duyệt / bị từ chối
const SESSION = "san8-demo-session";
const listeners = new Set();
const authListeners = new Set();
const rid = () => Math.random().toString(36).slice(2, 12);

function seed() {
  const s = { users: {}, players: {}, matches: {}, settings: { app: { id: "app", minMatches: 5, ptsWin: 3, ptsLoss: 1, bonus1At: 5, bonus1: 1, bonus2At: 10, bonus2: 2 } } };
  const now = Date.now();
  const mk = (username, password, displayName, role, status) => {
    const uid = "u_" + username;
    s.users[uid] = { username, displayName, role, status, createdAt: now, _pw: password };
  };
  mk("admin", "admin123", "Quản trị", "admin", "approved");
  mk("qtv", "qtv123", "Quản trị viên", "mod", "approved");
  mk("demo", "demo123", "Người xem", "user", "approved");
  mk("khach", "khach123", "Khách mới", "user", "pending");
  const byName = {};
  for (const m of SEED_MATCHES)
    for (const n of [...m.teamA, ...m.teamB])
      if (n && !byName[n]) { const id = "p_" + rid(); byName[n] = id; s.players[id] = { name: n, active: true, createdAt: now }; }
  SEED_MATCHES.forEach((m, i) => {
    s.matches["m_" + rid()] = {
      date: m.date, round: m.round, a: m.teamA.map((n) => byName[n]), b: m.teamB.map((n) => byName[n]),
      sets: m.sets, bestOf: 1, note: m.note, status: "approved", createdBy: "u_admin", createdByName: "Excel", createdAt: now - 1e9 + i
    };
  });
  // Trận mẫu do thành viên "demo" gửi: 2 trận chờ duyệt, 1 trận bị từ chối
  const names = Object.keys(byName);
  const lastDate = SEED_MATCHES.reduce((d, m) => (m.date > d ? m.date : d), "");
  const lastRound = Math.max(...SEED_MATCHES.filter((m) => m.date === lastDate).map((m) => m.round));
  const sent = (k, a, b, sets, extra) => {
    s.matches["m_demo" + k] = {
      date: lastDate, round: lastRound + 1, bestOf: sets.length > 1 ? 3 : 1,
      a: a.map((i) => byName[names[i]]), b: b.map((i) => byName[names[i]]), sets, note: "",
      createdBy: "u_demo", createdByName: "Người xem", createdAt: now - 6e5 + k * 6e4, ...extra
    };
  };
  sent(1, [0, 1], [2, 3], [{ a: 21, b: 18 }], { status: "pending" });
  sent(2, [4, 5], [6, 7], [{ a: 19, b: 21 }, { a: 21, b: 15 }, { a: 21, b: 17 }], { status: "pending" });
  sent(3, [0], [1], [{ a: 21, b: 2 }], { status: "rejected", reviewNote: "Tỷ số không đúng, nhập lại giúp", reviewedBy: "u_admin", reviewedByName: "Quản trị" });
  return s;
}

function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) return JSON.parse(raw); } catch {}
  const s = seed(); save(s); return s;
}
let state = load();
function save(s = state) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} }
function emit() { save(); for (const l of [...listeners]) if (listeners.has(l)) l(); }
// ?as=admin | demo | khach | none : chỉ dùng cho trang xem trước thiết kế
const AS = new URLSearchParams(location.search).get("as");
function currentUid() {
  if (AS) return AS === "none" ? null : "u_" + AS;
  try { return localStorage.getItem(SESSION); } catch { return null; }
}
function setSession(uid) { try { uid ? localStorage.setItem(SESSION, uid) : localStorage.removeItem(SESSION); } catch {} }
function emitAuth() {
  const uid = currentUid(); const u = uid && state.users[uid];
  for (const cb of authListeners) cb(u ? { uid, username: u.username } : null);
}
const err = (code, message) => Object.assign(new Error(message), { code });
const pub = (col, id) => { const d = state[col]?.[id]; if (!d) return null; const { _pw, ...rest } = d; return { id, ...rest }; };
const delay = () => new Promise((r) => setTimeout(r, 120));

function patchFields(old, fields) {
  const result = { ...old };
  for (const [key,value] of Object.entries(fields)) {
    if(key.startsWith("clubs.")) result.clubs = { ...result.clubs, [key.slice(6)]:value };
    else result[key]=value;
  }
  return result;
}

export const backend = {
  mode: "demo",
  errorText: (e) => e?.message || String(e),
  resetDemo() { state = seed(); emit(); },

  onAuth(cb) { authListeners.add(cb); setTimeout(() => emitAuth(), 0); return () => authListeners.delete(cb); },
  async login(username, password) {
    await delay();
    const u = username.trim().toLowerCase();
    const uid = Object.keys(state.users).find((k) => state.users[k].username === u);
    if (!uid || state.users[uid]._pw !== password) throw err("auth", "Sai tên đăng nhập hoặc mật khẩu");
    setSession(uid); emitAuth();
  },
  async register(username, password, displayName) {
    await delay();
    const u = username.trim().toLowerCase();
    if (Object.values(state.users).some((x) => x.username === u)) throw err("dup", "Tên đăng nhập đã có người dùng");
    if (password.length < 6) throw err("weak", "Mật khẩu tối thiểu 6 ký tự");
    const uid = "u_" + rid();
    const isBoot = u === APP.bootstrapAdmin;
    state.users[uid] = { username: u, displayName: displayName || u, role: isBoot ? "admin" : "user", status: isBoot ? "approved" : "pending", createdAt: Date.now(), _pw: password };
    emit(); setSession(uid); emitAuth();
  },
  async createOwnProfile(uid, username, displayName) {
    state.users[uid] = { ...(state.users[uid] || {}), username, displayName, role: "user", status: "pending", createdAt: Date.now() };
    emit();
  },
  async logout() { setSession(null); emitAuth(); },
  async changePassword(oldPw, newPw) {
    const u = state.users[currentUid()];
    if (!u || u._pw !== oldPw) throw err("auth", "Mật khẩu hiện tại không đúng");
    if (newPw.length < 6) throw err("weak", "Mật khẩu tối thiểu 6 ký tự");
    u._pw = newPw; emit();
  },
  async adminCreateUser({ username, password, displayName, role, clubs }) {
    const u = username.trim().toLowerCase();
    if (Object.values(state.users).some((x) => x.username === u)) throw err("dup", "Tên đăng nhập đã có người dùng");
    if (password.length < 6) throw err("weak", "Mật khẩu tối thiểu 6 ký tự");
    state.users["u_" + rid()] = { username: u, displayName: displayName || u, role: role || "user", clubs, status: "approved", createdAt: Date.now(), createdBy: currentUid(), _pw: password };
    emit();
  },

  async saveClubRoles(changes,club) {
    if (club && state.clubs?.[club.id]) throw Error("Tên server đã có.");
    const ops=changes.map(c=>({type:"update",col:"users",id:c.uid,data:c.patch(state.users[c.uid])}));
    if (club) ops.unshift({type:"set",col:"clubs",id:club.id,data:{name:club.name,place:club.place}});
    await this.batch(ops);
  },
  watchDoc(col, id, cb) {
    const f = () => cb(pub(col, id));
    listeners.add(f); const timer = setTimeout(f, 0); return () => { clearTimeout(timer); listeners.delete(f); };
  },
  watchCol(col, cb) {
    const f = () => cb(Object.keys(state[col] || {}).map((id) => pub(col, id)));
    listeners.add(f); const timer = setTimeout(f, 0); return () => { clearTimeout(timer); listeners.delete(f); };
  },
  newId() { return rid(); },
  async add(col, data) { const id = rid(); (state[col] ??= {})[id] = { ...data, createdAt: Date.now() }; emit(); return id; },
  async set(col, id, data) { const c = (state[col] ??= {}); c[id] = { ...(c[id] || {}), ...data }; emit(); },
  async update(col, id, patch) {
    if (!state[col]?.[id]) throw err("nf", "Không tìm thấy dữ liệu");
    state[col][id] = { ...patchFields(state[col][id], patch), updatedAt: Date.now() }; emit();
  },
  async remove(col, id) { if (state[col]) delete state[col][id]; emit(); },
  async transact(col, id, fn) {
    await delay();
    const next = fn(pub(col, id));
    if (next) { const c = (state[col] ??= {}); c[id] = { ...(c[id] || {}), ...next }; emit(); }
    return next;
  },
  async batch(ops) {
    for (const op of ops) {
      state[op.col] ??= {};
      if (op.type === "set") state[op.col][op.id] = { ...op.data, createdAt: Date.now() };
      else if (op.type === "update") state[op.col][op.id] = { ...patchFields(state[op.col][op.id], op.data), updatedAt: Date.now() };
      else delete state[op.col][op.id];
    }
    emit();
  }
};
