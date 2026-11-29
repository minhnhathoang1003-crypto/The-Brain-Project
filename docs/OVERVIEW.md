# Mô tả chi tiết phần mềm — The Brain Project

> **Phiên bản tài liệu:** Cập nhật theo bản phát hành `0.8.3`  
> **Nền tảng:** Windows 10 / 11 (x64) + Tiện ích trình duyệt nhân Chromium (Chrome, Edge, Brave, Opera, Vivaldi)  
> **Kiến trúc:** Local-first Desktop Application (Electron + Manifest V3 Browser Extension)

---

## 1. Tổng quan & Triết lý sản phẩm

**The Brain Project** là phần mềm kiểm soát xao nhãng và rèn luyện kỷ luật tập trung trên máy tính Windows, vận hành xoay quanh **một vòng lặp kinh tế hành vi duy nhất**:

$$\text{5 phút tập trung trọn vẹn} \longrightarrow \text{1 Credit} \longrightarrow \text{1 phút mở tạm thứ gây xao nhãng}$$

### Ba nguyên tắc thiết kế cốt lõi

1. **Ma sát có ý thức thay vì "nhà tù kỹ thuật":**
   Phần mềm không can thiệp sâu vào nhân hệ điều hành (không cài kernel driver, không sửa file `hosts`, không dùng `TerminateProcess` giết tiến trình làm mất dữ liệu đang làm dở). Thay vào đó, mọi trang web, ứng dụng hoặc tựa game nằm trong danh sách đều gắn liền với một cái giá rõ ràng bằng thời gian tập trung thật.
2. **Đơn giản tuyệt đối — Không gamification rườm rà:**
   Không có cây cối ảo, huy hiệu, bảng xếp hạng, danh sách việc cần làm (to-do list) hay đồng bộ đám mây. Toàn bộ sản phẩm chỉ giữ đúng sổ cái Credit, bộ đếm phiên tập trung, danh sách chặn và thống kê nhịp độ thực tế.
3. **Tập trung vào "Trạng thái 0" (State 0) & thẩm mỹ Swiss Minimalist:**
   Người dùng dành 95% thời gian làm việc bên ngoài cửa sổ chính của ứng dụng. Vì vậy, trọng tâm trải nghiệm được đặt vào **khay hệ thống (System Tray)**, **thanh đồng hồ nổi siêu mảnh (Mini Floating Bar)** và **màn hình chặn dứt khoát (Block Screen)**, sử dụng hệ màu tối giản 3 tông **Đen · Trắng · Đỏ phẫu thuật** (`#09090B` / `#FAFAFA` / `#E11D2E`).

---

## 2. Cơ chế nghiệp vụ & Luật vận hành

Toàn bộ luật nghiệp vụ nằm tập trung tại [`src/engine.cjs`](../src/engine.cjs), tách rời hoàn toàn khỏi giao diện để đảm bảo không một thao tác UI nào có thể đi vòng qua luật.

### 2.1. Tỉ lệ quy đổi & Quà khởi đầu
- **Tỉ lệ cố định (`RATIO = 5`):** Cứ `5 phút` tập trung hoàn tất nhận `1 credit` (tính chính xác đến 2 chữ số thập phân, ví dụ `1 phút = 0,2 credit`, `25 phút = 5 credit`).
- **Quy đổi mở khóa:** `1 credit = 1 phút` mở tạm cho **một** mục bị chặn.
- **Credit không hết hạn qua ngày:** Số dư được bảo lưu vĩnh viễn trong ví cục bộ để người dùng tự phân bổ giữa lúc làm việc và lúc nghỉ ngơi.
- **Quà khởi đầu (`WELCOME_CREDITS = 15`):** Khi cài đặt và mở ứng dụng lần đầu tiên (chưa từng có file dữ liệu), người dùng được tặng sẵn `15 credit` (tương đương 15 phút mở khẩn cấp). Nếu chọn *Xóa toàn bộ dữ liệu*, số dư trở về `0` và không cấp lại quà để ngăn hành vi xóa-cài-lại kiếm credit vô hạn.

