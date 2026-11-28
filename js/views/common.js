import { pname, canEditMatch } from "../store.js";
import { icon, medal } from "../icons.js";
import { matchResult, sideIds } from "../stats.js";
import { esc } from "../util.js";

export function matchCard(m, map, highlightPid = null) {
  const r = matchResult(m);
  const team = (side) => sideIds(m, side).map((pid) =>
    `<span class="${pid === highlightPid ? "me" : ""}">${esc(pname(pid, map))}</span>`).join(" · ");
  const multi = (m.sets || []).filter((s) => s.a !== "" && s.b !== "").length > 1;
  const setsTxt = multi ? (m.sets || []).filter((s) => s.a !== "" && s.b !== "").map((s) => `${s.a}-${s.b}`).join(", ") : "";
  const big = multi ? [r.setsA, r.setsB] : [r.ptsA, r.ptsB];
  return `
  <div class="match">
    <div class="mhead">
      <span class="rbadge">V${m.round || "?"}</span>
      ${multi ? `<span class="small muted">${setsTxt}</span>` : ""}
      ${canEditMatch(m) ? `<a class="icon-btn" href="#/edit/${m.id}" aria-label="Sửa trận">${icon("pencil")}</a>` : ""}
    </div>
    <div class="mbody">
      <div class="team ${r.winner === "A" ? "win" : ""}">${team("A")}</div>
      <div class="score"><b class="${r.winner === "A" ? "win" : ""}">${big[0]}</b><span>–</span><b class="${r.winner === "B" ? "win" : ""}">${big[1]}</b></div>
      <div class="team right ${r.winner === "B" ? "win" : ""}">${team("B")}</div>
    </div>
    ${m.note ? `<div class="note">${icon("scale")} ${esc(m.note)}</div>` : ""}
  </div>`;
}
