import { store, playersById, pname, pendingMatches, matchStatus, isAdmin, ROLES, scoring, levelOf, sortedPlayers } from "../store.js";
import { LEVELS } from "../draw.js";
import { icon, medal } from "../icons.js";
import { matchResult, matchOrder, DEFAULT_SCORING } from "../stats.js";
import { esc, fmtDate, fmtTime, toast, confirmBox, download, fold, todayISO } from "../util.js";
import { render as rerender } from "../app.js";
import { SEED_MATCHES } from "../seed-data.js";
import { matchCard, approveMatches, rejectMatch } from "./common.js";

const MATCH_STATUS = { approved: "Đã duyệt", pending: "Chờ duyệt", rejected: "Từ chối" };

// Hàng chờ duyệt trận: cũ nhất lên trước
function renderMatchQueue() {
  const map = playersById();
  const waiting = pendingMatches().sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  return `
  <h3 class="h3">${icon("clock")} Trận chờ duyệt ${waiting.length ? `<span class="badge inline">${waiting.length}</span>` : ""}</h3>
  ${waiting.length ? `
  <p class="hint">Chỉ trận đã duyệt mới được tính vào bảng xếp hạng. Bấm <b>Sửa</b> để chỉnh tỷ số / người chơi trước khi duyệt.</p>
  <div class="stack-s">
    ${waiting.map((m) => `
    <div class="review">
      <div class="small muted">${fmtDate(m.date, true)}${m.createdAt ? ` · gửi lúc ${fmtTime(m.createdAt)}` : ""}</div>
      ${matchCard(m, map, null, { edit: false })}
      <div class="row gap">
        <button class="btn sm primary grow" data-mok="${m.id}">${icon("check")} Duyệt</button>
        <a class="btn sm grow" href="#/edit/${m.id}">${icon("pencil")} Sửa</a>
        <button class="btn sm danger grow" data-mno="${m.id}">${icon("x")} Từ chối</button>
      </div>
    </div>`).join("")}
  </div>
  ${waiting.length > 1 ? `<button class="btn block" id="approveAll" style="margin-top:8px">${icon("checkCircle")} Duyệt tất cả ${waiting.length} trận</button>` : ""}`
  : `<div class="card flush"><p class="pad muted">Không có trận nào chờ duyệt.</p></div>`}`;
}

const USER_RE = /^[a-z0-9._-]{3,20}$/;
const STATUS = { approved: ["Hoạt động", "ok"], pending: ["Chờ duyệt", "warn"], rejected: ["Từ chối", "bad"], disabled: ["Đã khóa", "bad"] };
let showCreate = false;
let busy = false;

const numField = (name, label, value) => `<label class="field"><span>${label}</span>
  <input name="${name}" type="number" inputmode="numeric" min="0" max="50" value="${value}"></label>`;

