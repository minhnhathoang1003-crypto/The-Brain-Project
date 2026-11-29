# Hướng dẫn từng bước đưa The Brain Project lên Microsoft Store (Individual — $0)

Tài liệu này hướng dẫn toàn bộ quy trình từ lúc mở tài khoản nhà phát triển cá nhân miễn phí trên Microsoft Partner Center cho tới khi xuất bản gói `.appx` (được Microsoft tự động ký số gốc để vượt qua 100% SmartScreen & Smart App Control).

---

## Phần 1 — Những gì đã được chuẩn bị sẵn trong dự án

1. **Lệnh đóng gói chuẩn Microsoft Store (`package.json`):**
   - Lệnh `npm run build:store` (`electron-builder --win appx --x64`) xuất ra gói [`release/The-Brain-Project-0.8.3.appx`](../release/The-Brain-Project-0.8.3.appx).
   - Khai báo sẵn quyền `runFullTrust` (Desktop Bridge), giao thức kích hoạt sâu `thebrainproject://` (`windows.protocol`) và tác vụ khởi động cùng Windows (`windows.startupTask`) trong `AppxManifest.xml`.
2. **Bộ ảnh biểu tượng chuẩn Store (`build/appx/`):**
   - `StoreLogo.png` (`50×50`), `Square44x44Logo.png` (`44×44`), `Square150x150Logo.png` (`150×150`), `Wide310x150Logo.png` (`310×150`) — sinh trực tiếp từ logo chính thức để không bị từ chối bởi lỗi dùng icon mẫu mặc định.
3. **Tự động tắt bộ tự cập nhật ngoài khi chạy từ Store (`src/updater.cjs`):**
   - Khi chạy trong gói Microsoft Store (`process.windowsStore === true`), ứng dụng tự động nhường quyền cập nhật cho Microsoft Store (tuân thủ Chính sách 10.2 của Microsoft Store cấm tải bộ cài `.exe` ngoài).

---

## Phần 2 — Quy trình 5 bước đăng ký & xuất bản lên Microsoft Store

