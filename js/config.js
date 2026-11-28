// =====================================================================
//  CẤU HÌNH ỨNG DỤNG
//  1) Dán cấu hình Firebase của bạn vào firebaseConfig bên dưới
//     (Firebase Console > Project settings > Your apps > Web app > Config).
//  2) Để trống apiKey => app chạy CHẾ ĐỘ DEMO (dữ liệu lưu trên máy, chỉ để thử).
// =====================================================================

export const firebaseConfig = {
  apiKey: "AIzaSyCqDdz0F16ztY3n0MOaqG-UzqvNWCb6txg",
  authDomain: "caulong-san8.firebaseapp.com",
  projectId: "caulong-san8",
  storageBucket: "caulong-san8.firebasestorage.app",
  messagingSenderId: "833035420657",
  appId: "1:833035420657:web:05758cf5257024dba33a50"
};

export const APP = {
  // Tên hiển thị trên đầu trang
  name: "Cầu lông Sân 8 Tao Đàn",
  // Tên đăng nhập được đổi thành email ảo <ten>@emailDomain để dùng Firebase Auth.
  // KHÔNG đổi giá trị này sau khi đã có người đăng ký.
  emailDomain: "san8taodan.app",
  // Người đăng ký với tên đăng nhập này sẽ tự động là ADMIN (dùng lần đầu).
  // Phải khớp với giá trị trong firestore.rules.
  bootstrapAdmin: "admin",
  // Số phút người nhập được tự sửa/xóa trận của mình (phải khớp firestore.rules)
  selfEditMinutes: 30
};

export const DEMO_MODE = !firebaseConfig.apiKey;
