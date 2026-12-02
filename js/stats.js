// Tính toán thống kê (thuần, không phụ thuộc giao diện)

export function matchResult(m) {
  let setsA = 0, setsB = 0, ptsA = 0, ptsB = 0;
  for (const s of m.sets || []) {
    const a = Number(s.a) || 0, b = Number(s.b) || 0;
    if (!a && !b) continue;
    ptsA += a; ptsB += b;
    if (a > b) setsA++; else if (b > a) setsB++;
  }
  const winner = setsA > setsB ? "A" : setsB > setsA ? "B" : null;
  return { setsA, setsB, ptsA, ptsB, winner };
}

// ----- Điểm xếp hạng (điểm tích lũy) -----
// Thắng: ptsWin (đã gồm điểm tham gia) + thưởng cách biệt; thua: ptsLoss, không bị trừ.
// Thưởng cách biệt chỉ cho đội thắng: cách biệt từ bonus1At → +bonus1, từ bonus2At → +bonus2.
// Trận nhiều set: cách biệt tính trung bình mỗi set (tổng hiệu số ÷ số set). Trận chấp vẫn được thưởng.
export const DEFAULT_SCORING = { ptsWin: 3, ptsLoss: 1, bonus1At: 5, bonus1: 1, bonus2At: 10, bonus2: 2 };

export function scoringFrom(settings = {}) {
  const c = {};
  for (const [k, d] of Object.entries(DEFAULT_SCORING)) {
    const v = Number(settings[k]);
    c[k] = Number.isFinite(v) && v >= 0 ? v : d;
  }
  return c;
}

export function marginBonus(margin, cfg = DEFAULT_SCORING) {
  if (margin >= cfg.bonus2At) return cfg.bonus2;
  if (margin >= cfg.bonus1At) return cfg.bonus1;
  return 0;
}

// Điểm mỗi người bên `side` nhận được trong trận m: { points, bonus }
export function matchPoints(m, side, cfg = DEFAULT_SCORING, r = matchResult(m)) {
  if (!r.winner) return { points: 0, bonus: 0 };
  if (r.winner !== side) return { points: cfg.ptsLoss, bonus: 0 };
  const sets = Math.max(1, r.setsA + r.setsB);
  const bonus = marginBonus(Math.abs(r.ptsA - r.ptsB) / sets, cfg);
  return { points: cfg.ptsWin + bonus, bonus };
}

export const sideIds = (m, side) => (side === "A" ? m.a : m.b).filter(Boolean);

// Thứ tự xếp hạng: Tổng điểm tích lũy > Tỉ lệ thắng > Hiệu số > Số trận thắng
export function rankCompare(x, y) {
  return (y.points - x.points) || (y.rate - x.rate) || (y.diff - x.diff) || (y.won - x.won) || (y.played - x.played);
}

// minMatches: số trận tối thiểu để được xét danh hiệu "Cây Vợt Gỗ" (không ảnh hưởng thứ hạng)
export function playerTable(matches, minMatches = 0, cfg = DEFAULT_SCORING) {
  const map = new Map();
  const row = (pid) => {
    if (!map.has(pid)) map.set(pid, { pid, played: 0, won: 0, lost: 0, setsW: 0, setsL: 0, pf: 0, pa: 0, points: 0, bonus: 0, days: new Set(), form: [] });
    return map.get(pid);
  };
  const sorted = [...matches].sort(matchOrder);
  for (const m of sorted) {
    const r = matchResult(m);
    for (const side of ["A", "B"]) {
      const mine = side === "A" ? r.ptsA : r.ptsB, theirs = side === "A" ? r.ptsB : r.ptsA;
      const sw = side === "A" ? r.setsA : r.setsB, sl = side === "A" ? r.setsB : r.setsA;
      const mp = matchPoints(m, side, cfg, r);
      for (const pid of sideIds(m, side)) {
        const p = row(pid);
        p.played++; p.pf += mine; p.pa += theirs; p.setsW += sw; p.setsL += sl; p.days.add(m.date);
        p.points += mp.points; p.bonus += mp.bonus;
        if (r.winner === side) { p.won++; p.form.push("W"); }
        else if (r.winner) { p.lost++; p.form.push("L"); }
      }
    }
  }
  const rows = [...map.values()].map((p) => ({
    ...p, days: p.days.size, rate: p.played ? p.won / p.played : 0, diff: p.pf - p.pa,
    ppm: p.played ? p.points / p.played : 0, form: p.form.slice(-5)
  }));
  rows.sort(rankCompare);
  rows.forEach((r, i) => (r.rank = i + 1));
  const eligible = rows.filter((r) => r.played >= minMatches);
  const wood = rows.length >= 4 && eligible.length ? eligible[eligible.length - 1] : null;
  rows.forEach((r) => {
    r.title = "";
    if (r.rank === 1) { r.title = "Vua Sân"; r.tk = "gold"; }
    else if (r.rank === 2) { r.title = "Á Quân"; r.tk = "silver"; }
    else if (r.rank === 3) { r.title = "Hạng Ba"; r.tk = "bronze"; }
    else if (r === wood) { r.title = "Cây Vợt Gỗ"; r.tk = "wood"; }
  });
  return rows;
}

