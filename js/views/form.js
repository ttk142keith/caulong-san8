import { store, playersById, pname, canEditMatch, isStaff, matchStatus, liveMatches, reviewFields } from "../store.js";
import { icon, medal } from "../icons.js";
import { matchResult, validateMatch } from "../stats.js";
import { esc, fmtDate, fmtTime, todayISO, toast, confirmBox, promptBox, fold } from "../util.js";
import { render as rerender, go } from "../app.js";
import { matchCard, senderLabel, rejectMatch } from "./common.js";

const SLOTS = ["a0", "a1", "b0", "b1"];
let draft = null;
let lastSavedId = null;
let busy = false;

function blank(keep = {}) {
  const date = keep.date || todayISO();
  return {
    id: null, date, round: suggestRound(date), bestOf: keep.bestOf || 1,
    a: [null, null], b: [null, null], sets: [{ a: "", b: "" }, { a: "", b: "" }, { a: "", b: "" }],
    note: "", active: "a0", roundTouched: false
  };
}

// Số trận mỗi vòng: lấy theo buổi gần nhất TRƯỚC buổi đang nhập (mặc định 2)
// (gồm cả trận đang chờ duyệt, bỏ trận bị từ chối)
function perRound(curDate) {
  const live = liveMatches();
  const dates = [...new Set(live.map((m) => m.date))].filter((d) => d < curDate).sort();
  const last = dates[dates.length - 1];
  if (!last) return 2;
  const counts = {};
  live.filter((m) => m.date === last).forEach((m) => (counts[m.round || 1] = (counts[m.round || 1] || 0) + 1));
  return Math.max(1, ...Object.values(counts));
}
function suggestRound(date, exceptId = null) {
  const ms = liveMatches().filter((m) => m.date === date && m.id !== exceptId);
  if (!ms.length) return 1;
  const max = Math.max(...ms.map((m) => m.round || 1));
  const cnt = ms.filter((m) => (m.round || 1) === max).length;
  return cnt >= perRound(date) ? max + 1 : max;
}

const getSlot = (s) => draft[s[0]][+s[1]];
const setSlot = (s, v) => { draft[s[0]][+s[1]] = v; };
const nextEmpty = () => SLOTS.find((s) => !getSlot(s)) || null;

// Mở màn nhập trận với 2 đội đã bốc sẵn (từ khung "Bốc cặp hôm nay")
export function startFromDraw({ a, b, date }) {
  draft = blank({ date });
  draft.a = [a[0] || null, a[1] || null];
  draft.b = [b[0] || null, b[1] || null];
  draft.active = null;
  lastSavedId = null;
}

export function enter(r) {
  if (r.name === "edit") {
    const m = store.matches.find((x) => x.id === r.param);
    draft = m ? fromMatch(m) : null;
  } else if (!draft || draft.id) {
    draft = blank();
  }
  lastSavedId = r.name === "add" ? lastSavedId : null;
}

function fromMatch(m) {
  const sets = [0, 1, 2].map((i) => ({ a: m.sets?.[i]?.a ?? "", b: m.sets?.[i]?.b ?? "" }));
  return {
    id: m.id, date: m.date, round: m.round || 1, bestOf: m.bestOf || ((m.sets || []).length > 1 ? 3 : 1),
    a: [m.a?.[0] || null, m.a?.[1] || null], b: [m.b?.[0] || null, m.b?.[1] || null],
    sets, note: m.note || "", active: null, roundTouched: true
  };
}

function orderedPlayers() {
  const sameDay = new Set();
  const count = new Map();
  for (const m of liveMatches()) {
    for (const pid of [...(m.a || []), ...(m.b || [])]) {
      if (!pid) continue;
      count.set(pid, (count.get(pid) || 0) + 1);
      if (m.date === draft.date) sameDay.add(pid);
    }
  }
  const chosen = new Set([...draft.a, ...draft.b].filter(Boolean));
  return store.players
    .filter((p) => p.active !== false || chosen.has(p.id))
    .map((p) => ({ ...p, today: sameDay.has(p.id), n: count.get(p.id) || 0 }))
    .sort((x, y) => (y.today - x.today) || (y.n - x.n) || x.name.localeCompare(y.name, "vi"));
}

