# 🏸 Cầu lông Sân 8 Tao Đàn

Web app ghi điểm, xếp hạng và thống kê cầu lông theo từng buổi. Tối ưu cho điện thoại.

- **Xếp hạng**: tổng / theo tháng / theo buổi, sắp xếp theo % thắng, số thắng, hiệu số, số trận, điểm ghi, tên. Bục Top 3, Bảng vàng (số lần Top 1/2/3 buổi), tổng hợp từng buổi.
- **Nhập trận**: chạm chọn VĐV (đánh đôi hoặc đơn), trận 1 set hoặc 3 set (thắng 2), tự tính đội thắng, ghi chú luật chấp. Số VĐV mỗi buổi tùy ý, thêm VĐV mới ngay trên sân.
- **VĐV**: thống kê cá nhân, phong độ, chuỗi thắng/thua, đánh cặp với ai thắng nhiều, đối đầu, lịch sử.
- **Phân quyền**:
  - *Thành viên*: xem, sắp xếp, **gửi trận để admin duyệt**; tự sửa / gửi lại / rút lại trận của mình khi trận chưa được duyệt.
  - *Admin*: **duyệt / sửa rồi duyệt / từ chối (kèm lý do)** trận thành viên gửi, sửa/xóa mọi trận, quản lý VĐV (đổi tên, ẩn, gộp trùng tên), duyệt/từ chối đăng ký, tạo sẵn tài khoản, khóa tài khoản, cài số trận tối thiểu, nhập dữ liệu Excel, sao lưu/khôi phục.
- **Đăng ký → chờ admin duyệt** mới vào được.
- **Duyệt trận**: trận thành viên nhập ở trạng thái *Chờ duyệt*, **chưa** tính vào xếp hạng / thống kê. Admin vào **Quản trị → Trận chờ duyệt** để Duyệt, Sửa (chỉnh tỷ số, người chơi rồi Duyệt) hoặc Từ chối (người gửi thấy lý do, sửa và gửi lại được). Trận đã duyệt thì chỉ admin sửa/xóa. Trận admin tự nhập được duyệt luôn. Luật `firestore.rules` chặn ở máy chủ nên thành viên không thể tự đặt trận thành "đã duyệt".

Xếp hạng: VĐV đủ *số trận tối thiểu* (mặc định 5, admin đổi được) → **Tỉ lệ thắng** → **Hiệu số điểm**. Trận 3 set: thắng/thua tính theo số set, điểm ghi/mất cộng dồn mọi set. Xếp hạng theo buổi không áp dụng số trận tối thiểu.

---

## 1. Thử ngay (chế độ DEMO)

Khi `js/config.js` chưa có cấu hình Firebase, app chạy chế độ DEMO: dữ liệu lưu trong trình duyệt của máy đó, đã có sẵn 22 trận từ file Excel.

Tài khoản thử: `admin` / `admin123` (quản trị), `demo` / `demo123` (thành viên), `khach` (đang chờ duyệt).

Chạy trên máy (cần Python):

```powershell
py -m http.server 5178 --directory web
```

rồi mở http://localhost:5178

> Không mở trực tiếp file `index.html` bằng double-click — trình duyệt chặn JavaScript module khi chạy từ `file://`.

## 2. Tạo Firebase (miễn phí, ~10 phút)

1. Vào https://console.firebase.google.com → **Add project** → đặt tên (vd `caulong-san8`) → có thể tắt Google Analytics → **Create**.
2. **Build → Authentication → Get started → Sign-in method → Email/Password → Enable → Save.**
   (App dùng *tên đăng nhập*, bên trong tự đổi thành email ảo `ten@san8taodan.app`, người dùng không cần email thật.)
3. **Build → Firestore Database → Create database** → chọn vị trí `asia-southeast1 (Singapore)` → *Start in production mode* → Create.
4. Trong Firestore, tab **Rules** → xóa hết, dán toàn bộ nội dung file [`firestore.rules`](firestore.rules) → **Publish**.
5. **Project settings (⚙️) → General → Your apps → biểu tượng `</>` (Web)** → đặt tên → Register app → copy đoạn `firebaseConfig`.
6. Mở `js/config.js`, dán các giá trị vào `firebaseConfig` (apiKey, authDomain, projectId, …). Lưu file.

> `apiKey` của Firebase được phép công khai trên web — dữ liệu được bảo vệ bởi `firestore.rules` (chỉ tài khoản đã duyệt mới đọc được, chỉ admin mới sửa được).

## 3. Đưa lên GitHub Pages

