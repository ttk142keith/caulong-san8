// Khung "Buổi hôm nay" trong tab Bốc thăm:
//   - Mọi thành viên: điểm danh, bốc trận, bốc lại, đổi thứ tự, bỏ trận khỏi hàng chờ, nhập tỷ số.
//   - Riêng Admin / Quản trị viên thấy tổng trình độ mỗi đội (thành viên không thấy trình độ trên giao diện).
// Trận trong hàng chờ tự biến mất khi đã có trận cùng 2 đội được nhập tỷ số trong ngày.
import { store, playersById, pname, isStaff, liveMatches, levelOf, sortedPlayers } from "../store.js";
import { icon } from "../icons.js";
import { matchOrder } from "../stats.js";
import { esc, fmtDate, todayISO, toast, promptBox, fold } from "../util.js";
import { go } from "../app.js";
import { drawMatch, splitQueue, dayLoad, lateOffset, sameTeams, playersOf } from "../draw.js";
import { startFromDraw } from "./form.js";

const rid = () => Math.random().toString(36).slice(2, 10);

function ctx() {
  const day = store.sessionDay || todayISO();
  const s = store.session;
  const map = playersById();
  const dayMatches = liveMatches().filter((m) => m.date === day).sort(matchOrder);
  const { pending } = splitQueue(s?.queue, dayMatches);
  const present = (s?.present || []).filter((p) => map.has(p));
  const offsets = { ...(s?.offsets || {}) };
  return { day, s, map, dayMatches, pending, present, offsets };
}

const names = (ids, map) => ids.map((p) => esc(pname(p, map))).join(", ");
const team = (t, map) => t.filter(Boolean).map((p) => esc(pname(p, map))).join(" · ");
// Số trận mỗi lượt: đủ để mọi người có mặt đều được vào sân (8 người = 2 trận)
const perTurn = (n) => Math.max(1, Math.ceil(n / 4));

export function renderSession() {
  const staff = isStaff();
  if (store.sessionBlocked) return staff
    ? `<div class="banner warn">${icon("clock")}<div><b>Bốc thăm chưa dùng được</b> — cần dán lại nội dung <code>firestore.rules</code> mới vào Firebase Console › Firestore › Rules rồi bấm Publish.</div></div>`
    : `<div class="banner warn">${icon("clock")}<div><b>Bốc thăm chưa dùng được</b> — báo Admin cập nhật cài đặt máy chủ.</div></div>`;
  const c = ctx();
  const L = dayLoad(c.dayMatches, c.offsets);
  const n = c.pending.length;

  const chips = c.present.map((pid) => `<span class="pchip">${esc(pname(pid, c.map))}<b title="Số trận đã đấu hôm nay">${L.played(pid)}</b>${c.offsets[pid] ? `<small>muộn</small>` : ""}</span>`).join("");

  const items = c.pending.map((q, i) => {
    const gone = playersOf(q).filter((p) => !c.present.includes(p));
    const sum = (t) => t.reduce((s, p) => s + levelOf(p), 0);
    // Chỉ ban quản trị thấy tổng trình độ mỗi đội
    const info = staff ? `Trình độ ${sum(q.a)} – ${sum(q.b)}` : "";
    return `<div class="qitem ${i === 0 ? "next" : ""}">
      <div class="qhead">
        <span class="qno">${i === 0 ? "Tiếp theo" : "Trận thứ " + (i + 1)}</span>
        <span class="qtools">
          ${i > 0 ? `<button class="icon-btn" data-qup="${i}" aria-label="Đưa lên trước" title="Đưa lên trước">${icon("arrowUp")}</button>` : ""}
          ${i < n - 1 ? `<button class="icon-btn" data-qdown="${i}" aria-label="Đưa xuống sau" title="Đưa xuống sau">${icon("arrowDown")}</button>` : ""}
          <button class="icon-btn" data-qredo="${i}" aria-label="Bốc lại trận này" title="Bốc lại trận này">${icon("shuffle")}</button>
          <button class="icon-btn" data-qdel="${i}" aria-label="Bỏ trận này" title="Bỏ trận này">${icon("x")}</button>
        </span>
      </div>
      <div class="qteams"><span>${team(q.a, c.map)}</span><i>vs</i><span class="r">${team(q.b, c.map)}</span></div>
      ${info ? `<div class="qinfo">${info}</div>` : ""}
      ${gone.length ? `<div class="qinfo bad">${icon("ban")} ${names(gone, c.map)} không còn có mặt — bấm bốc lại</div>` : ""}
      <button class="btn sm block ${i === 0 ? "primary" : ""}" data-qplay="${i}">${icon("pencil")} Nhập tỷ số</button>
    </div>`;
  }).join("");

  const enough = c.present.length >= 4;
  const k = perTurn(c.present.length);
  const actions = enough
    ? `<div class="row gap">
        <button class="btn primary grow" id="sesDraw">${icon("shuffle")} Bốc trận tiếp</button>
        ${k > 1 ? `<button class="btn grow" id="sesDrawTurn">Bốc cả lượt (${k} trận)</button>` : ""}
      </div>`
    : `<p class="hint">Cần ít nhất 4 người có mặt để bốc cặp.</p>`;

  return `
  <section class="card session">
    <div class="shead">
      <div class="grow"><div class="stitle">${icon("calendar")} Buổi hôm nay</div>
        <div class="small muted">${fmtDate(c.day, true)}${c.present.length ? ` · ${c.present.length} có mặt` : ""}</div></div>
      <button class="btn sm" id="sesCheckin">${icon("userPlus")} Điểm danh</button>
    </div>
    ${c.present.length
      ? `<div class="pchips">${chips}</div>`
      : `<p class="small muted">Chưa ai điểm danh. Chọn những người có mặt để bốc cặp.</p>`}
    ${n ? `<div class="qlist">${items}</div>` : ""}
    ${actions}
    ${c.present.length ? `<p class="hint">Số cạnh tên: số trận đã đấu hôm nay. Ai ít trận hơn được vào sân trước; vừa đấu xong thì được nghỉ nếu còn người chờ.</p>` : ""}
  </section>`;
}

