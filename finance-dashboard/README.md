# Dashboard tài chính & thu chi gia đình

Dashboard phân tích thu chi từ file xuất của **Sổ thu chi MISA** (email “Sổ thu chi MISA – Xuất file dữ liệu”, file `Bang_ke_thu_chi_....xlsx`).

Repo này chỉ chứa mã nguồn. **Số liệu cá nhân (file .xlsx và các file .csv) không được commit**: `.gitignore` chặn toàn bộ `data/`, `*.xlsx`, `*.csv`.

## Cấu trúc

| Đường dẫn | Nội dung |
|---|---|
| `scripts/build_data.py` | Đọc file xlsx, tạo 10 file CSV mà dashboard dùng |
| `dashboard/index.html` | Bố cục trang: bộ lọc, ô chỉ số, biểu đồ, bảng theo tab |
| `dashboard/fr.js` | Hàm vẽ biểu đồ (d3), các phép tính (`dash.calc`) và bộ lọc |
| `tools/build_preview.js` | Dựng bản xem trước chạy độc lập, có mô phỏng API `dash` |
| `tools/check_preview.js` | Bấm qua mọi bộ lọc và tab, báo lỗi script, chụp ảnh màn hình |

`dashboard/` được viết cho loại artifact **Data (Dashboard)** của Claude: trang đọc dữ liệu qua `dash.data(id)`, mỗi file CSV là một dataset cùng tên (`monthly`, `ytd`, `categories`, `sub`, `income`, `balances`, `loans`, `loans_year`, `top`, `networth`).

## Cập nhật số liệu

```bash
pip install -r requirements.txt
python scripts/build_data.py path/to/Bang_ke_thu_chi_....xlsx data/out
```

Sau đó tải các file trong `data/out/` lên lại làm dataset của dashboard.

## Xem trước trên máy

```bash
npm install
npm run preview   # tạo preview.html từ data/out
npm run check     # cần Playwright + Chromium
```

## Quy tắc tính

- **Ví gia đình:** các ví bắt đầu bằng “Chielinn”, kèm ví chung cũ “Chielin - Old”. Ví “Chi tiêu gia đình” (tiền bố gửi để chi hộ) bị loại. Còn lại là **ví cá nhân**.
- **Thu nhập / chi tiêu** không tính chuyển tiền giữa các ví, cho vay, thu nợ, đi vay, trả nợ. Chi bằng thẻ tín dụng tính vào ngày quẹt thẻ.
- **Adjust** (điều chỉnh số dư giảm) tính là chi tiêu “chưa ghi”.
- **Trợ cấp thai sản** và **lương HEN** tách khỏi “Lương” theo diễn giải giao dịch.
- **Chỉ số chính** so sánh cùng kỳ 1/1–16/12 mỗi năm; biểu đồ hạng mục, nguồn thu, theo tháng dùng cả năm.
- **Tổng số dư** gồm sổ tiết kiệm, vàng (giá mua), đầu tư (giá trị ghi sổ); chưa trừ dư nợ vay ô tô.

Ngày chốt số liệu (`SNAPSHOT`, `YEARS`, `YTD_CUTOFF` trong `build_data.py`, và các mốc 2026 / 16/12 trong `dashboard/`) đang cố định theo bản xuất ngày 16/12/2026; cần sửa khi dùng bản xuất mới.
