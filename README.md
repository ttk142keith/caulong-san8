# 🏸 Cầu lông Sân 8 Tao Đàn

## Bản nhiều server thi đấu

- Admin tổng đăng nhập để tạo server, chọn quản trị viên và gán một tài khoản vào một hoặc nhiều server. Trong một sân, mở menu tài khoản → **Thành viên server** để duyệt người chơi và quản lý quyền.
- Người có một server vào thẳng sân. Người có nhiều server được chọn sân và có thể đổi sân từ menu tài khoản.
- Tài khoản đã duyệt từ trước tiếp tục thuộc Sân 8 Tao Đàn. VĐV, trận, cài đặt và buổi bốc thăm của sân cũ vẫn dùng các collection hiện tại. Dữ liệu sân mới nằm dưới `clubs/{serverId}/…`.
- Khi triển khai thật, phát hành `firestore.rules` cùng phiên bản website này. Kiểm tra với một tài khoản thành viên và một quản trị viên trước khi mở cho cả sân.
- Để quay lại phiên bản ngày 05/12/2026, đổi tên thư mục `web` hiện tại, giải nén `web-truoc-ban-nhieu-server-20261205.zip` vào thư mục dự án. Nếu đã triển khai online, cần phát hành lại cả website và bộ rules tương ứng. Bản sao lưu chứa mã website và rules. Dữ liệu Firebase được lưu riêng. Trước khi quay lui sau khi đã tạo thêm sân, rà soát tài khoản đã duyệt vì bản cũ dùng chung quyền truy cập Sân 8 cho mọi tài khoản đã duyệt.


Web app ghi điểm, xếp hạng và thống kê cầu lông theo từng buổi. Tối ưu cho điện thoại.

- **Xếp hạng**: tổng / theo tháng / theo buổi theo **điểm tích lũy**, sắp xếp theo điểm, điểm TB/trận, % thắng, số thắng, hiệu số, số trận, điểm ghi, tên. Bục Top 3, Bảng vàng (số lần Top 1/2/3 buổi), tổng hợp từng buổi.
- **Nhập trận**: chạm chọn VĐV (đánh đôi hoặc đơn), trận 1 set hoặc 3 set (thắng 2), tự tính đội thắng, ghi chú luật chấp. Số VĐV mỗi buổi tùy ý, thêm VĐV mới ngay trên sân.
- **VĐV**: thống kê cá nhân, phong độ, chuỗi thắng/thua, đánh cặp với ai thắng nhiều, đối đầu, lịch sử.
- **Phân quyền**:
  - *Thành viên*: xem, sắp xếp, **gửi trận để admin duyệt**; tự sửa / gửi lại / rút lại trận của mình khi trận chưa được duyệt.
  - *Admin*: **duyệt / sửa rồi duyệt / từ chối (kèm lý do)** trận thành viên gửi, sửa/xóa mọi trận, quản lý VĐV (đổi tên, ẩn, gộp trùng tên), duyệt/từ chối đăng ký, tạo sẵn tài khoản, khóa tài khoản, chỉnh cách tính điểm xếp hạng, nhập dữ liệu Excel, sao lưu/khôi phục.
- **Đăng ký → chờ admin duyệt** mới vào được.
- **Duyệt trận**: trận thành viên nhập ở trạng thái *Chờ duyệt*, **chưa** tính vào xếp hạng / thống kê. Admin vào **Quản trị → Trận chờ duyệt** để Duyệt, Sửa (chỉnh tỷ số, người chơi rồi Duyệt) hoặc Từ chối (người gửi thấy lý do, sửa và gửi lại được). Trận đã duyệt thì chỉ admin sửa/xóa. Trận admin tự nhập được duyệt luôn. Luật `firestore.rules` chặn ở máy chủ nên thành viên không thể tự đặt trận thành "đã duyệt".

Xếp hạng (từ 12/2026): cộng dồn **điểm tích lũy** của mọi trận đã duyệt → **Tỉ lệ thắng** → **Hiệu số điểm** → **Số trận thắng**. Áp dụng cho bảng tổng, tháng và từng buổi (Top buổi, Bảng vàng).

| Mỗi trận | Điểm (mặc định) |
|---|---|
| Thắng (đã gồm điểm tham gia) | 3 |
| Thua (không bị trừ) | 1 |
| Đội thắng cách biệt 5–9 điểm | +1 |
| Đội thắng cách biệt từ 10 điểm | +2 |