### 2.2. Hai chế độ phiên tập trung (`SESSION_MODES`)
Loại phiên được quyết định ngay lúc bấm bắt đầu (thời lượng từ `1` đến `180 phút`, mặc định có sẵn các mốc `25 / 50 / 90 phút` và cho phép tùy chỉnh từ 1–4 mốc):

| Thuộc tính | Phiên Trên máy (`onscreen`) | Phiên Ngoài máy (`away`) |
|---|---|---|
| **Mục đích** | Làm việc, lập trình, đọc tài liệu trực tiếp trên máy tính | Đọc sách giấy, viết tay, học bài không dùng máy tính |
| **Cách máy kiểm chứng** | Tín hiệu bàn phím & chuột từ hệ điều hành (`getSystemIdleTime`) | Thời gian thực màn hình Windows ở trạng thái khóa (`Win+L`) |
| **Khi không thao tác (Idle)** | Quá ngưỡng (`2 / 5 / 10 / 15 phút`, mặc định `5 phút`) sẽ hiện cảnh báo và cho **60 giây ân hạn** (`IDLE_GRACE_MS`). Chạm chuột/phím là cảnh báo tự tắt; hết 60 giây mới hủy phiên. | Không áp dụng kiểm tra Idle (rời máy là điều hiển nhiên). |
| **Khi khóa màn hình (`Win+L`)** | **Hủy phiên ngay lập tức**, mất toàn bộ credit đang tích. | Sau khi bấm bắt đầu, người dùng có **60 giây** (`AWAY_ARM_MS`) để nhấn `Win+L`. Đồng hồ chỉ bắt đầu tính từ lúc màn hình khóa. Mở khóa sớm trước khi hết giờ sẽ hủy phiên. |
| **Khi máy chuyển sang ngủ (Sleep)** | **Hủy phiên**, mất credit đang tích. | **Không hủy phiên** — thời gian ngủ trong lúc máy đang khóa vẫn được tính hợp lệ theo đồng hồ thực. |

> **Luật toàn vẹn phiên:** Credit hiển thị tăng dần theo từng giây để tạo động lực, nhưng **chỉ được cộng vào ví khi phiên kết thúc trọn vẹn 100%**. Dừng phiên giữa chừng, đóng hẳn ứng dụng hoặc vặn lùi/nhảy đồng hồ hệ thống đều làm mất toàn bộ credit của phiên đó và ghi nhận `1 phiên bỏ dở` vào lịch sử ngày.

### 2.3. Danh sách chặn & Cơ chế đổi Credit (`redeem` / `grants`)
- **Không có nút Tạm tắt:** Một mục đã nằm trong danh sách là đang bị chặn 24/7 (kể cả khi không chạy phiên tập trung). Muốn ngừng chặn vĩnh viễn phải xóa khỏi danh sách (khi không ở Chế độ khóa).
- **Chuẩn hóa tên miền thông minh (`hostOf`):** Người dùng có thể dán nguyên đường dẫn dài (có `https://`, `www.`, cổng, đường dẫn con, tham số query); ứng dụng tự động bóc tách đúng tên miền gốc (ví dụ `youtube.com`) và chặn cả mọi tên miền con (`*.youtube.com`).
- **Mở tạm nhiều mục song song (`grants[]`):**
  - Các gói thời lượng mở tạm: `1`, `5`, `10`, `15`, `30 phút`.
  - Cho phép mở đồng thời nhiều mục (ví dụ: đổi credit mở trình duyệt bị chặn, sau đó đổi tiếp credit mở một website bên trong), mỗi mục trừ credit độc lập ngay tại thời điểm xác nhận.
  - Kết thúc lượt mở sớm (`endGrant` cho từng mục hoặc tất cả) sẽ khóa lại ngay lập tức và **không hoàn lại credit đã trừ**.
