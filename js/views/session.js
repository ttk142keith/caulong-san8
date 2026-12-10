// Khung "Buổi hôm nay" trong tab Bốc thăm:
//   - Mọi thành viên: điểm danh, bốc trận, bốc lại (từng trận hoặc cả lượt), đổi thứ tự, bỏ trận khỏi hàng chờ, nhập tỷ số.
//   - Riêng Admin / Quản trị viên thấy điểm trung bình mỗi đội, người chưa phân loại trình độ và chấm điểm ngay tại đây
//     (thành viên không thấy trình độ trên giao diện).
// Trận trong hàng chờ tự biến mất khi đã có trận cùng 2 đội được nhập tỷ số trong ngày.
import { store, playersById, pname, isStaff, liveMatches, sortedPlayers, drawSkill, isUnrated, saveSkill, isFemale } from "../store.js";
import { icon } from "../icons.js";
import { matchOrder } from "../stats.js";
import { esc, fmtDate, todayISO, toast, promptBox, fold } from "../util.js";
import { go } from "../app.js";
import { drawMatch, splitQueue, dayLoad, lateOffset, sameTeams, playersOf, teamAvg, fmtSkill, teamsKey, teamsFromKey, DEFAULT_SKILL, SKILL_GUIDE } from "../draw.js";
import { startFromDraw } from "./form.js";
import { pickSkill, skillSelect, bindSkillSelects, femaleToggle, bindFemaleToggles, askFemale } from "./common.js";

const rid = () => Math.random().toString(36).slice(2, 10);
// Số cách chia đã bỏ được nhớ cho mỗi trận khi bốc lại (để bấm nhiều lần không quay về cách cũ)
const MAX_SKIP = 12;

// Ngữ cảnh buổi dựng từ một bản dữ liệu buổi (mặc định: bản đang hiển thị; khi ghi: bản mới nhất trên máy chủ)
function ctx(s = store.session) {
  const day = store.sessionDay || todayISO();
  const map = playersById();
  const dayMatches = liveMatches().filter((m) => m.date === day).sort(matchOrder);
  const { pending } = splitQueue(s?.queue, dayMatches);
  const present = (s?.present || []).filter((p) => map.has(p));
  const offsets = { ...(s?.offsets || {}) };
  return { day, s, map, dayMatches, pending, present, offsets };
}

