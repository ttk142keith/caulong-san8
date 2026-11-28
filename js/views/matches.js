import { store, playersById, pname, sortedPlayers } from "../store.js";
import { icon, medal } from "../icons.js";
import { matchOrder, groupByDate } from "../stats.js";
import { esc, fmtDate } from "../util.js";
import { render as rerender } from "../app.js";
import { matchCard } from "./common.js";

let day = "";       // "" = tất cả
let player = "";

export function render() {
  if (!store.loaded.matches) return `<div class="center-screen"><div class="spinner"></div></div>`;
  const map = playersById();
  const dates = [...new Set(store.matches.map((m) => m.date))].sort().reverse();
  if (day && !dates.includes(day)) day = "";
  let ms = store.matches;
  if (day) ms = ms.filter((m) => m.date === day);
  if (player) ms = ms.filter((m) => m.a?.includes(player) || m.b?.includes(player));
  const groups = [...groupByDate([...ms].sort(matchOrder)).entries()].sort((a, b) => b[0].localeCompare(a[0]));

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
  ${groups.length ? groups.map(([d, list]) => {
    const people = new Set(list.flatMap((m) => [...(m.a || []), ...(m.b || [])].filter(Boolean)));
    return `<h3 class="h3 sticky">${fmtDate(d, true)} <span class="muted small">· ${list.length} trận · ${people.size} VĐV</span></h3>
      <div class="stack-s">${list.slice().reverse().map((m) => matchCard(m, map, player || null)).join("")}</div>`;
  }).join("") : `<div class="empty card"><p>Không có trận nào.</p><a class="btn primary" href="#/add">${icon("plus")} Nhập trận</a></div>`}
  <p class="hint">${icon("pencil")} Admin sửa/xóa được mọi trận; người nhập tự sửa được trận của mình trong 30 phút.</p>`;
}

export function bind(el) {
  el.querySelector("#daySel").addEventListener("change", (e) => { day = e.target.value; rerender({ fresh: true }); });
  el.querySelector("#plSel").addEventListener("change", (e) => { player = e.target.value; rerender({ fresh: true }); });
}

export function showPlayer(pid) { player = pid; day = ""; }
