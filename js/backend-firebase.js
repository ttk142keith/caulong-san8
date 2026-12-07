// Backend dùng Firebase Auth + Firestore
import { initializeApp, deleteApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, initializeAuth, inMemoryPersistence, onAuthStateChanged,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut,
  updatePassword, EmailAuthProvider, reauthenticateWithCredential
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  collection, doc, onSnapshot, runTransaction, setDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig, APP } from "./config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
let db;
try {
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
} catch {
  db = initializeFirestore(app, {});
}

const toEmail = (u) => `${u.trim().toLowerCase()}@${APP.emailDomain}`;
const fromEmail = (e) => (e || "").split("@")[0];

function normalize(snap) {
  const data = snap.data({ serverTimestamps: "estimate" }) || {};
  for (const k of Object.keys(data)) {
    if (data[k] && typeof data[k].toMillis === "function") data[k] = data[k].toMillis();
  }
  return { id: snap.id, ...data };
}

// Ghi không chờ quá lâu khi mất mạng: Firestore sẽ tự đồng bộ khi có mạng lại.
function soft(promise) {
  return Promise.race([promise, new Promise((r) => setTimeout(r, 4000))]);
}

function mapAuthError(e) {
  const c = e?.code || "";
  if (c.includes("invalid-credential") || c.includes("wrong-password") || c.includes("user-not-found") || c.includes("invalid-email"))
    return "Sai tên đăng nhập hoặc mật khẩu";
  if (c.includes("email-already-in-use")) return "Tên đăng nhập đã có người dùng";
  if (c.includes("weak-password")) return "Mật khẩu tối thiểu 6 ký tự";
  if (c.includes("too-many-requests")) return "Thử sai quá nhiều lần, vui lòng đợi ít phút";
  if (c.includes("network")) return "Không có kết nối mạng";
  if (c.includes("permission-denied")) return "Bạn không có quyền thực hiện thao tác này";
  return e?.message || String(e);
}

export const backend = {
  mode: "firebase",
  errorText: mapAuthError,

  onAuth(cb) {
    return onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, username: fromEmail(u.email) } : null));
  },
  async login(username, password) {
    await signInWithEmailAndPassword(auth, toEmail(username), password);
  },
  async register(username, password, displayName) {
    this.registering = true;
    try {
      const cred = await createUserWithEmailAndPassword(auth, toEmail(username), password);
      await this.createOwnProfile(cred.user.uid, username, displayName);
    } finally { this.registering = false; }
  },
  async createOwnProfile(uid, username, displayName) {
    const isBoot = username.trim().toLowerCase() === APP.bootstrapAdmin;
    await setDoc(doc(db, "users", uid), {
      username: username.trim().toLowerCase(),
      displayName: displayName || username,
      role: isBoot ? "admin" : "user",
      status: isBoot ? "approved" : "pending",
      createdAt: serverTimestamp()
    });
  },
  async logout() { await signOut(auth); },
  async changePassword(oldPw, newPw) {
    const u = auth.currentUser;
    await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, oldPw));
    await updatePassword(u, newPw);
  },
  // Admin tạo tài khoản mà không bị đăng xuất: dùng một app Firebase phụ.
  async adminCreateUser({ username, password, displayName, role, clubs }) {
    const app2 = initializeApp(firebaseConfig, "creator-" + Date.now());
    try {
      const auth2 = initializeAuth(app2, { persistence: inMemoryPersistence });
      const cred = await createUserWithEmailAndPassword(auth2, toEmail(username), password);
      await setDoc(doc(db, "users", cred.user.uid), {
        username: username.trim().toLowerCase(),
        displayName: displayName || username,
        role: role || "user", clubs,
        status: "approved",
        createdAt: serverTimestamp(),
        createdBy: auth.currentUser?.uid || null
      });
      await signOut(auth2);
    } finally {
      await deleteApp(app2);
    }
  },

  async saveClubRoles(changes, club) {
    await runTransaction(db, async tx => {
      const refs = changes.map(c => doc(db,"users",c.uid));
      const users = await Promise.all(refs.map(ref => tx.get(ref)));
      if (club) {
        const ref = doc(db,"clubs",club.id);
        if ((await tx.get(ref)).exists()) throw Error("Tên server đã có.");
        tx.set(ref,{name:club.name,place:club.place});
      }
      changes.forEach((c,i) => {
        const u = users[i].data();
        if (!u || u.role === "admin" || u.status === "disabled") throw Error("Tài khoản đã thay đổi.");
        tx.update(refs[i],c.patch(u));
      });
    });
  },
  watchDoc(col, id, cb, onErr) {
    return onSnapshot(doc(db, col, id), { includeMetadataChanges: true },
      (s) => cb(s.exists() ? { ...normalize(s), _pending: s.metadata.hasPendingWrites } : null), onErr);
  },
  watchCol(col, cb, onErr) {
    return onSnapshot(collection(db, col), (qs) => cb(qs.docs.map(normalize)), onErr);
  },
  newId(col) { return doc(collection(db, col)).id; },
  async add(col, data) {
    const ref = doc(collection(db, col));
    await soft(setDoc(ref, { ...data, createdAt: serverTimestamp() }));
    return ref.id;
  },
  async set(col, id, data) { await soft(setDoc(doc(db, col, id), data, { merge: true })); },
  async update(col, id, patch) { await soft(updateDoc(doc(db, col, id), { ...patch, updatedAt: serverTimestamp() })); },
  async remove(col, id) { await soft(deleteDoc(doc(db, col, id))); },
  // Đọc bản mới nhất trên máy chủ → fn(bản hiện tại | null) trả về dữ liệu mới (null: không ghi) → ghi.
  // Hai máy ghi cùng lúc: Firestore tự chạy lại fn trên kết quả của máy kia, không mất thay đổi nào.
  // Cần có mạng; mất mạng thì báo lỗi mã "unavailable" để nơi gọi ghi thẳng bằng set().
  async transact(col, id, fn) {
    const ref = doc(db, col, id);
    return runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const next = fn(snap.exists() ? normalize(snap) : null);
      if (next) tx.set(ref, next, { merge: true });
      return next;
    });
  },
  // ops: [{type:'set'|'update'|'delete', col, id, data}]
  async batch(ops) {
    for (let i = 0; i < ops.length; i += 400) {
      const b = writeBatch(db);
      for (const op of ops.slice(i, i + 400)) {
        const ref = doc(db, op.col, op.id);
        if (op.type === "set") b.set(ref, { ...op.data, createdAt: serverTimestamp() });
        else if (op.type === "update") b.update(ref, { ...op.data, updatedAt: serverTimestamp() });
        else b.delete(ref);
      }
      await soft(b.commit());
    }
  }
};