### Bước 1: Mở tài khoản Microsoft Partner Center cá nhân ($0 — Miễn phí)
1. Truy cập **[partner.microsoft.com/dashboard/windowsandxbox/signup](https://partner.microsoft.com/dashboard/windowsandxbox/signup)** và đăng nhập bằng tài khoản Microsoft cá nhân (Outlook / Hotmail).
2. Chọn loại tài khoản **Individual (Cá nhân)** — phí đăng ký hiện là **$0 (Miễn phí)**.
3. Điền thông tin cá nhân:
   - **Publisher display name (Tên hiển thị nhà phát triển):** Đặt là `The Brain Project` hoặc tên thật của bạn (ví dụ `Hoang Minh Nhat`).
   - Thực hiện bước xác minh danh tính nhanh (chụp CCCD / Hộ chiếu + selfie trên điện thoại theo link QR của Microsoft). Thường duyệt xong trong vài phút đến 24 giờ.

---

### Bước 2: Tạo ứng dụng & Lấy 3 thông số định danh (Product Identity)
1. Trong **Partner Center**, vào **Apps and games** → bấm **New product** → chọn **MSIX or PWA app**.
2. Đặt tên bảo lưu (Reserve product name): **`The Brain Project`** → bấm **Reserve product name**.
3. Ở menu bên trái của ứng dụng vừa tạo, bấm vào mục **Product management** → **Product identity**.
4. Bạn sẽ thấy 3 dòng thông số do Microsoft cấp riêng cho tài khoản của bạn:
   - `Package/Identity/Name` *(ví dụ: `12345TheBrainProject.TheBrainProject`)*
   - `Package/Identity/Publisher` *(ví dụ: `CN=A1B2C3D4-E5F6-7890-ABCD-1234567890AB`)*
   - `Package/Properties/PublisherDisplayName` *(ví dụ: `The Brain Project` hoặc `Hoang Minh Nhat`)*

---

### Bước 3: Điền 3 thông số vào `package.json` và đóng gói `.appx`
1. Mở tệp [`package.json`](../package.json) của dự án, kéo xuống mục `"appx"` ở cuối tệp và thay đúng 3 dòng vừa copy từ Bước 2:

```json
    "appx": {
      "artifactName": "The-Brain-Project-${version}.appx",
      "applicationId": "TheBrainProject",
      "identityName": "HongMinhNht.TheBrainProject",
      "publisher": "CN=E471A899-CCB1-41D1-9A6A-8643EEF7B0F4",
      "publisherDisplayName": "Hoàng Minh Nhật",
      "displayName": "The Brain Project",
      "backgroundColor": "#09090b",
      "languages": [
        "vi-VN",
        "en-US"
      ],
      "addAutoLaunchExtension": true,
      "showNameOnTiles": true
    }
```

2. Chạy lệnh đóng gói trong Terminal:

```powershell
npm run build:store
```

3. Sau khoảng 30–60 giây, tệp **`release/The-Brain-Project-0.8.3.appx`** sẽ được tạo ra. *(Bạn không cần tự ký số tệp này — khi tải lên ở Bước 4, Microsoft Store sẽ tự động ký số gốc Microsoft cho bạn).*

---

### Bước 4: Điền thông tinSubmission trên Partner Center
Trong trang ứng dụng trên Partner Center, bấm **Start your submission** và điền lần lượt các mục:

#### 1. Pricing and availability (Giá & Khu vực)
- **Markets:** Chọn tất cả các quốc gia (hoặc Việt Nam).
- **Base price:** Chọn **Free (Miễn phí)** *(vì người dùng tải bản Free miễn phí và mở khóa Pro qua mã bản quyền của bạn, Microsoft thu 0% phí hoa hồng)*.

#### 2. Properties (Thuộc tính & Chính sách riêng tư)
- **Category:** `Productivity` (Năng suất).
- **Privacy policy URL (Bắt buộc):**
  `https://the-brain-project.vercel.app/quyen-rieng-tu` *(hoặc tên miền riêng của bạn sau khi trỏ về Vercel)*.
- **Website:** `https://the-brain-project.vercel.app`
- **Support contact info:** `minhnhat.hoang1003@gmail.com`

#### 3. Age ratings (Xếp hạng độ tuổi — IARC)
- Bấm **fill out the questionnaire** → chọn loại ứng dụng *Utility / Productivity* → trả lời **No (Không)** cho toàn bộ các câu hỏi về bạo lực, nội dung người lớn, cờ bạc, chat trực tuyến với người lạ → nhận nhãn **3+ / Everyone** ngay lập tức.

#### 4. Packages (Tải gói cài đặt)
- Kéo thả tệp **`release/The-Brain-Project-0.8.3.appx`** vào ô tải lên.
- Đợi thanh kiểm tra báo xanh (hệ thống tự nhận diện kiến trúc `x64` và hai ngôn ngữ `vi-VN`, `en-US`).

#### 5. Store listings (Nội dung hiển thị trên cửa hàng — Có sẵn để copy)

- **Description (Mô tả):**
  > The Brain Project là ứng dụng kiểm soát xao nhãng và rèn luyện kỷ luật tập trung trên Windows, vận hành theo một vòng lặp duy nhất: tập trung để kiếm Credit, đổi Credit để mở tạm các website, ứng dụng và trò chơi gây xao nhãng.
  >
  > • Tỉ lệ cố định, minh bạch: 5 phút tập trung trọn vẹn = 1 Credit = 1 phút mở tạm giải trí.
  > • Hai chế độ phiên tập trung: Trên máy (kiểm chứng bằng thao tác chuột/bàn phím kèm cảnh báo ân hạn 60 giây) và Ngoài máy (đọc sách, học bài — tính giờ bằng thời gian màn hình Windows thực sự khóa bằng Win+L).
  > • Thiết kế Trạng thái 0 & Swiss Minimalist: Khung tiện ích dọc gọn 450×680px, bật nhanh phiên 25 phút / 50 phút trực tiếp từ khay hệ thống (System Tray), thanh đồng hồ nổi siêu mảnh (Mini Floating Bar) luôn-trên-cùng và màn hình chặn dứt khoát.
  > • Quyền riêng tư tuyệt đối (Local-first): Không cần tạo tài khoản, không thu thập dữ liệu duyệt web, toàn bộ dữ liệu được mã hóa cục bộ trên máy bằng Windows DPAPI.

- **What's new in this version (Có gì mới):**
  > • Giao diện Swiss Minimalist 3 màu (Đen · Trắng · Đỏ) với cửa sổ tiện ích dọc gọn 450×680px (tự bung 2 cột khi kéo rộng trên 850px).
  > • Bật nhanh phiên 25 phút / 50 phút ngay từ khay hệ thống (System Tray) và thanh đồng hồ nổi siêu mảnh (Mini Floating Bar 220×42px).
  > • Tối ưu hiệu năng chạy nền siêu nhẹ.

- **Screenshots (Ảnh chụp màn hình):**
  - Tải lên từ 1 đến 5 ảnh chụp màn hình ứng dụng (kích thước tối thiểu `1366×768`px; bạn có thể dùng ảnh trong `store-assets/` hoặc `website/images/`).

#### 6. Submission options — Notes for certification (MỤC QUAN TRỌNG NHẤT ĐỂ ĐƯỢC DUYỆT NGAY LẦN ĐẦU)
Vì lần chạy đầu tiên ứng dụng hiện màn hình hướng dẫn ghép nối tiện ích Chrome/Edge (*Gate view*), nhân viên kiểm duyệt của Microsoft có thể không cài tiện ích trình duyệt. Hãy dán đoạn giải thích tiếng Anh ngắn gọn này vào ô **Notes for certification**:

```text
Thank you for reviewing The Brain Project!
1. This app works alongside our companion Chromium browser extension ("The Brain Project · Focus Bridge", available on the Chrome Web Store at https://chromewebstore.google.com/detail/coiphhfihfbpecbbmlacejgjbcgikhhn) over a local WebSocket loopback (127.0.0.1:47831).
2. On first launch, the app displays a 2-step pairing onboarding screen ("Còn một bước nữa: bật bộ chặn") where the user clicks "Cài tiện ích" (Install Extension) and "Sao chép mã ghép nối" (Copy Pairing Code), plus full access to Settings (gear icon / Ctrl+,) and System Tray controls.
3. No account login or credentials are required. All user data is stored locally and encrypted via Windows DPAPI.
```

---

### Bước 5: Bấm Submit to the Store
- Sau khi bấm **Submit to the Store**, quá trình kiểm duyệt tự động + nhân viên Microsoft duyệt lần đầu thường mất **24–48 giờ** (các bản cập nhật về sau chỉ mất **1–4 giờ**).
- Ngay khi được duyệt, bạn sẽ có đường link dạng:
  `https://apps.microsoft.com/detail/<STORE_ID>` (hoặc `ms-windows-store://pdp/?productid=<STORE_ID>` để mở thẳng ứng dụng Microsoft Store trên Windows 10/11 chỉ bằng 1 cú nhấp chuột từ trang web!).
