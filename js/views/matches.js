import { store, playersById, pname, sortedPlayers, visibleMatches, matchStatus } from "../store.js";
import { icon, medal } from "../icons.js";
import { matchOrder, groupByDate } from "../stats.js";
import { esc, fmtDate } from "../util.js";
import { render as rerender } from "../app.js";
import { matchCard } from "./common.js";

let day = "";       // "" = tất cả
let player = "";
let status = "";    // "" = tất cả | pending | rejected

export function render() {
  if (!store.loaded.matches) return `<div class="center-screen"><div class="spinner"></div></div>`;
  const map = playersById();
  const all = visibleMatches();
  const nPending = all.filter((m) => matchStatus(m) === "pending").length;
  const nRejected = all.filter((m) => matchStatus(m) === "rejected").length;
  if ((status === "pending" && !nPending) || (status === "rejected" && !nRejected)) status = "";
  const dates = [...new Set(all.map((m) => m.date))].sort().reverse();
  if (day && !dates.includes(day)) day = "";
  let ms = all;
  if (status) ms = ms.filter((m) => matchStatus(m) === status);
  if (day) ms = ms.filter((m) => m.date === day);
  if (player) ms = ms.filter((m) => m.a?.includes(player) || m.b?.includes(player));
  const groups = [...groupByDate([...ms].sort(matchOrder)).entries()].sort((a, b) => b[0].localeCompare(a[0]));

  const stChips = nPending || nRejected ? `<div class="chips scroll" role="toolbar" aria-label="Trạng thái">
    <button class="chip ${!status ? "on" : ""}" data-st="">Tất cả</button>
    ${nPending ? `<button class="chip ${status === "pending" ? "on" : ""}" data-st="pending">${icon("clock")} Chờ duyệt (${nPending})</button>` : ""}
    ${nRejected ? `<button class="chip ${status === "rejected" ? "on" : ""}" data-st="rejected">${icon("ban")} Bị từ chối (${nRejected})</button>` : ""}
  </div>` : "";

  return `
  <h2 class="h">Trận đấu</h2>
  <div class="row gap">
    <select class="select" id="daySel" aria-label="Buổi">
      <option value="">Tất cả buổi</option>
      ${dates.map((d) => `<option value="${d}" ${d === day ? "selected" : ""}>${fmtDate(d, true)}</option>`).join("")}
    </select>
    <select class="select" id="plSel" aria-label="VĐV">
      <option value="">Tất cả VĐV</option>
      ${sortedPlayers().map((p) => `<option value="${p.id}" ${p.id === player ? "selected" : ""}>${esc(p.name)}</option>`).join("")}
    </select>
  </div>
  ${stChips}
  ${groups.length ? groups.map(([d, list]) => {
    const people = new Set(list.flatMap((m) => [...(m.a || []), ...(m.b || [])].filter(Boolean)));
    const ok = list.filter((m) => matchStatus(m) === "approved").length;
    const notYet = list.length - ok;
    const counts = [ok ? `${ok} trận` : "", notYet ? `${notYet} chưa duyệt` : ""].filter(Boolean).join(" · ");
    return `<h3 class="h3 sticky">${fmtDate(d, true)} <span class="muted small">· ${counts} · ${people.size} VĐV</span></h3>
      <div class="stack-s">${list.slice().reverse().map((m) => matchCard(m, map, player || null)).join("")}</div>`;
  }).join("") : `<div class="empty card"><p>Không có trận nào.</p><a class="btn primary" href="#/add">${icon("plus")} Nhập trận</a></div>`}
  <p class="hint">${icon("clock")} Trận thành viên gửi phải được Admin hoặc Quản trị viên duyệt mới được tính điểm. Khi trận còn chờ duyệt, người gửi tự sửa hoặc rút lại được; đã duyệt thì chỉ admin sửa/xóa được.</p>`;
}

export function bind(el) {
  if (!el.querySelector("#daySel")) return; // đang tải (spinner) — chưa có gì để gắn
  el.querySelector("#daySel").addEventListener("change", (e) => { day = e.target.value; rerender({ fresh: true }); });
  el.querySelector("#plSel").addEventListener("change", (e) => { player = e.target.value; rerender({ fresh: true }); });
  el.querySelectorAll("[data-st]").forEach((b) => b.addEventListener("click", () => { status = b.dataset.st; rerender({ fresh: true }); }));
}

export function showPlayer(pid) { player = pid; day = ""; status = ""; }
