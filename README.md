# UEH Knowledge Chat (bản deploy Vercel, miễn phí)

Hệ thống hỏi đáp tài liệu nội bộ có trích dẫn nguồn, gồm 2 vai trò:
- **Quản trị viên:** tải tài liệu, quản lý người dùng, xem thống kê.
- **Người dùng:** hỏi đáp trên trang Chat.

Giao diện và trải nghiệm giữ nguyên bản cũ, theo design system UEH trong `design-system/` và skill UI-UX Pro Max. Phần backend được viết lại để **toàn bộ chạy trên Vercel bằng các gói miễn phí**.

## Công nghệ

| Phần | Công nghệ | Gói miễn phí |
|---|---|---|
| Giao diện + API | Next.js 16 (App Router, Route Handlers), React 19, Tailwind 4, shadcn/ui | Vercel Hobby |
| Cơ sở dữ liệu | Postgres + pgvector trên **Neon** (cài từ Vercel Marketplace) | Neon Free (0,5 GB) |
| Lưu tệp gốc | **Vercel Blob**, chế độ private | 1 GB |
| Sinh câu trả lời | **Groq**, mô hình `openai/gpt-oss-120b`; tự chuyển sang `gpt-oss-20b` khi hết hạn mức | Groq Free |
| Tìm theo nghĩa | **Gemini** `gemini-embedding-2` (768 chiều) | Google AI Studio Free |
| Đọc tài liệu | unpdf (PDF), mammoth (Word), JSZip (PowerPoint), TXT/MD | – |
| Đăng nhập | JWT (jose) + bcrypt; tài khoản riêng của hệ thống | – |

**Cách tìm câu trả lời (RAG):**
1. Đọc tài liệu.
2. Chia thành đoạn khoảng 1.200 ký tự, giữ tên mục và số trang.
3. Tạo embedding cho từng đoạn bằng Gemini.
4. Khi người dùng hỏi, tìm lai: vector (pgvector) cộng từ khóa (full-text Postgres), gộp kết quả bằng RRF.
5. Lấy 6 đoạn tốt nhất gửi cho Groq; câu trả lời trả về dạng stream, cuối câu trả lời liệt kê tên các tài liệu được trích dẫn, bấm vào để xem trước. Quản trị viên xem được toàn bộ tệp và tải tệp gốc; người dùng chỉ xem được các đoạn mà câu trả lời đã trích dẫn.

Trong trang Chat, bấm Ctrl + F để tìm chữ trong cuộc trò chuyện đang mở và trong các cuộc trò chuyện khác của mình (gõ không dấu vẫn tìm được).

Câu hỏi không khớp tài liệu nào thì hệ thống trả lời "không tìm thấy" ngay, không tốn lượt gọi AI.

---

## 1. Chạy trên máy

Yêu cầu: Node.js 20 trở lên. **Không cần cài Postgres hay Docker:** khi không có `DATABASE_URL`, ứng dụng tự dùng PGlite (Postgres chạy ngay trong Node) và lưu dữ liệu ở thư mục `.data/`.

```bash
cd ueh-knowledge-chat-vercel
npm install
# Mở .env.local, điền GROQ_API_KEY (bắt buộc để hỏi đáp) và GEMINI_API_KEY (nên có)
npm run dev
```

Mở http://localhost:3000 và đăng nhập bằng **admin@ueh.edu.vn / Admin@123**. Mật khẩu mặc định này chỉ dùng khi chạy trên máy; khi deploy phải tự đặt `ADMIN_PASSWORD`.

Muốn xóa sạch dữ liệu thử để bắt đầu lại: tắt `npm run dev`, xóa thư mục `.data/`, rồi chạy lại.

---

## 2. Deploy lên Vercel

### Bước 1: Lấy 2 khóa API miễn phí
- **Groq:** https://console.groq.com/keys, chọn **Create API Key**. Khóa có dạng `gsk_...`.
- **Gemini:** https://aistudio.google.com/apikey, chọn **Create API key**.