- **Luật loại trừ lẫn nhau:**
  - Khi đang có bất kỳ mục nào đang mở tạm (`grants` còn hiệu lực): **Không thể** bắt đầu phiên tập trung và **không thể** bật Chế độ khóa.
  - Khi đang trong phiên tập trung: **Không thể** đổi credit mở tạm, không thể thêm/xóa mục chặn hay sửa ngưỡng không hoạt động.

### 2.4. Chế độ khóa cứng (`Locked Mode` — Tính năng Pro)
- Các mốc khóa: `30 phút`, `1 giờ`, `2 giờ`, `4 giờ` (trần bảo vệ tối đa `12 giờ`).
- **Cam kết một chiều:** Sau khi xác nhận bật, **không có bất kỳ cách nào trong ứng dụng để hủy hoặc rút ngắn thời gian khóa**.
- Trong suốt thời gian khóa:
  - Vô hiệu hóa đổi credit mở tạm (cả trong app, trên lớp phủ ứng dụng và trên màn hình chặn trình duyệt).
  - Vô hiệu hóa xóa website/ứng dụng khỏi danh sách chặn (vẫn cho phép **thêm** mục mới để siết chặt hơn).
  - Vô hiệu hóa nút *Xóa toàn bộ dữ liệu* và nút *Ngắt kết nối* trong popup tiện ích trình duyệt.
  - Hạn khóa `lockUntil` được đẩy xuống lưu cứng trong `chrome.storage.local` của tiện ích trình duyệt: tắt ứng dụng bằng Task Manager hay khởi động lại máy đều không gỡ được khóa.
  - Người dùng vẫn bắt đầu phiên tập trung và tích lũy credit bình thường.

---

## 3. Thiết kế Giao diện & Trải nghiệm "Trạng thái 0"

Từ phiên bản `0.8.3`, giao diện được thiết kế theo ngôn ngữ **Swiss Minimalist 3 màu (Đen · Trắng · Đỏ)** trên **một khung hiển thị duy nhất (Single-Canvas)**:

### 3.1. Cửa sổ tiện ích dọc gọn (`450×680px`) & Bố cục thích ứng
- **Khung mặc định dọc gọn (`450×680px`, tối thiểu `400×560px`):** Giải quyết triệt để cảm giác trống trải trên màn hình `16:9`, vừa vặn như một tiện ích đồng hồ hệ thống để đặt ở góc màn hình mà không che khuất tài liệu hay trình soạn thảo. Ở kích thước này, toàn bộ nội dung xếp thành **1 cột dọc** liền mạch.
- **Tự động bung 2 cột trên `850px`:** Khi người dùng chủ động kéo rộng cửa sổ vượt ngưỡng `850px` (ví dụ khi đối chiếu Thống kê dài ngày hoặc quản lý danh sách chặn lớn), khung nội dung tự động mở rộng (`max-width: 860px`) và chia phần Kiểm soát xao nhãng thành **2 cột** (*Website* và *Ứng dụng & game*) cạnh nhau.
- **Thanh tiêu đề gộp 56px (`.bar`):** Tận dụng `titleBarOverlay` gốc của Windows (giữ nguyên hành vi kéo thả cửa sổ, Aero Snap và 3 nút cửa sổ chuẩn của hệ điều hành), tích hợp điều hướng *Tập trung / Thống kê*, chấm đỏ trạng thái chặn trực tiếp, huy hiệu số dư Credit (`⚡`), nút đổi nhanh *Sáng / Tối*, nút thu gọn *Mini Bar* và nút *Cài đặt* (`Ctrl+,`).

### 3.2. Ba điểm chạm "Trạng thái 0" (95% thời gian sử dụng thực tế)
1. **Khay hệ thống thông minh (System Tray):**
   - Nhấp chuột phải vào biểu tượng ở khay hệ thống cho phép kích hoạt ngay phiên tập trung mà không cần mở cửa sổ chính:
     - `▶ Bắt đầu nhanh · 25 phút (+5 credit)`
     - `▶ Bắt đầu nhanh · 50 phút (+10 credit)`
     - `⏾ Phiên ngoài máy · 25 phút (Win+L)`
   - Khi đang chạy phiên, cả dòng đầu menu lẫn chú thích nổi (tooltip) của icon khay cập nhật thời gian đếm ngược theo từng giây.
   - Hành vi bấm nút `X` cửa sổ được hỏi một lần duy nhất ở lần đóng đầu tiên (*Thu nhỏ xuống khay* hoặc *Thoát hẳn*), ghi nhớ cho các lần sau và đổi lại được bất kỳ lúc nào trong `⚙ → Ứng dụng`. Thu nhỏ xuống khay giữ nguyên phiên tập trung đang chạy và lớp bảo vệ chặn ứng dụng.