export function renderAdmin() {
  const cfg = scoring();
  const pending = store.users.filter((u) => u.status === "pending").sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const RANK = { admin: 0, mod: 1, user: 2 };
  const admin = isAdmin();
  const others = store.users.filter((u) => u.status !== "pending")
    .sort((a, b) => (RANK[a.role] ?? 2) - (RANK[b.role] ?? 2) || (a.displayName || "").localeCompare(b.displayName || "", "vi"));
  return `
  <h2 class="h">Quản trị <span class="tag ${admin ? "" : "muted"}">${icon("shield")} ${ROLES[store.profile?.role] || ""}</span></h2>
  ${renderMatchQueue()}

  <h3 class="h3">${icon("userPlus")} Tài khoản chờ duyệt ${pending.length ? `<span class="badge inline">${pending.length}</span>` : ""}</h3>
  <div class="card flush">
    ${pending.length ? pending.map((u) => `
      <div class="urow">
        <div class="grow"><div class="pname">${esc(u.displayName)}</div><div class="small muted">@${esc(u.username)} · ${fmtTime(u.createdAt)}</div></div>
        <button class="btn sm primary" data-approve="${u.id}">Duyệt</button>
        <button class="btn sm ghost" data-reject="${u.id}">Từ chối</button>
      </div>`).join("") : `<p class="pad muted">Không có yêu cầu nào.</p>`}
  </div>

  <div class="row between center-y"><h3 class="h3">${icon("users")} Tài khoản (${others.length})</h3>
    ${admin ? `<button class="btn sm ${showCreate ? "ghost" : "primary"}" id="toggleCreate">${showCreate ? "Đóng" : icon("userPlus") + " Tạo tài khoản"}</button>` : ""}</div>
  ${!admin ? `<p class="hint">Chỉ Admin được tạo, khóa, xóa tài khoản và đổi vai trò.</p>` : ""}
  ${admin && showCreate ? `
  <form class="card stack-s" id="createForm" autocomplete="off">
    <label class="field"><span>Tên hiển thị</span><input name="cDisplay" required maxlength="40"></label>
    <label class="field"><span>Tên đăng nhập (viết liền, không dấu)</span><input name="cUser" required autocapitalize="none" spellcheck="false"></label>
    <label class="field"><span>Mật khẩu ban đầu (≥ 6 ký tự)</span><input name="cPass" required minlength="6" autocomplete="new-password"></label>
    <label class="field"><span>Quyền</span><select name="cRole" class="select"><option value="user">Thành viên (xem + gửi trận chờ duyệt)</option><option value="mod">Quản trị viên (duyệt tỷ số, duyệt đăng ký)</option><option value="admin">Admin (toàn quyền)</option></select></label>
    <button class="btn primary" ${busy ? "disabled" : ""}>${busy ? "Đang tạo…" : "Tạo tài khoản"}</button>
    <p class="hint">Gửi tên đăng nhập + mật khẩu cho người dùng; họ có thể tự đổi mật khẩu sau khi đăng nhập.</p>
  </form>` : ""}
  <div class="card flush">
    ${others.map((u) => {
      const [label, cls] = STATUS[u.status] || [u.status, ""];
      const me = u.id === store.user.uid;
      return `<div class="urow">
        <div class="grow"><div class="pname">${esc(u.displayName)} ${u.role === "admin" || u.role === "mod" ? `<span class="tag ${u.role === "mod" ? "mod" : ""}">${icon("shield")} ${ROLES[u.role]}</span>` : ""} ${me ? `<span class="tag muted">bạn</span>` : ""}</div>
          <div class="small muted">@${esc(u.username)} · <span class="st ${cls}">${label}</span></div></div>
        ${me || !admin ? "" : `<button class="icon-btn" data-umenu="${u.id}" aria-label="Thao tác">${icon("more")}</button>`}
      </div>`;
    }).join("")}
  </div>

  <h3 class="h3">${icon("sliders")} Cài đặt</h3>
  <form class="card stack-s" id="settingsForm">
    <p class="small muted">Điểm xếp hạng mỗi trận (bảng tổng, tháng và từng buổi)</p>
    <div class="grid2">
      ${numField("ptsWin", "Điểm khi thắng", cfg.ptsWin)}
      ${numField("ptsLoss", "Điểm khi thua", cfg.ptsLoss)}
      ${numField("bonus1At", "Thưởng 1: cách biệt từ", cfg.bonus1At)}
      ${numField("bonus1", "Điểm thưởng 1", cfg.bonus1)}
      ${numField("bonus2At", "Thưởng 2: cách biệt từ", cfg.bonus2At)}
      ${numField("bonus2", "Điểm thưởng 2", cfg.bonus2)}
    </div>
    <p class="hint">Thắng đã gồm điểm tham gia. Thưởng cách biệt chỉ cho đội thắng; trận 3 set lấy cách biệt trung bình mỗi set. Xếp hạng: Tổng điểm → % thắng → Hiệu số → Số trận thắng.</p>
    <label class="field"><span>Số trận tối thiểu để xét danh hiệu "Cây Vợt Gỗ"</span>
      <input name="minMatches" type="number" inputmode="numeric" min="0" max="100" value="${Number(store.settings.minMatches) || 0}"></label>
    <button class="btn">Lưu cài đặt</button>
  </form>

  <h3 class="h3">${icon("sliders")} Trình độ VĐV</h3>
  <p class="hint">Dùng để chia đội cân bằng khi bốc cặp (mạnh nhất + yếu nhất gặp 2 người ở giữa). Chỉ Admin và Quản trị viên thấy mục này. VĐV mới mặc định <b>Trung bình</b>.</p>
  <div class="card flush" id="levelList">
    ${sortedPlayers(true).map((p) => `<div class="lvrow"><span class="pname">${esc(p.name)}</span>
      <select class="select" data-level="${p.id}" aria-label="Trình độ ${esc(p.name)}">
        ${LEVELS.map((l) => `<option value="${l.v}" ${levelOf(p.id) === l.v ? "selected" : ""}>${l.label}</option>`).join("")}
      </select></div>`).join("") || `<p class="pad muted">Chưa có VĐV.</p>`}
  </div>

  <h3 class="h3">${icon("database")} Dữ liệu</h3>
  <div class="card stack-s">
    <button class="btn block" id="importExcel">${icon("sheet")} Nhập ${SEED_MATCHES.length} trận từ file Excel cũ</button>
    <div class="row gap">
      <button class="btn grow" id="expCsv">${icon("download")} Xuất CSV</button>
      <button class="btn grow" id="expJson">${icon("download")} Sao lưu JSON</button>
    </div>
    <label class="btn block file-btn">${icon("upload")} Khôi phục từ file JSON<input type="file" accept="application/json,.json" id="impJson" hidden></label>
    <p class="hint">Nhập Excel bỏ qua các trận đã có (cùng ngày, vòng, người chơi, tỷ số) nên bấm lại cũng không bị trùng.</p>
  </div>
  <hr class="sep">`;
}

