import { store, playersById, pname, isStaff, countedMatches, scoring, levelOf } from "../store.js";
import { LEVELS, levelLabel } from "../draw.js";
import { icon, medal } from "../icons.js";
import { playerTable, relations, matchOrder, dayRankings } from "../stats.js";
import { esc, pct, signed, dec, fold, toast, confirmBox, promptBox, viCompare } from "../util.js";
import { render as rerender, go } from "../app.js";
import { matchCard } from "./common.js";

let q = "";
let showHidden = false;
let histLimit = 10;

export function enter() { histLimit = 10; }

export function render(r) {
  if (!store.loaded.players || !store.loaded.matches) return `<div class="center-screen"><div class="spinner"></div></div>`;
  return r.name === "player" ? detail(r.param) : list();
}
export function bind(el, r) { return r.name === "player" ? bindDetail(el, r.param) : bindList(el); }

function list() {
  const stats = new Map(playerTable(countedMatches(), 0).map((x) => [x.pid, x]));
  const all = store.players.filter((p) => showHidden || p.active !== false)
    .sort((a, b) => viCompare(a.name, b.name));
  const hiddenCount = store.players.filter((p) => p.active === false).length;
  return `
  <div class="row between center-y"><h2 class="h">Vận động viên</h2>
    <button class="btn primary sm" id="addP">${icon("plus")} Thêm</button></div>
  <div class="search">${icon("search")}<input class="input" name="q" placeholder="Tìm theo tên…" value="${esc(q)}" autocomplete="off"></div>
  <div class="card flush">
    ${all.map((p) => {
      const s = stats.get(p.id);
      return `<a class="prow" data-fold="${esc(fold(p.name))}" href="#/player/${p.id}">
        <div class="avatar">${esc((p.name || "?").slice(0, 1).toUpperCase())}</div>
        <div class="pmain"><div class="pname">${esc(p.name)} ${p.active === false ? `<span class="tag muted">ẩn</span>` : ""}</div>
          <div class="small muted">${s ? `<span class="nw">${s.played} trận</span> | <span class="nw">${s.won} thắng - ${s.lost} thua</span> | <span class="nw">${s.days} buổi</span>` : "Chưa thi đấu"}</div></div>
        <div class="pnum">${s ? `<div class="big">${pct(s.rate)}</div><div class="small ${s.diff >= 0 ? "pos" : "neg"}">${signed(s.diff)}</div>` : ""}</div>
      </a>`;
    }).join("") || `<p class="pad muted">Không có VĐV.</p>`}
  </div>
  ${isStaff() && hiddenCount ? `<label class="check"><input type="checkbox" id="showHidden" ${showHidden ? "checked" : ""}> Hiện VĐV đã ẩn (${hiddenCount})</label>` : ""}`;
}

function bindList(el) {
  const inp = el.querySelector('[name="q"]');
  if (!inp) return; // đang tải (spinner) — chưa có gì để gắn
  const apply = () => { const f = fold(inp.value); el.querySelectorAll(".prow[data-fold]").forEach((r) => (r.style.display = !f || r.dataset.fold.includes(f) ? "" : "none")); };
  inp.addEventListener("input", () => { q = inp.value; apply(); });
  apply();
  el.querySelector("#showHidden")?.addEventListener("change", (e) => { showHidden = e.target.checked; rerender({ fresh: true }); });
  el.querySelector("#addP").addEventListener("click", async () => {
    const name = await promptBox("Tên VĐV mới", "", "Thêm");
    if (!name) return;
    if (store.players.some((p) => fold(p.name) === fold(name))) return toast("Tên này đã có", "err");
    try { await store.backend.add("players", { name, active: true, createdBy: store.user.uid }); toast("Đã thêm " + name); }
    catch (e) { toast(store.backend.errorText(e), "err"); }
  });
}