1. Tạo repository mới trên GitHub (vd `caulong-san8`), để **Public** (GitHub Pages miễn phí yêu cầu public; dữ liệu vẫn an toàn vì nằm trên Firebase và cần đăng nhập).
2. **Add file → Upload files** → kéo thả **toàn bộ nội dung trong thư mục `web`** (gồm `index.html`, `css/`, `js/`, `.nojekyll`, …) → Commit.
   Hoặc dùng git:
   ```powershell
   cd web
   git init
   git add .
   git commit -m "Cau long San 8"
   git branch -M main
   git remote add origin https://github.com/<tai-khoan>/caulong-san8.git
   git push -u origin main
   ```
3. Repo → **Settings → Pages** → Source: *Deploy from a branch* → Branch `main`, thư mục `/ (root)` → Save. Sau ~1 phút có link `https://<tai-khoan>.github.io/caulong-san8/`.
4. Quay lại Firebase: **Authentication → Settings → Authorized domains → Add domain** → thêm `<tai-khoan>.github.io`.

## 4. Lần đầu sử dụng

1. Mở link, chọn **Đăng ký** với tên đăng nhập **`admin`** → tài khoản này tự động là admin (đã duyệt).
2. Tab **Quản trị → Dữ liệu → Nhập 22 trận từ file Excel cũ** để chuyển dữ liệu cũ lên.
3. Mời mọi người đăng ký rồi vào **Quản trị → Chờ duyệt** để duyệt, hoặc bấm **＋ Tạo tài khoản** để tạo sẵn và gửi tên đăng nhập/mật khẩu cho họ.
4. Trên điện thoại: mở link → menu trình duyệt → **Thêm vào màn hình chính** để dùng như app.

## 5. Câu hỏi thường gặp

- **Quên mật khẩu?** Firebase không cho web đặt lại mật khẩu người khác. Admin làm: (1) trong app, Quản trị → tài khoản đó → **Xóa hồ sơ**; (2) Firebase Console → Authentication → Users → tìm `ten@san8taodan.app` → **Delete account**; (3) tạo lại tài khoản cùng tên đăng nhập với mật khẩu mới.
- **Chặn một người?** Quản trị → tài khoản → **Khóa** (mở lại được).
- **Nâng cấp lên bản có duyệt trận?** Làm đủ 2 việc, đúng thứ tự: (1) tải code mới trong thư mục `web` lên GitHub, chờ trang cập nhật; (2) ngay sau đó dán lại toàn bộ [`firestore.rules`](firestore.rules) vào Firebase Console → Firestore → Rules → **Publish**. (Publish luật trước thì ai còn mở bản app cũ sẽ bị báo "không có quyền" khi gửi trận.) Trận cũ không có trạng thái được coi là *đã duyệt*, không cần chuyển dữ liệu. Nếu chỉ tải code mà chưa Publish luật mới thì app vẫn hiện "chờ duyệt" nhưng máy chủ chưa chặn được người cố tình ghi thẳng.
- **Thành viên gửi nhầm trận?** Khi trận còn *Chờ duyệt*, người gửi tự sửa hoặc **Rút lại**. Đã duyệt rồi thì báo admin sửa.
- **Xuất CSV** có cột *Trạng thái* (Đã duyệt / Chờ duyệt / Từ chối); lọc "Đã duyệt" để khớp với bảng xếp hạng.
- **Gõ trùng tên VĐV** (vd "Toan" và "Toàn")? Mở trang VĐV đó → nút `⋯` → **Gộp vào VĐV khác**: mọi trận được chuyển sang tên đúng.
- **Mất mạng trên sân?** Trận vẫn lưu tạm trên máy và tự đồng bộ khi có mạng lại.
- **Sao lưu?** Quản trị → Dữ liệu → *Sao lưu JSON* (khôi phục được) hoặc *Xuất CSV* (mở bằng Excel).
- **Đổi tên đăng nhập admin mặc định?** Sửa `bootstrapAdmin` trong `js/config.js` *và* email trong hàm `isBootstrap()` của `firestore.rules` cho khớp.
- **Gói miễn phí** của Firebase (50.000 lượt đọc/ngày) dư sức cho một nhóm vài chục người.

## Cấu trúc

```
web/
├── index.html            # trang chính
├── css/style.css         # giao diện (tự đổi sáng/tối theo điện thoại)
├── js/config.js          # ⚙️ cấu hình Firebase — sửa file này
├── js/app.js             # khởi động, điều hướng, phân quyền
├── js/stats.js           # tính xếp hạng, thống kê
├── js/backend-firebase.js / backend-demo.js
├── js/seed-data.js       # 22 trận từ file Excel cũ
├── js/views/*.js         # các màn hình
└── firestore.rules       # luật bảo mật — dán vào Firebase
```
