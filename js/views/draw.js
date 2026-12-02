// Tab "Bốc thăm": điểm danh, hàng chờ trận đã bốc và các trận đã đấu trong buổi hôm nay
import { store, playersById, liveMatches } from "../store.js";
import { icon } from "../icons.js";
import { matchOrder } from "../stats.js";
import { matchCard } from "./common.js";
import { renderSession, bindSession } from "./session.js";

export function render() {
  if (!store.loaded.matches || !store.loaded.players) return `<div class="center-screen"><div class="spinner"></div></div>`;
  const map = playersById();
  const today = liveMatches().filter((m) => m.date === store.sessionDay).sort(matchOrder).reverse();
  return `
  <h2 class="h">Bốc thăm</h2>
  ${renderSession()}
  <h3 class="h3">${icon("list")} Đã đấu hôm nay${today.length ? ` <span class="muted small">· ${today.length} trận</span>` : ""}</h3>
  ${today.length
    ? `<div class="stack-s">${today.map((m) => matchCard(m, map)).join("")}</div>`
    : `<div class="card flush"><p class="pad muted">Chưa có trận nào hôm nay.</p></div>`}`;
}

export function bind(el) {
  bindSession(el);
}
