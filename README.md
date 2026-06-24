# OCR Căn Cước Công Dân

Web app đơn giản: tải ảnh CCCD lên → nhận dạng và hiển thị text ngay trên trình duyệt.

- Chạy **100% phía client** bằng [Tesseract.js](https://github.com/naptha/tesseract.js) — ảnh **không** được gửi lên server nào.
- Hỗ trợ tiếng Việt (`vie`) + tiếng Anh (`eng`).
- Tự động bóc tách các trường: Số CCCD, Họ tên, Ngày sinh, Giới tính, Quốc tịch, ngày hết hạn.

## Cách chạy

Cần một web server tĩnh (mở trực tiếp `file://` cũng chạy được, nhưng nên dùng server để CDN tải mượt hơn):

```bash
# Cách 1: Python
python3 -m http.server 8000

# Cách 2: Node
npx serve .
```

Rồi mở http://localhost:8000 trong trình duyệt.

> Lần chạy đầu cần kết nối Internet để tải Tesseract core + dữ liệu ngôn ngữ (~vài MB), sau đó được cache lại.

## File

| File | Vai trò |
|------|---------|
| `index.html` | Giao diện |
| `style.css`  | CSS |
| `app.js`     | Xử lý upload, OCR, bóc tách trường |

## Gợi ý để nhận dạng tốt hơn

- Ảnh rõ nét, đủ sáng, chụp thẳng, không lóa.
- Cắt sát thẻ, hạn chế nền thừa.
- Độ phân giải vừa phải (cạnh dài ~1000–1600px là đủ).
