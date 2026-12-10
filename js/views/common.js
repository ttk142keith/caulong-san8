import { store, pname, canEditMatch, matchStatus, isStaff, reviewFields, scoring, skillInfo, saveSkill, isFemale, saveFemale } from "../store.js";
import { icon, medal } from "../icons.js";
import { matchResult, sideIds, matchPoints } from "../stats.js";
import { esc, toast, promptBox } from "../util.js";
import { SKILLS, SKILL_GUIDE, isSkill } from "../draw.js";

// Tên người gửi trận; ban quản trị thấy thêm @tên đăng nhập thật (tên hiển thị có thể tự đổi)
export function senderLabel(m) {
  const u = isStaff() ? store.users.find((x) => x.id === m.createdBy) : null;
  return `${esc(m.createdByName || "?")}${u ? ` <span class="muted">@${esc(u.username)}</span>` : ""}`;
}

// Dải giải thích điểm cộng ở cuối thẻ trận: "Thắng 3 + cách 9 điểm thưởng 1 = +4 · Thua +1"
// Trận chờ duyệt hiện "Tạm tính"; trận bị từ chối không hiện (không được tính điểm).
export function pointsStrip(m, r = matchResult(m), st = matchStatus(m)) {
  if (!r.winner || st === "rejected") return "";
  const cfg = scoring();
  const win = matchPoints(m, r.winner, cfg, r);
  const loss = matchPoints(m, r.winner === "A" ? "B" : "A", cfg, r);
  const nSets = Math.max(1, r.setsA + r.setsB);
  const gap = Math.round((Math.abs(r.ptsA - r.ptsB) / nSets) * 10) / 10;
  const gapTxt = nSets > 1 ? `cách TB ${String(gap).replace(".", ",")} điểm/set` : `cách ${gap} điểm`;
  const why = win.bonus
    ? `Thắng ${cfg.ptsWin} + ${gapTxt} thưởng ${win.bonus}`
    : `Thắng ${cfg.ptsWin}, ${gapTxt}, không thưởng`;
  return `<div class="pts-strip ${st === "pending" ? "tmp" : ""}" title="Điểm tích lũy mỗi VĐV nhận được trong trận">
    <span>${icon("trophy")} ${st === "pending" ? "Tạm tính: " : ""}${why} <span class="eq">= <b class="up">+${win.points}</b></span></span>
    <span>Thua <b>+${loss.points}</b></span>
  </div>`;
}

export function matchCard(m, map, highlightPid = null, { edit = true } = {}) {
  const r = matchResult(m);
  const st = matchStatus(m);
  const team = (side) => sideIds(m, side).map((pid) =>
    `<span class="${pid === highlightPid ? "me" : ""}">${esc(pname(pid, map))}</span>`).join(" · ");
  const played = (m.sets || []).filter((s) => s.a !== "" && s.b !== "");
  const scoreRow = (a, b, w, cls = "") =>
    `<div class="score ${cls}"><b class="${w === "A" ? "win" : ""}">${a}</b><span>–</span><b class="${w === "B" ? "win" : ""}">${b}</b></div>`;
  // Đấu nhiều set: mỗi set một dòng tỷ số (tô đậm bên thắng set); 1 set: hiện tỷ số điểm
  const scoreHtml = played.length > 1
    ? `<div class="sets">${played.map((s) => {
        const a = Number(s.a) || 0, b = Number(s.b) || 0;
        return scoreRow(a, b, a > b ? "A" : b > a ? "B" : null, "set");
      }).join("")}</div>`
    : scoreRow(r.ptsA, r.ptsB, r.winner);
  return `
  <div class="match ${st !== "approved" ? "st-" + st : ""}">
    <div class="mhead">
      <span class="rbadge">V${m.round || "?"}</span>
      ${st === "pending" ? `<span class="tag warn">${icon("clock")} Chờ duyệt</span>` : st === "rejected" ? `<span class="tag bad">${icon("ban")} Bị từ chối</span>` : ""}
      ${edit && canEditMatch(m) ? `<a class="icon-btn" href="#/edit/${m.id}" aria-label="Sửa trận">${icon("pencil")}</a>` : ""}
    </div>
    <div class="mbody">
      <div class="team ${r.winner === "A" ? "win" : ""}">${team("A")}</div>
      ${scoreHtml}
      <div class="team right ${r.winner === "B" ? "win" : ""}">${team("B")}</div>
    </div>
    ${m.note ? `<div class="note">${icon("scale")} ${esc(m.note)}</div>` : ""}
    ${pointsStrip(m, r, st)}
    ${st !== "approved" ? `<div class="note">${icon("user")} Gửi bởi ${senderLabel(m)}</div>` : ""}
    ${st === "rejected" && m.reviewNote ? `<div class="note bad">${icon("x")} Lý do từ chối: ${esc(m.reviewNote)}</div>` : ""}
  </div>`;
}

// ----- Admin / Quản trị viên duyệt / từ chối trận -----
export async function approveMatches(ids) {
  const b = store.backend;
  try {
    if (ids.length === 1) await b.update("matches", ids[0], reviewFields("approved"));
    else await b.batch(ids.map((id) => ({ type: "update", col: "matches", id, data: reviewFields("approved") })));
    toast(ids.length > 1 ? `Đã duyệt ${ids.length} trận` : "Đã duyệt trận");
    return true;
  } catch (e) { toast(b.errorText(e), "err"); return false; }
}

