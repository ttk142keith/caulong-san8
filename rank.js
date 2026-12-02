import { store, playersById, pname, isStaff, countedMatches, pendingMatches, scoring } from "../store.js";
import { icon, medal } from "../icons.js";
import { playerTable, dayRankings, goldBoard } from "../stats.js";
import { esc, pct, signed, dec, fmtDate, fmtMonth, viCompare } from "../util.js";
import { render as rerender } from "../app.js";

let scope = null;           // phạm vi người xem tự chọn: all | m:YYYY-MM | d:YYYY-MM-DD; null = chưa chọn
let active = "all";         // phạm vi đang hiển thị (mặc định: tháng gần nhất có trận đã duyệt)
let sortKey = "rank";
let sortDir = 1;            // 1 = mặc định (tốt nhất trước)
let page = 0;               // trang hiện tại của bảng xếp hạng
// Số VĐV mỗi trang (tham số ?ps= chỉ dùng để xem thử phân trang)
const PAGE_SIZE = Number(new URLSearchParams(location.search).get("ps")) || 10;

const SORTS = [
  ["rank", "Điểm"], ["ppm", "TB/trận"], ["rate", "% Thắng"], ["won", "Thắng"], ["diff", "Hiệu số"], ["played", "Số trận"], ["pf", "Điểm cộng"], ["name", "Tên"]
];

export function setScope(s) { scope = s; sortKey = "rank"; sortDir = 1; page = 0; }

// Chỉ trận ĐÃ DUYỆT mới được tính vào bảng xếp hạng
function scoped() {
  const all = countedMatches();
  if (active.startsWith("m:")) return all.filter((m) => m.date?.startsWith(active.slice(2)));
  if (active.startsWith("d:")) return all.filter((m) => m.date === active.slice(2));
  return all;
}

// Chưa tự chọn thì xem tháng gần nhất có trận đã duyệt. Tính lại mỗi lần vẽ (không "chốt" mặc định),
// vì lần vẽ đầu dữ liệu có thể chưa về đủ (Firestore trả bộ nhớ đệm trước).
// Phạm vi đã chọn mà không còn trận nào thì cũng quay về tháng gần nhất.
function ensureScope() {
  const dates = [...new Set(countedMatches().map((m) => m.date).filter(Boolean))].sort().reverse();
  const months = [...new Set(dates.map((d) => d.slice(0, 7)))];
  const valid = scope === "all" || (scope && (dates.includes(scope.slice(2)) || months.includes(scope.slice(2))));
  if (scope && !valid && dates.length) scope = null;
  active = valid ? scope : months.length ? "m:" + months[0] : "all";
}

function scopeOptions() {
  const dates = [...new Set(countedMatches().map((m) => m.date))].sort().reverse();
  const months = [...new Set(dates.map((d) => d.slice(0, 7)))];
  return `<option value="all">Tất cả thời gian</option>
    <optgroup label="Theo tháng">${months.map((m) => `<option value="m:${m}" ${active === "m:" + m ? "selected" : ""}>${fmtMonth(m)}</option>`).join("")}</optgroup>
    <optgroup label="Theo buổi">${dates.map((d) => `<option value="d:${d}" ${active === "d:" + d ? "selected" : ""}>${fmtDate(d, true)}</option>`).join("")}</optgroup>`;
}

function sortRows(rows, map) {
  if (sortKey === "rank") return sortDir === 1 ? rows : [...rows].reverse();
  const val = (r) => (sortKey === "name" ? pname(r.pid, map) : r[sortKey]);
  return [...rows].sort((a, b) => {
    const c = sortKey === "name" ? viCompare(val(a), val(b)) : val(b) - val(a);
    return (c * sortDir) || a.rank - b.rank;
  });
}

const formDots = (f) => f.map((x) => `<i class="dot ${x === "W" ? "w" : "l"}"></i>`).join("");

