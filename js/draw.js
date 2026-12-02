// Bốc cặp thi đấu trong buổi (thuần, không phụ thuộc giao diện)
//
// Mỗi lần bốc 1 trận đôi:
//   1) Bắt buộc: người ít trận nhất trong buổi vào sân trước (số trận mọi người chênh nhau tối đa 1).
//   2) Trong những người cùng số trận, ưu tiên người đã nghỉ trận trước (vừa đấu thì được nghỉ)
//      và trộn người với nhau — không để đúng 4 người cứ đánh lại với nhau (8 người thì 2 nhóm
//      sẽ không bao giờ gặp nhau nếu giữ nghỉ tuyệt đối, nên cho tối đa 1 người đấu liền để đổi nhóm).
//   3) Chia 2 đội: tổng trình độ hai bên chênh ít nhất (thường là mạnh nhất + yếu nhất gặp 2 người ở giữa),
//      tránh lặp lại cặp đồng đội đã đánh trong buổi. Còn ngang nhau thì ngẫu nhiên.
// Người đến muộn được tính bù số trận bằng người ít trận nhất đang có mặt, để không phải đánh liền nhiều trận.

export const LEVELS = [
  { v: 4, label: "Rất mạnh" },
  { v: 3, label: "Mạnh" },
  { v: 2, label: "Trung bình" },
  { v: 1, label: "Yếu" }
];
export const DEFAULT_LEVEL = 2;
export const levelLabel = (v) => (LEVELS.find((l) => l.v === v) || LEVELS.find((l) => l.v === DEFAULT_LEVEL)).label;

// Mức phạt khi chọn người và chia đội (thấp hơn = tốt hơn)
//   rest   : mỗi người vừa đấu trận trước lại vào sân
//   meet   : mỗi cặp 2 người đã cùng sân với nhau trong buổi (khuyến khích trộn người)
//   diff   : mỗi mức trình độ chênh giữa 2 đội
//   partner: mỗi lần lặp lại cặp đồng đội đã đánh trong buổi
//   same   : bốc lại ra đúng trận cũ
const COST = { rest: 4, meet: 1.5, diff: 2, partner: 3, same: 6 };

export const playersOf = (m) => [...(m.a || []), ...(m.b || [])].filter(Boolean);
const teamKey = (t) => [...(t || [])].filter(Boolean).sort().join("|");
export function sameTeams(x, y) {
  const xa = teamKey(x.a), xb = teamKey(x.b), ya = teamKey(y.a), yb = teamKey(y.b);
  return (xa === ya && xb === yb) || (xa === yb && xb === ya);
}

// Tách hàng chờ: trận đã được nhập tỷ số (có trận cùng 2 đội, nhập sau lúc bốc) và trận còn chờ đấu.
// dayMatches: các trận trong buổi (bỏ trận bị từ chối).
export function splitQueue(queue, dayMatches) {
  const used = new Set();
  const pending = [], done = [];
  for (const q of queue || []) {
    const m = dayMatches.find((x) => !used.has(x.id) && sameTeams(x, q) && (x.createdAt || 0) >= (q.at || 0) - 10 * 60 * 1000);
    if (m) { used.add(m.id); done.push(q); } else pending.push(q);
  }
  return { pending, done };
}

// Số trận mỗi người trong buổi (cộng phần bù cho người đến muộn) và trận gần nhất đã đấu
export function dayLoad(history, offsets = {}) {
  const n = {}, last = {};
  history.forEach((m, i) => playersOf(m).forEach((p) => { n[p] = (n[p] || 0) + 1; last[p] = i; }));
  return {
    played: (p) => n[p] || 0,
    count: (p) => (n[p] || 0) + (offsets[p] || 0),
    last: (p) => (p in last ? last[p] : -1)
  };
}

// Phần bù số trận khi một người vào buổi muộn (hoặc quay lại sau khi về sớm)
export function lateOffset(pid, others, history, offsets = {}) {
  const L = dayLoad(history, offsets);
  const old = offsets[pid] || 0;
  if (!others.length) return old;
  const min = Math.min(...others.map(L.count));
  return Math.max(old, min - L.played(pid), 0);
}

// Bốc 1 trận đôi. Trả về { a: [p, p], b: [p, p] } hoặc null nếu chưa đủ 4 người.
// avoid: trận đang có (khi bốc lại) — ưu tiên ra kết quả khác.
export function drawMatch({ present, history = [], offsets = {}, level = () => DEFAULT_LEVEL, avoid = null, rng = Math.random }) {
  const pool = [...new Set(present)];
  if (pool.length < 4) return null;
  const L = dayLoad(history, offsets);

  // 1) Ít trận nhất vào trước: ai ít hơn mức của người thứ 4 thì chắc chắn vào, phần còn lại chọn trong nhóm bằng mức đó
  pool.sort((x, y) => L.count(x) - L.count(y));
  const t = L.count(pool[3]);
  const must = pool.filter((p) => L.count(p) < t);
  const opt = pool.filter((p) => L.count(p) === t);

  const pk = (x) => teamKey(x);
  const met = new Map(), partners = new Map();
  for (const m of history) {
    const ps = playersOf(m);
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) met.set(pk([ps[i], ps[j]]), (met.get(pk([ps[i], ps[j]])) || 0) + 1);
    for (const tm of [m.a, m.b]) if (tm?.filter(Boolean).length === 2) partners.set(pk(tm), (partners.get(pk(tm)) || 0) + 1);
  }
  const justPlayed = new Set(history.length ? playersOf(history[history.length - 1]) : []);
  const sum = (tm) => tm.reduce((n, x) => n + (level(x) || DEFAULT_LEVEL), 0);

  // 3) Cách chia đội tốt nhất cho 4 người
  const bestSplit = ([p, q, r, s]) => {
    let best = null;
    for (const [a, b] of [[[p, q], [r, s]], [[p, r], [q, s]], [[p, s], [q, r]]]) {
      let cost = COST.diff * Math.abs(sum(a) - sum(b))
        + COST.partner * ((partners.get(pk(a)) || 0) + (partners.get(pk(b)) || 0));
      if (avoid && sameTeams({ a, b }, avoid)) cost += COST.same;
      cost += rng() * 0.5; // chỉ để phân định ngẫu nhiên khi ngang nhau
      if (!best || cost < best.cost) best = { a, b, cost };
    }
    return best;
  };

  // 2) Xét mọi nhóm 4 người hợp lệ: nghỉ trận trước, trộn người, chia đội cân bằng
  let best = null;
  for (const extra of combos(opt, 4 - must.length)) {
    const four = [...must, ...extra];
    let cost = COST.rest * four.filter((p) => justPlayed.has(p)).length;
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) cost += COST.meet * (met.get(pk([four[i], four[j]])) || 0);
    const split = bestSplit(four);
    cost += split.cost;
    if (!best || cost < best.cost) best = { ...split, cost };
  }
  const flip = rng() < 0.5;
  return { a: flip ? best.b : best.a, b: flip ? best.a : best.b };
}

function combos(arr, k) {
  const out = [];
  const go = (start, acc) => {
    if (acc.length === k) { out.push(acc.slice()); return; }
    for (let i = start; i < arr.length; i++) { acc.push(arr[i]); go(i + 1, acc); acc.pop(); }
  };
  go(0, []);
  return out;
}

// Những người đấu liền 2 trận (trận trước và trận này) — để hiện khi tự đổi thứ tự
export function backToBack(prev, cur) {
  if (!prev || !cur) return [];
  const inPrev = new Set(playersOf(prev));
  return playersOf(cur).filter((p) => inPrev.has(p));
}
