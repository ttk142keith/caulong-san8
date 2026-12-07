// Bốc cặp thi đấu trong buổi (thuần, không phụ thuộc giao diện)
//
// Trình độ: mỗi VĐV một điểm từ 1 đến 10 do ban quản trị chấm. Người chưa chấm được tính tạm DEFAULT_SKILL.
//
// Mỗi lần bốc 1 trận đôi:
//   1) Bắt buộc: người ít trận nhất trong buổi vào sân trước (số trận mọi người chênh nhau tối đa 1).
//   2) Trong những người cùng số trận, chọn 4 người và cách chia 2 đội sao cho ĐIỂM TRUNG BÌNH hai đội
//      gần nhau nhất. Độ chênh bị phạt theo bình phương: chênh 0,5 điểm gần như không đáng kể (được phép đổi
//      lấy việc trộn người), chênh từ 1,5 – 2 điểm trở lên bị tránh tối đa. Khi 4 người còn lại chắc chắn vào
//      trận kế (vd 8 người: trận 2 của lượt), độ cân bằng của trận kế cũng được tính luôn.
//   3) Sau đó mới xét: người vừa đấu trận trước được nghỉ nếu còn người chờ, trộn người (không để đúng 4 người
//      cứ đánh lại với nhau), tránh lặp cặp đồng đội. Còn ngang nhau thì ngẫu nhiên.
//   Bốc lại: truyền các cách chia đã bỏ (avoid) — ưu tiên ra nhóm 4 người khác, hết cách mới chỉ đổi cách chia.
// Người đến muộn được tính bù số trận bằng người ít trận nhất đang có mặt, để không phải đánh liền nhiều trận.

export const SKILL_MIN = 1;
export const SKILL_MAX = 10;
export const SKILLS = Array.from({ length: SKILL_MAX - SKILL_MIN + 1 }, (_, i) => SKILL_MIN + i);
export const DEFAULT_SKILL = 5;
export const isSkill = (v) => Number.isInteger(v) && v >= SKILL_MIN && v <= SKILL_MAX;
// Gợi ý chấm điểm để ban quản trị chấm thống nhất
export const SKILL_GUIDE = "1–2 mới chơi · 3–4 yếu · 5–6 trung bình · 7–8 mạnh · 9–10 rất mạnh";
// Thang cũ 4 mức (trước 12/2026, lưu ở staff/levels) → điểm 1–10
export const OLD_LEVELS = {
  1: { label: "Yếu", skill: 3 },
  2: { label: "Trung bình", skill: 5 },
  3: { label: "Mạnh", skill: 7 },
  4: { label: "Rất mạnh", skill: 9 }
};

// Mức phạt khi chọn người và chia đội (thấp hơn = tốt hơn)
//   balance : × (chênh điểm trung bình hai đội)²  — 0,5 → 1 · 1 → 4 · 1,5 → 9 · 2 → 16
//   rest    : mỗi người vừa đấu trận trước lại vào sân
//   meet    : mỗi cặp 2 người đã cùng sân với nhau trong buổi (khuyến khích trộn người)
//   again   : mỗi lần đúng nhóm 4 người này đã cùng sân trong buổi
//   partner : mỗi lần lặp lại cặp đồng đội đã đánh trong buổi
//   sameFour: bốc lại mà vẫn ra đúng nhóm 4 người đã bỏ
//   same    : bốc lại mà ra đúng cách chia đã bỏ
const COST = { balance: 4, rest: 4, meet: 1.5, again: 8, partner: 3, sameFour: 10, same: 60 };

export const playersOf = (m) => [...(m.a || []), ...(m.b || [])].filter(Boolean);
const teamKey = (t) => [...(t || [])].filter(Boolean).sort().join("|");
const fourKey = (ps) => [...ps].sort().join("|");
export function sameTeams(x, y) {
  const xa = teamKey(x.a), xb = teamKey(x.b), ya = teamKey(y.a), yb = teamKey(y.b);
  return (xa === ya && xb === yb) || (xa === yb && xb === ya);
}
// Mã gọn của một cách chia (lưu danh sách cách chia đã bỏ khi bốc lại) và ngược lại
export const teamsKey = (m) => [teamKey(m.a), teamKey(m.b)].sort().join("~");
export function teamsFromKey(k) {
  const [x = "", y = ""] = String(k || "").split("~");
  return { a: x ? x.split("|") : [], b: y ? y.split("|") : [] };
}