- Thưởng cách biệt chỉ cho đội thắng; trận chấp vẫn được thưởng. Trận 3 set: thắng/thua theo số set, cách biệt tính **trung bình mỗi set** (tổng hiệu số ÷ số set).
- Không giới hạn số trận mỗi buổi, không cần số trận tối thiểu để được xếp hạng. Bảng hiện thêm **Điểm TB/trận**.
- Admin chỉnh các mức điểm ở **Quản trị → Cài đặt** (lưu ở `settings/app`: `ptsWin`, `ptsLoss`, `bonus1At`, `bonus1`, `bonus2At`, `bonus2`). *Số trận tối thiểu* nay chỉ dùng để xét danh hiệu "Cây Vợt Gỗ".
- Tóm tắt dạng ảnh: `huong-dan/tieu-chi-xep-hang.png`. Cách cũ (trước 12/2026): đủ số trận tối thiểu → tỉ lệ thắng → hiệu số.

### Bốc cặp thi đấu (tab **Bốc thăm** ở thanh dưới)

- **Điểm danh** (mọi thành viên): chọn những người có mặt; người đến muộn / về sớm thì điểm danh lại. Thêm VĐV mới ngay tại đây: Admin / Quản trị viên được hỏi chấm điểm luôn (bấm *Để sau* nếu chưa biết); thành viên thêm thì người đó ở trạng thái *Chưa phân loại*.
- **Bốc trận** (mọi thành viên): *Bốc trận tiếp* (1 trận) hoặc *Bốc cả lượt* (đủ để mọi người được vào sân, 8 người = 2 trận). Mỗi trận trong hàng chờ có nút đưa lên / xuống (tự đổi thứ tự đấu), bốc lại, bỏ.
- **Bốc lại** khi chưa vừa ý hoặc gặp lại đúng 4 người cũ (trận đó hiện cảnh báo *Đúng 4 người này đã cùng sân hôm nay*):
  - Nút 🔀 trên một trận: ưu tiên ra nhóm 4 người khác; nếu 4 người đó bắt buộc vào sân (ít trận nhất, hoặc người còn lại đã có trận phía sau trong hàng chờ) thì đổi cách chia đội. Bấm nhiều lần không quay lại cách đã bỏ (nhớ tối đa 12 cách); thử hết thì bắt đầu vòng mới.
  - **Bốc lại cả lượt** (hiện trên các trận bốc cùng một lần *Bốc cả lượt*): bốc lại mọi trận của lượt, tránh tất cả các nhóm cũ của lượt đó, nên ra nhóm người mới.
