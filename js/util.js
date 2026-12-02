import { icon } from "./icons.js";

// Ô mật khẩu có nút con mắt ẩn/hiện
export const pwField = (name, label, autocomplete) => `<label class="field"><span>${label}</span>
  <span class="pw"><input name="${name}" type="password" required minlength="6" autocomplete="${autocomplete}">
  <button type="button" class="eye" data-eye aria-label="Hiện mật khẩu" title="Hiện/ẩn mật khẩu">${icon("eye")}</button></span></label>`;

// Bấm con mắt: đổi giữa ẩn/hiện mật khẩu (gắn một lần cho cả trang)
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-eye]");
  if (!b) return;
  e.preventDefault();
  const inp = b.parentElement.querySelector("input");
  const show = inp.type === "password";
  inp.type = show ? "text" : "password";
  b.innerHTML = icon(show ? "eyeOff" : "eye");
  b.setAttribute("aria-label", show ? "Ẩn mật khẩu" : "Hiện mật khẩu");
});

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const pct = (x) => Math.round((x || 0) * 100) + "%";
export const signed = (n) => (n > 0 ? "+" + n : String(n));
// Số thập phân kiểu Việt Nam: 2.8235 -> "2,82"
export const dec = (x, d = 2) => (Number(x) || 0).toFixed(d).replace(".", ",");

const WD = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
export function fmtDate(iso, withWeekday = false) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  const s = `${d}/${m}/${y}`;
  if (!withWeekday) return s;
  const wd = WD[new Date(+y, +m - 1, +d).getDay()];
  return `${wd}, ${s}`;
}
export const fmtMonth = (ym) => { const [y, m] = ym.split("-"); return `Tháng ${+m}/${y}`; };
export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function fmtTime(ms) {
  if (!ms) return "";
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")} ${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// So sánh tên tiếng Việt
export const viCompare = (a, b) => String(a).localeCompare(String(b), "vi", { sensitivity: "base" });
export const fold = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

let toastTimer;
export function toast(msg, kind = "ok") {
  let el = document.getElementById("toast");
  if (!el) { el = document.createElement("div"); el.id = "toast"; document.body.appendChild(el); }
  el.textContent = msg;
  el.className = "toast show " + kind;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = "toast " + kind), 2600);
}

export function confirmBox(message, okText = "Đồng ý", danger = false) {
  return new Promise((resolve) => {
    const wrap = document.createElement("div");
    wrap.className = "modal-wrap";
    wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true">
      <p>${esc(message)}</p>
      <div class="row gap end">
        <button class="btn ghost" data-v="0">Hủy</button>
        <button class="btn ${danger ? "danger" : "primary"}" data-v="1">${esc(okText)}</button>
      </div></div>`;
    wrap.addEventListener("click", (e) => {
      const v = e.target.closest("[data-v]")?.dataset.v;
      if (v != null || e.target === wrap) { wrap.remove(); resolve(v === "1"); }
    });
    document.body.appendChild(wrap);
  });
}

export function promptBox(message, value = "", okText = "Lưu") {
  return new Promise((resolve) => {
    const wrap = document.createElement("div");
    wrap.className = "modal-wrap";
    wrap.innerHTML = `<form class="modal">
      <label class="field"><span>${esc(message)}</span><input name="v" value="${esc(value)}" autocomplete="off" required></label>
      <div class="row gap end">
        <button type="button" class="btn ghost" data-cancel>Hủy</button>
        <button class="btn primary">${esc(okText)}</button>
      </div></form>`;
    const form = wrap.querySelector("form");
    const close = (v) => { wrap.remove(); resolve(v); };
    form.addEventListener("submit", (e) => { e.preventDefault(); close(form.v.value.trim() || null); });
    wrap.addEventListener("click", (e) => { if (e.target === wrap || e.target.closest("[data-cancel]")) close(null); });
    document.body.appendChild(wrap);
    setTimeout(() => form.v.focus(), 30);
  });
}

export function download(filename, text, type = "text/plain") {
  const blob = new Blob([text], { type: type + ";charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