2. **Thanh đồng hồ nổi siêu mảnh (Mini Floating Bar — `220×42px`):**
   - Cửa sổ nổi không viền (`alwaysOnTop` mức `screen-saver`, `skipTaskbar`), neo gọn ở góc trên bên phải màn hình và kéo đặt được ở mọi vị trí.
   - Chỉ hiển thị đúng những thông số tối cốt lõi: chấm đỏ trạng thái, bộ đếm ngược `MM:SS` (`tabular-nums`), số credit đang tích lũy (`+X,X⚡`), thanh tiến trình mảnh `2px` dưới đáy và nút mở lại cửa sổ chính (`↗`).
3. **Màn hình chặn (Block Screen) gọn & dứt khoát:**
   - **Trên Windows (`src/ui/overlay.html`):** Khi một ứng dụng hoặc game bị chặn được đưa lên tiền cảnh, lớp phủ toàn màn hình hiện một thẻ quyết định gọn `390px` có viền đỉnh đỏ `2.5px`. Nút **`Đóng ứng dụng, quay lại làm việc`** được đặt làm nút chính nổi bật trên cùng; phần chọn số phút đổi credit nằm tách biệt ở hàng phụ bên dưới.
   - **Trên trình duyệt (`extension/blocked.html`):** Chuyển hướng tức thì mọi điều hướng cấp cao nhất (top-level navigation) về trang chặn cục bộ của tiện ích, cho phép xem số dư và bấm gói phút mở tạm ngay tại chỗ rồi tự động chuyển thẳng vào trang đích mà không cần mở lại cửa sổ desktop.

### 3.3. Thống kê & Khả năng tiếp cận (Accessibility)
- **Thống kê không xóa lịch sử:** Dữ liệu mỗi ngày chỉ chiếm ~60 byte (`minutes`, `completed`, `interrupted`, `earned`), lưu giữ tối đa `3.700 ngày` (>10 năm). Gồm 3 ô KPI chính, 8 chỉ số chi tiết (tổng giờ, trung bình/ngày, chuỗi ngày hiện tại, chuỗi dài nhất, phiên hoàn tất, phiên bỏ dở, tổng credit đã kiếm, ngày kỷ lục), biểu đồ cột 7 ngày và lưới nhiệt (*heatmap*) cho mốc `30 / 90 ngày / Tất cả`.
- **Trợ năng & Phím tắt:** Hỗ trợ đầy đủ điều hướng bàn phím (`Ctrl+,` mở Cài đặt, `Ctrl+Shift+T` chuyển Thống kê, `Esc` đóng hộp thoại, menu ngữ cảnh chuột phải gốc của Windows trên từng dòng mục chặn) và 3 media query trợ năng của hệ điều hành (`prefers-reduced-motion`, `prefers-reduced-transparency`, `prefers-contrast`).

---

## 4. Kiến trúc Kỹ thuật & Bảo mật