const names = (ids, map) => ids.map((p) => esc(pname(p, map))).join(", ");
const team = (t, map) => t.filter(Boolean).map((p) => esc(pname(p, map))).join(" · ");
const sameFour = (x, y) => playersOf(x).slice().sort().join("|") === playersOf(y).slice().sort().join("|");
// Mã của một trận trong hàng chờ (nút bấm gắn theo mã, không theo vị trí — vị trí có thể đổi do người khác)
const qkey = (q) => q.id || teamsKey(q);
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
  // Chỉ ban quản trị thấy ai chưa được chấm trình độ
  const unrated = staff ? c.present.filter(isUnrated) : [];

  const chips = c.present.map((pid) => {
    const q = staff && isUnrated(pid);
    return `<span class="pchip ${q ? "unrated" : ""}"${q ? ` title="Chưa phân loại trình độ"` : ""}>${esc(pname(pid, c.map))}${isFemale(pid, c.map) ? `<em title="VĐV nữ">nữ</em>` : ""}${q ? `<i>?</i>` : ""}<b title="Số trận đã đấu hôm nay">${L.played(pid)}</b>${c.offsets[pid] ? `<small>muộn</small>` : ""}</span>`;
  }).join("");

  // Các trận bốc cùng một lần "Bốc cả lượt" được bốc lại cùng nhau
  const turnSize = {};
  for (const q of c.pending) if (q.turn) turnSize[q.turn] = (turnSize[q.turn] || 0) + 1;
  const turnShown = new Set();

  const items = c.pending.map((q, i) => {
    const gone = playersOf(q).filter((p) => !c.present.includes(p));
    let head = "";
    if (q.turn && turnSize[q.turn] > 1 && !turnShown.has(q.turn)) {
      turnShown.add(q.turn);
      head = `<div class="qturn"><span>Lượt bốc cùng lúc · ${turnSize[q.turn]} trận</span>
        <button class="btn sm" data-tredo="${esc(q.turn)}" title="Bốc lại tất cả các trận của lượt này">${icon("shuffle")} Bốc lại cả lượt</button></div>`;
    }
    // Đúng 4 người này đã cùng sân trước đó trong buổi (kể cả trận xếp trước trong hàng chờ)
    const again = [...c.dayMatches, ...c.pending.slice(0, i)].some((m) => sameFour(m, q));
    let info = "";
    if (staff) {
      const unr = playersOf(q).filter(isUnrated);
      info = `Điểm TB ${fmtSkill(teamAvg(q.a, drawSkill))} – ${fmtSkill(teamAvg(q.b, drawSkill))}`
        + (unr.length ? ` · ${names(unr, c.map)} chưa phân loại (tính ${DEFAULT_SKILL})` : "");
    }
    const k = esc(qkey(q));
    return `${head}<div class="qitem ${i === 0 ? "next" : ""}">
      <div class="qhead">
        <span class="qno">${i === 0 ? "Tiếp theo" : "Trận thứ " + (i + 1)}</span>
        <span class="qtools">
          ${i > 0 ? `<button class="icon-btn" data-qup="${k}" aria-label="Đưa lên trước" title="Đưa lên trước">${icon("arrowUp")}</button>` : ""}
          ${i < n - 1 ? `<button class="icon-btn" data-qdown="${k}" aria-label="Đưa xuống sau" title="Đưa xuống sau">${icon("arrowDown")}</button>` : ""}
          <button class="icon-btn" data-qredo="${k}" aria-label="Bốc lại trận này" title="Bốc lại trận này">${icon("shuffle")}</button>
          <button class="icon-btn" data-qdel="${k}" aria-label="Bỏ trận này" title="Bỏ trận này">${icon("x")}</button>
        </span>
      </div>
      <div class="qteams"><span>${team(q.a, c.map)}</span><i>vs</i><span class="r">${team(q.b, c.map)}</span></div>
      ${info ? `<div class="qinfo">${info}</div>` : ""}
      ${again ? `<div class="qinfo warn">${icon("history")}<span>Đúng 4 người này đã cùng sân hôm nay — bấm ${icon("shuffle")} để bốc lại nếu muốn đổi người</span></div>` : ""}
      ${gone.length ? `<div class="qinfo bad">${icon("ban")} ${names(gone, c.map)} không còn có mặt — bấm bốc lại</div>` : ""}
      <button class="btn sm block ${i === 0 ? "primary" : ""}" data-qplay="${k}">${icon("pencil")} Nhập tỷ số</button>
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

  const rateBanner = unrated.length
    ? `<div class="banner warn">${icon("sliders")}<div class="grow"><b>${unrated.length} người chưa phân loại trình độ:</b> ${names(unrated, c.map)}. Đang tính tạm ${DEFAULT_SKILL} điểm khi chia đội.
        <div><button class="btn sm" id="sesRate" style="margin-top:6px">${icon("sliders")} Chấm điểm ngay</button></div></div></div>`
    : "";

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
    ${rateBanner}
    ${n ? `<div class="qlist">${items}</div>` : ""}
    ${actions}
    ${c.present.length ? `<p class="hint">Số cạnh tên: số trận đã đấu hôm nay. Ai ít trận hơn được vào sân trước; vừa đấu xong thường được nghỉ nếu còn người chờ. Hai đội được chia sao cho trình độ trung bình gần nhau, hạn chế gặp lại đồng đội và đối thủ cũ trong buổi.${c.present.some((p) => isFemale(p, c.map)) ? " Có VĐV nữ: ưu tiên hai đội có số nữ bằng nhau (đôi nam–nữ gặp đôi nam–nữ), nam được xoay vòng đánh cặp với nữ." : ""} Chưa vừa ý hoặc gặp lại đúng 4 người cũ: bấm ${icon("shuffle")} để bốc lại trận đó, hoặc <b>Bốc lại cả lượt</b> để đổi cả nhóm.</p>` : ""}
  </section>`;
}

// ----- Ghi dữ liệu -----
// Dừng thao tác và báo cho người bấm (không phải lỗi hệ thống)
const stop = (msg) => Object.assign(new Error(msg), { code: "stop" });
const offlineErr = (e) => ["unavailable", "deadline-exceeded"].includes(e?.code) || /offline/i.test(e?.message || "");
let busy = false;

// Ghi cả buổi (mọi thành viên) theo kiểu giao dịch: đọc bản MỚI NHẤT trên máy chủ, áp thay đổi rồi mới ghi.
// Hai máy bấm gần như cùng lúc thì máy sau được tính lại trên kết quả của máy trước — không mất kết quả của ai.
// change(c): c là ngữ cảnh dựng từ bản mới nhất; trả về { patch, msg }, null (không cần ghi) hoặc ném stop(msg).
// Các trận đã nhập tỷ số được dọn khỏi hàng chờ. Mất mạng: không giao dịch được nên ghi thẳng như trước
// (Firestore lưu trên máy, tự đồng bộ khi có mạng lại).
async function mutateSession(change) {
  if (busy) return;
  busy = true;
  let msg = "";
  const build = (cur) => {
    const c = ctx(cur);
    const r = change(c);
    msg = r?.msg || "";
    return r?.patch ? { date: c.day, present: c.present, offsets: c.offsets, queue: c.pending, ...r.patch } : null;
  };
  const b = store.backend;
  const day = store.sessionDay || todayISO();
  const direct = async () => { const next = build(store.session); if (next) await b.set("sessions", day, next); };
  try {
    if (!b.transact || navigator.onLine === false) await direct();
    else {
      try { await b.transact("sessions", day, build); }
      catch (e) { if (!offlineErr(e)) throw e; await direct(); }
    }
    if (msg) toast(msg);
  } catch (e) {
    toast(e?.code === "stop" ? e.message : b.errorText(e), "err");
  } finally { busy = false; }
}
// Vị trí hiện tại của một trận trong hàng chờ mới nhất
function indexOf(c, key) {
  const i = c.pending.findIndex((q) => qkey(q) === key);
  if (i < 0) throw stop("Trận này không còn trong hàng chờ");
  return i;
}
const CHANGED = "Hàng chờ vừa được người khác cập nhật — xem lại rồi bấm tiếp nếu cần";

function drawOne(c, history, avoid = []) {
  return drawMatch({ present: c.present, history, offsets: c.offsets, skill: drawSkill, female: (p) => isFemale(p, c.map), avoid });
}
// Các cách chia đã bỏ của một trận trong hàng chờ
const skipped = (q) => (q.skip || []).map(teamsFromKey);
const withSkip = (q, keys) => [...new Set([...(q.skip || []), ...keys])].slice(-MAX_SKIP);

// Người đã được xếp vào các trận phía sau trong hàng chờ được tính như đã đấu thêm 1 trận,
// để bốc lại một trận không kéo người của trận sau sang (lượt 8 người vẫn đủ 2 trận, không ai trùng).
function withLater(c, later) {
  const offsets = { ...c.offsets };
  for (const m of later) for (const p of playersOf(m)) offsets[p] = (offsets[p] || 0) + 1;
  return { ...c, offsets };
}

// 4 người này bắt buộc vào sân (đang ít trận nhất, không còn ai khác cùng mức)?
function forcedFour(c, history) {
  const L = dayLoad(history, c.offsets);
  const counts = c.present.map(L.count).sort((x, y) => x - y);
  return counts.filter((v) => v <= counts[3]).length === 4;
}

// Bốc lại 1 trận: tránh cách chia đang có và các cách đã bỏ trước đó (ưu tiên ra nhóm 4 người khác).
// Thử hết mọi cách rồi thì bắt đầu vòng mới, chỉ tránh cách đang có.
function redrawOne(c, history, q) {
  const avoid = [q, ...skipped(q)];
  let m = drawOne(c, history, avoid);
  let skip = withSkip(q, [teamsKey(q)]);
  if (m && avoid.some((x) => sameTeams(x, m))) {
    m = drawOne(c, history, [q]);
    skip = [teamsKey(q)];
  }
  return m && { ...q, a: m.a, b: m.b, at: Date.now(), skip };
}

export function bindSession(el) {
  el.querySelector("#sesCheckin")?.addEventListener("click", checkinModal);
  el.querySelector("#sesRate")?.addEventListener("click", () => rateModal(ctx().present.filter(isUnrated)));

  // Bốc mới dựa trên hàng chờ đang thấy: nếu đúng lúc đó người khác vừa bốc thêm trận thì dừng lại,
  // để hai người cùng bấm "Bốc trận tiếp" không ra 2 trận.
  const seenIds = () => ctx().pending.map(qkey);
  const othersDrew = (c, seen) => c.pending.some((q) => !seen.includes(qkey(q)));

  el.querySelector("#sesDraw")?.addEventListener("click", () => {
    const seen = seenIds();
    mutateSession((c) => {
      if (othersDrew(c, seen)) throw stop(CHANGED);
      const m = drawOne(c, [...c.dayMatches, ...c.pending]);
      if (!m) throw stop("Cần ít nhất 4 người có mặt");
      return { patch: { queue: [...c.pending, { id: rid(), ...m, at: Date.now(), turn: rid() }] }, msg: "Đã bốc trận mới" };
    });
  });
  el.querySelector("#sesDrawTurn")?.addEventListener("click", () => {
    const seen = seenIds();
    mutateSession((c) => {
      if (othersDrew(c, seen)) throw stop(CHANGED);
      const queue = [...c.pending];
      const turn = rid();
      for (let i = 0; i < perTurn(c.present.length); i++) {
        const m = drawOne(c, [...c.dayMatches, ...queue]);
        if (!m) break;
        queue.push({ id: rid(), ...m, at: Date.now(), turn });
      }
      if (queue.length === c.pending.length) throw stop("Cần ít nhất 4 người có mặt");
      return { patch: { queue }, msg: `Đã bốc ${queue.length - c.pending.length} trận` };
    });
  });

  // Nút của từng trận gắn theo mã trận. seen: trận đúng như lúc bấm (để biết người khác vừa bốc lại hay chưa).
  const withQueue = (attr, fn) => el.querySelectorAll(`[${attr}]`).forEach((b) => b.addEventListener("click", () => {
    const key = b.getAttribute(attr);
    const seen = ctx().pending.find((q) => qkey(q) === key);
    if (seen) fn(key, seen);
  }));
  const move = (key, d) => mutateSession((c) => {
    const q = [...c.pending];
    const i = indexOf(c, key), j = i + d;
    if (j < 0 || j >= q.length) return null;
    [q[i], q[j]] = [q[j], q[i]];
    return { patch: { queue: q } };
  });
  withQueue("data-qup", (key) => move(key, -1));
  withQueue("data-qdown", (key) => move(key, 1));
  withQueue("data-qdel", (key) => mutateSession((c) => {
    const q = c.pending.filter((x) => qkey(x) !== key);
    if (q.length === c.pending.length) return { msg: "Trận này đã được bỏ" };
    return { patch: { queue: q }, msg: "Đã bỏ trận khỏi hàng chờ" };
  }));
  withQueue("data-qredo", (key, seen) => mutateSession((c) => {
    const q = [...c.pending];
    const i = indexOf(c, key);
    const old = q[i];
    if (teamsKey(old) !== teamsKey(seen)) throw stop("Trận này vừa được người khác bốc lại — xem kết quả mới");
    const history = [...c.dayMatches, ...q.slice(0, i)];
    const cc = withLater(c, q.slice(i + 1));
    const next = redrawOne(cc, history, old);
    if (!next) throw stop("Cần ít nhất 4 người có mặt");
    if (sameTeams(next, old)) throw stop("Không có cách chia khác. Có thể đổi người khi nhập tỷ số.");
    q[i] = next;
    const inTurn = old.turn && q.filter((x) => x.turn === old.turn).length > 1;
    const msg = !sameFour(next, old) ? "Đã bốc lại"
      : inTurn ? "Đã đổi cách chia. Muốn đổi người: bấm “Bốc lại cả lượt”"
      : forcedFour(cc, history) ? "Đã đổi cách chia — 4 người này ít trận nhất nên bắt buộc vào sân"
      : "Đã bốc lại: giữ 4 người, đổi cách chia đội";
    return { patch: { queue: q }, msg };
  }));
  withQueue("data-qplay", (key, seen) => { startFromDraw({ a: seen.a, b: seen.b, date: ctx().day }); go("#/add"); });

  // Bốc lại cả lượt: mọi trận của lượt tránh tất cả các nhóm / cách chia cũ của lượt đó, nên ra nhóm người mới
  el.querySelectorAll("[data-tredo]").forEach((b) => b.addEventListener("click", () => {
    const turn = b.dataset.tredo;
    const sig = (c) => c.pending.filter((x) => x.turn === turn).map(teamsKey).sort().join(",");
    const seen = sig(ctx());
    mutateSession((c) => {
      if (sig(c) !== seen) throw stop("Lượt này vừa được người khác bốc lại — xem kết quả mới");
      const q = [...c.pending];
      const idx = q.map((x, i) => (x.turn === turn ? i : -1)).filter((i) => i >= 0);
      if (idx.length < 2) return null;
      const old = idx.map((i) => q[i]);
      const avoid = old.flatMap((x) => [x, ...skipped(x)]);
      const keys = old.map(teamsKey);
      for (const i of idx) {
        const cc = withLater(c, q.slice(i + 1).filter((x) => x.turn !== turn));
        const m = drawOne(cc, [...c.dayMatches, ...q.slice(0, i)], avoid);
        if (!m) throw stop("Cần ít nhất 4 người có mặt");
        q[i] = { ...q[i], a: m.a, b: m.b, at: Date.now(), skip: withSkip(q[i], keys) };
      }
      if (idx.every((i, k) => sameTeams(q[i], old[k]))) throw stop("Không có cách chia khác cho lượt này");
      return { patch: { queue: q }, msg: `Đã bốc lại cả lượt (${idx.length} trận)` };
    });
  }));
}

// ----- Chấm nhanh trình độ cho người chưa phân loại (ban quản trị) -----
function rateModal(pids) {
  if (!pids.length) return;
  const wrap = document.createElement("div");
  wrap.className = "modal-wrap";
  wrap.innerHTML = `<div class="modal sheet" role="dialog" aria-modal="true">
    <h3>Chấm trình độ</h3>
    <p class="small muted">Chọn điểm từ 1 đến 10 — ${SKILL_GUIDE}. Lưu ngay khi chọn; thành viên không thấy.</p>
    <div class="card flush">${pids.map((pid) => `<div class="lvrow"><span class="pname">${esc(pname(pid))}</span>${femaleToggle(pid)}${skillSelect(pid)}</div>`).join("")}</div>
    <div class="row gap end"><button type="button" class="btn primary" data-close>Xong</button></div></div>`;
  wrap.addEventListener("click", (e) => { if (e.target === wrap || e.target.closest("[data-close]")) wrap.remove(); });
  bindSkillSelects(wrap);
  bindFemaleToggles(wrap);
  document.body.appendChild(wrap);
}

// ----- Điểm danh -----
function checkinModal() {
  const c = ctx();
  const staff = isStaff();
  const sel = new Set(c.present);
  const initial = new Set(c.present);
  const list = sortedPlayers(true);
  for (const pid of c.present) if (!list.some((p) => p.id === pid)) list.push(c.map.get(pid));

  const wrap = document.createElement("div");
  wrap.className = "modal-wrap";
  const chip = (p) => `<button type="button" class="chip ${sel.has(p.id) ? "on" : ""}" data-ci="${p.id}" data-fold="${esc(fold(p.name))}">${esc(p.name)}${staff && isUnrated(p.id) ? ` <small title="Chưa phân loại trình độ">?</small>` : ""}</button>`;
  wrap.innerHTML = `<div class="modal sheet" role="dialog" aria-modal="true">
    <h3>Điểm danh · ${fmtDate(c.day)}</h3>
    <p class="small muted">Chạm tên để đánh dấu có mặt hoặc vắng (về sớm). Người đến muộn được tính bù số trận để không phải đánh liền nhiều trận.${staff ? " Dấu ? là người chưa phân loại trình độ." : ""}</p>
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
      const name = await promptBox(staff ? "Tên VĐV mới" : "Tên VĐV mới (ban quản trị sẽ chấm trình độ sau)", "", "Thêm");
      if (!name) return;
      const dup = store.players.find((p) => fold(p.name) === fold(name));
      let pid = dup?.id;
      if (!dup) {
        // Ban quản trị chọn luôn nam / nữ (dùng khi bốc cặp); bỏ qua = nam, sửa sau ở Trình độ VĐV
        const fem = staff ? await askFemale(name) : null;
        try { pid = await store.backend.add("players", { name, active: true, createdBy: store.user.uid, ...(fem ? { female: true } : {}) }); }
        catch (err) { return toast(store.backend.errorText(err), "err"); }
        toast("Đã thêm VĐV " + name);
        // Ban quản trị chấm luôn trình độ cho người mới; bỏ qua thì người đó ở trạng thái "Chưa phân loại"
        if (staff) {
          const v = await pickSkill(name, null, "Để sau");
          if (v) {
            try { await saveSkill(pid, v); toast(`${name}: ${v}/10`); }
            catch (err) { toast(store.backend.errorText(err), "err"); }
          }
        }
      } else toast(`${dup.name} đã có trong danh sách`);
      sel.add(pid);
      const old = wrap.querySelector(`[data-ci="${pid}"]`);
      if (old) old.classList.add("on");
      else wrap.querySelector("[data-cinew]").insertAdjacentHTML("beforebegin", chip({ id: pid, name: dup?.name || name }));
      return count();
    }
    if (e.target.closest("[data-save]")) {
      // Chỉ áp phần mình đã đổi (thêm / bỏ ai) lên danh sách mới nhất, để không xóa người
      // mà máy khác vừa điểm danh trong lúc bảng này đang mở
      const added = [...sel].filter((p) => !initial.has(p));
      const removed = new Set([...initial].filter((p) => !sel.has(p)));
      close();
      mutateSession((now) => {
        const stay = now.present.filter((p) => !removed.has(p));
        const add = added.filter((p) => !stay.includes(p));
        const history = [...now.dayMatches, ...now.pending];
        const offsets = { ...now.offsets };
        // Người mới vào khi buổi đã đấu: bù số trận bằng người ít trận nhất đang có mặt
        for (const pid of add) offsets[pid] = lateOffset(pid, stay, history, offsets);
        const present = [...stay, ...add];
        return { patch: { present, offsets }, msg: `Đã lưu điểm danh: ${present.length} người` };
      });
    }
  });
  wrap.querySelector('[name="ciFilter"]')?.addEventListener("input", (e) => {
    const q = fold(e.target.value);
    wrap.querySelectorAll("[data-ci]").forEach((b) => (b.style.display = !q || b.dataset.fold.includes(q) ? "" : "none"));
  });
  document.body.appendChild(wrap);
}
