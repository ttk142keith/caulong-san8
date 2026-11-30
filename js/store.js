import { viCompare } from "./util.js";

export const store = {
  backend: null,
  user: null,        // { uid, username }
  profile: null,     // users/{uid}
  players: [],
  matches: [],
  users: [],
  settings: { minMatches: 5 },
  loaded: { players: false, matches: false }
};

export const isAdmin = () => store.profile?.role === "admin" && store.profile?.status === "approved";

export function playersById() {
  const m = new Map();
  for (const p of store.players) m.set(p.id, p);
  return m;
}
export function pname(pid, map = playersById()) {
  return map.get(pid)?.name || "(đã xóa)";
}
export const sortedPlayers = (onlyActive = false) =>
  store.players.filter((p) => !onlyActive || p.active !== false).sort((a, b) => viCompare(a.name, b.name));

// ----- Trạng thái trận (quy trình duyệt) -----
// pending : thành viên vừa gửi, chờ admin duyệt — CHƯA tính điểm
// approved: admin đã duyệt (hoặc admin tự nhập) — được tính vào xếp hạng, thống kê
// rejected: admin từ chối (lý do ở reviewNote) — không tính điểm, chỉ người gửi và admin thấy
// Trận cũ không có trường status được coi là đã duyệt.
export const matchStatus = (m) => m?.status || "approved";
export const isMine = (m) => !!store.user && m?.createdBy === store.user.uid;
export const countedMatches = () => store.matches.filter((m) => matchStatus(m) === "approved");
export const pendingMatches = () => store.matches.filter((m) => matchStatus(m) === "pending");
// Dùng để gợi ý vòng / VĐV khi nhập: bỏ qua trận bị từ chối
export const liveMatches = () => store.matches.filter((m) => matchStatus(m) !== "rejected");
// Danh sách trận: trận bị từ chối chỉ người gửi và admin thấy
export const visibleMatches = () => store.matches.filter((m) => matchStatus(m) !== "rejected" || isAdmin() || isMine(m));

// Admin sửa mọi trận. Thành viên chỉ sửa / gửi lại / rút lại trận của mình khi chưa được duyệt.
export function canEditMatch(m) {
  if (isAdmin()) return true;
  return isMine(m) && matchStatus(m) !== "approved";
}

// Các trường ghi lại khi admin duyệt / từ chối
export const reviewFields = (status, note = "") => ({
  status, reviewNote: note,
  reviewedBy: store.user?.uid || null,
  reviewedByName: store.profile?.displayName || store.user?.username || ""
});
