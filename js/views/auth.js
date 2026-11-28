import { APP, DEMO_MODE } from "../config.js";
import { store } from "../store.js";
import { esc, toast } from "../util.js";

let mode = "login";
let busy = false;
const USER_RE = /^[a-z0-9._-]{3,20}$/;

export function renderAuth() {
  const reg = mode === "register";
  return `
  <div class="auth">
    <div class="auth-hero">
      <div class="logo-big">🏸</div>
      <h1>${esc(APP.name)}</h1>
      <p class="muted">Ghi điểm · Xếp hạng · Thống kê</p>
    </div>
    <div class="card">
      <div class="seg">
        <button type="button" data-mode="login" class="${!reg ? "on" : ""}">Đăng nhập</button>
        <button type="button" data-mode="register" class="${reg ? "on" : ""}">Đăng ký</button>
      </div>
      <form id="authForm" class="stack" autocomplete="on">
        ${reg ? `<label class="field"><span>Tên hiển thị</span><input name="displayName" required maxlength="40" placeholder="VD: Toàn"></label>` : ""}
        <label class="field"><span>Tên đăng nhập</span>
          <input name="username" required autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="username" placeholder="viết liền, không dấu">
        </label>
        <label class="field"><span>Mật khẩu</span><input name="password" type="password" required minlength="6" autocomplete="${reg ? "new-password" : "current-password"}"></label>
        ${reg ? `<label class="field"><span>Nhập lại mật khẩu</span><input name="password2" type="password" required minlength="6" autocomplete="new-password"></label>` : ""}
        <button class="btn primary block" ${busy ? "disabled" : ""}>${busy ? "Đang xử lý…" : reg ? "Gửi đăng ký" : "Đăng nhập"}</button>
        ${reg ? `<p class="hint">Sau khi đăng ký, tài khoản cần được <b>admin duyệt</b> mới sử dụng được.</p>` : ""}
      </form>
    </div>
    ${DEMO_MODE ? `<div class="card demo-note"><b>Chế độ DEMO</b> — chưa cấu hình Firebase, dữ liệu chỉ lưu trên máy này.<br>
      Thử: <code>admin</code> / <code>admin123</code> (quản trị) · <code>demo</code> / <code>demo123</code> (người xem)</div>` : ""}
  </div>`;
}

export function bindAuth(root) {
  root.querySelectorAll("[data-mode]").forEach((b) =>
    b.addEventListener("click", () => { mode = b.dataset.mode; root.innerHTML = renderAuth(); bindAuth(root); }));
  const form = root.querySelector("#authForm");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const username = (f.username || "").trim().toLowerCase();
    if (!USER_RE.test(username)) return toast("Tên đăng nhập 3–20 ký tự: chữ thường không dấu, số, dấu . _ -", "err");
    if (mode === "register" && f.password !== f.password2) return toast("Mật khẩu nhập lại không khớp", "err");
    busy = true; refresh(root, f);
    try {
      if (mode === "login") await store.backend.login(username, f.password);
      else { await store.backend.register(username, f.password, (f.displayName || "").trim()); mode = "login"; toast("Đã gửi đăng ký, chờ admin duyệt"); }
    } catch (err) {
      toast(store.backend.errorText(err), "err");
    } finally {
      busy = false;
      if (document.getElementById("authForm")) refresh(root, f);
    }
  });
}

function refresh(root, values) {
  root.innerHTML = renderAuth(); bindAuth(root);
  const form = root.querySelector("#authForm");
  for (const [k, v] of Object.entries(values)) if (form[k]) form[k].value = v;
}

export function renderStatus() {
  const p = store.profile || {};
  const map = {
    pending: ["⏳", "Đang chờ duyệt", "Yêu cầu đăng ký của bạn đã được gửi. Vui lòng chờ admin duyệt — trang sẽ tự chuyển khi được duyệt."],
    rejected: ["⛔", "Đăng ký bị từ chối", "Yêu cầu đăng ký đã bị admin từ chối. Liên hệ admin nếu có nhầm lẫn."],
    disabled: ["🔒", "Tài khoản đã bị khóa", "Tài khoản tạm thời bị khóa. Liên hệ admin để mở lại."]
  };
  const [icon, title, text] = map[p.status] || map.pending;
  return `<div class="auth"><div class="card center">
    <div class="logo-big">${icon}</div>
    <h2>${title}</h2>
    <p class="muted">${text}</p>
    <p>Tài khoản: <b>${esc(p.displayName || "")}</b> (@${esc(p.username || store.user?.username || "")})</p>
    <button class="btn ghost" id="logoutBtn">Đăng xuất</button>
  </div></div>`;
}
export function bindStatus(root) {
  root.querySelector("#logoutBtn").addEventListener("click", () => store.backend.logout());
}
