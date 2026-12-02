import { viCompare } from "./util.js";
import { scoringFrom, DEFAULT_SCORING } from "./stats.js";
import { DEFAULT_LEVEL } from "./draw.js";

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
  levels: {},        // staff/levels: trình độ VĐV — dùng khi bốc cặp; chỉ Admin / Quản trị viên thấy và chỉnh trên giao diện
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

// Trình độ VĐV (1 Yếu … 4 Rất mạnh); chưa đặt = Trung bình
export const levelOf = (pid) => Number(store.levels?.[pid]) || DEFAULT_LEVEL;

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
