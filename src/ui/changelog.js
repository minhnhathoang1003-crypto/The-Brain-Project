// SINH TỰ ĐỘNG TỪ CHANGELOG.md — đừng sửa tay.
// Ứng dụng cần lịch sử phiên bản để hiện trong mục Giới thiệu, nhưng nguồn sự
// thật vẫn là CHANGELOG.md. tests/changelog.test.cjs đọc lại file gốc và báo đỏ
// nếu hai nơi lệch nhau, nên không thể quên cập nhật chỗ này.
// Chạy lại bằng: node scripts/changelog.cjs
const CHANGELOG=[
  {v:"0.9.0", items:[
    "<b>Hỗ trợ song ngữ Tiếng Việt &amp; English toàn diện.</b> Trình cài đặt <code>.exe</code> (NSIS) hiển thị hộp thoại chọn ngôn ngữ ngay khi cài và tự áp dụng khi mở ứng dụng lần đầu; bản Microsoft Store tự nhận diện ngôn ngữ Windows kèm nút chuyển nhanh <code>Tiếng Việt | English</code> ngay trên màn hình mở đầu và trong *Cài đặt → Giao diện*. Toàn bộ cửa sổ chính, Mini Bar, lớp phủ chặn ứng dụng, khay hệ thống, tiện ích trình duyệt Focus Bridge và website The Human OS đều đồng bộ ngôn ngữ tức thì.",
    "<b>Ghim phiên bản Polar API (<code>Polar-Version: 2026-10</code>).</b> Gắn sẵn header <code>Polar-Version: 2026-10</code> trên toàn bộ yêu cầu kích hoạt, xác thực và gỡ mã bản quyền nhằm đảm bảo ổn định trước đợt nâng cấp Polar API tháng 01/2027.",
  ]},
  {v:"0.8.8", items:[
    "<b>Cập nhật biểu tượng bộ não trên thanh tiêu đề &amp; màn hình ghép nối.</b> Thay ký hiệu tạm thời bằng vector bộ não hai bán cầu đối xứng chuẩn nhận diện thương hiệu, tự động thích ứng sắc nét theo chế độ Sáng và Tối.",
  ]},
  {v:"0.8.7", items:[
    "<b>Sửa lỗi nhận diện mã bản quyền Polar (<code>BRAIN--...</code>).</b> Hỗ trợ cả mã có hai dấu gạch nối khi prefix trên Polar kết thúc bằng <code>-</code>, đồng thời đồng bộ phiên bản <code>0.8.7</code> trên toàn hệ thống.",
  ]},
  {v:"0.8.6", items:[
    "<b>Chuyển đổi hệ thống bản quyền &amp; thanh toán sang Polar.sh.</b> Nâng cấp toàn bộ luồng kích hoạt, kiểm tra định kỳ và gỡ mã bản quyền sang Polar Customer Portal License Keys API, hỗ trợ định dạng mã <code>BRAIN-...</code> (tối đa 3 thiết bị) cùng trang giá và liên kết thanh toán mới trên website.",
    "<b>Đồng bộ phiên bản <code>0.8.6</code> toàn hệ thống.</b> Đồng bộ cùng phiên bản trên ứng dụng Windows (<code>.exe</code> + Microsoft Store <code>.appx</code>), tiện ích trình duyệt và website.",
  ]},
  {v:"0.8.5", items:[
    "<b>Hệ thống chuyển động Apple Motion &amp; Vật lý lò xo thực.</b> Toàn bộ thanh chuyển tab sử dụng bộ điều khiển vật lý lò xo Hooke (<code>SpringSegmentedController</code>), đồng hồ đếm ngược cuộn từng chữ số độc lập theo phong cách SwiftUI <code>.numericText()</code>, thông báo Dynamic Island Toast và hai popover *Khiên tập trung* · *Ngân hàng thời gian* bung mượt từ thanh công cụ.",
    "<b>Biên đạo không gian khi tập trung &amp; Floating Stats Dock.</b> Khi bắt đầu phiên tập trung, các nút thiết lập phụ tự thu gọn để nhường trọn tâm điểm cho vòng đồng hồ; thanh Dock 7 ngày ở đáy màn hình hỗ trợ bấm mở rộng nhanh biểu đồ ngay tại chỗ.",
    "<b>Làm mới biểu đồ Nhịp tập trung tuần này.</b> Cột viên nang 7 ngày đồng nhất kích thước, căn thẳng hàng tuyệt đối với nhãn thứ, và hiển thị chi tiết từng ngày ở viên thuốc góc phải ngay khi rê chuột.",
    "<b>Tối ưu sâu hiệu năng CPU/GPU.</b> Loại bỏ hoàn toàn IPC thừa khi rảnh rỗi (<code>~0% CPU</code>), giữ DOM cố định không vẽ lại mỗi nhịp đồng hồ, và tự động đóng băng chuyển động khi thu nhỏ xuống khay hệ thống.",
  ]},
  {v:"0.8.4", items:[
    "<b>Giao diện Apple Minimalism (Đen · Trắng · Đỏ <code>#E2231A</code>).</b> Toàn bộ ứng dụng chuyển sang ngôn ngữ thiết kế tối giản chuẩn Apple với thanh công cụ kính mờ (Frosted Toolbar), nút chuyển tab Segmented Control có thanh trượt mượt, thẻ nổi Bento bo góc <code>18px</code>, và hệ phông chữ không chân đồng nhất với số đẳng rộng (<code>tabular-nums</code>).",
    "<b>Màn hình Tập trung tĩnh lặng &amp; Vòng đồng hồ Hero Ring 276px.</b> Danh sách chặn được tách khỏi màn hình chính để nhường toàn bộ không gian cho vòng đồng hồ đếm ngược ở trung tâm, bộ chọn thời lượng một tầng kèm thanh kéo tùy chỉnh đóng/mở mượt, và thẻ Dock 7 ngày ở đáy màn hình.",
    "<b>Ngăn kéo trượt Kiểm soát xao nhãng (Slide-over Drawer) &amp; Ma sát chủ đích 1.5 giây.</b> Bấm vào viên thuốc *Đang chặn* trên thanh công cụ để mở ngăn kéo quản lý Website và Ứng dụng &amp; Game, hỗ trợ nhấn giữ 1.5 giây để tạo khoảng dừng có ý thức trước khi mở khóa tạm.",
    "<b>Thống kê Apple Bento Grid.</b> Bổ sung 3 thẻ KPI tổng quan và biểu đồ cột viên nang 7 ngày có đường trung bình nét đứt trực quan.",
  ]},
  {v:"0.8.3", items:[
    "<b>Giao diện Swiss Minimalist 3 màu (Đen · Trắng · Đỏ) &amp; khung dọc gọn 440×680px.</b> Toàn bộ ứng dụng dùng bảng màu tối giản tuyệt đối cùng đường kẻ hairline 1px và mặt chữ số monospace. Cửa sổ mặc định thu về dáng dọc gọn như một tiện ích hệ thống để đặt ở góc màn hình mà không che việc đang làm; kéo rộng trên 850px thì tự bung ra hai cột.",
    "<b>Trạng thái 0 — bật nhanh từ khay hệ thống và thanh đồng hồ nổi (Mini Bar).</b> Bấm chuột phải vào biểu tượng ở khay hệ thống để bắt đầu ngay phiên 25 phút, 50 phút hoặc phiên ngoài máy mà không cần mở cửa sổ chính. Khi đang tập trung hoặc bấm nút thu gọn trên thanh tiêu đề, một thanh nổi siêu mảnh <code>220×42px</code> luôn-trên-cùng chỉ hiện đúng đồng hồ đếm ngược và số credit đang tích lũy.",
    "<b>Màn hình chặn gọn, dứt khoát.</b> Cả lớp phủ chặn ứng dụng Windows lẫn trang chặn website trên trình duyệt được thu gọn về một thẻ quyết định duy nhất, đặt nút *Đóng ứng dụng, quay lại làm việc* lên vị trí ưu tiên đầu tiên.",
  ]},
  {v:"0.8.2", items:[
    "<b>Giao diện mới theo phong cách macOS Sequoia.</b> Toàn bộ màn hình được thiết kế lại với thanh toolbar frosted glass phía trên, sidebar điều hướng bên trái, và vòng tròn tiến trình SVG ở trung tâm. Chuyển giữa *Tập trung*, *Thống kê* và *Cài đặt* bằng sidebar thay vì các hộp thoại chồng lên nhau.",
    "<b>Chế độ sáng / tối / theo hệ thống ngay trên thanh tiêu đề.</b> Ba lựa chọn hiện ngay trên toolbar dưới dạng segmented control — không cần vào Cài đặt để đổi giao diện.",
    "<b>Thống kê hiển thị trực tiếp trong cửa sổ chính</b>, không còn là hộp thoại bật lên nữa. Bấm *Thống kê* trên sidebar là mở ngay tại chỗ.",
  ]},
  {v:"0.8.1", items:[
    "<b>Bấm dấu X không còn tắt mất bộ chặn nữa.</b> Phần chặn ứng dụng và game chỉ hoạt động khi The Brain Project còn chạy — mà trước đây bấm X là thoát hẳn, tức là bạn vô hiệu hoá một tính năng mình đã trả tiền mà không hề biết. Nay ứng dụng có biểu tượng ở khay hệ thống, và <b>lần đầu bạn đóng cửa sổ thì nó hỏi một lần</b>: thu nhỏ xuống khay, hay thoát hẳn. Trả lời xong là nhớ, không hỏi lại. Đổi ý bất cứ lúc nào trong ⚙ → Ứng dụng. Chặn website không bị ảnh hưởng dù chọn cách nào — tiện ích trình duyệt tự giữ danh sách.",
    "<b>Thu nhỏ xuống khay không giết phiên tập trung.</b> Đang tập trung mà bấm X thì cửa sổ ẩn đi, đồng hồ vẫn chạy, và ứng dụng không hỏi gì cả — chẳng có gì bị huỷ để mà hỏi. Chọn *Thoát* từ menu chuột phải ở khay thì vẫn hỏi lại như cũ, vì lúc đó phiên mất thật.",
    "<b>Bớt chữ trên màn hình chính.</b> Bốn khối chữ giải thích đã được bỏ đi: cơ chế đổi credit khi có mục đang mở, dòng nhắc <code>Win+L</code> trước khi bắt đầu, cảnh báo mất credit ở màn hình chờ, và một nửa màn hình chờ khoá máy. Chúng nói đúng, nhưng nói lúc chưa có gì xảy ra — rồi nói lại lần nữa đúng lúc cần. Ý nghĩa của hai chế độ *Trên máy* và *Ngoài máy* chuyển vào chú thích khi rê chuột. Cảnh báo trong lúc đang tập trung thì giữ nguyên, vì ở đó credit thật đang treo lơ lửng.",
    "<b>Sửa: cột trái bị khuất mất phần dưới.</b> Hai khối chữ bỏ đi ở trên chính là thứ đẩy nội dung vượt quá chiều cao khung khi cửa sổ không đủ cao.",
  ]},
  {v:"0.8.0", items:[
    "<b>Rời máy quá lâu không còn bị huỷ phiên ngay lập tức.</b> Trước đây chạm ngưỡng là mất phiên, không báo trước — đọc một bài dài trên màn hình năm phút không chạm chuột cũng đủ mất sạch. Nay ứng dụng hỏi *\"Bạn còn ở đó không?\"* và đếm ngược 60 giây. Chạm phím hoặc chuột là tiếp tục; không có nút nào phải bấm.",
    "<b>Phiên ngoài máy — tập trung cho việc không cần máy tính.</b> Chọn *Ngoài máy* trước khi bắt đầu, rồi khoá màn hình bằng <code>Win+L</code>. Ứng dụng tính giờ bằng <b>thời gian máy bị khoá</b>, nên đọc sách hay học bài cũng kiếm được credit đúng tỉ lệ 5 phút = 1 credit như mọi phiên khác. Mở khoá trước khi hết giờ là mất toàn bộ credit của phiên. Máy ngủ giữa chừng thì không sao — máy ngủ là bằng chứng rõ hơn rằng bạn không dùng nó.",
    "<b>Một thanh tiêu đề thay vì hai.</b> Trước đây thanh của Windows và thanh của ứng dụng chồng lên nhau, cùng hiện logo và tên, chiếm mất gần 90 điểm ảnh chiều cao cho phần trang trí. Ba nút thu nhỏ, phóng to, đóng vẫn do chính Windows vẽ như mọi ứng dụng khác.",
    "<b>Ba phím tắt:</b> <code>Ctrl+,</code> mở Cài đặt, <code>Ctrl+Shift+T</code> mở Thống kê, <code>Esc</code> đóng hộp thoại. Phím được ghi ngay trong chú thích của nút tương ứng.",
    "<b>Bấm chuột phải vào một mục bị chặn</b> để mở nhanh, kết thúc lượt mở, hoặc bỏ chặn. Menu do Windows vẽ, không phải hộp giả trong ứng dụng.",
    "<b>Đi bằng bàn phím thấy rõ mình đang ở đâu.</b> Trước đây gần như không có viền báo vị trí; nay mọi thứ bấm được đều có.",
    "<b>Sửa: cửa sổ nửa màn hình bị cắt ngang.</b> Kéo ứng dụng về nửa màn hình thì hai cột xếp chồng nhau nhưng mỗi cột lại tự cuộn riêng, cắt đôi nội dung đúng chỗ giáp ranh. Nay cuộn liền một mạch.",
    "<b>Cửa sổ rất rộng không kéo dài chữ hết cỡ nữa,</b> và cửa sổ hẹp thì nhãn trạng thái thu gọn về một chấm — nội dung đầy đủ vẫn còn khi rê chuột.",
  ]},
  {v:"0.7.9", items:[
    "<b>Mục Bộ chặn im lặng khi mọi thứ đang chạy.</b> Trước đây mở ⚙ → Bộ chặn ra là bị dạy lại cách cài tiện ích — kèm nút đen \"Sao chép mã ghép nối\" to nhất màn hình — dù tiện ích đã chạy ngon từ lâu. Nay khi đang chạy, mục này chỉ còn một dòng: đang chặn bao nhiêu website và tiện ích bản nào. Các bước cài gập lại sau dòng *Cài tiện ích trên trình duyệt khác, hoặc ghép nối lại* — vẫn ở đó vì hai việc ấy có thật, chỉ là hiếm. Rớt kết nối thì các bước hiện ra ngay, không bắt bạn đi tìm.",
    "<b>Bỏ một nút bấm thừa.</b> Khi chưa kết nối, phần nạp tiện ích thủ công lặp lại đúng nút *Sao chép mã ghép nối* đã có ngay phía trên. Hai nút y hệt trên cùng một bảng chỉ làm người ta phân vân không biết chúng có khác nhau không.",
    "<b>Ứng dụng lấy đúng kết nối mới nhất khi đọc phiên bản tiện ích.</b> Lúc tiện ích nối lại sau khi cập nhật, dây cũ còn thoi thóp thêm một nhịp; trước đây ứng dụng có thể đọc nhầm nó và báo số bản cũ trong khi bản mới đã nối xong.",
  ]},
  {v:"0.7.8", items:[
    "<b>Ứng dụng nói cho bạn biết khi bộ chặn không với tới được trình duyệt bạn đang mở.</b> Tiện ích chặn chạy trong Chrome, Edge và các trình duyệt cùng nhân Chromium — nhưng không chạy được trong Firefox và họ Gecko, vì Firefox không cho cài tiện ích chưa ký một cách vĩnh viễn. Từ trước tới nay mở Firefox ra là đi vòng qua toàn bộ danh sách chặn, và ứng dụng im lặng. Nay khi một trình duyệt như vậy lên tiền cảnh, màn hình chính nói thẳng điều đó. Bản Pro chặn được luôn trình duyệt đó như một ứng dụng, ngay từ trong dòng cảnh báo. Bấm <b>Bỏ qua</b> thì nó im hẳn với trình duyệt đó.",
    "<b>Chạy cùng Windows,</b> bật trong ⚙ → Ứng dụng. Mặc định tắt. Không bật thì sau mỗi lần khởi động lại máy, phần chặn ứng dụng và lớp phủ không hoạt động cho tới khi bạn tự mở ứng dụng — chặn website thì không ảnh hưởng vì tiện ích tự giữ danh sách. Khi Windows tự chạy, cửa sổ mở ra ở dạng thu nhỏ chứ không ẩn hẳn: một tiến trình vô hình mà chính bạn cũng không biết đang chạy thì không phải kiểu phần mềm này.",
    "<b>Ứng dụng biết tiện ích của bạn là bản nào.</b> Tiện ích tự khai phiên bản khi ghép nối, và ⚙ → Bộ chặn hiện nó ra. Trước đây ứng dụng chỉ thấy \"đã kết nối\" — đúng cái lỗ hổng khiến bản trên Chrome Web Store kẹt ở 0.6.0 suốt mà không ai phát hiện. Tiện ích cũ hơn vẫn chặn đúng và vẫn giữ hạn chế độ khóa; ứng dụng nói rõ cái gì còn chạy chứ không chỉ cái gì hỏng.",
    "<b>Tiện ích đã lên Chrome Web Store, và đường cài ngắn lại còn hai bước:</b> bấm <b>Cài tiện ích</b>, dán mã ghép nối. Hết. Không còn Developer mode, không còn Load unpacked, không còn dòng \"Tắt tiện ích ở chế độ nhà phát triển\" mỗi lần mở Chrome. Cách nạp thủ công vẫn còn nguyên cho người chạy từ mã nguồn — chỉ gập lại một dòng.",
    "<b>Gói tiện ích nhẹ đi 26KB.</b> Trang chặn đóng gói sẵn ba subset font, trong đó <code>latin-ext</code> 85KB không có một ký tự nào thuộc riêng nó — mà vẫn thắng quyền vẽ chữ Việt, chỉ vì được khai sau. Bỏ đi: 114KB còn 88KB, chữ không đổi một nét.",
    "<b>README nói đúng lại.</b> Ba câu đã sai từ lâu: \"ứng dụng lưu 180 ngày\" (từ 0.7.6 nó không xoá lịch sử nữa), \"không cập nhật tự động\" (có từ 0.7.0), và \"chưa chặn ứng dụng Windows\" (có từ 0.5.0). Thêm một bảng nói thẳng bộ chặn với tới đâu và không với tới đâu.",
  ]},
  {v:"0.7.7", items:[
    "<b>Mục Bản quyền gọn lại.</b> Trước đây nó kể cả những thứ bạn không cần biết: lần xác minh gần nhất, bao lâu ứng dụng kiểm lại một lần, còn bao nhiêu ngày dùng được nếu mất mạng. Cái cuối cùng còn trông như đồng hồ đếm ngược tới lúc mất bản quyền, dù chẳng có gì sắp xảy ra. Nay chỉ còn ba dòng: bạn đang ở bản nào, mã nào, và đổi máy ở đâu.",
    "<b>Cảnh báo chỉ hiện khi thật sự cần.</b> Nếu ứng dụng không kết nối được tới máy chủ bản quyền nhiều ngày liền và sắp hết thời gian dùng ngoại tuyến, lúc đó nó mới nói — kèm cách xử lý.",
    "<b>Câu \"xóa dữ liệu không làm mất bản quyền\" chuyển xuống ngay cạnh nút Xóa toàn bộ,</b> đúng chỗ bạn cần đọc nó.",
  ]},
  {v:"0.7.6", items:[
    "<b>Lịch sử tập trung không còn bị xóa nữa.</b> Từ trước tới nay ứng dụng âm thầm hủy dữ liệu của những ngày quá 180 ngày trước. Nay nó giữ lại tất cả, và bản Pro xem lại được từ ngày bạn cài. Lưu ý thẳng thắn: những ngày đã bị xóa ở các bản trước thì không lấy lại được — bản này chỉ ngăn chuyện đó xảy ra tiếp.",
    "<b>Màn hình Thống kê chọn được khoảng thời gian:</b> 7 ngày, 30 ngày, 90 ngày, hoặc toàn bộ. Bảng theo ngày trước đây cắt cứng ở 30 dòng, nay hiện đủ mọi ngày trong khoảng bạn chọn.",
    "<b>Lưới nhịp tập trung.</b> Mỗi ô là một ngày, ô càng đậm càng nhiều phút. Nó cho thấy thứ mà bảng số không nói ra: bạn đều đặn hay bùng nổ rồi bỏ.",
    "<b>Chuỗi ngày liên tiếp,</b> cả chuỗi hiện tại lẫn chuỗi dài nhất. Hôm nay chưa kịp tập trung thì chuỗi vẫn được tính là còn — ngày vẫn còn dài.",
    "<b>So sánh với kỳ trước, và ngày nhiều nhất.</b> Tổng thời gian quá một giờ thì hiện thành giờ và phút thay vì một con số phút dài loằng ngoằng.",
    "<b>Nút gỡ mã bản quyền bớt chắn đường.</b> Nó từng là một nút đỏ nằm ngay dưới dòng trạng thái, nên mỗi lần mở ra chỉ để xem còn hạn không thì bạn lại nhìn thẳng vào nút xóa bản quyền. Nay là một dòng nhỏ ở cuối mục, và có hỏi lại trước khi gỡ.",
  ]},
  {v:"0.7.5", items:[
    "<b>Đổi credit ngay trên màn hình chặn website.</b> Trước đây gặp trang bị chặn thì phải đi tìm ứng dụng mới mở tạm được. Nay chọn số phút ngay tại chỗ là vào thẳng trang. Không luật nào được nới: đang khóa, đang trong phiên tập trung hay chưa đủ credit thì vẫn không đổi được — nhưng giờ màn hình chặn nói rõ lý do thay vì để bạn bấm rồi mới biết.",
    "<b>Ứng dụng nói rõ khi bạn chạm trần bản Free.</b> Nhóm \"Ứng dụng và game\" trước đây biến mất hoàn toàn với người chưa mua; nay nó vẫn hiện kèm giải thích. Danh sách website ghi rõ đang dùng bao nhiêu trên bao nhiêu, và khi đầy thì nói trước chứ không để bạn gõ xong mới báo lỗi.",
    "<b>Màn hình thống kê nói rõ đang tính trên bao nhiêu ngày,</b> và nhắc rằng dữ liệu của những ngày cũ hơn vẫn nằm trên máy bạn, không bị xóa.",
    "<b>Kích hoạt bản Pro bằng một cú bấm.</b> Sau khi mua, bấm nút trong email là ứng dụng tự mở lên và tự kích hoạt — không phải gõ lại mã dài 36 ký tự. Nếu nút không chạy được, trang kích hoạt vẫn hiện mã ra để chép tay.",
    "<b>Mục Bản quyền nói rõ tình trạng mã của bạn:</b> đang hoạt động, xác minh lần cuối ngày nào, còn bao nhiêu ngày dùng được nếu mất mạng. Gỡ mã khỏi máy này cũng trả lại một lượt kích hoạt để bạn dùng cho máy khác.",
    "<b>Bắt đầu mở bán.</b> Vòng lặp cốt lõi — tập trung để kiếm credit, đổi credit để mở, chặn website qua tiện ích — vẫn miễn phí vĩnh viễn và không bao giờ nằm sau tường phí.",
  ]},
  {v:"0.7.4", items:[
    "<b>Dán link nào cũng chặn được.</b> Trước đây dán <code>github.com/ai-đó/repo</code> thì ứng dụng báo lỗi và bắt bạn tự gõ lại tên miền. Nay dán cả đường link dài — có tham số, có cổng, có gì đi nữa — ứng dụng tự nhận ra tên miền gốc và chặn đúng nó.",
    "<b>Thống kê tách thành cửa sổ riêng.</b> Bấm vào dải bảy ngày ở màn hình chính để mở: tổng thời gian, số phiên hoàn tất, số phiên bỏ dở, credit đã kiếm, số ngày có tập trung, trung bình mỗi ngày, và bảng 30 ngày gần nhất.",
    "<b>Danh sách chặn chia thành hai nhóm rõ ràng:</b> Website, và Ứng dụng và game — kèm số lượng từng nhóm. Trước đây hai loại này trộn chung một danh sách, dù website thì tiện ích chặn nên vẫn chạy khi tắt ứng dụng, còn ứng dụng thì cần ứng dụng đang mở.",
    "<b>Thêm mục Giới thiệu</b> trong ⚙: bản đang chạy, tóm tắt quyền riêng tư, và danh sách \"Có gì mới\" của bốn bản gần nhất — không phải lên website mới xem được.",
    "<b>Cửa sổ Cài đặt không còn nhảy kích thước</b> mỗi lần bạn chuyển tab.",
    "<b>Ô nhập số phút tùy ý</b> bỏ nút tăng giảm mặc định của Windows và trông hợp với phần còn lại của ứng dụng.",
  ]},
  {v:"0.7.3", items:[
    "<b>Cài đặt chia thành bảy mục, không phải cuộn dài nữa.</b> Thanh mục bên trái đứng yên — Bộ chặn, Phiên, Chế độ khóa, Tiến bộ, Giao diện, Bản quyền, Ứng dụng — và chỉ phần nội dung bên phải cuộn. Trước đây mọi thứ nằm chung một cột nên phải kéo rất sâu mới tới mục cuối.",
    "<b>Chữ trong ứng dụng to và rõ hơn.</b> Cỡ chữ nền tăng, phần mô tả trong Cài đặt tăng nhiều nhất vì đó là chỗ khó đọc nhất.",
    "<b>Logo, tên sản phẩm và nút ⚙ trên thanh đầu đều to hơn</b>, và nút ⚙ chuyển sang màu đen cho dễ thấy.",
    "<b>Ứng dụng và tiện ích nay dùng chung phông chữ với website.</b> Trang chặn trong trình duyệt cũng chuyển sang đơn sắc như phần còn lại của sản phẩm, và có chế độ tối lần đầu.",
  ]},
  {v:"0.7.2", items:[
    "<b>Nút phản hồi ngay lúc bạn nhấn.</b> Trước đây nút chỉ đổi màu khi rê chuột, nhấn xuống thì không có gì xảy ra cho tới lúc nhả — nút có cảm giác chết. Nay nút co nhẹ ngay khi bạn nhấn.",
    "<b>Tôn trọng thiết lập trợ năng của Windows.</b> Bật \"giảm chuyển động\" thì bỏ mọi hiệu ứng trượt và phóng, nhưng vẫn giữ mờ dần để bạn biết chuyện gì vừa xảy ra. Tắt \"hiệu ứng trong suốt\" thì nền hộp thoại đặc hơn. Bật \"tương phản cao\" thì viền dày và màu đậm hơn.",
  ]},
  {v:"0.7.1", items:[
    "<b>Có chỗ để góp ý.</b> Trong ⚙ giờ có mục <b>Góp ý</b> với hai nút: gửi email hoặc mở GitHub. Nút email điền sẵn phiên bản ứng dụng, phiên bản Windows và trạng thái kết nối tiện ích — ba thứ luôn phải hỏi tới hỏi lui mỗi lần báo lỗi. Bạn nhìn thấy toàn bộ nội dung trước khi bấm gửi; ứng dụng không tự gửi gì đi đâu cả.",
  ]},
  {v:"0.7.0", items:[
    "<b>Ứng dụng tự báo khi có bản mới.</b> Từ bản này trở đi, không phải tự vào website xem có gì mới nữa — ứng dụng tự kiểm tra và hiện trong ⚙. Bản mới <b>không tự tải về</b>: bạn bấm mới tải, để không tốn dung lượng mạng ngoài ý muốn.",
    "<b>Không bao giờ cài đè giữa chừng.</b> Cài bản mới phải đóng ứng dụng, nên nó từ chối cài trong hai trường hợp: đang chạy phiên tập trung (đóng giữa phiên là mất hết credit đang tích lũy) và đang trong chế độ khóa (lúc ứng dụng tắt, phần chặn ứng dụng Windows sẽ ngừng hoạt động). Cũng không tự cài lén lúc bạn thoát ứng dụng.",
    "<b>Xem ranh giới Free/Pro ngay trong ⚙.</b> Có bảng so sánh và ô nhập mã bản quyền. Hiện <b>chưa bán và chưa ai bị giới hạn gì</b> — mọi tính năng vẫn mở cho tất cả mọi người.",
    "Mã bản quyền được lưu ở file riêng, nên <b>nút \"Xóa toàn bộ dữ liệu\" không làm mất bản quyền</b> bạn đã mua.",
  ]},
  {v:"0.6.0", items:[
    "<b>Mở được nhiều mục cùng lúc.</b> Trước đây chỉ mở được một thứ tại một thời điểm, nên chặn cả trình duyệt lẫn YouTube là rơi vào ngõ cụt: trả credit mở trình duyệt xong thì không mở nổi YouTube bên trong, mà màn hình đếm ngược cũng không cho đổi thêm. Nay mở trình duyệt rồi mở tiếp website bên trong bình thường, mỗi mục vẫn trả credit riêng.",
    "<b>Màn hình đếm ngược không còn là ngõ cụt.</b> Khi đang có mục mở, giao diện vẫn giữ hai cột: bên trái liệt kê những mục đang mở kèm thời gian còn lại và nút kết thúc riêng từng mục, bên phải vẫn đổi credit được như thường.",
  ]},
  {v:"0.5.3", items:[
    "<b>Nút trên lớp phủ nay thật sự đóng ứng dụng bị chặn.</b> Trước đây bấm \"Quay lại làm việc\" thì lớp phủ biến mất nhưng ứng dụng vẫn dùng được thoải mái. Nay ứng dụng được yêu cầu thoát như khi bạn bấm dấu X, và nếu nó không chịu thoát thì lớp phủ quay lại sau vài giây. Nút được đổi tên thành <b>Đóng ứng dụng, quay lại làm việc</b> cho đúng việc nó làm.",
  ]},
  {v:"0.5.2", items:[
    "<b>Mở ứng dụng bằng credit ngay trên lớp phủ.</b> Nút mở hoạt động đúng, bấm lặp không trừ thêm credit; thiếu credit có thông báo tại chỗ. Lớp phủ không tự biến mất khi nhận focus và giữ nguyên thời lượng đang chọn.",
    "<b>Hủy chọn ứng dụng không làm mất nút xác nhận.</b> Cả nút Quay lại và phím Escape đều dùng được; danh sách tải chậm không ghi đè hộp xác nhận tiếp theo.",
    "<b>Đóng cửa sổ chính là thoát hẳn ứng dụng</b>, kể cả sau khi lớp phủ đã xuất hiện. Nếu đang tập trung, vẫn được chọn tiếp tục hoặc đóng và hủy phiên.",
  ]},
  {v:"0.5.1", items:[
    "<b>Sửa lỗi không mở được ứng dụng sau khi cập nhật.</b> Bản 0.5.0 báo \"Phiên bản dữ liệu không tương thích\" với người dùng đến từ 0.3.5 – 0.4.0. Dữ liệu không hề bị mất; ứng dụng chỉ từ chối mở. Cài bản này là vào được như cũ, giữ nguyên credit và mã ghép nối.",
  ]},
  {v:"0.5.0", items:[
    "<b>Chặn ứng dụng và game Windows.</b> Chọn từ danh sách ứng dụng đang mở — thấy tên quen thuộc chứ không phải đi tìm file <code>.exe</code>. Khi ứng dụng bị chặn hiện lên, một lớp phủ che nó lại; đổi credit để mở, hoặc quay lại làm việc và cửa sổ đó bị thu nhỏ. Không giết tiến trình nào nên không mất dữ liệu đang làm dở.",
    "<b>Lịch sử và tiến bộ.</b> Dải bảy ngày trên màn hình chính, bảng 14 ngày gần nhất trong Cài đặt. Mỗi ngày ghi số phút, số phiên hoàn tất, số phiên dở và credit nhận được.",
  ]},
  {v:"0.4.0", items:[
    "<b>Chế độ khóa.</b> Khóa cứng 30 phút, 1 giờ, 2 giờ hoặc 4 giờ. Không hủy, không rút ngắn. Trong lúc khóa: không đổi credit, không bỏ chặn website, không xóa dữ liệu, không ngắt tiện ích. Vẫn tập trung và tích credit bình thường. Tiện ích tự giữ hạn khóa nên tắt ứng dụng không mở khóa được.",
    "Ranh giới Free/Pro được đóng đinh trong mã nguồn. Hiện chưa bán và chưa ai bị giới hạn.",
  ]},
  {v:"0.3.6", items:[
    "Sửa dải quy đổi credit bị cắt mất chữ khi cửa sổ thấp.",
  ]},
  {v:"0.3.5", items:[
    "Tặng 15 credit cho lần chạy đầu tiên.",
  ]},
  {v:"0.3.4", items:[
    "Mở lại ứng dụng: tiện ích kết nối lại sau ~2 giây thay vì 27 giây. Không phải ghép nối lại; mã ghép nối không bao giờ đổi.",
  ]},
  {v:"0.3.3", items:[
    "Logo mới ở mọi nơi: icon ứng dụng, thanh tiêu đề, trang chặn, popup và thanh công cụ trình duyệt.",
    "Sửa icon trên taskbar không cập nhật.",
  ]},
  {v:"0.3.1", items:[
    "Tự chọn khung thời gian tập trung trong Cài đặt, giữ từ 1 đến 4 mốc.",
    "Bảng cài đặt mới: tiêu đề và nút đứng yên, chỉ phần giữa cuộn.",
    "Sửa lỗi bảng cài đặt vẫn phủ lên ứng dụng sau khi bấm Đóng.",
  ]},
  {v:"0.3.0", items:[
    "Bố cục hai cột: nghi thức bên trái, ranh giới bên phải.",
    "Giao diện đơn sắc, thêm chế độ tối với ba lựa chọn.",
    "Dải quy đổi credit đặt ngay trên nút bắt đầu.",
    "Credit tăng dần theo thời gian thực trong lúc chạy phiên.",
    "Màn hình hướng dẫn ghép nối cho lần chạy đầu.",
    "Chuyển sang trình cài đặt: mở ứng dụng nhanh hơn 66 lần.",
  ]},
  {v:"0.2.0", items:[
    "Cắt còn một màn hình duy nhất: tập trung → credit → mở website.",
  ]},
];