// Điểm trung bình một đội; skill(pid) trả về điểm 1–10
export function teamAvg(t, skill) {
  const ps = (t || []).filter(Boolean);
  return ps.length ? ps.reduce((n, p) => n + (Number(skill(p)) || DEFAULT_SKILL), 0) / ps.length : 0;
}
export const fmtSkill = (n) => (Math.round(n * 10) / 10).toLocaleString("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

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
// skill(pid): điểm 1–10 (người chưa chấm: DEFAULT_SKILL).
// avoid: một hoặc nhiều cách chia đã bỏ (khi bốc lại) — ưu tiên ra nhóm 4 người khác, rồi cách chia khác.
export function drawMatch({ present, history = [], offsets = {}, skill = () => DEFAULT_SKILL, avoid = [], rng = Math.random }) {
  const pool = [...new Set(present)];
  if (pool.length < 4) return null;
  const L = dayLoad(history, offsets);
  const av = (Array.isArray(avoid) ? avoid : [avoid]).filter((x) => x && playersOf(x).length);
  const avoidFours = new Set(av.map((x) => fourKey(playersOf(x))));

  // 1) Ít trận nhất vào trước: ai ít hơn mức của người thứ 4 thì chắc chắn vào, phần còn lại chọn trong nhóm bằng mức đó
  pool.sort((x, y) => L.count(x) - L.count(y));
  const t = L.count(pool[3]);
  const must = pool.filter((p) => L.count(p) < t);
  const opt = pool.filter((p) => L.count(p) === t);

  const met = new Map(), partners = new Map(), seenFours = new Map();
  for (const m of history) {
    const ps = playersOf(m);
    if (ps.length === 4) seenFours.set(fourKey(ps), (seenFours.get(fourKey(ps)) || 0) + 1);
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) met.set(teamKey([ps[i], ps[j]]), (met.get(teamKey([ps[i], ps[j]])) || 0) + 1);
    for (const tm of [m.a, m.b]) if (tm?.filter(Boolean).length === 2) partners.set(teamKey(tm), (partners.get(teamKey(tm)) || 0) + 1);
  }
  const justPlayed = new Set(history.length ? playersOf(history[history.length - 1]) : []);

  // 2) Cách chia đội tốt nhất cho 4 người: điểm trung bình hai đội gần nhau nhất
  const bestSplit = ([p, q, r, s]) => {
    let best = null;
    for (const [a, b] of [[[p, q], [r, s]], [[p, r], [q, s]], [[p, s], [q, r]]]) {
      const gap = teamAvg(a, skill) - teamAvg(b, skill);
      let cost = COST.balance * gap * gap
        + COST.partner * ((partners.get(teamKey(a)) || 0) + (partners.get(teamKey(b)) || 0));
      if (av.some((x) => sameTeams({ a, b }, x))) cost += COST.same;
      cost += rng() * 0.3; // chỉ để phân định ngẫu nhiên khi ngang nhau
      if (!best || cost < best.cost) best = { a, b, cost };
    }
    return best;
  };

  // Nhìn trước 1 trận: nếu sau trận này còn đúng 4 người ít trận nhất (vd 8 người: trận 2 của lượt),
  // 4 người đó chắc chắn vào trận kế — tính luôn độ cân bằng của họ để không dồn cặp lệch vào trận sau.
  const nextForced = must.length + opt.length === 8;
  const bestGap = ([p, q, r, s]) => Math.min(...[[[p, q], [r, s]], [[p, r], [q, s]], [[p, s], [q, r]]]
    .map(([a, b]) => Math.abs(teamAvg(a, skill) - teamAvg(b, skill))));

  // Xét mọi nhóm 4 người hợp lệ: cân bằng, nghỉ trận trước, trộn người
  let best = null;
  for (const extra of combos(opt, 4 - must.length)) {
    const four = [...must, ...extra];
    let cost = COST.rest * four.filter((p) => justPlayed.has(p)).length;
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) cost += COST.meet * (met.get(teamKey([four[i], four[j]])) || 0);
    cost += COST.again * (seenFours.get(fourKey(four)) || 0);
    if (avoidFours.has(fourKey(four))) cost += COST.sameFour;
    if (nextForced) { const g = bestGap(opt.filter((p) => !extra.includes(p))); cost += COST.balance * g * g; }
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