function setsShown() { return draft.bestOf === 3 ? 3 : 1; }
function filledSets() {
  return draft.sets.slice(0, setsShown()).filter((s) => s.a !== "" && s.b !== "").map((s) => ({ a: Number(s.a), b: Number(s.b) }));
}

function resultText() {
  const fs = filledSets();
  if (!fs.length) return `<span class="muted">Nhập tỷ số để xem kết quả</span>`;
  const r = matchResult({ sets: fs });
  if (!r.winner) return `<span class="muted">Chưa xác định đội thắng</span>`;
  const names = (side) => draft[side.toLowerCase()].filter(Boolean).map((p) => pname(p)).join(" · ") || "Đội " + side;
  const sc = draft.bestOf === 3 ? `${Math.max(r.setsA, r.setsB)}-${Math.min(r.setsA, r.setsB)} (set)` : `${Math.max(r.ptsA, r.ptsB)}-${Math.min(r.ptsA, r.ptsB)}`;
  return `${icon("trophy")} <b>${esc(names(r.winner))}</b> thắng ${sc}`;
}

export function render(r) {
  if (!store.loaded.matches || !store.loaded.players) return `<div class="center-screen"><div class="spinner"></div></div>`;
  const editing = r.name === "edit";
  const admin = isStaff();
  const orig = editing ? store.matches.find((x) => x.id === r.param) : null;
  if (editing && !orig) return `<div class="empty card"><p>Không tìm thấy trận này (có thể đã bị xóa).</p><a class="btn" href="#/matches">← Danh sách trận</a></div>`;
  if (editing && !canEditMatch(orig)) return `<div class="empty card"><p>${matchStatus(orig) === "approved"
    ? "Trận đã được duyệt nên không sửa được nữa. Cần sửa, hãy liên hệ Admin hoặc Quản trị viên."
    : "Bạn không có quyền sửa trận này."}</p><a class="btn" href="#/matches">← Danh sách trận</a></div>`;
  if (editing && !draft) draft = fromMatch(orig);
  if (!editing && !draft.roundTouched) draft.round = suggestRound(draft.date);
  const st = orig ? matchStatus(orig) : null;

  // Thông báo trạng thái duyệt khi sửa trận
  let banner = "";
  if (st === "pending") banner = admin
    ? `<div class="banner warn">${icon("clock")}<div><b>Chờ duyệt</b> · gửi bởi ${senderLabel(orig)}${orig.createdAt ? ` lúc ${fmtTime(orig.createdAt)}` : ""}. Kiểm tra, sửa nếu cần rồi bấm <b>Duyệt</b>.</div></div>`
    : `<div class="banner warn">${icon("clock")}<div><b>Đang chờ duyệt</b> — chưa tính vào bảng xếp hạng. Bạn vẫn sửa hoặc rút lại được.</div></div>`;
  else if (st === "rejected") banner = `<div class="banner bad">${icon("ban")}<div><b>Admin đã từ chối</b>${orig.reviewNote ? `: ${esc(orig.reviewNote)}` : ""}.${admin ? " Có thể sửa rồi duyệt lại." : " Sửa lại rồi bấm <b>Gửi lại</b>."}</div></div>`;

  // Nút thao tác theo vai trò + trạng thái
  const btn = (label) => `<button class="btn primary block lg" id="saveBtn" ${busy ? "disabled" : ""}>${busy ? "Đang lưu…" : label}</button>`;
  let actions;
  if (!editing) actions = admin
    ? btn(`${icon("save")} Lưu trận`)
    : `${btn(`${icon("upload")} Gửi trận`)}<p class="hint center">${icon("clock")} Trận được tính vào bảng xếp hạng sau khi Admin hoặc Quản trị viên duyệt.</p>`;
  else if (admin && st !== "approved") actions = `${btn(`${icon("checkCircle")} Duyệt trận`)}
    ${st === "pending" ? `<button class="btn block" id="rejectBtn">${icon("x")} Từ chối</button>` : ""}
    <button class="btn danger block" id="delBtn">Xóa trận</button>`;
  else if (admin) actions = `${btn("Lưu thay đổi")}<button class="btn danger block" id="delBtn">Xóa trận</button>`;
  else if (st === "rejected") actions = `${btn(`${icon("upload")} Gửi lại`)}<button class="btn danger block" id="delBtn">Xóa trận</button>`;
  else actions = `${btn("Lưu thay đổi")}<button class="btn danger block" id="delBtn">Rút lại (xóa trận)</button>`;
  const map = playersById();
  const slot = (s, label) => {
    const pid = getSlot(s);
    return `<button type="button" class="slot ${draft.active === s ? "active" : ""} ${pid ? "filled" : ""}" data-slot="${s}">
      ${pid ? esc(pname(pid, map)) : `<span class="muted">${label}</span>`}
      ${pid ? `<span class="x" data-clear="${s}" aria-label="Bỏ chọn">${icon("x")}</span>` : ""}
    </button>`;
  };
  const players = orderedPlayers();
  const where = new Map();
  SLOTS.forEach((s) => getSlot(s) && where.set(getSlot(s), s[0].toUpperCase()));
  const noteSuggest = [...new Set(liveMatches().map((m) => m.note).filter(Boolean))].slice(0, 15);
  const shortTeam = (side) => draft[side].filter(Boolean).map((p) => pname(p, map)).join("/") || (side === "a" ? "Đội A" : "Đội B");
  const last = lastSavedId && store.matches.find((m) => m.id === lastSavedId);

  return `
  <div class="row between center-y">
    <h2 class="h">${editing ? (admin && st !== "approved" ? "Duyệt trận" : "Sửa trận") : "Nhập trận"}</h2>
    ${editing ? `<a class="btn ghost sm" href="${backHash(orig)}">Hủy</a>` : ""}
  </div>
  ${banner}
  ${last && !editing ? `<div class="saved"><div class="small"><b>${icon("checkCircle")} ${matchStatus(last) === "pending" ? "Đã gửi, chờ duyệt" : "Vừa lưu"}</b> · <a href="#/matches">xem danh sách</a></div>${matchCard(last, map)}</div>` : ""}

  <div class="card stack-s">
    <div class="row gap">
      <label class="field grow"><span>Ngày</span><input type="date" name="date" value="${draft.date}" max="${todayISO()}"></label>
      <div class="field"><span>Vòng</span>
        <div class="stepper"><button type="button" data-round="-1" aria-label="Giảm vòng">${icon("minus")}</button><b>${draft.round}</b><button type="button" data-round="1" aria-label="Tăng vòng">${icon("plus")}</button></div>
      </div>
    </div>
    <div class="seg">
      <button type="button" data-bo="1" class="${draft.bestOf === 1 ? "on" : ""}">1 set</button>
      <button type="button" data-bo="3" class="${draft.bestOf === 3 ? "on" : ""}">3 set (thắng 2)</button>
    </div>
  </div>

  <div class="card stack-s">
    <div class="teams">
      <div class="tside A"><div class="tlabel">Đội A</div>${slot("a0", "Người 1")}${slot("a1", "Người 2")}</div>
      <button type="button" class="vs" id="swapBtn" title="Đổi bên" aria-label="Đổi bên">${icon("swap")}</button>
      <div class="tside B"><div class="tlabel">Đội B</div>${slot("b0", "Người 1")}${slot("b1", "Người 2")}</div>
    </div>
    <p class="hint">${draft.active ? "Chạm tên VĐV bên dưới để điền vào ô đang chọn." : "Chạm vào ô để đổi người. Đánh đơn: để trống Người 2 cả 2 đội."}</p>
    ${players.length > 14 ? `<input class="input" name="pfilter" placeholder="Tìm VĐV…" autocomplete="off">` : ""}
    <div class="chips wrap pick" id="pickList">
      ${players.map((p) => `<button type="button" class="chip ${where.get(p.id) ? "in" + where.get(p.id) : ""}" data-pick="${p.id}" data-fold="${esc(fold(p.name))}">
        ${p.today ? `<i class="today"></i>` : ""}${esc(p.name)}${where.get(p.id) ? ` <small>${where.get(p.id)}</small>` : ""}</button>`).join("")}
      <button type="button" class="chip add" id="newPlayer">${icon("plus")} VĐV mới</button>
    </div>
    ${players.some((p) => p.today) ? `<p class="hint"><i class="today"></i> đã chơi trong buổi ${fmtDate(draft.date)}</p>` : ""}
  </div>

  <div class="card stack-s">
    <div class="sets-head"><span></span><span class="tname">${esc(shortTeam("a"))}</span><span></span><span class="tname">${esc(shortTeam("b"))}</span></div>
    ${draft.sets.slice(0, setsShown()).map((s, i) => `
      <div class="setrow">
        <span class="muted small">${setsShown() > 1 ? "Set " + (i + 1) : "Tỷ số"}</span>
        <input class="score-in" name="s${i}a" inputmode="numeric" pattern="[0-9]*" maxlength="2" value="${s.a}" placeholder="${i === 2 ? "–" : "0"}" aria-label="Điểm đội A set ${i + 1}">
        <span>–</span>
        <input class="score-in" name="s${i}b" inputmode="numeric" pattern="[0-9]*" maxlength="2" value="${s.b}" placeholder="${i === 2 ? "–" : "0"}" aria-label="Điểm đội B set ${i + 1}">
      </div>`).join("")}
    ${draft.bestOf === 3 ? `<p class="hint">Set 3 để trống nếu thắng 2-0.</p>` : ""}
    <div class="result" id="resultLine">${resultText()}</div>
  </div>

  <div class="card">
    <label class="field"><span>Luật chấp / Thử thách (không bắt buộc)</span>
      <input name="note" list="noteList" value="${esc(draft.note)}" maxlength="120" placeholder="VD: Toàn chấp không đập" autocomplete="off">
      <datalist id="noteList">${noteSuggest.map((n) => `<option value="${esc(n)}">`).join("")}</datalist>
    </label>
  </div>

  <div class="actions">${actions}</div>`;
}