### Bước 2: Đưa mã nguồn lên GitHub
Tạo một repo **riêng tư (private)** trên GitHub rồi chạy:
```bash
git add .
git commit -m "UEH Knowledge Chat - Vercel"
git branch -M main
git remote add origin https://github.com/<tai-khoan>/ueh-knowledge-chat.git
git push -u origin main
```
`.gitignore` đã chặn `.env.local` và `.data/`, nên khóa API và dữ liệu trên máy không bị đưa lên GitHub.

### Bước 3: Tạo dự án trên Vercel
1. Vào https://vercel.com/new, chọn repo vừa tạo, rồi bấm **Import**. Framework được tự nhận là Next.js, không cần đổi gì.
2. Mở mục **Environment Variables** và thêm:

   | Tên | Giá trị |
   |---|---|
   | `JWT_SECRET` | Chuỗi ngẫu nhiên dài. Tạo bằng `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
   | `ADMIN_EMAIL` | Email quản trị, ví dụ `admin@ueh.edu.vn` |
   | `ADMIN_PASSWORD` | Mật khẩu quản trị ban đầu (mạnh, ít nhất 8 ký tự) |
   | `GROQ_API_KEY` | Khóa Groq |
   | `GEMINI_API_KEY` | Khóa Gemini |

3. Bấm **Deploy**. Lần đầu báo lỗi cơ sở dữ liệu là bình thường, vì chưa kết nối Neon; bước 4 sẽ sửa.

### Bước 4: Kết nối cơ sở dữ liệu và nơi lưu tệp
Trong dự án vừa tạo, vào tab **Storage**:
1. **Neon:** chọn **Create Database**, rồi **Neon (Serverless Postgres)**, gói **Free**, chọn khu vực **Singapore**. Sau đó **Connect** vào dự án. Vercel tự thêm biến `DATABASE_URL`.
2. **Blob:** chọn **Create Database**, rồi **Blob**, chế độ truy cập **Private**. Sau đó **Connect** vào dự án. Vercel tự thêm biến `BLOB_READ_WRITE_TOKEN`.
3. Vào tab **Deployments**, mở bản mới nhất, chọn **⋯** rồi **Redeploy** để áp dụng các biến mới.

Bảng dữ liệu và tài khoản quản trị được **tạo tự động ở lần truy cập đầu tiên**.

### Bước 5: Kiểm tra
- Mở `https://<ten-du-an>.vercel.app/api/health`, phải thấy `{"status":"ok"}`.
- Đăng nhập bằng `ADMIN_EMAIL` / `ADMIN_PASSWORD`. Trang **Tổng quan** sẽ báo nếu còn thiếu khóa hoặc chưa kết nối Blob.
- Vào **Tài liệu** và tải tài liệu lên. **Giữ trang mở cho tới khi các tài liệu chuyển sang "Sẵn sàng".** Trên Vercel không có tiến trình chạy nền, nên trang này điều khiển việc xử lý. Nếu lỡ đóng trang, lần mở sau hệ thống làm tiếp phần còn lại.
- Tab **Thêm từ link** ở trang Tài liệu nhận link trang web hoặc link tệp PDF/Word/PowerPoint, mỗi dòng một link. Mặc định chỉ nhận `ueh.edu.vn` và các tên miền con; muốn thêm tên miền khác thì đặt biến `LINK_DOMAINS` (ví dụ `ueh.edu.vn,moet.gov.vn`). Trang web thay đổi thì mở menu **⋯** của tài liệu, chọn **Cập nhật từ link**; nội dung không đổi thì không tốn lượt Gemini.
- Tài liệu cùng nhóm có thể gom vào **thư mục**: chọn ở ô **Lưu vào thư mục** khi tải lên, hoặc đánh dấu các tài liệu có sẵn rồi bấm **Chuyển thư mục**. Thư mục chỉ để sắp xếp, câu trả lời vẫn tìm trong mọi tài liệu.
- Đổi mật khẩu quản trị trong menu tài khoản, rồi tạo tài khoản cho người dùng ở trang **Người dùng**. Tạo thêm quản trị viên thì mở Chat từ Hub bằng Chủ Hub.

Từ đó về sau, mỗi lần `git push` lên nhánh `main`, Vercel tự deploy lại.

---

