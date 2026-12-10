// Bốc cặp thi đấu trong buổi (thuần, không phụ thuộc giao diện)
//
// Trình độ: mỗi VĐV một điểm từ 1 đến 10 do ban quản trị chấm. Người chưa chấm được tính tạm DEFAULT_SKILL.
//
// Mỗi lần bốc 1 trận đôi:
//   1) Bắt buộc: người ít trận nhất trong buổi vào sân trước (số trận mọi người chênh nhau tối đa 1).
//   2) Trong những người cùng số trận, xét mọi nhóm 4 người và mọi cách chia 2 đội, cộng điểm phạt (COST bên dưới)
//      rồi chọn phương án phạt thấp nhất:
//      - Cân bằng: ĐIỂM TRUNG BÌNH hai đội gần nhau. Chênh 0,5 nhẹ, chênh 1 đáng kể, chênh từ 1,5 trở lên bị phạt
//        rất nặng — chỉ xảy ra khi không còn cách nào khác (vd buổi chỉ 5 người, trình độ cách xa nhau).
//      - Hạn chế lặp đồng đội cũ và đối thủ cũ trong buổi: lặp càng nhiều lần phạt càng nặng (lần lặp thứ 2 gấp 3,
//        thứ 3 gấp 6…). Lặp đúng trận cũ (cùng 2 đội gặp lại) hoặc đúng nhóm 4 người cũ bị phạt thêm.
//      - Người vừa đấu trận trước được nghỉ nếu còn người chờ. Riêng buổi 8 người: đầu mỗi lượt thường có 1 người
//        đánh liền 2 trận, vì giữ nghỉ tuyệt đối thì 2 nhóm 4 người sẽ bị cố định cả buổi.
//      - Có VĐV nữ (thêm 10/12/2026): ưu tiên hai đội có số nữ bằng nhau — 2 nữ thì xếp đôi nam–nữ gặp đôi nam–nữ,
//        tránh 1 đội có nữ gặp đội toàn nam, và rất tránh 2 nữ cùng đội gặp 2 nam. Nam được xoay vòng đánh cặp với nữ
//        (ai đã cặp với nữ nhiều hơn người khác thì nhường lượt). Buổi chỉ có 2 nữ thì 2 người gần như luôn gặp nhau
//        bên kia lưới — việc này không bị tính là "lặp đối thủ". Buổi 1 nữ: bốc như bình thường (theo trình độ).
//      Khi 4 người còn lại chắc chắn vào trận kế (vd 8 người: trận 1 của lượt), phạt của trận kế cũng được tính luôn.
//      Còn ngang nhau thì ngẫu nhiên.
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