// ----- Ghi dữ liệu -----
// Ghi cả buổi (mọi thành viên); các trận đã nhập tỷ số được dọn khỏi hàng chờ.
async function saveSession(patch) {
  const c = ctx();
  await store.backend.set("sessions", c.day, { date: c.day, present: c.present, offsets: c.offsets, queue: c.pending, ...patch });
}
const run = async (fn, ok) => { try { await fn(); if (ok) toast(ok); } catch (e) { toast(store.backend.errorText(e), "err"); } };

function drawOne(c, history, avoid = null) {
  return drawMatch({ present: c.present, history, offsets: c.offsets, level: levelOf, avoid });
}

export function bindSession(el) {
  el.querySelector("#sesCheckin")?.addEventListener("click", checkinModal);

  el.querySelector("#sesDraw")?.addEventListener("click", () => {
    const c = ctx();
    const m = drawOne(c, [...c.dayMatches, ...c.pending]);
    if (!m) return toast("Cần ít nhất 4 người có mặt", "err");
    run(() => saveSession({ queue: [...c.pending, { id: rid(), ...m, at: Date.now() }] }), "Đã bốc trận mới");
  });
  el.querySelector("#sesDrawTurn")?.addEventListener("click", () => {
    const c = ctx();
    const queue = [...c.pending];
    for (let i = 0; i < perTurn(c.present.length); i++) {
      const m = drawOne(c, [...c.dayMatches, ...queue]);
      if (!m) break;
      queue.push({ id: rid(), ...m, at: Date.now() });
    }
    run(() => saveSession({ queue }), `Đã bốc ${queue.length - c.pending.length} trận`);
  });

  const withQueue = (attr, fn) => el.querySelectorAll(`[${attr}]`).forEach((b) => b.addEventListener("click", () => {
    const c = ctx();
    const i = Number(b.getAttribute(attr));
    if (!c.pending[i]) return;
    fn(c, i, [...c.pending]);
  }));
  const move = (c, i, j, q) => { [q[i], q[j]] = [q[j], q[i]]; run(() => saveSession({ queue: q })); };
  withQueue("data-qup", (c, i, q) => move(c, i, i - 1, q));
  withQueue("data-qdown", (c, i, q) => move(c, i, i + 1, q));
  withQueue("data-qdel", (c, i, q) => { q.splice(i, 1); run(() => saveSession({ queue: q }), "Đã bỏ trận khỏi hàng chờ"); });
  withQueue("data-qredo", (c, i, q) => {
    const history = [...c.dayMatches, ...q.slice(0, i)];
    let m = null;
    for (let t = 0; t < 8; t++) { m = drawOne(c, history, q[i]); if (m && !sameTeams(m, q[i])) break; }
    if (!m) return toast("Cần ít nhất 4 người có mặt", "err");
    if (sameTeams(m, q[i])) return toast("Không có cách chia khác công bằng hơn. Có thể đổi người khi nhập tỷ số.", "err");
    q[i] = { ...q[i], ...m, at: Date.now() };
    run(() => saveSession({ queue: q }), "Đã bốc lại");
  });
  withQueue("data-qplay", (c, i, q) => { startFromDraw({ a: q[i].a, b: q[i].b, date: c.day }); go("#/add"); });
}

