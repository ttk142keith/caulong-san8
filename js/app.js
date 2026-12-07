import { HOME, defaultClub, rolesOf, sportsBackend, switchClub, directory } from "./clubs.js";
import { APP, DEMO_MODE } from "./config.js";
import { icon, medal } from "./icons.js";
import { store, isStaff, isMine, matchStatus, pendingMatches, ROLES } from "./store.js";
import { esc, toast, todayISO } from "./util.js";
import { DEFAULT_SCORING } from "./stats.js";
import * as authView from "./views/auth.js";
import * as rankView from "./views/rank.js";
import * as matchesView from "./views/matches.js";
import * as formView from "./views/form.js";
import * as playersView from "./views/players.js";
import * as meView from "./views/me.js";
import * as drawView from "./views/draw.js";

const routes = {
  rank: rankView, matches: matchesView, add: formView, edit: formView,
  players: playersView, player: playersView, me: meView, admin: meView, draw: drawView
};

const $app = document.getElementById("app");
let unsubs = [];
let profileUnsub = null;
let phase = "loading"; // loading | auth | status | app
let base, activeClub, directoryUsers = [], clubs = [], account, clubUnsub, peopleUnsub;
let lastRoute = "";

function parseRoute() {
  const [name, param] = location.hash.replace(/^#\/?/, "").split("/");
  return { name: routes[name] ? name : "rank", param: param ? decodeURIComponent(param) : null };
}
export const go = (hash) => { if (location.hash === hash) render(); else location.hash = hash; };

// --- Giữ nguyên giá trị đang nhập khi giao diện vẽ lại do dữ liệu thay đổi
function snapshotInputs(root) {
  const vals = {};
  root.querySelectorAll("input[name],select[name],textarea[name]").forEach((el) => {
    if (el.type === "checkbox" || el.type === "radio") return;
    vals[el.name] = el.value;
  });
  const a = document.activeElement;
  return { vals, focus: a && root.contains(a) && a.name ? a.name : null };
}
function restoreInputs(root, snap) {
  for (const [n, v] of Object.entries(snap.vals)) {
    const el = root.querySelector(`[name="${CSS.escape(n)}"]`);
    if (el && el.value !== v) el.value = v;
  }
  if (snap.focus) root.querySelector(`[name="${CSS.escape(snap.focus)}"]`)?.focus();
}

// Số việc cần xử lý — Ban quản trị: tài khoản + trận đang chờ duyệt. Thành viên: số trận của mình bị từ chối.
const pendingCount = () => isStaff()
  ? store.users.filter((u) => u.status === "pending").length + pendingMatches().length
  : store.matches.filter((m) => isMine(m) && matchStatus(m) === "rejected").length;

function shell(inner, routeName) {
  const pending = pendingCount();
  const tab = (r, ic, label, extra = "") =>
    `<a href="#/${r}" class="tab ${routeName === r || (r === "players" && routeName === "player") ? "on" : ""}">
      <span class="ic">${icon(ic)}</span><span>${label}</span>${extra}</a>`;
  return `
  <header class="top">
    <div class="brand"><span class="logo">${icon("logo")}</span><span>${esc(activeClub?.name || APP.name)}</span></div>
    <div class="top-right">
      ${DEMO_MODE && !new URLSearchParams(location.search).has("preview") ? `<span class="pill warn" title="Dữ liệu chỉ lưu trên máy này">DEMO</span>` : ""}
      <button class="acct ${routeName === "me" || routeName === "admin" ? "on" : ""}" id="acctBtn" aria-haspopup="menu"
        aria-label="Tài khoản${pending ? `, ${pending} việc cần xử lý` : ""}">${icon("user")}${pending ? `<b class="badge">${pending}</b>` : ""}</button>
    </div>
  </header>
  <main id="view" class="view">${inner}</main>
  <nav class="tabs">
    ${tab("rank", "trophy", "Xếp hạng")}
    ${tab("matches", "list", "Trận đấu")}
    <a href="#/add" class="tab add ${routeName === "add" ? "on" : ""}" aria-label="Nhập trận"><span class="plus">${icon("plus")}</span></a>
    ${tab("players", "users", "VĐV")}
    ${tab("draw", "shuffle", "Bốc thăm")}
  </nav>`;
}

export function render(opts = {}) {
  if (phase === "loading") { $app.innerHTML = `<div class="center-screen"><div class="spinner"></div></div>`; return; }
  if (phase === "auth") { $app.innerHTML = authView.renderAuth(); authView.bindAuth($app); return; }
  if (phase === "status") { $app.innerHTML = authView.renderStatus(); authView.bindStatus($app); return; }

  if (phase === "directory") { directory($app, base, account, clubs, directoryUsers, activeClub); return; }
  if (store.sessionDay && store.sessionDay !== todayISO()) watchSession();
  const r = parseRoute();
  const view = routes[r.name];
  const key = r.name + "/" + (r.param || "");
  const old = document.getElementById("view");
  const snap = old && key === lastRoute && !opts.fresh ? snapshotInputs(old) : null;
  if (key !== lastRoute) view.enter?.(r);
  $app.innerHTML = shell(view.render(r), r.name);
  const el = document.getElementById("view");
  document.getElementById("acctBtn").addEventListener("click", accountMenu);
  view.bind?.(el, r);
  if (snap) restoreInputs(el, snap);
  if (key !== lastRoute) window.scrollTo(0, 0);
  lastRoute = key;
}

// Menu tài khoản (nút người ở góc trên bên phải): Quản trị, Tài khoản, Đăng xuất
function accountMenu() {
  if (document.querySelector(".menu-wrap")) return;
  const p = store.profile || {};
  const staff = isStaff();
  const n = pendingCount();
  const wrap = document.createElement("div");
  wrap.className = "menu-wrap";
  wrap.innerHTML = `<div class="acct-menu" role="menu" aria-label="Tài khoản">
    <div class="acct-head"><div class="avatar">${esc((p.displayName || "?").slice(0, 1).toUpperCase())}</div>
      <div class="grow"><div class="pname">${esc(p.displayName || "")}</div><div class="small muted">@${esc(p.username || "")} · ${ROLES[p.role] || "Thành viên"}</div></div></div>
    ${(account.role === "admin" || clubs.length > 1) ? `<button role="menuitem" data-club-home>${icon("users")}<span>${account.role === "admin" ? "Quản trị toàn hệ thống" : "Chọn server khác"}</span></button>` : ""}
    ${staff ? `<button role="menuitem" data-members>${icon("users")}<span>Thành viên server</span></button>` : ""}
    ${staff ? `<a role="menuitem" href="#/admin">${icon("shield")}<span>Quản trị</span>${n ? `<b class="badge">${n}</b>` : ""}</a>` : ""}
    <a role="menuitem" href="#/me">${icon("user")}<span>${staff ? "Tài khoản, đổi mật khẩu" : "Tài khoản, trận đã gửi"}</span>${!staff && n ? `<b class="badge">${n}</b>` : ""}</a>
    <button type="button" role="menuitem" data-logout>${icon("logout")}<span>Đăng xuất</span></button>
    ${window.APP_VERSION ? `<div class="acct-ver">Phiên bản ${esc(window.APP_VERSION)}</div>` : ""}
  </div>`;
  const close = () => { wrap.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  wrap.addEventListener("click", (e) => {
    if (e.target.closest("[data-club-home]")) { close(); switchClub("home"); return; }
    if (e.target.closest("[data-members]")) { close(); switchClub("members-" + activeClub.id); return; }
    if (e.target.closest("[data-logout]")) { close(); store.backend.logout(); return; }
    if (e.target === wrap || e.target.closest("[role=menuitem]")) close();
  });
  document.addEventListener("keydown", onKey);
  document.body.appendChild(wrap);
  wrap.querySelector("[role=menuitem]")?.focus();
}

function stopData() { unsubs.forEach((u) => u && u()); unsubs = []; sessionUnsub?.(); sessionUnsub = null; }

// Buổi hôm nay (điểm danh + hàng chờ bốc cặp). Qua ngày mới thì tự chuyển sang buổi mới.
// Lỗi ở đây (vd: chưa cập nhật firestore.rules) không làm hỏng phần còn lại của app.
let sessionUnsub = null;
const softErr = (e) => { console.warn(e); store.sessionBlocked = true; render(); };
function watchSession() {
  sessionUnsub?.();
  store.sessionDay = todayISO();
  store.session = null;
  store.sessionBlocked = false;
  sessionUnsub = store.backend.watchDoc("sessions", store.sessionDay, (x) => { store.session = x; render(); }, softErr);
}
function onErr(e) { console.error(e); toast(store.backend.errorText(e), "err"); }

// Lỗi khi tải dữ liệu (vd: quyền chưa kịp cập nhật trên máy chủ) -> tự thử lại vài lần
let retryTimer = null, retries = 0;
function dataErr(e) {
  console.error(e);
  if (retries >= 4) { toast(store.backend.errorText(e), "err"); return; }
  clearTimeout(retryTimer);
  retryTimer = setTimeout(() => { if (phase === "app") { retries++; startData(); } }, 1500 * (retries + 1));
}

function startData() {
  stopData();
  const b = store.backend;
  const ok = () => { retries = 0; };
  unsubs.push(b.watchCol("players", (x) => { ok(); store.players = x; store.loaded.players = true; render(); }, dataErr));
  unsubs.push(b.watchCol("matches", (x) => { ok(); store.matches = x; store.loaded.matches = true; render(); }, dataErr));
  unsubs.push(b.watchDoc("settings", "app", (x) => { store.settings = { minMatches: 5, ...DEFAULT_SCORING, ...(x || {}) }; render(); }, dataErr));
  if (account.role === "admin") unsubs.push(b.watchCol("users", (x) => { store.users = x; render(); }, dataErr));
  // Trình độ VĐV (điểm 1–10): mọi máy đều tải để bốc cặp chia đội cân bằng; chỉ ban quản trị thấy / chỉnh trên giao diện.
  // staff/levels là thang cũ 4 mức, chỉ còn dùng để quy đổi tạm cho người chưa có điểm mới.
  store.skills = {}; store.levels = {};
  unsubs.push(b.watchDoc("staff", "skills", (x) => { store.skills = x || {}; render(); }, softErr));
  unsubs.push(b.watchDoc("staff", "levels", (x) => { store.levels = x || {}; render(); }, softErr));
  watchSession();
}

async function boot() {
  render();
  const mod = DEMO_MODE ? await import("./backend-demo.js") : await import("./backend-firebase.js");
  base = store.backend = mod.backend;
  window.addEventListener("hashchange", render);

  store.backend.onAuth((user) => {
    clubUnsub?.(); peopleUnsub?.(); document.querySelector(".menu-wrap")?.remove();
    directoryUsers = []; clubs = []; activeClub = null; account = null;
    store.backend = base; store.user = user;
    profileUnsub?.(); profileUnsub = null;
    stopData();
    if (!user) {
      const url = new URL(location.href);
      url.searchParams.delete("server"); history.replaceState(null, "", url);
      store.profile = null; phase = "auth"; render(); return; }
    phase = "loading"; render();
    let signature = "", wasApproved = false;
    profileUnsub = store.backend.watchDoc("users", user.uid, async (p) => {
      if (!p) {
        if (store.backend.registering) return; // hồ sơ đang được tạo bởi luồng đăng ký
        // Tài khoản Auth chưa có hồ sơ (vd: lỗi mạng khi đăng ký) -> tạo yêu cầu chờ duyệt
        try { await store.backend.createOwnProfile(user.uid, user.username, user.username); } catch (e) { onErr(e); }
        return;
      }
      // Hồ sơ vừa tạo, máy chủ chưa xác nhận -> chờ, tránh bị từ chối quyền khi tải dữ liệu
      if (p._pending && wasApproved !== true) return;
      account = p;
      const sig = JSON.stringify([p.status,p.role,p.clubs,p.displayName]);
      if (signature === sig) return;
      signature = sig; wasApproved = p.status === "approved";
      stopData(); clubUnsub?.(); peopleUnsub?.();
      const admin = p.role === "admin";
      const roles = rolesOf(p);
      store.profile = p;
      if (!wasApproved) { phase = "status"; render(); return; }
      phase = "loading"; render();
      let started = false;
      const open = rows => {
        const all = [defaultClub, ...rows.filter(g => g.id !== HOME)];
        clubs = all.filter(g => admin || roles[g.id]);
        const requested = new URLSearchParams(location.search).get("server") || "";
        const members = requested.startsWith("members-");
        const id = members ? requested.slice(8) : requested;
        activeClub = clubs.find(g => g.id === id) || (!admin && clubs.length === 1 ? clubs[0] : null);
        const staff = admin || roles[activeClub?.id] === "mod";
        if (!activeClub || (members && staff)) {
          phase = "directory";
          if (!started && (admin || (activeClub && staff))) peopleUnsub = base.watchCol("users", x => { directoryUsers = x; render(); }, onErr);
        } else {
          phase = "app";
          store.clubId = activeClub.id;
          store.backend = sportsBackend(base, activeClub.id);
          store.profile = { ...p, role: admin ? "admin" : staff ? "mod" : "user" };
          if (!started) {
            store.players=[]; store.matches=[]; store.users=[]; store.loaded={players:false,matches:false};
            store.sessionDay=""; store.settings={minMatches:5,...DEFAULT_SCORING}; lastRoute="";
            startData();
          }
        }
        started = true; render();
      };
      clubUnsub = base.watchCol("clubs", open, onErr);
    }, onErr);
  });
}

boot();