function detail(pid) {
  const p = store.players.find((x) => x.id === pid);
  if (!p) return `<div class="empty card"><p>Không tìm thấy VĐV.</p><a class="btn" href="#/players">← Danh sách</a></div>`;
  const map = playersById();
  const counted = countedMatches(); // chỉ trận đã duyệt
  const mine = counted.filter((m) => m.a?.includes(pid) || m.b?.includes(pid)).sort(matchOrder);
  const cfg = scoring();
  const s = playerTable(mine, 0, cfg).find((x) => x.pid === pid) || { played: 0, won: 0, lost: 0, pf: 0, pa: 0, diff: 0, rate: 0, setsW: 0, setsL: 0, points: 0, bonus: 0, ppm: 0, days: 0, form: [] };
  const overall = playerTable(counted, Number(store.settings.minMatches) || 0, cfg).find((x) => x.pid === pid);
  const rel = relations(mine, pid);
  const dayTops = dayRankings(counted, cfg).reduce((acc, d) => { const i = d.top.indexOf(pid); if (i >= 0) acc[i]++; return acc; }, [0, 0, 0]);
  // chuỗi thắng/thua hiện tại
  let streak = 0, kind = "";
  const fullForm = [];
  for (const m of mine) {
    const side = m.a?.includes(pid) ? "A" : "B";
    const sets = m.sets || [];
    let sa = 0, sb = 0; sets.forEach((x) => { if (+x.a > +x.b) sa++; else if (+x.b > +x.a) sb++; });
    if (sa !== sb) fullForm.push((sa > sb) === (side === "A") ? "W" : "L");
  }
  for (let i = fullForm.length - 1; i >= 0; i--) { if (!kind) kind = fullForm[i]; if (fullForm[i] !== kind) break; streak++; }

  const relTable = (rows, title, empty) => `
    <h3 class="h3">${title}</h3>
    <div class="card flush">
      ${rows.length ? `<div class="trow thead c3"><span>VĐV</span><span>Trận</span><span>Thắng</span><span>%</span></div>
      ${rows.map((x) => `<a class="trow c3" href="#/player/${x.pid}"><span class="pname">${esc(pname(x.pid, map))}</span><span>${x.played}</span><span>${x.won}</span><span class="${x.rate >= 0.5 ? "pos" : "neg"}">${pct(x.rate)}</span></a>`).join("")}`
      : `<p class="pad muted">${empty}</p>`}
    </div>`;

  const hist = mine.slice().reverse();
  return `
  <a class="back" href="#/players">${icon("back")} VĐV</a>
  <div class="card hero">
    <div class="avatar lg">${esc(p.name.slice(0, 1).toUpperCase())}</div>
    <div class="grow">
      <h2 class="h">${esc(p.name)} ${p.active === false ? `<span class="tag muted">ẩn</span>` : ""}</h2>
      ${isStaff() ? `<div class="small"><span class="tag lv" title="Chỉ Admin và Quản trị viên thấy">Trình độ: ${levelLabel(levelOf(pid))}</span></div>` : ""}
      <div class="muted small">${overall ? `Hạng ${overall.rank} tổng · ${overall.points} điểm` : "Chưa có trận nào được tính"}${overall?.title ? ` · <span class="tag ${overall.tk}">${overall.title}</span>` : ""}</div>
      ${streak > 1 ? `<div class="small ${kind === "W" ? "pos" : "neg"}">${kind === "W" ? icon("flame") + " Chuỗi thắng" : icon("trendDown") + " Chuỗi thua"} ${streak} trận</div>` : ""}
    </div>
    ${isStaff() ? `<button class="icon-btn" id="pMenu" aria-label="Quản lý VĐV">${icon("more")}</button>` : ""}
  </div>
  <div class="grid4">
    <div class="kpi"><b>${s.points}</b><span>Điểm</span></div>
    <div class="kpi"><b>${s.played}</b><span>Trận</span></div>
    <div class="kpi"><b>${pct(s.rate)}</b><span>Thắng</span></div>
    <div class="kpi"><b class="${s.diff >= 0 ? "pos" : "neg"}">${signed(s.diff)}</b><span>Hiệu số</span></div>
  </div>
  <div class="card small kv">
    <div><span>Thắng – Thua</span><b>${s.won} – ${s.lost}</b></div>
    <div><span>Điểm TB/trận</span><b>${dec(s.ppm)}</b></div>
    <div><span>Điểm thưởng cách biệt</span><b>${s.bonus}</b></div>
    <div><span>Số buổi</span><b>${s.days}</b></div>
    <div><span>Điểm cộng / trừ</span><b>${s.pf} / ${s.pa}</b></div>
    <div><span>Set thắng / thua</span><b>${s.setsW} / ${s.setsL}</b></div>
    <div><span>Số lần Top buổi</span><b class="medals">${dayTops.map((n, i) => `<span class="dtop">${medal(i + 1, 16)} ${n}</span>`).join("")}</b></div>
    <div><span>Phong độ gần đây</span><b class="form">${fullForm.slice(-10).map((x) => `<i class="dot ${x === "W" ? "w" : "l"}"></i>`).join("") || "–"}</b></div>
  </div>
  ${relTable(rel.partners, `${icon("link")} Đánh cặp với`, "Chưa đánh đôi.")}
  ${relTable(rel.rivals, `${icon("swords")} Đối đầu`, "Chưa có đối thủ.")}
  <h3 class="h3">${icon("history")} Lịch sử (${hist.length} trận)</h3>
  <div class="stack-s">${hist.slice(0, histLimit).map((m) => `<div class="small muted">${m.date.split("-").reverse().join("/")}</div>${matchCard(m, map, pid)}`).join("")}</div>
  ${hist.length > histLimit ? `<button class="btn ghost block" id="more">Xem thêm</button>` : ""}`;
}

function bindDetail(el, pid) {
  el.querySelector("#more")?.addEventListener("click", () => { histLimit += 20; rerender({ fresh: true }); });
  el.querySelector("#pMenu")?.addEventListener("click", () => adminMenu(pid));
}