## 3. Giới hạn của gói miễn phí (cần biết trước khi dùng thật)

- **Groq Free:** hạn mức thấp, cỡ vài chục yêu cầu mỗi phút và vài nghìn đến vài chục nghìn token mỗi phút, tùy mô hình. Xem con số chính xác tại https://console.groq.com/settings/limits. Khi nhiều người hỏi cùng lúc, hệ thống tự chuyển sang mô hình dự phòng; nếu cả hai cùng hết, người dùng được báo thử lại sau khoảng một phút (giới hạn mỗi phút) hoặc giờ hỏi lại được (hết lượt ngày).
- **Theo dõi hạn mức:** trang **Tổng quan** có thanh token còn lại trong ngày của từng mô hình Groq. Groq không cung cấp số này qua API nên hệ thống tự cộng token đã dùng trong 24 giờ qua. Nếu hạn mức của bạn khác 200.000 token/ngày, đặt lại biến `GROQ_TOKENS_PER_DAY`.
- **Gemini Free:** có giới hạn số yêu cầu mỗi phút và mỗi ngày. Tài liệu dài sẽ được xử lý thành nhiều đợt, và trang Tài liệu hiển thị thời gian chờ. Lượt ngày tính lại lúc 0 giờ theo giờ Pacific (15:00 ở Việt Nam, mùa hè là 14:00). Hết lượt ngày thì trang Tài liệu và Tổng quan báo giờ dùng lại được; trong lúc đó hệ thống chỉ tìm theo từ khóa. Trang Tổng quan tự đếm số lượt đã dùng (mỗi đoạn tài liệu và mỗi câu hỏi là một lượt); nếu hạn mức của bạn khác 1.000 lượt/ngày, đặt lại biến `GEMINI_REQUESTS_PER_DAY`. **Ở gói miễn phí, Google được dùng dữ liệu gửi lên để cải thiện sản phẩm.** Vì vậy chỉ dùng cho tài liệu không nhạy cảm. Dữ liệu cũng được gửi cho Groq.
- **Vercel Hobby:** chỉ dành cho mục đích cá nhân, phi thương mại. Mỗi yêu cầu chạy tối đa khoảng 60 giây (đã cấu hình sẵn).
- **Neon Free:** 0,5 GB, đủ cho khoảng vài chục nghìn đoạn tài liệu. Cơ sở dữ liệu tự "ngủ" khi không dùng; lần truy cập đầu sau khi ngủ chậm hơn khoảng 1 giây.
- **Không đọc được PDF scan (ảnh chụp):** bản miễn phí không có OCR. Hãy dùng PDF có thể chọn và sao chép chữ.

Khi dùng chính thức cho nhiều người, nên nâng lên gói trả phí của Groq và Gemini (Google không dùng dữ liệu của gói trả phí), hoặc chuyển sang máy chủ nội bộ.

---

## 4. Cấu trúc mã nguồn

```
src/
  app/
    login/, chat/, admin/        Giao diện (giữ nguyên bản cũ)
    api/                         Backend: Route Handlers, cùng đường dẫn API với bản FastAPI cũ
  server/
    env.ts                       Đọc biến môi trường
    db.ts                        Neon (pg) hoặc PGlite + tạo bảng tự động
    auth.ts, http.ts             Đăng nhập JWT, phân quyền, lỗi tiếng Việt
    storage.ts                   Vercel Blob (private) hoặc thư mục .data/uploads
    rag/parser.ts                Đọc PDF/Word/PowerPoint/TXT/MD, nhận tiêu đề "Chương/Điều/1."
    weblink.ts                   "Thêm từ link": tải trang, chặn tên miền lạ và địa chỉ mạng nội bộ
    rag/webpage.ts               Lấy nội dung chính của trang web, chuyển sang Markdown
    rag/chunker.ts               Chia đoạn, giữ mục và số trang
    rag/embed.ts                 Gemini embedding
    rag/retriever.ts             Tìm lai vector + từ khóa, gộp RRF
    rag/generator.ts             Groq, prompt trích dẫn, chuyển mô hình khi hết hạn mức
    rag/ingest.ts                Xử lý tài liệu từng lượt, làm tiếp được khi bị gián đoạn
  components/, lib/              Thành phần giao diện, gọi API
samples/                         3 tài liệu mẫu (nội dung hư cấu) để thử
design-system/                   Design system UEH (UI-UX Pro Max)
```