```mermaid
flowchart LR
  subgraph Electron["Ứng dụng Windows (Electron)"]
    Main["Main Process\n(src/main.cjs)"]
    Engine["Core Engine\n(src/engine.cjs)"]
    Watcher["Foreground Watcher\n(src/foreground.cjs)"]
    License["License Module\n(src/license.cjs)"]
    Updater["Auto Updater\n(src/updater.cjs)"]
    UI["Main UI / Mini Bar / Overlay\n(src/ui/*)"]
  end

  subgraph Storage["Lưu trữ cục bộ (DPAPI)"]
    DataEnc[("brain-data.enc")]
    LicEnc[("brain-license.enc")]
  end

  subgraph Browser["Trình duyệt Chromium"]
    Ext["MV3 Service Worker\n(extension/background.js)"]
    BlockPage["Web Block Screen\n(extension/blocked.html)"]
  end

  UI <-->|"IPC có kiểm tra nguồn cửa sổ"| Main
  Main <--> Engine
  Watcher -->|"Sự kiện đổi cửa sổ tiền cảnh"| Main
  Main <--> License
  Main <--> Updater
  Main -->|"safeStorage.encryptString"| DataEnc
  Main -->|"safeStorage.encryptString"| LicEnc
  Main <-->|"WebSocket 127.0.0.1:47831/bridge\n(Xác thực Token 64-hex)"| Ext
  Ext <-->|"declarativeNetRequest + Runtime Msg"| BlockPage
```

### 4.1. Phân tách đặc quyền & An toàn IPC
- Mọi cửa sổ Electron (`win`, `mini`, `overlay`) đều bật `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, chặn mở cửa sổ mới (`setWindowOpenHandler -> deny`) và chặn điều hướng trái phép (`will-navigate`).
- Content Security Policy (CSP) khóa chặt `default-src 'self'; connect-src 'none'`; toàn bộ mặt chữ `Inter` được cắt subset tiếng Việt + Latin và đóng gói chạy ngoại tuyến 100%.
- **Phân quyền theo cửa sổ (`fromWindow`):** Tiến trình chính kiểm tra chính xác `event.sender` của từng lời gọi IPC. Cửa sổ lớp phủ (`overlay`) chỉ được cấp duy nhất một quyền là gọi `redeem` cho **đúng ứng dụng đang bị che** khi lớp phủ đang hiển thị; mọi lệnh đọc mã ghép nối, đổi cài đặt hay mở mục khác từ `overlay` đều bị từ chối.

### 4.2. Cầu nối WebSocket & Tiện ích trình duyệt (Manifest V3)
- Ứng dụng mở máy chủ cục bộ tại `127.0.0.1:47831/bridge`.
- Chỉ chấp nhận kết nối nâng cấp WebSocket có header `Origin` khớp định dạng `^chrome-extension://[a-p]{32}$`.
- Kết nối mới phải gửi mã ghép nối 256-bit (64 ký tự hex) trong vòng `3 giây`, so khớp bằng `crypto.timingSafeEqual` để chống tấn công đo thời gian.
- Tiện ích trình duyệt dùng `chrome.declarativeNetRequest` (chuyển hướng mượt mà ở cấp mạng trình duyệt mà không cần quyền đọc nội dung trang) kết hợp quét đóng/chuyển hướng các tab đang mở ngay khi hết thời gian `grant`.
- Khi ứng dụng desktop đóng hoặc mất kết nối, tiện ích hoạt động theo nguyên tắc **fail-closed**: giữ nguyên danh sách website bị chặn và hạn khóa `lockUntil` trong `chrome.storage.local`, đồng thời tự động kết nối lại với độ trễ lũy tiến (`2s → 4s → ... → 30s`, trung bình `< 2 giây` khi mở lại ứng dụng).
- Trang `blocked.html` tự kiểm tra `if (window.top !== window)` và xóa rỗng toàn bộ DOM nếu bị nhúng trong `<iframe>`, ngăn chặn triệt để tấn công clickjacking dụ người dùng tiêu tốn credit trên trang web lạ.