function adminMenu(pid) {
  const p = store.players.find((x) => x.id === pid);
  const wrap = document.createElement("div");
  wrap.className = "modal-wrap";
  wrap.innerHTML = `<div class="modal sheet">
    <h3>${esc(p.name)}</h3>
    <button class="btn block" data-a="rename">${icon("pencil")} Đổi tên</button>
    <button class="btn block" data-a="level">${icon("sliders")} Trình độ: ${levelLabel(levelOf(pid))}</button>
    <button class="btn block" data-a="toggle">${p.active === false ? icon("eye") + " Hiện lại" : icon("hide") + " Ẩn khỏi danh sách chọn"}</button>
    <button class="btn block" data-a="merge">${icon("link")} Gộp vào VĐV khác (trùng tên)</button>
    <button class="btn danger block" data-a="delete">${icon("trash")} Xóa VĐV</button>
    <button class="btn ghost block" data-a="close">Đóng</button>
  </div>`;
  document.body.appendChild(wrap);
  wrap.addEventListener("click", async (e) => {
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (!a && e.target !== wrap) return;
    wrap.remove();
    const b = store.backend;
    const used = store.matches.filter((m) => m.a?.includes(pid) || m.b?.includes(pid));
    try {
      if (a === "rename") {
        const n = await promptBox("Tên mới", p.name);
        if (n && n !== p.name) {
          if (store.players.some((x) => x.id !== pid && fold(x.name) === fold(n))) return toast("Tên đã tồn tại — dùng Gộp", "err");
          await b.update("players", pid, { name: n }); toast("Đã đổi tên");
        }
      } else if (a === "level") {
        const v = await pickLevel(p.name, levelOf(pid));
        if (v && v !== levelOf(pid)) { await b.set("staff", "levels", { [pid]: v }); toast(`${p.name}: ${levelLabel(v)}`); }
      } else if (a === "toggle") {
        await b.update("players", pid, { active: p.active === false }); toast("Đã cập nhật");
      } else if (a === "merge") {
        const others = store.players.filter((x) => x.id !== pid).sort((x, y) => viCompare(x.name, y.name));
        const target = await pickPlayer(others, `Gộp "${p.name}" vào:`);
        if (!target) return;
        if (!(await confirmBox(`Chuyển ${used.length} trận của "${p.name}" sang "${target.name}" và xóa "${p.name}"?`, "Gộp", true))) return;
        const swap = (arr) => (arr || []).map((x) => (x === pid ? target.id : x));
        await b.batch([
          ...used.map((m) => ({ type: "update", col: "matches", id: m.id, data: { a: swap(m.a), b: swap(m.b) } })),
          { type: "delete", col: "players", id: pid }
        ]);
        toast("Đã gộp"); go("#/player/" + target.id);
      } else if (a === "delete") {
        if (used.length) return toast(`VĐV có ${used.length} trận — hãy Ẩn hoặc Gộp thay vì xóa`, "err");
        if (!(await confirmBox(`Xóa VĐV "${p.name}"?`, "Xóa", true))) return;
        await b.remove("players", pid); toast("Đã xóa"); go("#/players");
      }
    } catch (err) { toast(b.errorText(err), "err"); }
  });
}

function pickPlayer(list, title) {
  return new Promise((resolve) => {
    const wrap = document.createElement("div");
    wrap.className = "modal-wrap";
    wrap.innerHTML = `<div class="modal sheet"><h3>${esc(title)}</h3>
      <div class="chips wrap">${list.map((x) => `<button class="chip" data-id="${x.id}">${esc(x.name)}</button>`).join("")}</div>
      <button class="btn ghost block" data-cancel>Hủy</button></div>`;
    wrap.addEventListener("click", (e) => {
      const id = e.target.closest("[data-id]")?.dataset.id;
      if (id || e.target === wrap || e.target.closest("[data-cancel]")) { wrap.remove(); resolve(list.find((x) => x.id === id) || null); }
    });
    document.body.appendChild(wrap);
  });
}

// Chọn trình độ VĐV (chỉ ban quản trị)
function pickLevel(name, current) {
  return new Promise((resolve) => {
    const wrap = document.createElement("div");
    wrap.className = "modal-wrap";
    wrap.innerHTML = `<div class="modal sheet"><h3>Trình độ · ${esc(name)}</h3>
      <p class="small muted">Dùng để chia đội cân bằng khi bốc cặp. Thành viên không thấy thông tin này.</p>
      <div class="stack-s">${LEVELS.map((l) => `<button class="btn block ${l.v === current ? "primary" : ""}" data-v="${l.v}">${l.label}</button>`).join("")}</div>
      <button class="btn ghost block" data-cancel style="margin-top:8px">Hủy</button></div>`;
    wrap.addEventListener("click", (e) => {
      const v = e.target.closest("[data-v]")?.dataset.v;
      if (v || e.target === wrap || e.target.closest("[data-cancel]")) { wrap.remove(); resolve(v ? Number(v) : null); }
    });
    document.body.appendChild(wrap);
  });
}