// Mức phạt khi chọn người và chia đội (thấp hơn = tốt hơn). Dò bằng giả lập buổi 5–12 người (12/2026).
//   balance : × (chênh điểm trung bình hai đội)²  — 0,5 → 2,5 · 1 → 10
//   wide    : thêm × (chênh − 1)² khi chênh quá 1 điểm — tổng 1,5 → 47,5 · 2 → 140
//   rest    : mỗi người vừa đấu trận trước lại vào sân
//   partner : cặp đồng đội đã đánh cùng nhau trong buổi — × 1, 3, 6… nếu đây là lần lặp thứ 1, 2, 3…
//   oppose  : mỗi cặp đối thủ (2 người ở 2 bên lưới) đã gặp nhau trong buổi — tăng dần như partner
//   matchup : mỗi lần đúng trận này (cùng 2 đội) đã đấu trong buổi
//   meet    : mỗi lần một cặp 2 người đã cùng sân (đồng đội hay đối thủ) — trộn người nói chung
//   again   : mỗi lần đúng nhóm 4 người này đã cùng sân trong buổi
//   sameFour: bốc lại mà vẫn ra đúng nhóm 4 người đã bỏ
//   same    : bốc lại mà ra đúng cách chia đã bỏ (chỉ khi mọi cách chia khác đều quá lệch)
//   mix     : × (chênh số nữ hai đội)² — 1 nữ gặp 0 nữ → 10 (ngang chênh 1 điểm TB) · 2 nữ gặp 0 nữ → 40
//   wturn   : mỗi đội nam–nữ: × số lần người nam đó đã cặp với nữ hôm nay nhiều hơn người nam ít nhất đang có mặt
const COST = { balance: 10, wide: 100, rest: 9, partner: 6, oppose: 1, matchup: 15, meet: 0.5, again: 12, sameFour: 25, same: 500, mix: 10, wturn: 3 };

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
// female(pid): true nếu là VĐV nữ (không truyền: coi như mọi người là nam, bốc như trước).
export function drawMatch({ present, history = [], offsets = {}, skill = () => DEFAULT_SKILL, female = () => false, avoid = [], rng = Math.random }) {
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

  // Lịch sử trong buổi: số lần mỗi cặp đã cùng sân / làm đồng đội / làm đối thủ, mỗi nhóm 4 người, mỗi trận (2 đội)
  const met = new Map(), partners = new Map(), opps = new Map(), seenFours = new Map(), games = new Map();
  const bump = (map, k) => map.set(k, (map.get(k) || 0) + 1);
  for (const m of history) {
    const a = (m.a || []).filter(Boolean), b = (m.b || []).filter(Boolean), ps = [...a, ...b];
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) bump(met, teamKey([ps[i], ps[j]]));
    for (const tm of [a, b]) if (tm.length === 2) bump(partners, teamKey(tm));
    for (const x of a) for (const y of b) bump(opps, teamKey([x, y]));
    if (ps.length === 4) { bump(seenFours, fourKey(ps)); bump(games, teamsKey({ a, b })); }
  }
  // Lặp lại lần thứ k bị phạt thêm k phần (1, 2, 3…), tổng 1 · 3 · 6… — gặp lại nhiều lần bị tránh mạnh dần
  const rep = (map, k) => { const n = map.get(k) || 0; return n * (n + 1) / 2; };
  const justPlayed = new Set(history.length ? playersOf(history[history.length - 1]) : []);

  // VĐV nữ: số lần mỗi người nam đã đánh cặp với nữ hôm nay (để xoay vòng cho đều).
  // Buổi chỉ 2 nữ: 2 người gần như luôn gặp nhau bên kia lưới, nên không tính lặp nữ–nữ (đối thủ / cùng sân).
  const isF = (p) => !!female(p);
  const nF = pool.filter(isF).length;
  const mixedMan = (tm) => (tm.length === 2 && isF(tm[0]) !== isF(tm[1]) ? (isF(tm[0]) ? tm[1] : tm[0]) : null);
  const withF = new Map();
  if (nF) for (const m of history) for (const tm of [m.a || [], m.b || []]) { const man = mixedMan(tm.filter(Boolean)); if (man) bump(withF, man); }
  const men = pool.filter((p) => !isF(p));
  const fMin = nF && men.length ? Math.min(...men.map((p) => withF.get(p) || 0)) : 0;
  const fTurn = (tm) => { const man = mixedMan(tm); return man ? (withF.get(man) || 0) - fMin : 0; };
  const ffFree = nF <= 2;
  const pairW = (x, y) => (ffFree && isF(x) && isF(y) ? 0 : 1);

  // 2) Phạt của một cách chia đội: lệch trình độ, lặp đồng đội cũ, lặp đối thủ cũ, lặp đúng trận cũ, lệch số nữ
  const splits = ([p, q, r, s]) => [[[p, q], [r, s]], [[p, r], [q, s]], [[p, s], [q, r]]];
  const splitCost = (a, b) => {
    const gap = Math.abs(teamAvg(a, skill) - teamAvg(b, skill));
    let cost = COST.balance * gap * gap + COST.wide * Math.max(0, gap - 1) ** 2
      + COST.partner * (rep(partners, teamKey(a)) + rep(partners, teamKey(b)))
      + COST.matchup * (games.get(teamsKey({ a, b })) || 0);
    if (nF) cost += COST.mix * (a.filter(isF).length - b.filter(isF).length) ** 2 + COST.wturn * (fTurn(a) + fTurn(b));
    for (const x of a) for (const y of b) cost += pairW(x, y) * COST.oppose * rep(opps, teamKey([x, y]));
    return cost;
  };
  const bestSplit = (four) => {
    let best = null;
    for (const [a, b] of splits(four)) {
      let cost = splitCost(a, b);
      if (av.some((x) => sameTeams({ a, b }, x))) cost += COST.same;
      cost += rng() * 0.3; // chỉ để phân định ngẫu nhiên khi ngang nhau
      if (!best || cost < best.cost) best = { a, b, cost };
    }
    return best;
  };
  const fourCost = (four) => {
    let cost = COST.again * (seenFours.get(fourKey(four)) || 0);
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) cost += pairW(four[i], four[j]) * COST.meet * (met.get(teamKey([four[i], four[j]])) || 0);
    return cost;
  };

  // Nhìn trước 1 trận: nếu sau trận này còn đúng 4 người ít trận nhất (vd 8 người: trận 2 của lượt),
  // 4 người đó chắc chắn vào trận kế — tính luôn phạt của trận kế (cân bằng, lặp đồng đội / đối thủ)
  // để không dồn trận lệch hoặc trận toàn người quen vào sau.
  const nextForced = must.length + opt.length === 8;
  const nextCost = (four) => fourCost(four) + Math.min(...splits(four).map(([a, b]) => splitCost(a, b)));

  // Xét mọi nhóm 4 người hợp lệ
  let best = null;
  for (const extra of combos(opt, 4 - must.length)) {
    const four = [...must, ...extra];
    let cost = COST.rest * four.filter((p) => justPlayed.has(p)).length + fourCost(four);
    if (avoidFours.has(fourKey(four))) cost += COST.sameFour;
    if (nextForced) cost += nextCost(opt.filter((p) => !extra.includes(p)));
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