### 4.3. Cơ chế chặn ứng dụng Windows & Cảnh báo trình duyệt ngoài tầm với
- [`src/foreground.cjs`](../src/foreground.cjs) khởi chạy một tiến trình nền PowerShell nhẹ sử dụng P/Invoke 3 hàm Win32 (`GetForegroundWindow`, `GetWindowThreadProcessId`, `QueryFullProcessImageNameW`) — không dùng native addon `.node` để tránh phụ thuộc ABI và giảm cảnh báo nhầm từ phần mềm diệt virus.
- Khi người dùng bấm *"Đóng ứng dụng, quay lại làm việc"* trên lớp phủ, ứng dụng gửi thông điệp chuẩn **`WM_CLOSE`** tới đúng tiến trình bị chặn kèm thời gian ân hạn `3 giây` để phần mềm đó kịp hỏi lưu tài liệu dở dang. Nếu sau 3 giây tiến trình vẫn chưa thoát, lớp phủ tự động phủ lại — không cấp giấy thông hành miễn phí.
- **Phát hiện trình duyệt ngoài tầm với (`uncoveredBrowser`):** Nếu người dùng mở một trình duyệt thuộc họ Gecko không cài được tiện ích Chromium (như `Firefox`, `LibreWolf`, `Waterfox`, `Zen Browser`, `Tor`, `Floorp`, `Pale Moon`), ứng dụng phát hiện ngay khi cửa sổ đó lên tiền cảnh và hiện cảnh báo thẳng thắn trên màn hình chính, kèm nút cho phép người dùng bản Pro chặn luôn trình duyệt đó như một ứng dụng Windows.

### 4.4. Lưu trữ mã hóa & Tương thích ngược dữ liệu
- Dữ liệu lưu trong `%APPDATA%\the-brain-project\` dưới dạng nhị phân đã mã hóa bằng **Windows DPAPI (`electron.safeStorage`)**, gắn chặt với tài khoản Windows hiện hành:
  - `brain-data.enc`: Chứa dữ liệu vận hành (schema `VERSION = 8`). Ghi theo cơ chế nguyên tử (`.tmp` rồi `rename`) và tự động tạo bản sao lưu `brain-data.enc.backup` trước khi nâng cấp schema từ các phiên bản cũ (`v1` → `v8`).
  - `brain-license.enc`: Lưu thông tin kích hoạt bản quyền ở file độc lập hoàn toàn để thao tác *Xóa toàn bộ dữ liệu* không bao giờ làm mất bản quyền người dùng đã mua.
- **Quyền riêng tư tuyệt đối:** Không tài khoản, không analytics/telemetry. Ứng dụng chỉ kết nối Internet ở 2 tác vụ minh bạch: kiểm tra bản phát hành mới trên GitHub Releases và xác thực mã bản quyền với Lemon Squeezy (chỉ gửi mã key và hostname máy tính).

---

## 5. Mô hình Bản quyền (Free / Pro) & Cơ chế Tự cập nhật

### 5.1. Ranh giới Free và Pro ([`src/license.cjs`](../src/license.cjs))
Ranh giới tính năng được định nghĩa tại một nguồn sự thật duy nhất (`PLANS` và `DIFFERENCES` trong `src/license.cjs`) để cả engine, bảng so sánh trong ứng dụng lẫn trang giá trên website luôn khớp nhau tuyệt đối:

| Hạng mục | Bản Free (Miễn phí vĩnh viễn) | Bản Pro (Mua một lần, dùng vĩnh viễn) |
|---|---|---|
| Vòng lặp cốt lõi (Tập trung → Credit → Mở tạm) | ✅ Đầy đủ | ✅ Đầy đủ |
| Chặn website qua tiện ích trình duyệt | ✅ Đầy đủ | ✅ Đầy đủ |
| Số lượng mục chặn tối đa (`maxTargets`) | **5 mục** | **50 mục** |
| Chặn ứng dụng và game Windows (`appBlocking`) | ❌ Không | ✅ **Có** |
| Chế độ khóa cứng không tự gỡ được (`lockedMode`) | ❌ Không | ✅ **Có** |
| Lịch sử thống kê xem lại được (`historyDays`) | **7 ngày gần nhất** *(dữ liệu cũ vẫn giữ trên máy)* | **Toàn bộ, từ ngày cài** |

- **Cơ chế kích hoạt & 3 quy tắc bảo vệ người mua:**
  - Hỗ trợ nhập mã UUID trực tiếp hoặc kích hoạt 1 chạm từ email qua giao thức sâu `thebrainproject://activate?key=...`.
  - Kiểm tra lại định kỳ mỗi `14 ngày` (`RECHECK_DAYS`) và cho phép dùng ngoại tuyến suốt `30 ngày` (`GRACE_DAYS`).
  - **Quy tắc bất biến:** Lỗi mạng hay lỗi máy chủ bản quyền (HTTP 5xx) **không bao giờ** hạ bậc người đã mua, không làm mất credit, không tắt bộ chặn và không khóa ứng dụng. Gỡ mã khỏi máy cũ tự động trả lại lượt kích hoạt trên máy chủ để chuyển sang máy mới.