Các biến tùy chỉnh khác (kích thước đoạn, số nguồn, ngưỡng tìm kiếm…) nằm trong `.env.example`.

## 5. Mở từ UEH Admin Hub

Mở trong Hub thì vào thẳng, không cần mật khẩu: quản trị của Hub là quản trị viên, người được giao ứng dụng là người dùng. Tài khoản Chat tương ứng tự tạo ở lần mở đầu tiên (ghi **Từ Admin Hub** ở trang Người dùng); vai trò và quyền quản lý ở Hub. Thu quyền ở Hub có hiệu lực sau khoảng 2 phút.

Người vào thẳng website thì nhập tên đăng nhập và mật khẩu của Hub (phải được giao Knowledge Chat), hoặc email và mật khẩu cấp ở trang **Người dùng**. Tài khoản Hub dùng chung lịch sử trò chuyện dù vào từ Hub hay từ website. Riêng Chủ Hub chỉ vào bằng cách mở từ Hub.

Quản trị viên sửa được họ tên và đặt lại mật khẩu của người dùng từ Hub ngay ở trang **Người dùng**; thay đổi lưu về Hub nên áp dụng cho mọi ứng dụng. Chỉ **Chủ Hub** (Quản trị cấp cao duy nhất, mở Chat từ Hub) quản lý được tài khoản quản trị và cấp quyền quản trị; các quản trị viên khác không thấy tài khoản Chủ Hub, và chỉ quản lý được người dùng. Quản trị viên mở từ Hub thì làm được ngay. Để quản trị viên dùng tài khoản riêng của website cũng làm được, đặt biến `HUB_ADMIN_KEY` giống nhau ở dự án này và dự án máy chủ của Hub (từ 32 ký tự, tạo như `JWT_SECRET`), rồi Redeploy cả hai.

Ngoài ra không cần thêm biến môi trường. Có thể đổi `HUB_URL` (mặc định `https://admin-hub-sync.vercel.app`) và `HUB_APP` (mặc định `knowledge-chat`).

## 6. Xử lý sự cố

| Hiện tượng | Cách xử lý |
|---|---|
| `/api/health` báo "Chưa cấu hình DATABASE_URL" | Chưa kết nối Neon (bước 4), hoặc chưa Redeploy sau khi kết nối |
| Đăng nhập báo "Chưa có tài khoản quản trị" | Thiếu `ADMIN_PASSWORD`: thêm biến rồi Redeploy |
| Không tải tệp lên được, báo chưa kết nối Blob | Tạo Blob store **Private**, Connect vào dự án, rồi Redeploy |
| Hỏi đáp báo chưa cấu hình `GROQ_API_KEY` hoặc khóa sai | Kiểm tra lại biến `GROQ_API_KEY` rồi Redeploy |
| Tài liệu đứng ở "Đang xử lý" | Mở trang **Tài liệu** và giữ mở; nếu có thông báo chờ thì đó là giới hạn tốc độ của Gemini |
| Tài liệu báo lỗi "Không trích xuất được chữ" | Tệp là bản scan: dùng bản PDF có chữ, hoặc tệp Word gốc |
| Tài liệu báo lỗi "Gemini trả lỗi 403" | Đọc phần "Chi tiết từ Google" trong thông báo. Nếu là *has been suspended*: tạo khóa mới trong **dự án mới** tại aistudio.google.com/apikey, thay `GEMINI_API_KEY`, rồi bấm **Xử lý lại** |
| Thêm link báo "gần như không có chữ" | Trang cần đăng nhập, chỉ có hình ảnh, hoặc nội dung chỉ hiện trong trình duyệt: lưu trang thành PDF rồi tải tệp lên |
| Trả lời lạc đề hoặc hay báo "không tìm thấy" | Chỉnh `MIN_VECTOR_SIM` (mặc định 0.72): tăng lên nếu hay lạc đề, giảm xuống nếu hay báo không tìm thấy |
