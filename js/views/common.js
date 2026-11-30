import { store, pname, canEditMatch, matchStatus, isStaff, reviewFields } from "../store.js";
import { icon, medal } from "../icons.js";
import { matchResult, sideIds } from "../stats.js";
import { esc, toast, promptBox } from "../util.js";

// Tên người gửi trận; ban quản trị thấy thêm @tên đăng nhập thật (tên hiển thị có thể tự đổi)
export function senderLabel(m) {
  const u = isStaff() ? store.users.find((x) => x.id === m.createdBy) : null;
  return `${esc(m.createdByName || "?")}${u ? ` <span class="muted">@${esc(u.username)}</span>` : ""}`;
}

export function matchCard(m, map, highlightPid = null, { edit = true } = {}) {
  const r = matchResult(m);
  const st = matchStatus(m);
  const team = (side) => sideIds(m, side).map((pid) =>
    `<span class="${pid === highlightPid ? "me" : ""}">${esc(pname(pid, map))}</span>`).join(" · ");
  const multi = (m.sets || []).filter((s) => s.a !== "" && s.b !== "").length > 1;
  const setsTxt = multi ? (m.sets || []).filter((s) => s.a !== "" && s.b !== "").map((s) => `${s.a}-${s.b}`).join(", ") : "";
  const big = multi ? [r.setsA, r.setsB] : [r.ptsA, r.ptsB];
  return `
  <div class="match ${st !== "approved" ? "st-" + st : ""}">
    <div class="mhead">
      <span class="rbadge">V${m.round || "?"}</span>
      ${st === "pending" ? `<span class="tag warn">${icon("clock")} Chờ duyệt</span>` : st === "rejected" ? `<span class="tag bad">${icon("ban")} Bị từ chối</span>` : ""}
      ${multi ? `<span class="small muted">${setsTxt}</span>` : ""}
      ${edit && canEditMatch(m) ? `<a class="icon-btn" href="#/edit/${m.id}" aria-label="Sửa trận">${icon("pencil")}</a>` : ""}
    </div>
    <div class="mbody">
      <div class="team ${r.winner === "A" ? "win" : ""}">${team("A")}</div>
      <div class="score"><b class="${r.winner === "A" ? "win" : ""}">${big[0]}</b><span>–</span><b class="${r.winner === "B" ? "win" : ""}">${big[1]}</b></div>
      <div class="team right ${r.winner === "B" ? "win" : ""}">${team("B")}</div>
    </div>
    ${m.note ? `<div class="note">${icon("scale")} ${esc(m.note)}</div>` : ""}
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