// ----- Điểm danh -----
function checkinModal() {
  const c = ctx();
  const sel = new Set(c.present);
  const list = sortedPlayers(true);
  for (const pid of c.present) if (!list.some((p) => p.id === pid)) list.push(c.map.get(pid));

  const wrap = document.createElement("div");
  wrap.className = "modal-wrap";
  const chip = (p) => `<button type="button" class="chip ${sel.has(p.id) ? "on" : ""}" data-ci="${p.id}" data-fold="${esc(fold(p.name))}">${esc(p.name)}</button>`;
  wrap.innerHTML = `<div class="modal sheet" role="dialog" aria-modal="true">
    <h3>Điểm danh · ${fmtDate(c.day)}</h3>
    <p class="small muted">Chạm tên để đánh dấu có mặt hoặc vắng (về sớm). Người đến muộn được tính bù số trận để không phải đánh liền nhiều trận.</p>
    ${list.length > 14 ? `<input class="input" name="ciFilter" placeholder="Tìm VĐV…" autocomplete="off" style="margin-bottom:8px">` : ""}
    <div class="chips wrap" id="ciList">${list.map(chip).join("")}<button type="button" class="chip add" data-cinew>${icon("plus")} VĐV mới</button></div>
    <div class="row gap end">
      <button type="button" class="btn ghost" data-cancel>Hủy</button>
      <button type="button" class="btn primary" data-save>Lưu (${sel.size} có mặt)</button>
    </div></div>`;
  const close = () => wrap.remove();
  const count = () => { wrap.querySelector("[data-save]").textContent = `Lưu (${sel.size} có mặt)`; };

  wrap.addEventListener("click", async (e) => {
    if (e.target === wrap || e.target.closest("[data-cancel]")) return close();
    const ci = e.target.closest("[data-ci]");
    if (ci) {
      const pid = ci.dataset.ci;
      if (sel.has(pid)) sel.delete(pid); else sel.add(pid);
      ci.classList.toggle("on", sel.has(pid));
      return count();
    }
    if (e.target.closest("[data-cinew]")) {
      const name = await promptBox("Tên VĐV mới (trình độ mặc định: Trung bình)", "", "Thêm");
      if (!name) return;
      const dup = store.players.find((p) => fold(p.name) === fold(name));
      let pid = dup?.id;
      if (!dup) {
        try { pid = await store.backend.add("players", { name, active: true, createdBy: store.user.uid }); }
        catch (err) { return toast(store.backend.errorText(err), "err"); }
        toast("Đã thêm VĐV " + name);
      } else toast(`${dup.name} đã có trong danh sách`);
      sel.add(pid);
      const old = wrap.querySelector(`[data-ci="${pid}"]`);
      if (old) old.classList.add("on");
      else wrap.querySelector("[data-cinew]").insertAdjacentHTML("beforebegin", chip({ id: pid, name: dup?.name || name }));
      return count();
    }
    if (e.target.closest("[data-save]")) {
      const now = ctx();
      const stay = now.present.filter((p) => sel.has(p));
      const added = [...sel].filter((p) => !now.present.includes(p));
      const history = [...now.dayMatches, ...now.pending];
      const offsets = { ...now.offsets };
      // Người mới vào khi buổi đã đấu: bù số trận bằng người ít trận nhất đang có mặt
      for (const pid of added) offsets[pid] = lateOffset(pid, stay, history, offsets);
      close();
      run(() => saveSession({ present: [...stay, ...added], offsets }), `Đã lưu điểm danh: ${sel.size} người`);
    }
  });
  wrap.querySelector('[name="ciFilter"]')?.addEventListener("input", (e) => {
    const q = fold(e.target.value);
    wrap.querySelectorAll("[data-ci]").forEach((b) => (b.style.display = !q || b.dataset.fold.includes(q) ? "" : "none"));
  });
  document.body.appendChild(wrap);
}