export function bindAdmin(el) {
  const b = store.backend;
  const run = async (fn, ok) => { try { await fn(); if (ok) toast(ok); } catch (e) { toast(b.errorText(e), "err"); } };

  // Duyệt / từ chối trận
  el.querySelectorAll("[data-mok]").forEach((x) => x.addEventListener("click", () => { x.disabled = true; approveMatches([x.dataset.mok]); }));
  el.querySelectorAll("[data-mno]").forEach((x) => x.addEventListener("click", () => rejectMatch(x.dataset.mno)));
  el.querySelector("#approveAll")?.addEventListener("click", async () => {
    const ids = pendingMatches().map((m) => m.id);
    if (ids.length && await confirmBox(`Duyệt cả ${ids.length} trận đang chờ? Hãy chắc đã kiểm tra tỷ số từng trận.`, "Duyệt tất cả")) approveMatches(ids);
  });

  el.querySelectorAll("[data-approve]").forEach((x) => x.addEventListener("click", () =>
    run(() => b.update("users", x.dataset.approve, { status: "approved", reviewedBy: store.user.uid }), "Đã duyệt")));
  el.querySelectorAll("[data-reject]").forEach((x) => x.addEventListener("click", async () => {
    if (await confirmBox("Từ chối yêu cầu đăng ký này?", "Từ chối", true))
      run(() => b.update("users", x.dataset.reject, { status: "rejected", reviewedBy: store.user.uid }), "Đã từ chối");
  }));
  el.querySelector("#toggleCreate")?.addEventListener("click", () => { showCreate = !showCreate; rerender({ fresh: true }); });

  const cf = el.querySelector("#createForm");
  cf?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = cf.cUser.value.trim().toLowerCase();
    if (!USER_RE.test(username)) return toast("Tên đăng nhập 3–20 ký tự: chữ thường không dấu, số, . _ -", "err");
    busy = true; const vals = { d: cf.cDisplay.value, u: cf.cUser.value, p: cf.cPass.value, r: cf.cRole.value };
    try {
      await b.adminCreateUser({ username, password: vals.p, displayName: vals.d.trim(), role: vals.r });
      toast(`Đã tạo tài khoản @${username}`);
      showCreate = false;
    } catch (err) { toast(b.errorText(err), "err"); }
    busy = false; rerender({ fresh: !showCreate });
  });

  el.querySelectorAll("[data-umenu]").forEach((x) => x.addEventListener("click", () => userMenu(x.dataset.umenu)));

  const sf = el.querySelector("#settingsForm");
  sf.addEventListener("submit", (e) => {
    e.preventDefault();
    const int = (name, max) => Math.max(0, Math.min(max, parseInt(sf[name].value, 10) || 0));
    const data = { minMatches: int("minMatches", 100) };
    for (const k of Object.keys(DEFAULT_SCORING)) data[k] = int(k, 50);
    if (data.ptsWin <= data.ptsLoss) return toast("Điểm khi thắng phải lớn hơn điểm khi thua", "err");
    if (data.bonus2At <= data.bonus1At) return toast("Mức cách biệt của thưởng 2 phải lớn hơn thưởng 1", "err");
    run(() => b.set("settings", "app", data), "Đã lưu cài đặt");
  });

  el.querySelectorAll("[data-level]").forEach((s) => s.addEventListener("change", () => {
    const pid = s.dataset.level;
    const lv = LEVELS.find((l) => l.v === Number(s.value));
    run(() => b.set("staff", "levels", { [pid]: lv.v }), `${pname(pid)}: ${lv.label}`);
  }));

  el.querySelector("#importExcel").addEventListener("click", importExcel);
  el.querySelector("#expCsv").addEventListener("click", exportCsv);
  el.querySelector("#expJson").addEventListener("click", () => {
    const { id, _pending, ...levels } = store.levels || {};
    const data = { exportedAt: new Date().toISOString(), players: store.players, matches: store.matches, settings: store.settings, levels };
    download(`caulong-san8-${todayISO()}.json`, JSON.stringify(data, null, 1), "application/json");
  });
  el.querySelector("#impJson").addEventListener("change", (e) => restoreJson(e.target.files?.[0]));
}