// Sắp xếp trận: ngày, vòng, thời điểm nhập
export function matchOrder(x, y) {
  return (x.date || "").localeCompare(y.date || "") || (x.round || 0) - (y.round || 0) || (x.createdAt || 0) - (y.createdAt || 0);
}

export function groupByDate(matches) {
  const g = new Map();
  for (const m of matches) { if (!g.has(m.date)) g.set(m.date, []); g.get(m.date).push(m); }
  return g;
}

// Xếp hạng từng buổi + Top 1/2/3
export function dayRankings(matches, cfg = DEFAULT_SCORING) {
  const out = [];
  for (const [date, ms] of groupByDate(matches)) {
    const rows = playerTable(ms, 0, cfg);
    out.push({ date, matches: ms.length, players: rows.length, rows, top: rows.slice(0, 3).map((r) => r.pid) });
  }
  out.sort((a, b) => b.date.localeCompare(a.date));
  return out;
}

// Bảng vàng: số lần đạt Top 1/2/3 buổi
export function goldBoard(matches, cfg = DEFAULT_SCORING) {
  const map = new Map();
  for (const d of dayRankings(matches, cfg)) {
    d.rows.forEach((r, i) => {
      if (!map.has(r.pid)) map.set(r.pid, { pid: r.pid, days: 0, top1: 0, top2: 0, top3: 0 });
      const g = map.get(r.pid);
      g.days++;
      if (i === 0) g.top1++; else if (i === 1) g.top2++; else if (i === 2) g.top3++;
    });
  }
  return [...map.values()].sort((a, b) => b.top1 - a.top1 || b.top2 - a.top2 || b.top3 - a.top3 || a.days - b.days);
}

// Thống kê đồng đội / đối thủ của một VĐV
export function relations(matches, pid) {
  const partners = new Map(), rivals = new Map();
  const bump = (map, id, win) => {
    if (!map.has(id)) map.set(id, { pid: id, played: 0, won: 0 });
    const x = map.get(id); x.played++; if (win) x.won++;
  };
  for (const m of matches) {
    const side = m.a?.includes(pid) ? "A" : m.b?.includes(pid) ? "B" : null;
    if (!side) continue;
    const r = matchResult(m);
    const win = r.winner === side;
    for (const id of sideIds(m, side)) if (id !== pid) bump(partners, id, win);
    for (const id of sideIds(m, side === "A" ? "B" : "A")) bump(rivals, id, win);
  }
  const fin = (map) => [...map.values()].map((x) => ({ ...x, rate: x.won / x.played })).sort((a, b) => b.played - a.played || b.rate - a.rate);
  return { partners: fin(partners), rivals: fin(rivals) };
}

export function validateMatch({ a, b, sets, bestOf }) {
  const errs = [];
  const A = a.filter(Boolean), B = b.filter(Boolean);
  if (!A.length || !B.length) errs.push("Mỗi đội cần ít nhất 1 VĐV");
  if (A.length !== B.length) errs.push("Hai đội phải cùng số người (1-1 hoặc 2-2)");
  const all = [...A, ...B];
  if (new Set(all).size !== all.length) errs.push("Một VĐV bị chọn 2 lần");
  const filled = sets.filter((s) => s.a !== "" && s.a != null && s.b !== "" && s.b != null);
  if (!filled.length) errs.push("Chưa nhập tỷ số");
  for (const s of filled) {
    if (Number(s.a) < 0 || Number(s.b) < 0) errs.push("Tỷ số không hợp lệ");
    if (Number(s.a) === Number(s.b)) errs.push("Một set không thể hòa");
  }
  if (bestOf === 3 && filled.length) {
    const r = matchResult({ sets: filled });
    if (Math.max(r.setsA, r.setsB) < 2) errs.push("Trận 3 set: phải có đội thắng 2 set");
    const w = (s) => (Number(s.a) > Number(s.b) ? "A" : "B");
    if (filled.length === 3 && w(filled[0]) === w(filled[1])) errs.push("Đã thắng 2-0 thì không cần set 3");
  }
  return [...new Set(errs)];
}
