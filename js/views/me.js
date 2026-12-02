import { DEMO_MODE } from "../config.js";
import { icon, medal } from "../icons.js";
import { store, isStaff, isMine, matchStatus, playersById, ROLES } from "../store.js";
import { esc, toast, promptBox, pwField, fmtDate } from "../util.js";
import { renderAdmin, bindAdmin } from "./admin.js";
import { matchCard } from "./common.js";

// Trận thành viên đã gửi nhưng chưa được tính: đang chờ duyệt hoặc bị từ chối
function mySubmissions() {
  const list = store.matches.filter((m) => isMine(m) && matchStatus(m) !== "approved")
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  if (!list.length) return "";
  const map = playersById();
  return `<h2 class="h">Trận bạn đã gửi</h2>
  <p class="hint">Chưa tính vào bảng xếp hạng cho tới khi được duyệt. Chạm ${icon("pencil")} để sửa, gửi lại hoặc rút lại.</p>
  <div class="stack-s">${list.map((m) => `<div class="small muted">${fmtDate(m.date, true)}</div>${matchCard(m, map)}`).join("")}</div>`;
}

// #/admin: trang Quản trị (chỉ ban quản trị). #/me: trang Tài khoản (mở từ nút người ở góc trên bên phải).
const adminPage = (r) => r?.name === "admin" && isStaff();

export function render(r) {
  if (adminPage(r)) return renderAdmin();
  const p = store.profile || {};
  return `
  ${mySubmissions()}
  <h2 class="h">Tài khoản</h2>
  <div class="card hero">
    <div class="avatar lg">${esc((p.displayName || "?").slice(0, 1).toUpperCase())}</div>
    <div class="grow">
      <div class="pname">${esc(p.displayName || "")}</div>
      <div class="small muted">@${esc(p.username || "")} · ${ROLES[p.role] || "Thành viên"}</div>
    </div>
    <button class="icon-btn" id="editName" aria-label="Đổi tên hiển thị">${icon("pencil")}</button>
  </div>
  <form class="card stack-s" id="pwForm">
    <b class="row gap center-y">${icon("key")} Đổi mật khẩu</b>
    ${pwField("old", "Mật khẩu hiện tại", "current-password")}
    ${pwField("new1", "Mật khẩu mới", "new-password")}
    ${pwField("new2", "Nhập lại mật khẩu mới", "new-password")}
    <button class="btn">Cập nhật mật khẩu</button>
  </form>
  <button class="btn ghost block" id="logout">${icon("logout")} Đăng xuất</button>
  ${DEMO_MODE ? `<button class="btn ghost block small" id="resetDemo">Khôi phục dữ liệu demo ban đầu</button>` : ""}
  <p class="hint center">Quên mật khẩu? Liên hệ admin để được cấp lại tài khoản.</p>`;
}

export function bind(el, r) {
  if (adminPage(r)) return bindAdmin(el);
  el.querySelector("#logout").addEventListener("click", () => store.backend.logout());
  el.querySelector("#resetDemo")?.addEventListener("click", () => { store.backend.resetDemo(); toast("Đã khôi phục dữ liệu demo"); });
  el.querySelector("#editName").addEventListener("click", async () => {
    const n = await promptBox("Tên hiển thị", store.profile?.displayName || "");
    if (!n) return;
    try { await store.backend.update("users", store.user.uid, { displayName: n.slice(0, 40) }); toast("Đã cập nhật"); }
    catch (e) { toast(store.backend.errorText(e), "err"); }
  });
  const f = el.querySelector("#pwForm");
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (f.new1.value !== f.new2.value) return toast("Mật khẩu mới nhập lại không khớp", "err");
    try { await store.backend.changePassword(f.old.value, f.new1.value); toast("Đã đổi mật khẩu"); f.reset(); }
    catch (err) { toast(store.backend.errorText(err), "err"); }
  });
}