- **Nhiều máy bấm cùng lúc**: mọi thao tác trong khung *Buổi hôm nay* ghi theo kiểu giao dịch (transaction) của Firestore — đọc bản mới nhất trên máy chủ rồi mới ghi, nên không ai bị mất kết quả. Nếu người khác vừa bốc thêm trận / vừa bốc lại đúng trận đó thì người bấm sau được báo để xem lại, không bốc chồng. Điểm danh chỉ áp phần mình thêm / bỏ lên danh sách mới nhất. Lúc mất mạng thì ghi thẳng như trước (lưu trên máy, tự đồng bộ khi có mạng).
- **Nút người ở góc trên bên phải**: menu Quản trị (ban quản trị, kèm số việc cần duyệt), Tài khoản / đổi mật khẩu / trận đã gửi, Đăng xuất.
- **Nhập tỷ số**: mở màn Nhập trận với 2 đội điền sẵn; lưu xong trận tự rời hàng chờ.
- Cách bốc (từ 12/2026): người ít trận nhất trong buổi vào sân trước (chênh nhau tối đa 1 trận) → xét mọi nhóm 4 người và mọi cách chia 2 đội, cộng điểm phạt rồi chọn phương án phạt thấp nhất: **điểm trung bình hai đội gần nhau** (chênh 0,5 nhẹ, chênh 1 đáng kể, chênh từ 1,5 trở lên chỉ khi không còn cách nào khác), **hạn chế lặp đồng đội cũ và đối thủ cũ** trong buổi (lặp càng nhiều lần phạt càng nặng; lặp đúng trận cũ hoặc đúng 4 người cũ bị phạt thêm), vừa đấu trận trước thì được nghỉ nếu còn người chờ (buổi 8 người: đầu mỗi lượt thường có 1 người đánh liền 2 trận để các nhóm được trộn). Khi 4 người còn lại chắc chắn vào trận kế (ví dụ trận 1 của lượt 8 người), app tính luôn trận đó. Trọng số nằm ở `COST` trong `js/draw.js` (từ 09/12/2026). Người đến muộn được tính bù số trận bằng người ít trận nhất đang có mặt.
- **VĐV nữ** (từ 10/12/2026): ban quản trị đánh dấu ở **Quản trị → Trình độ VĐV** (ô *Nữ*), trang VĐV → nút ⋯ → *Giới tính*, hoặc khi thêm VĐV mới. Lưu thành trường `female: true` trên hồ sơ VĐV (`players`), mọi người đều thấy nhãn *Nữ* / *nữ*. Khi bốc: ưu tiên hai đội có số nữ bằng nhau — 2 nữ thì xếp **đôi nam–nữ gặp đôi nam–nữ**, tránh 1 đội có nữ gặp đội toàn nam, rất tránh 2 nữ cùng đội gặp 2 nam (`COST.mix`); nam được **xoay vòng đánh cặp với nữ** (`COST.wturn`). Buổi chỉ 2 nữ thì 2 người gần như luôn gặp nhau bên kia lưới — không bị tính là lặp đối thủ. Buổi 1 nữ bốc như bình thường (theo trình độ). Không cần dán lại `firestore.rules`.
- **Trình độ — điểm 1 đến 10** (gợi ý: 1–2 mới chơi · 3–4 yếu · 5–6 trung bình · 7–8 mạnh · 9–10 rất mạnh): chỉ Admin và Quản trị viên thấy và chỉnh trên giao diện, ở **nút người (góc trên bên phải) → Quản trị → Trình độ VĐV** hoặc trang VĐV → nút ⋯. Lưu ở `staff/skills`; máy của thành viên vẫn tải về để bốc chia đội cân bằng (không hiện ra), nên người rành kỹ thuật có thể xem được dữ liệu thô.
  - **Chưa phân loại**: người chưa được chấm điểm được tính tạm 5 điểm khi bốc. Ban quản trị thấy cảnh báo ở danh sách Trình độ VĐV và trong khung *Buổi hôm nay* (dấu **?** cạnh tên, nút **Chấm điểm ngay**), dòng *Điểm TB* dưới mỗi trận cũng ghi rõ ai đang tính tạm.
  - **Thang cũ 4 mức** (`staff/levels`) được quy đổi tạm: Yếu 3 · Trung bình 5 · Mạnh 7 · Rất mạnh 9. Danh sách Trình độ VĐV ghi *tạm quy đổi từ “…”* và có nút **Lưu điểm quy đổi** để chuyển hẳn sang thang 10 một lần. Không cần dán lại `firestore.rules` (luật `staff/{id}` đã bao cả tài liệu mới).
- Dữ liệu buổi lưu ở `sessions/{YYYY-MM-DD}`. **Cần dán lại `firestore.rules` mới vào Firebase Console** (Firestore → Rules → Publish) thì tính năng này mới chạy trên bản thật.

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

**Mỗi lần cập nhật code lên GitHub:** mở `index.html`, **đổi số phiên bản** ở dòng `css/style.css?v=…` (vd `2026-12-07.1` → `2026-12-15.1`, cùng ngày thì tăng số cuối) rồi mới tải lên. Mọi file JS/CSS được nạp kèm số này, nên trình duyệt tải đủ một bộ file mới thay vì trộn với file cũ còn trong bộ nhớ đệm (GitHub Pages cho giữ tới 10 phút) — tránh trắng trang ngay sau khi cập nhật. Máy đang mở trang cũ vẫn chạy bản cũ cho tới khi tải lại (tối đa ~10 phút sau mới thấy bản mới). Xem phiên bản đang chạy: nút người ở góc trên bên phải → dòng cuối menu. Thêm file JS mới vào `js/` thì thêm tên file vào danh sách `FILES` trong `index.html`.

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
├── index.html            # trang chính + SỐ PHIÊN BẢN (đổi mỗi lần cập nhật code)
├── css/style.css         # giao diện (tự đổi sáng/tối theo điện thoại)
├── js/config.js          # ⚙️ cấu hình Firebase — sửa file này
├── js/app.js             # khởi động, điều hướng, phân quyền
├── js/stats.js           # tính xếp hạng, thống kê
├── js/backend-firebase.js / backend-demo.js
├── js/seed-data.js       # 22 trận từ file Excel cũ
├── js/views/*.js         # các màn hình
└── firestore.rules       # luật bảo mật — dán vào Firebase
```
