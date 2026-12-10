import { viCompare } from "./util.js";
import { scoringFrom, DEFAULT_SCORING } from "./stats.js";
import { DEFAULT_SKILL, OLD_LEVELS, isSkill } from "./draw.js";

export const store = {
  backend: null,
  user: null,        // { uid, username }
  profile: null,     // users/{uid}
  players: [],
  matches: [],
  users: [],
  settings: { minMatches: 5, ...DEFAULT_SCORING },
  session: null,     // sessions/{ngày hôm nay}: người có mặt + hàng chờ trận đã bốc
  sessionDay: "",
  skills: {},        // staff/skills: điểm trình độ VĐV 1–10 — dùng khi bốc cặp; chỉ Admin / Quản trị viên thấy và chỉnh trên giao diện
  levels: {},        // staff/levels: trình độ thang cũ 4 mức (trước 12/2026) — chỉ để quy đổi cho người chưa có điểm mới
  loaded: { players: false, matches: false }
};

// Vai trò: Admin (cao nhất) > Quản trị viên (admin ủy quyền) > Thành viên
export const ROLES = { admin: "Admin", mod: "Quản trị viên", user: "Thành viên" };
export const isAdmin = () => store.profile?.role === "admin" && store.profile?.status === "approved";
// Ban quản trị = Admin + Quản trị viên: duyệt tỷ số, duyệt đăng ký, sửa/xóa trận, quản lý VĐV, cài đặt & dữ liệu.
// Riêng tạo / xóa / khóa tài khoản và đổi vai trò chỉ Admin.
export const isStaff = () => ["admin", "mod"].includes(store.profile?.role) && store.profile?.status === "approved";

export function playersById() {
  const m = new Map();
  for (const p of store.players) m.set(p.id, p);
  return m;
}
export function pname(pid, map = playersById()) {
  return map.get(pid)?.name || "(đã xóa)";
}
// Cách tính điểm xếp hạng hiện tại (admin chỉnh trong Quản trị → Cài đặt)
export const scoring = () => scoringFrom(store.settings);

// ----- Trình độ VĐV: điểm 1–10 -----
// src: "new" (đã chấm theo thang 10) · "old" (tạm quy đổi từ mức cũ) · "none" (chưa phân loại)
export function skillInfo(pid) {
  const v = Number(store.skills?.[pid]);
  if (isSkill(v)) return { v, src: "new" };
  const old = OLD_LEVELS[Number(store.levels?.[pid])];
  if (old) return { v: old.skill, src: "old", oldLabel: old.label };
  return { v: null, src: "none" };
}
export const skillOf = (pid) => skillInfo(pid).v;                // null = chưa phân loại
export const isUnrated = (pid) => skillOf(pid) == null;
export const drawSkill = (pid) => skillOf(pid) ?? DEFAULT_SKILL; // điểm dùng khi bốc (chưa chấm: tạm 5)
// Ghi điểm trình độ (chỉ ban quản trị)
export const saveSkill = (pid, v) => store.backend.set("staff", "skills", { [pid]: v });

// ----- VĐV nữ (từ 10/12/2026): trường female trên hồ sơ VĐV (players). Không có = nam. Mọi người đều thấy. -----
// Khi bốc: ưu tiên hai đội có số nữ bằng nhau và xoay vòng nam đánh cặp với nữ (xem js/draw.js).
export const isFemale = (pid, map = playersById()) => map.get(pid)?.female === true;
export const saveFemale = (pid, on) => store.backend.update("players", pid, { female: !!on });

export const sortedPlayers = (onlyActive = false) =>
  store.players.filter((p) => !onlyActive || p.active !== false).sort((a, b) => viCompare(a.name, b.name));

// ----- Trạng thái trận (quy trình duyệt) -----
// pending : thành viên vừa gửi, chờ ban quản trị duyệt — CHƯA tính điểm
// approved: Admin / Quản trị viên đã duyệt (hoặc tự nhập) — được tính vào xếp hạng, thống kê
// rejected: bị từ chối (lý do ở reviewNote) — không tính điểm, chỉ người gửi và ban quản trị thấy
// Trận cũ không có trường status được coi là đã duyệt.
export const matchStatus = (m) => m?.status || "approved";
export const isMine = (m) => !!store.user && m?.createdBy === store.user.uid;
export const countedMatches = () => store.matches.filter((m) => matchStatus(m) === "approved");
export const pendingMatches = () => store.matches.filter((m) => matchStatus(m) === "pending");
// Dùng để gợi ý vòng / VĐV khi nhập: bỏ qua trận bị từ chối
export const liveMatches = () => store.matches.filter((m) => matchStatus(m) !== "rejected");
// Danh sách trận: trận bị từ chối chỉ người gửi và ban quản trị thấy
export const visibleMatches = () => store.matches.filter((m) => matchStatus(m) !== "rejected" || isStaff() || isMine(m));

// Ban quản trị sửa mọi trận. Thành viên chỉ sửa / gửi lại / rút lại trận của mình khi chưa được duyệt.
export function canEditMatch(m) {
  if (isStaff()) return true;
  return isMine(m) && matchStatus(m) !== "approved";
}

// Các trường ghi lại khi duyệt / từ chối
export const reviewFields = (status, note = "") => ({
  status, reviewNote: note,
  reviewedBy: store.user?.uid || null,
  reviewedByName: store.profile?.displayName || store.user?.username || ""
});