// Ban quản trị đang duyệt trận chờ duyệt -> xong quay về hàng chờ duyệt; còn lại về danh sách trận
const backHash = (m) => (isStaff() && m && matchStatus(m) !== "approved" ? "#/admin" : "#/matches");

export function bind(el, r) {
  // Đang tải (spinner) hoặc đang hiện thông báo "không tìm thấy / không sửa được" thì chưa có form để gắn
  if (!draft || !el.querySelector("#swapBtn")) return;
  const editing = r.name === "edit";
  const refresh = () => rerender({ fresh: true });

  el.querySelector('[name="date"]')?.addEventListener("change", (e) => {
    draft.date = e.target.value || todayISO();
    if (!draft.roundTouched) draft.round = suggestRound(draft.date, draft.id);
    refresh();
  });
  el.querySelectorAll("[data-round]").forEach((b) => b.addEventListener("click", () => {
    draft.round = Math.max(1, draft.round + Number(b.dataset.round)); draft.roundTouched = true; refresh();
  }));
  el.querySelectorAll("[data-bo]").forEach((b) => b.addEventListener("click", () => { draft.bestOf = Number(b.dataset.bo); refresh(); }));

  el.querySelectorAll("[data-slot]").forEach((b) => b.addEventListener("click", (e) => {
    const s = b.dataset.slot;
    if (e.target.closest("[data-clear]")) { setSlot(s, null); draft.active = s; }
    else draft.active = draft.active === s ? null : s;
    refresh();
  }));
  el.querySelectorAll("[data-pick]").forEach((b) => b.addEventListener("click", () => {
    const pid = b.dataset.pick;
    const cur = SLOTS.find((s) => getSlot(s) === pid);
    if (cur) { setSlot(cur, null); draft.active = cur; return refresh(); }
    const target = draft.active || nextEmpty();
    if (!target) return toast("Đã đủ người. Chạm vào ô để đổi.", "err");
    setSlot(target, pid);
    draft.active = nextEmpty();
    refresh();
  }));
  el.querySelector("#swapBtn").addEventListener("click", () => {
    [draft.a, draft.b] = [draft.b, draft.a];
    draft.sets = draft.sets.map((s) => ({ a: s.b, b: s.a }));
    refresh();
  });
  el.querySelector('[name="pfilter"]')?.addEventListener("input", (e) => {
    const q = fold(e.target.value);
    el.querySelectorAll("#pickList [data-pick]").forEach((c) => (c.style.display = !q || c.dataset.fold.includes(q) ? "" : "none"));
  });
  el.querySelector("#newPlayer").addEventListener("click", async () => {
    const name = await promptBox("Tên VĐV mới", "", "Thêm");
    if (!name) return;
    const dup = store.players.find((p) => fold(p.name) === fold(name));
    let pid = dup?.id;
    if (dup && dup.active === false && isStaff()) await store.backend.update("players", dup.id, { active: true });
    if (!dup) {
      try { pid = await store.backend.add("players", { name, active: true, createdBy: store.user.uid }); }
      catch (e) { return toast(store.backend.errorText(e), "err"); }
      toast("Đã thêm VĐV " + name);
    } else toast(`${dup.name} đã có trong danh sách`);
    const target = draft.active || nextEmpty();
    if (target && !SLOTS.some((s) => getSlot(s) === pid)) { setSlot(target, pid); draft.active = nextEmpty(); }
    refresh();
  });

  // Nhập tỷ số: không vẽ lại toàn trang để bàn phím không bị đóng
  el.querySelectorAll(".score-in").forEach((inp) => {
    inp.addEventListener("input", () => {
      inp.value = inp.value.replace(/\D/g, "").slice(0, 2);
      const [, i, side] = inp.name.match(/s(\d)([ab])/);
      draft.sets[+i][side] = inp.value;
      el.querySelector("#resultLine").innerHTML = resultText();
      // tự nhảy sang ô tiếp theo khi đã nhập 2 chữ số
      if (inp.value.length === 2) {
        const all = [...el.querySelectorAll(".score-in")];
        const nx = all[all.indexOf(inp) + 1];
        if (nx) nx.focus();
      }
    });
    inp.addEventListener("focus", () => inp.select());
  });
  el.querySelector('[name="note"]').addEventListener("input", (e) => (draft.note = e.target.value));

  el.querySelector("#saveBtn").addEventListener("click", async () => {
    const sets = filledSets();
    const errs = validateMatch({ a: draft.a, b: draft.b, sets: draft.sets.slice(0, setsShown()), bestOf: draft.bestOf });
    if (errs.length) return toast(errs[0], "err");
    const data = {
      date: draft.date, round: draft.round, bestOf: draft.bestOf,
      a: draft.a.filter(Boolean), b: draft.b.filter(Boolean), sets, note: draft.note.trim()
    };
    const admin = isStaff();
    busy = true; refresh();
    try {
      if (editing) {
        const orig = store.matches.find((x) => x.id === draft.id);
        const st = matchStatus(orig);
        const back = backHash(orig);
        let msg = "Đã lưu thay đổi";
        if (admin && st !== "approved") { Object.assign(data, reviewFields("approved")); msg = "Đã duyệt trận"; }
        else if (!admin) { data.status = "pending"; if (st === "rejected") msg = "Đã gửi lại, chờ duyệt"; }
        await store.backend.update("matches", draft.id, data);
        toast(msg);
        draft = null; busy = false;
        go(back);
        return;
      }
      // Admin / Quản trị viên nhập: được duyệt luôn. Thành viên nhập: chờ duyệt mới tính điểm.
      lastSavedId = await store.backend.add("matches", {
        ...data, status: admin ? "approved" : "pending",
        createdBy: store.user.uid, createdByName: store.profile?.displayName || store.user.username
      });
      toast(admin ? `Đã lưu trận V${data.round}` : `Đã gửi trận V${data.round}, chờ duyệt`);
      draft = blank({ date: draft.date, bestOf: draft.bestOf });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      toast(store.backend.errorText(e), "err");
    }
    busy = false; refresh();
  });

  el.querySelector("#rejectBtn")?.addEventListener("click", async () => {
    const back = backHash(store.matches.find((x) => x.id === draft.id));
    if (await rejectMatch(draft.id)) { draft = null; go(back); }
  });

  el.querySelector("#delBtn")?.addEventListener("click", async () => {
    const orig = store.matches.find((x) => x.id === draft.id);
    const withdraw = !isStaff() && matchStatus(orig) === "pending";
    if (!(await confirmBox(withdraw ? "Rút lại trận này? Trận sẽ bị xóa." : "Xóa trận này? Không thể hoàn tác.", withdraw ? "Rút lại" : "Xóa", true))) return;
    const back = backHash(orig);
    try {
      await store.backend.remove("matches", draft.id);
      toast(withdraw ? "Đã rút lại trận" : "Đã xóa trận"); draft = null; go(back);
    } catch (e) { toast(store.backend.errorText(e), "err"); }
  });
}
