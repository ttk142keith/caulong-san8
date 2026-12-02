import { APP, DEMO_MODE } from "./config.js";
import { icon, medal } from "./icons.js";
import { store, isStaff, isMine, matchStatus, pendingMatches } from "./store.js";
import { esc, toast } from "./util.js";
import { DEFAULT_SCORING } from "./stats.js";
import * as authView from "./views/auth.js";
import * as rankView from "./views/rank.js";
import * as matchesView from "./views/matches.js";
import * as formView from "./views/form.js";
import * as playersView from "./views/players.js";
import * as meView from "./views/me.js";

const routes = {
  rank: rankView, matches: matchesView, add: formView, edit: formView,
  players: playersView, player: playersView, me: meView, admin: meView
};

const $app = document.getElementById("app");
let unsubs = [];
let profileUnsub = null;
let phase = "loading"; // loading | auth | status | app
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

function shell(inner, routeName) {
  // Ban quản trị: tài khoản + trận đang chờ duyệt. Thành viên: số trận của mình bị từ chối.
  const pending = isStaff()
    ? store.users.filter((u) => u.status === "pending").length + pendingMatches().length
    : store.matches.filter((m) => isMine(m) && matchStatus(m) === "rejected").length;
  const tab = (r, ic, label, extra = "") =>
    `<a href="#/${r}" class="tab ${routeName === r || (r === "players" && routeName === "player") || (r === "me" && routeName === "admin") ? "on" : ""}">
      <span class="ic">${icon(ic)}</span><span>${label}</span>${extra}</a>`;
  return `
  <header class="top">
    <div class="brand"><span class="logo">${icon("logo")}</span><span>${esc(APP.name)}</span></div>
    ${DEMO_MODE && !new URLSearchParams(location.search).has("preview") ? `<span class="pill warn" title="Dữ liệu chỉ lưu trên máy này">DEMO</span>` : ""}
  </header>
  <main id="view" class="view">${inner}</main>
  <nav class="tabs">
    ${tab("rank", "trophy", "Xếp hạng")}
    ${tab("matches", "list", "Trận đấu")}
    <a href="#/add" class="tab add ${routeName === "add" ? "on" : ""}" aria-label="Nhập trận"><span class="plus">${icon("plus")}</span></a>
    ${tab("players", "users", "VĐV")}
    ${tab("me", isStaff() ? "shield" : "user", isStaff() ? "Quản trị" : "Tôi", pending ? `<b class="badge">${pending}</b>` : "")}
  </nav>`;
}

export function render(opts = {}) {
  if (phase === "loading") { $app.innerHTML = `<div class="center-screen"><div class="spinner"></div></div>`; return; }
  if (phase === "auth") { $app.innerHTML = authView.renderAuth(); authView.bindAuth($app); return; }
  if (phase === "status") { $app.innerHTML = authView.renderStatus(); authView.bindStatus($app); return; }

  const r = parseRoute();
  const view = routes[r.name];
  const key = r.name + "/" + (r.param || "");
  const old = document.getElementById("view");
  const snap = old && key === lastRoute && !opts.fresh ? snapshotInputs(old) : null;
  if (key !== lastRoute) view.enter?.(r);
  $app.innerHTML = shell(view.render(r), r.name);
  const el = document.getElementById("view");
  view.bind?.(el, r);
  if (snap) restoreInputs(el, snap);
  if (key !== lastRoute) window.scrollTo(0, 0);
  lastRoute = key;
}

function stopData() { unsubs.forEach((u) => u && u()); unsubs = []; }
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
  if (isStaff()) unsubs.push(b.watchCol("users", (x) => { store.users = x; render(); }, dataErr));
}

async function boot() {
  render();
  const mod = DEMO_MODE ? await import("./backend-demo.js") : await import("./backend-firebase.js");
  store.backend = mod.backend;
  window.addEventListener("hashchange", render);

  store.backend.onAuth((user) => {
    store.user = user;
    profileUnsub?.(); profileUnsub = null;
    stopData();
    if (!user) { store.profile = null; phase = "auth"; render(); return; }
    phase = "loading"; render();
    let wasAdmin = null, wasApproved = null;
    profileUnsub = store.backend.watchDoc("users", user.uid, async (p) => {
      if (!p) {
        if (store.backend.registering) return; // hồ sơ đang được tạo bởi luồng đăng ký
        // Tài khoản Auth chưa có hồ sơ (vd: lỗi mạng khi đăng ký) -> tạo yêu cầu chờ duyệt
        try { await store.backend.createOwnProfile(user.uid, user.username, user.username); } catch (e) { onErr(e); }
        return;
      }
      // Hồ sơ vừa tạo, máy chủ chưa xác nhận -> chờ, tránh bị từ chối quyền khi tải dữ liệu
      if (p._pending && wasApproved !== true) return;
      store.profile = p;
      const approved = p.status === "approved";
      phase = approved ? "app" : "status";
      if (approved && (wasApproved !== true || wasAdmin !== isStaff())) startData();
      if (!approved) stopData();
      wasAdmin = isStaff(); wasApproved = approved;
      render();
    }, onErr);
  });
}

boot();