function userMenu(uid) {
  const u = store.users.find((x) => x.id === uid);
  if (!u) return;
  const b = store.backend;
  const wrap = document.createElement("div");
  wrap.className = "modal-wrap";
  wrap.innerHTML = `<div class="modal sheet">
    <h3>${esc(u.displayName)} <span class="muted small">@${esc(u.username)}</span></h3>
    ${u.status === "approved" ? `<p class="small muted" style="margin:0 0 6px">Vai trò hiện tại: <b>${ROLES[u.role] || ROLES.user}</b></p>
    ${["admin", "mod", "user"].filter((r) => r !== (u.role || "user")).map((r) => `<button class="btn block" data-a="role" data-role="${r}">${icon(r === "user" ? "arrowDown" : "shield")} Đặt làm ${ROLES[r]}</button>`).join("")}` : ""}
    ${u.status === "approved" ? `<button class="btn block" data-a="disable">${icon("lock")} Khóa tài khoản</button>` : `<button class="btn block" data-a="enable">${icon("checkCircle")} ${u.status === "disabled" ? "Mở khóa" : "Duyệt"}</button>`}
    <button class="btn danger block" data-a="delete">${icon("trash")} Xóa hồ sơ</button>
    <button class="btn ghost block" data-a="close">Đóng</button>
  </div>`;
  document.body.appendChild(wrap);
  wrap.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-a]");
    const a = btn?.dataset.a;
    if (!a && e.target !== wrap) return;
    wrap.remove();
    try {
      if (a === "role") {
        const role = btn.dataset.role;
        if (!(await confirmBox(`Đặt @${u.username} làm ${ROLES[role]}?`, "Đồng ý"))) return;
        await b.update("users", uid, { role }); toast(`Đã đặt làm ${ROLES[role]}`);
      }
      else if (a === "disable") { await b.update("users", uid, { status: "disabled" }); toast("Đã khóa"); }
      else if (a === "enable") { await b.update("users", uid, { status: "approved" }); toast("Đã kích hoạt"); }
      else if (a === "delete") {
        if (!(await confirmBox(`Xóa hồ sơ @${u.username}? Người này sẽ phải đăng ký lại và chờ duyệt. (Để chặn hẳn, dùng Khóa.)`, "Xóa", true))) return;
        await b.remove("users", uid); toast("Đã xóa hồ sơ");
      }
    } catch (err) { toast(b.errorText(err), "err"); }
  });
}