### 5.2. Tự cập nhật an toàn ([`src/updater.cjs`](../src/updater.cjs))
Sử dụng `electron-updater` kết nối GitHub Releases với **3 luật riêng bảo vệ kỷ luật người dùng**:
1. **Không tự tải ngầm:** Chỉ kiểm tra phiên bản mới và báo trong `⚙ → Ứng dụng`; chỉ tải gói cài (~107 MB) khi người dùng chủ động bấm nút.
2. **Cấm cài đặt giữa phiên tập trung:** Đóng ứng dụng giữa phiên sẽ làm mất credit đang tích lũy, nên nút *Cài và khởi động lại* tự động khóa cho tới khi phiên hoàn tất.
3. **Cấm cài đặt trong Chế độ khóa:** Ngăn lợi dụng lúc ứng dụng tắt đi cài đặt để mở ứng dụng/game Windows bị chặn.

---

## 6. Cấu trúc Thư mục Mã nguồn & Kiểm thử

```text
The Brain Project/
├── src/
│   ├── main.cjs            # Tiến trình chính Electron: cửa sổ, Tray, Mini Bar, Overlay, WebSocket Bridge, DPAPI
│   ├── preload.cjs         # Cầu nối contextBridge tối thiểu và an toàn cho Renderer
│   ├── engine.cjs          # Máy trạng thái cốt lõi: phiên tập trung, sổ credit, grants, khóa cứng, migrate v1→v8
│   ├── foreground.cjs      # Theo dõi cửa sổ tiền cảnh Windows (PowerShell user32), đóng ứng dụng (WM_CLOSE)
│   ├── license.cjs         # Quản lý hạn mức Free/Pro, xác thực & ân hạn ngoại tuyến Lemon Squeezy
│   ├── updater.cjs         # Bộ tự cập nhật qua GitHub Releases tuân thủ 3 luật an toàn
│   └── ui/
│       ├── index.html      # Khung Single-Canvas chính & các hộp thoại Cài đặt / Đổi Credit / Xác nhận
│       ├── app.js          # Logic hiển thị Tập trung, Kiểm soát xao nhãng, Thống kê & phím tắt
│       ├── style.css       # Hệ thống token Swiss Minimalist 3 màu, responsive (<850px 1 cột / >850px 2 cột), a11y
│       ├── mini.html/.js   # Thanh đồng hồ nổi siêu mảnh (220×42px Always-on-Top)
│       ├── overlay.html/.js# Lớp phủ chặn ứng dụng và game trên Windows
│       ├── changelog.js    # Lịch sử phiên bản sinh tự động từ CHANGELOG.md
│       └── fonts/          # Font Inter đóng gói chạy ngoại tuyến
├── extension/              # Tiện ích trình duyệt Chromium (Manifest V3)
│   ├── manifest.json       # Khai báo quyền tối thiểu (declarativeNetRequest, tabs, storage, alarms)
│   ├── background.js       # Service Worker nối WebSocket, áp dụng luật chặn & thu hồi tab hết hạn
│   ├── blocked.html/.js    # Màn hình chặn website & đổi credit trực tiếp tại trình duyệt
│   ├── popup.html/.js      # Giao diện ghép nối mã 1 lần
│   └── blocked.css         # Giao diện Swiss Minimalist đồng bộ với ứng dụng desktop
├── website/                # Trang giới thiệu tĩnh (/ , /gia , /quyen-rieng-tu , /kich-hoat) triển khai trên Vercel
├── scripts/                # Công cụ phụ trợ: sinh changelog.js, đóng gói ZIP tiện ích, chụp ảnh & quay video demo
├── tests/                  # Hệ thống kiểm thử tự động toàn diện (Unit + E2E Electron + E2E Chromium)
└── docs/                   # Tài liệu kiến trúc, mô tả sản phẩm, lộ trình và đối chiếu thị trường
```