export async function rejectMatch(id) {
  const reason = await promptBox("Lý do từ chối (người gửi sẽ thấy)", "", "Từ chối");
  if (!reason) return false;
  try {
    await store.backend.update("matches", id, reviewFields("rejected", reason.slice(0, 200)));
    toast("Đã từ chối trận");
    return true;
  } catch (e) { toast(store.backend.errorText(e), "err"); return false; }
}

// ----- Trình độ VĐV: điểm 1–10 (chỉ ban quản trị thấy và chỉnh) -----
// Nhãn ngắn: "7/10" hoặc "Chưa phân loại"
export function skillText(pid) {
  const v = skillInfo(pid).v;
  return v == null ? "Chưa phân loại" : `${v}/10`;
}
// Thẻ trình độ trên trang VĐV
export function skillTag(pid) {
  const s = skillInfo(pid);
  if (s.src === "none") return `<span class="tag warn" title="Chỉ Admin và Quản trị viên thấy">Chưa phân loại trình độ</span>`;
  return `<span class="tag lv" title="Chỉ Admin và Quản trị viên thấy">Trình độ: ${s.v}/10</span>`
    + (s.src === "old" ? ` <span class="tag muted">tạm quy đổi từ “${esc(s.oldLabel)}”</span>` : "");
}
// Ô chọn điểm (danh sách Trình độ VĐV, khung chấm nhanh khi điểm danh); gắn sự kiện bằng bindSkillSelects
export function skillSelect(pid) {
  const s = skillInfo(pid);
  return `<select class="select" data-skill="${esc(pid)}" aria-label="Trình độ ${esc(pname(pid))}">
    ${s.v == null ? `<option value="" selected disabled>Chưa chấm</option>` : ""}
    ${SKILLS.map((v) => `<option value="${v}" ${s.v === v ? "selected" : ""}>${v} điểm</option>`).join("")}
  </select>`;
}
export function bindSkillSelects(root) {
  root.querySelectorAll("[data-skill]").forEach((s) => s.addEventListener("change", async () => {
    const pid = s.dataset.skill, v = Number(s.value);
    if (!isSkill(v)) return;
    try { await saveSkill(pid, v); toast(`${pname(pid)}: ${v}/10`); }
    catch (e) { toast(store.backend.errorText(e), "err"); }
  }));
}
// ----- VĐV nữ (ban quản trị đánh dấu; mọi người thấy nhãn "Nữ") -----
export const femTag = (pid) => (isFemale(pid) ? ` <span class="tag fem">Nữ</span>` : "");
// Ô đánh dấu Nữ (danh sách Trình độ VĐV, khung chấm nhanh); gắn sự kiện bằng bindFemaleToggles
export function femaleToggle(pid) {
  return `<label class="ftoggle" title="Đánh dấu VĐV nữ"><input type="checkbox" data-female="${esc(pid)}" ${isFemale(pid) ? "checked" : ""}> Nữ</label>`;
}
export function bindFemaleToggles(root) {
  root.querySelectorAll("[data-female]").forEach((c) => c.addEventListener("change", async () => {
    const pid = c.dataset.female;
    try { await saveFemale(pid, c.checked); toast(`${pname(pid)}: ${c.checked ? "Nữ" : "Nam"}`); }
    catch (e) { c.checked = !c.checked; toast(store.backend.errorText(e), "err"); }
  }));
}
// Hỏi giới tính khi thêm VĐV mới; trả về true (nữ), false (nam) hoặc null nếu bỏ qua
export function askFemale(name) {
  return new Promise((resolve) => {
    const wrap = document.createElement("div");
    wrap.className = "modal-wrap";
    wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><h3>${esc(name)} là nam hay nữ?</h3>
      <p class="small muted">Khi bốc cặp, app ưu tiên đôi nam–nữ gặp đôi nam–nữ và xoay vòng người đánh cặp với nữ.</p>
      <div class="row gap end"><button type="button" class="btn" data-v="0">Nam</button><button type="button" class="btn primary" data-v="1">Nữ</button></div></div>`;
    wrap.addEventListener("click", (e) => {
      const v = e.target.closest("[data-v]")?.dataset.v;
      if (v != null || e.target === wrap) { wrap.remove(); resolve(v == null ? null : v === "1"); }
    });
    document.body.appendChild(wrap);
  });
}
// Hộp chọn điểm cho 1 VĐV; trả về số 1–10 hoặc null nếu bỏ qua
export function pickSkill(name, current = null, skipText = "Hủy") {
  return new Promise((resolve) => {
    const wrap = document.createElement("div");
    wrap.className = "modal-wrap";
    wrap.innerHTML = `<div class="modal sheet" role="dialog" aria-modal="true"><h3>Trình độ · ${esc(name)}</h3>
      <p class="small muted">Chấm điểm từ 1 đến 10 để app chia đội cân bằng khi bốc cặp. Thành viên không thấy thông tin này.</p>
      <div class="skill-grid">${SKILLS.map((v) => `<button type="button" class="btn ${v === current ? "primary" : ""}" data-v="${v}">${v}</button>`).join("")}</div>
      <p class="hint">${SKILL_GUIDE}</p>
      <button type="button" class="btn ghost block" data-cancel>${esc(skipText)}</button></div>`;
    wrap.addEventListener("click", (e) => {
      const v = e.target.closest("[data-v]")?.dataset.v;
      if (v || e.target === wrap || e.target.closest("[data-cancel]")) { wrap.remove(); resolve(v ? Number(v) : null); }
    });
    document.body.appendChild(wrap);
  });
}