const matchKey = (m) => [m.date, m.round, [...m.a].sort().join("+"), [...m.b].sort().join("+"), (m.sets || []).map((s) => `${s.a}-${s.b}`).join(",")].join("|");

async function importExcel() {
  const b = store.backend;
  const byFold = new Map(store.players.map((p) => [fold(p.name), p.id]));
  const ops = [];
  for (const m of SEED_MATCHES)
    for (const n of [...m.teamA, ...m.teamB]) {
      if (!n || byFold.has(fold(n))) continue;
      const id = b.newId("players");
      byFold.set(fold(n), id);
      ops.push({ type: "set", col: "players", id, data: { name: n, active: true, createdBy: store.user.uid } });
    }
  const existing = new Set(store.matches.map(matchKey));
  let added = 0;
  for (const m of SEED_MATCHES) {
    const data = {
      date: m.date, round: m.round, bestOf: 1,
      a: m.teamA.filter(Boolean).map((n) => byFold.get(fold(n))), b: m.teamB.filter(Boolean).map((n) => byFold.get(fold(n))),
      sets: m.sets, note: m.note || "", status: "approved", createdBy: store.user.uid, createdByName: "Nhập từ Excel"
    };
    if (existing.has(matchKey(data))) continue;
    existing.add(matchKey(data));
    ops.push({ type: "set", col: "matches", id: b.newId("matches"), data });
    added++;
  }
  if (!added) return toast("Dữ liệu Excel đã có đủ, không cần nhập thêm");
  if (!(await confirmBox(`Nhập ${added} trận từ Excel?`, "Nhập"))) return;
  try { await b.batch(ops); toast(`Đã nhập ${added} trận`); } catch (e) { toast(b.errorText(e), "err"); }
}

function exportCsv() {
  const map = playersById();
  const q = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const lines = [["Ngày", "Vòng", "Đội A - Người 1", "Đội A - Người 2", "Đội B - Người 1", "Đội B - Người 2", "Set 1", "Set 2", "Set 3", "Tổng điểm A", "Tổng điểm B", "Đội thắng", "Ghi chú", "Người nhập", "Trạng thái"].map(q).join(",")];
  for (const m of [...store.matches].sort(matchOrder)) {
    const r = matchResult(m);
    const s = [0, 1, 2].map((i) => (m.sets?.[i] ? `${m.sets[i].a}-${m.sets[i].b}` : ""));
    lines.push([m.date.split("-").reverse().join("/"), m.round, pname(m.a?.[0], map), m.a?.[1] ? pname(m.a[1], map) : "", pname(m.b?.[0], map), m.b?.[1] ? pname(m.b[1], map) : "",
      ...s, r.ptsA, r.ptsB, r.winner ? "Đội " + r.winner : "", m.note || "", m.createdByName || "", MATCH_STATUS[matchStatus(m)]].map(q).join(","));
  }
  download(`caulong-san8-${todayISO()}.csv`, "﻿" + lines.join("\r\n"), "text/csv");
}

async function restoreJson(file) {
  if (!file) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch { return toast("File không đúng định dạng JSON", "err"); }
  if (!Array.isArray(data.players) || !Array.isArray(data.matches)) return toast("File sao lưu không hợp lệ", "err");
  if (!(await confirmBox(`Khôi phục ${data.players.length} VĐV và ${data.matches.length} trận? Bản ghi trùng mã sẽ bị ghi đè.`, "Khôi phục", true))) return;
  const strip = ({ id, createdAt, updatedAt, ...rest }) => rest;
  const ops = [
    ...data.players.map((p) => ({ type: "set", col: "players", id: p.id, data: strip(p) })),
    ...data.matches.map((m) => ({ type: "set", col: "matches", id: m.id, data: { ...strip(m), status: matchStatus(m), createdBy: m.createdBy || store.user.uid } }))
  ];
  if (data.levels && typeof data.levels === "object") ops.push({ type: "set", col: "staff", id: "levels", data: data.levels });
  try { await store.backend.batch(ops); toast("Đã khôi phục dữ liệu"); } catch (e) { toast(store.backend.errorText(e), "err"); }
}