### Hệ thống kiểm thử tự động (`tests/`)
- **`npm test` (`tests/*.test.cjs` — 91 bài kiểm thử đơn vị):** Kiểm chứng toàn bộ luật tính credit, cảnh báo idle, phiên ngoài máy, di trú dữ liệu từ mọi bản cũ `v1–v7`, luật tiện ích, hạn mức bản quyền, bộ cập nhật và sự khớp chữ từng dòng giữa `CHANGELOG.md` ↔ `changelog.js` cũng như `license.cjs` ↔ bảng giá `website/`.
- **Kiểm thử tích hợp End-to-End trên Electron & Chromium thật:**
  - `tests/ui.cjs`: Trọn vòng đời từ ghép nối lần đầu, chuyển chủ đề, sửa mốc thời gian, tích lũy credit thực tế, chế độ khóa và mã hóa đĩa.
  - `tests/flows.cjs` & `tests/appblock.cjs`: Lớp phủ chặn ứng dụng, gửi `WM_CLOSE` với ân hạn 3 giây, mở chồng nhiều mục, phân quyền IPC.
  - `tests/shell.cjs` & `tests/app-a11y.cjs`: Thanh tiêu đề gộp, phím tắt, co giãn 1 cột / 2 cột, phản hồi nhấn `:active` và 3 nhánh trợ năng.
  - `tests/away.cjs`, `tests/tray.cjs`, `tests/free.cjs`, `tests/stats.cjs`, `tests/uncovered.cjs`, `tests/extversion.cjs`: Kiểm thử chuyên sâu từng luồng hành vi thực tế.
  - `tests/browser.cjs` & `tests/browser-redeem.cjs`: Nạp tiện ích thật vào trình duyệt Chromium/Edge để kiểm chứng chặn điều hướng, đổi credit tại chỗ và chống nhúng `<iframe>`.

---

## 7. Các giới hạn kỹ thuật công khai minh bạch

Để giữ sự trung thực tuyệt đối với người dùng, phần mềm nói rõ các giới hạn thiết kế sau ngay trong tài liệu và giao diện:
1. **Trình duyệt họ Gecko (Firefox, LibreWolf, Tor...):** Không thể cài vĩnh viễn tiện ích Chromium chưa ký qua AMO; ứng dụng giải quyết bằng cách phát hiện tiền cảnh và đề xuất chặn cả trình duyệt đó như một ứng dụng Windows (bản Pro).
2. **Game toàn màn hình độc quyền (Exclusive Fullscreen) & Đổi tên `.exe`:** Vì không can thiệp kernel hay giết tiến trình, lớp phủ `BrowserWindow` có thể không đè lên được một số ít game DirectX chạy chế độ Exclusive Fullscreen cũ, hoặc bị lách nếu người dùng chủ động đổi tên tệp thực thi `.exe`.
3. **Gỡ tiện ích thủ công hoặc vặn đồng hồ hệ thống:** Chế độ khóa chống được việc tắt ứng dụng, khởi động lại máy và xóa dữ liệu trong app, nhưng người dùng có quyền quản trị trên chính máy mình vẫn có thể vào `chrome://extensions` gỡ hẳn tiện ích hoặc đổi giờ hệ thống của Windows.
4. **Ký số bộ cài Windows (`Code Signing`):** Khi chạy bộ cài `.exe` tải từ Internet mà chưa gắn chứng chỉ ký số thương mại OV/EV, Windows SmartScreen / Smart App Control có thể hiện cảnh báo xác nhận ở lần cài đặt đầu tiên.