export function render() {
  if (!store.loaded.matches) return `<div class="center-screen"><div class="spinner"></div></div>`;
  ensureScope();
  const map = playersById();
  const isDay = active.startsWith("d:");
  const min = isDay ? 0 : Number(store.settings.minMatches) || 0;
  const cfg = scoring();
  const ms = scoped();
  const rows = playerTable(ms, min, cfg);
  const days = new Set(ms.map((m) => m.date)).size;

  const waiting = pendingMatches().length;
  const waitHint = waiting ? `<p class="hint">${icon("clock")} ${waiting} trận đang chờ duyệt, chưa tính vào bảng. <a href="#/${isStaff() ? "admin" : "matches"}">Xem</a></p>` : "";
  if (!countedMatches().length) {
    return `<h2 class="h">Bảng xếp hạng</h2>
      <div class="empty card"><p>${waiting ? "Chưa có trận nào được duyệt." : "Chưa có trận đấu nào."}</p><a class="btn primary" href="#/add">${icon("plus")} Nhập trận</a></div>${waitHint}`;
  }

  const podium = rows.slice(0, 3);
  const list = sortRows(rows, map);

  const head = `
    <div class="row between center-y"><h2 class="h">Bảng xếp hạng</h2></div>
    <select class="select" id="scopeSel" aria-label="Phạm vi">${scopeOptions()}</select>
    <div class="stats-strip">
      <div><b>${ms.length}</b><span>trận</span></div>
      <div><b>${rows.length}</b><span>VĐV</span></div>
      <div><b>${days}</b><span>buổi</span></div>
    </div>
    ${waitHint}`;

  const podiumHtml = podium.length ? `
    <div class="podium">
      ${[1, 0, 2].filter((i) => podium[i]).map((i) => {
        const r = podium[i];
        return `<a href="#/player/${r.pid}" class="pod p${i + 1}">
          <div class="medal">${medal(i + 1, i === 0 ? 40 : 32)}</div>
          <div class="pname">${esc(pname(r.pid, map))}</div>
          <div class="big">${r.points} <span class="unit">điểm</span></div>
          <div class="small muted">${pct(r.rate)} thắng</div>
        </a>`;
      }).join("")}
    </div>` : "";

  const chips = `<div class="chips scroll" role="toolbar" aria-label="Sắp xếp">
    ${SORTS.map(([k, l]) => `<button class="chip ${sortKey === k ? "on" : ""}" data-sort="${k}">${l}${sortKey === k ? (sortDir === 1 ? " ↓" : " ↑") : ""}</button>`).join("")}
  </div>`;

  const rowHtml = (r) => `
    <a class="prow" href="#/player/${r.pid}">
      ${r.rank <= 3 ? `<div class="rk m">${medal(r.rank, 26)}</div>` : `<div class="rk">${r.rank}</div>`}
      <div class="pmain">
        <div class="pname">${esc(pname(r.pid, map))} ${r.title ? `<span class="tag ${r.tk}">${r.title}</span>` : ""}</div>
        <div class="small muted"><span class="nw">${r.played} trận</span> | <span class="nw"><span class="wl-full">${r.won} thắng - ${r.lost} thua</span><span class="wl-short">${r.won}T - ${r.lost}B</span></span><span class="sep"> | </span><span class="nw pts">TB ${dec(r.ppm)} điểm/trận</span></div>
        <div class="form">${formDots(r.form)}</div>
      </div>
      <div class="pstats">
        <div class="main"><b>${r.points}</b><span>Điểm</span></div>
        <div><b>${pct(r.rate)}</b><span>Thắng</span></div>
        <div><b class="${r.diff > 0 ? "pos" : r.diff < 0 ? "neg" : ""}">${signed(r.diff)}</b><span>Hiệu số</span></div>
      </div>
    </a>`;

  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  if (page >= pages) page = pages - 1;
  const from = page * PAGE_SIZE, shown = list.slice(from, from + PAGE_SIZE);
  const pager = pages > 1 ? `<nav class="pager" aria-label="Phân trang">
      <button class="pg" data-page="${page - 1}" ${page === 0 ? "disabled" : ""} aria-label="Trang trước">${icon("back")}</button>
      ${Array.from({ length: pages }, (_, i) => `<button class="pg ${i === page ? "on" : ""}" data-page="${i}" aria-label="Trang ${i + 1}">${i + 1}</button>`).join("")}
      <button class="pg" data-page="${page + 1}" ${page === pages - 1 ? "disabled" : ""} aria-label="Trang sau">${icon("next")}</button>
    </nav>
    <p class="pager-info">VĐV ${from + 1}–${from + shown.length} / ${list.length}</p>` : "";
  const listHtml = `<div class="card flush" id="rankList">${shown.map(rowHtml).join("")}</div>
    ${pager}
    <p class="hint">Xếp hạng: Tổng điểm → % thắng → Hiệu số → Số trận thắng. Mỗi trận: thắng ${cfg.ptsWin} điểm, thua ${cfg.ptsLoss} điểm; đội thắng cách ${cfg.bonus1At}–${cfg.bonus2At - 1} điểm được thêm ${cfg.bonus1}, cách từ ${cfg.bonus2At} điểm được thêm ${cfg.bonus2}. Chấm màu: phong độ 5 trận gần nhất.</p>`;

  let extra = "";
  if (!isDay) {
    const gb = goldBoard(ms, cfg).filter((g) => g.top1 || g.top2 || g.top3);
    const dr = dayRankings(ms, cfg);
    extra = `
      ${gb.length ? `<h3 class="h3">${icon("award")} Bảng vàng — số lần Top buổi</h3>
      <div class="card flush">
        <div class="trow thead"><span>VĐV</span><span>${medal(1, 16)}</span><span>${medal(2, 16)}</span><span>${medal(3, 16)}</span><span>Buổi</span></div>
        ${gb.map((g) => `<a class="trow" href="#/player/${g.pid}"><span class="pname">${esc(pname(g.pid, map))}</span><span>${g.top1}</span><span>${g.top2}</span><span>${g.top3}</span><span class="muted">${g.days}</span></a>`).join("")}
      </div>` : ""}
      <h3 class="h3">${icon("calendar")} Từng buổi</h3>
      <div class="card flush">
        ${dr.map((d) => `<button class="drow" data-day="${d.date}">
          <div><b>${fmtDate(d.date, true)}</b><div class="small muted">${d.matches} trận · ${d.players} VĐV</div></div>
          <div class="small right">${d.top.map((pid, i) => `<span class="dtop">${esc(pname(pid, map))} ${medal(i + 1, 14)}</span>`).join("")}</div>
        </button>`).join("")}
      </div>`;
  }

  return head + podiumHtml + chips + listHtml + extra;
}

export function bind(el) {
  el.querySelector("#scopeSel")?.addEventListener("change", (e) => { setScope(e.target.value); rerender({ fresh: true }); });
  el.querySelectorAll("[data-sort]").forEach((b) => b.addEventListener("click", () => {
    const k = b.dataset.sort;
    if (sortKey === k) sortDir = -sortDir; else { sortKey = k; sortDir = 1; }
    page = 0;
    rerender({ fresh: true });
  }));
  el.querySelectorAll("[data-page]").forEach((b) => b.addEventListener("click", () => {
    page = Number(b.dataset.page);
    rerender({ fresh: true });
    document.querySelector(".chips.scroll")?.scrollIntoView({ block: "start", behavior: "smooth" });
  }));
  el.querySelectorAll("[data-day]").forEach((b) => b.addEventListener("click", () => {
    setScope("d:" + b.dataset.day); rerender({ fresh: true });
  }));
}
