# PRODUCT REQUIREMENTS DOCUMENT (PRD) — BENGKEL KARANG LOAR

================================================================================
ZONA ATAS: SPESIFIKASI KEBUTUHAN PRODUK (BLUEPRINT AWAL)
================================================================================

## 1. Nama Projek & Problem Statement
- **Nama Aplikasi:** BENGKEL KARANG LOAR (Sistem Kasir & Inventori Sparepart)
- **Masalah yang Diselesaikan:**
  1. Pencatatan penjualan sparepart dan keluar-masuk stok masih berisiko lambat, tidak sinkron antar perangkat (HP dan komputer kasir), dan rawan selisih stok.
  2. Kasir membutuhkan proses scan barcode yang cepat (baik menggunakan scanner USB/Bluetooth seperti minimarket maupun kamera HP) serta cetak struk langsung ke printer thermal 58mm Bluetooth.
  3. Pemilik (Admin) perlu memantau barang yang stoknya menipis, mencatat barang datang beserta harga modal & laba bersih, tanpa mengekspos harga modal ke akun Kasir.
  4. Penyimpanan foto sparepart berisiko memenuhi kuota database gratis Neon jika disimpan langsung sebagai binary; oleh karena itu foto wajib dialihkan otomatis ke Google Drive.
  5. Aplikasi harus dapat di-install ke layar utama HP dari Google Chrome (PWA) menggunakan ikon resmi `logo bengkel.jpeg`, tampil nyaman di mata (Tema Terang Krem Hangat anti-silau & Tema Gelap Biru-Slate adem anti-hitam pekat), dan terasa instan saat berpindah menu.

---

## 2. Peran Pengguna & Hak Akses
| Peran | Hak Akses Utama | Batasan Keamanan |
| :--- | :--- | :--- |
| **Admin** | Akses penuh: Dashboard analitik & laba, Data Barang Lengkap (lihat & ubah harga modal/beli + harga jual), Catat Barang Datang / Tambah Stok, Kasir, Riwayat Barang Keluar & Masuk (termasuk margin laba), Manajemen Pengguna (Admin/Kasir), dan Pengaturan Sistem (Toko, Printer, Google Drive). | Tidak dapat menghapus akun Admin terakhir yang sedang aktif login. |
| **Kasir** | Akses operasional: Dashboard ringkas (tanpa angka modal/laba), Kasir POS (scan barcode, keranjang, Tunai/QRIS/Transfer, cetak struk 58mm), Lihat Data Barang (hanya stok & harga jual), Riwayat Transaksi Keluar, dan Ganti Tema (Terang/Gelap). | **Dilarang melihat harga beli/modal & estimasi laba** (disaring langsung di API backend, bukan sekadar disembunyikan di UI). Tidak dapat mengakses Pengaturan Sistem atau mengubah data master barang. |

---

## 3. Arsitektur & Lingkungan Kerja
- **Pendekatan Arsitektur:** Full-Stack Modular Web App (**Next.js App Router + TypeScript + Tailwind CSS**) yang siap di-push ke **GitHub** dan di-deploy manual ke **Vercel**.
- **Basis Data:** **Neon (PostgreSQL Serverless)** menggunakan `@neondatabase/serverless` untuk koneksi super cepat tanpa cold-start ORM yang berat, dilengkapi *database indexing* pada `barcode`, `nama`, dan `createdat`.
- **Media Storage (Foto Barang):** Kompresi otomatis di browser (maksimal lebar 800px WebP/JPEG ringan) lalu diunggah ke **Google Drive pribadi** melalui jembatan **Google Apps Script Web App (`gdrive-bridge.gs`)** yang cukup di-copy-paste sekali. Hanya URL foto yang disimpan di database Neon sehingga kuota Neon tetap sangat lega.
- **Performa Super Cepat & Real-Time:**
  - **Client-Side In-Memory Cache + Optimistic UI:** Perpindahan antar menu (Dashboard, Kasir, Data Barang, Riwayat, Pengaturan) berjalan instan (0 detik) dari memori browser tanpa loading berulang. Setiap mutasi data otomatis meng-invalidate cache terkait dan memperbarui tampilan seketika.
  - **Smart Real-Time Sync:** Sinkronisasi otomatis antar perangkat (HP & Komputer) setiap ada transaksi/mutasi stok baru via polling ringan pintar saat tab aktif dan tombol paksa "Refresh Data".
  - **Backend Search, Filter & Pagination:** Pencarian, penyaringan kategori/stok menipis, dan pembatasan halaman (`LIMIT` & `OFFSET`) dijalankan 100% di backend SQL agar tetap ringan meskipun ribuan barang.
- **PWA (Installable di HP & Desktop Chrome):**
  - `manifest.json` + Service Worker (`sw.js`) + ikon aplikasi yang digenerate dari `logo bengkel.jpeg` (`192x192`, `512x512`, dan `apple-touch-icon`).

---

## 4. Alur Kerja Aplikasi (User Flow)
1. **Login (`/login`):** Pengguna membuka aplikasi -> memasukkan `username` dan `password` -> backend memverifikasi hash password & menerbitkan cookie sesi aman (`HttpOnly`) -> diarahkan ke halaman utama sesuai peran (Admin ke Dashboard, Kasir bisa langsung ke Dashboard/Kasir).
2. **Alur Admin — Barang Datang / Tambah Stok:**
   - Buka menu **Dashboard** (lihat daftar Barang Menipis) atau **Data Barang** -> klik **Barang Datang / Tambah Barang**.
   - Scan barcode (alat scanner / kamera) atau isi manual kode -> jika barang baru, lengkapi nama, kategori, foto (otomatis upload ke Google Drive), stok minimal, harga beli (modal), dan harga jual -> jika barang lama, cukup tambah qty masuk + perbarui harga beli/jual jika berubah -> simpan -> stok di Neon langsung bertambah & tercatat di Riwayat Barang Masuk dengan kode `IN-YYYYMMDD-XXX`.
3. **Alur Kasir — Transaksi Penjualan & Cetak Struk 58mm:**
   - Buka menu **Kasir**.
   - Scan barcode sparepart menggunakan **Alat Scanner USB/Bluetooth** (otomatis tertangkap tanpa klik kotak cari) atau klik ikon **Scan Kamera HP/Browser**, atau ketik nama barang di kolom pencarian cepat.
   - Barang masuk keranjang -> atur jumlah (`+`/`-`) -> pilih metode bayar (**Tunai**, **QRIS**, atau **Transfer**). Untuk Tunai, masukkan uang diterima (tersedia tombol cepat uang pas/pecahan) dan lihat kembalian otomatis.
   - Klik **Bayar & Selesai** -> backend memvalidasi stok di dalam transaksi database (anti-minus & anti-tabrakan), mengurangi stok, dan membuat nomor nota unik `TRX-YYYYMMDD-XXX`.
   - Muncul modal Struk Sukses -> klik **Cetak Thermal 58mm (Bluetooth)** untuk cetak langsung via Chrome Web Bluetooth ESC/POS, atau gunakan cadangan **Cetak PDF/Browser 58mm** / **Kirim Struk WA**.
4. **Alur Pengaturan & Tema:**
   - Tombol ganti tema (Terang Krem Hangat / Gelap Biru-Slate) tersedia langsung di bilah navigasi agar bisa diganti kapan saja.
   - Admin membuka menu **Pengaturan** untuk mengatur Nama/Alamat Bengkel pada nota, menghubungkan Printer Bluetooth 58mm, menempelkan URL jembatan Google Drive, serta mengelola akun Admin & Kasir.

---

## 5. Desain Basis Data (Neon PostgreSQL)
Seluruh nama tabel dan kolom dirancang konsisten tanpa karakter underscore (`_`) untuk keseragaman skema yang bersih:

1. **Tabel `users`** (Data Akun Pengguna)
   - `id` (SERIAL PRIMARY KEY) — contoh: `1`
   - `username` (VARCHAR UNIQUE NOT NULL) — contoh: `"admin"`
   - `passwordhash` (TEXT NOT NULL) — contoh: `"$2a$10$..."`
   - `fullname` (VARCHAR NOT NULL) — contoh: `"Pemilik Karang Loar"`
   - `role` (VARCHAR NOT NULL) — `"admin"` | `"kasir"`
   - `isactive` (BOOLEAN DEFAULT true) — contoh: `true`
   - `createdat` (TIMESTAMPTZ DEFAULT NOW())

2. **Tabel `products`** (Master Data Barang Lengkap)
   - `id` (SERIAL PRIMARY KEY) — contoh: `101`
   - `barcode` (VARCHAR UNIQUE NOT NULL) — contoh: `"8991234567890"` (atau auto `BRG-YYYYMM-XXX`)
   - `name` (VARCHAR NOT NULL) — contoh: `"Oli Yamalube Sport 1L"`
   - `category` (VARCHAR NOT NULL) — contoh: `"Oli & Pelumas"`
   - `unit` (VARCHAR NOT NULL) — contoh: `"Botol"`
   - `buyprice` (INTEGER NOT NULL) — harga beli/modal, contoh: `42000`
   - `sellprice` (INTEGER NOT NULL) — harga jual, contoh: `55000`
   - `stock` (INTEGER NOT NULL DEFAULT 0) — contoh: `24`
   - `minstock` (INTEGER NOT NULL DEFAULT 5) — batas stok menipis, contoh: `5`
   - `photourl` (TEXT) — URL foto dari Google Drive
   - `updatedat` (TIMESTAMPTZ DEFAULT NOW())
   - `createdat` (TIMESTAMPTZ DEFAULT NOW())

3. **Tabel `stockin`** (Riwayat Barang Datang / Stok Masuk)
   - `id` (SERIAL PRIMARY KEY)
   - `refcode` (VARCHAR UNIQUE NOT NULL) — contoh: `"IN-20261218-001"`
   - `productid` (INTEGER REFERENCES products(id))
   - `productname` (VARCHAR NOT NULL) — snapshot nama barang
   - `qty` (INTEGER NOT NULL) — contoh: `12`
   - `buyprice` (INTEGER NOT NULL) — harga beli per unit saat masuk
   - `supplier` (VARCHAR) — contoh: `"PT Maju Motor"`
   - `notes` (TEXT) — contoh: `"Restok mingguan"`
   - `userid` (INTEGER REFERENCES users(id))
   - `username` (VARCHAR NOT NULL)
   - `createdat` (TIMESTAMPTZ DEFAULT NOW())

4. **Tabel `transactions`** (Header Nota Penjualan / Barang Keluar)
   - `id` (SERIAL PRIMARY KEY)
   - `invoiceno` (VARCHAR UNIQUE NOT NULL) — contoh: `"TRX-20261218-001"`
   - `totalamount` (INTEGER NOT NULL) — total harga jual
   - `totalcost` (INTEGER NOT NULL) — total harga modal (untuk hitung laba Admin)
   - `paymentmethod` (VARCHAR NOT NULL) — `"TUNAI"` | `"QRIS"` | `"TRANSFER"`
   - `paidamount` (INTEGER NOT NULL) — uang diterima
   - `changeamount` (INTEGER NOT NULL) — kembalian
   - `cashierid` (INTEGER REFERENCES users(id))
   - `cashiername` (VARCHAR NOT NULL)
   - `createdat` (TIMESTAMPTZ DEFAULT NOW())

5. **Tabel `transactionitems`** (Detail Barang per Nota)
   - `id` (SERIAL PRIMARY KEY)
   - `transactionid` (INTEGER REFERENCES transactions(id) ON DELETE CASCADE)
   - `productid` (INTEGER REFERENCES products(id))
   - `barcode` (VARCHAR NOT NULL)
   - `productname` (VARCHAR NOT NULL)
   - `qty` (INTEGER NOT NULL)
   - `buyprice` (INTEGER NOT NULL)
   - `sellprice` (INTEGER NOT NULL)
   - `subtotal` (INTEGER NOT NULL)

6. **Tabel `settings`** (Pengaturan Toko & Integrasi)
   - `key` (VARCHAR PRIMARY KEY) — contoh: `"shopname"`, `"shopaddress"`, `"shopphone"`, `"receiptfooter"`, `"gdrivebridgeurl"`
   - `value` (TEXT NOT NULL)
   - `updatedat` (TIMESTAMPTZ DEFAULT NOW())

---

## 6. Aturan Validasi & Logika Khusus
1. **Penomoran Sekuensial Anti-Tabrakan (`MAX + 1`):**
   - Nomor Nota Kasir: `TRX-YYYYMMDD-XXX` (contoh: `TRX-20261218-001`).
   - Nomor Barang Masuk: `IN-YYYYMMDD-XXX` (contoh: `IN-20261218-001`).
   - Kode Barang Otomatis (jika barang tidak punya barcode pabrik): `BRG-YYYYMM-XXX`.
   - Dihitung di backend menggunakan transaksi PostgreSQL (`BEGIN ... COMMIT`) dan pemindaian nomor urut tertinggi periode berjalan (`MAX + 1`), bukan jumlah baris.
2. **Keamanan Data Berdasarkan Role (Backend-Enforced):**
   - Endpoint API untuk peran `kasir` otomatis menanggalkan field `buyprice`, `totalcost`, dan kalkulasi profit dari JSON response.
3. **Validasi Stok Atomik di Kasir:**
   - Saat checkout kasir, backend menjalankan query kondisional `UPDATE products SET stock = stock - $qty WHERE id = $id AND stock >= $qty` di dalam satu transaksi SQL. Jika salah satu item stoknya mendadak habis karena kasir lain baru saja menjualnya di perangkat berbeda, transaksi dibatalkan bersih (`ROLLBACK`) dengan pesan error jelas.
4. **Penanganan Batasan Teknis (Printer Thermal & Google Drive):**
   - **Web Bluetooth Thermal 58mm:** Berjalan di Google Chrome Android & Windows/macOS via HTTPS (Vercel). Tersedia mode cadangan cetak browser (`@page` 58mm) dan share teks struk agar tetap bisa dipakai di perangkat yang tidak mendukung Web Bluetooth (seperti iOS Safari).
   - **Upload Foto Google Drive:** Gambar dikompresi di klien terlebih dahulu (maks ~150KB) lalu dikirim via API backend ke Google Apps Script Web App (`gdrive-bridge.gs`) agar rahasia URL jembatan tetap aman di server/database dan tidak gagal oleh CORS browser.
5. **Desain Visual & Palet Warna (Selaras `logo bengkel.jpeg`):**
   - **Tema Terang (Warm Workshop Cream — Anti-Silau):** Latar `#F3EFE6`, permukaan kartu `#FAF7F0`, border `#DDD5C5`, teks utama `#0D2129`, aksen utama `#133A47` & `#C06C28`.
   - **Tema Gelap (Deep Petrol Slate — Anti-Hitam Pekat):** Latar `#111D23`, permukaan kartu `#182830`, border `#273D47`, teks utama `#EDE8DC`, aksen utama `#D4A359` & `#3898A8`.
   - **Navigasi Pintar Mobile & Desktop:** Sidebar bersih di layar komputer, serta Bilah Bawah (Bottom Bar) berisi 4 menu utama + 1 tombol **"Lainnya"** di kanan pada layar HP. Ikon menggunakan SVG minimalis seragam (tanpa emoji berlebih).

---

## 7. Rencana Antarmuka (Halaman & Komponen)
1. **Halaman Login (`/login`):** Logo `BENGKEL KARANG LOAR`, form username & password, toggle tema, proteksi anti-double-submit.
2. **Halaman Dashboard (`/`):**
   - Grid 2–3 kolom metrik utama (Penjualan Hari Ini, Jumlah Nota, Total Item & Barang Menipis, serta Estimasi Laba khusus Admin).
   - Panel cepat **Barang Menipis** dengan tombol langsung **+ Tambah Stok**.
   - Panel **Aksi Cepat Barang Datang / Tambah Stok** (bisa diakses langsung dari Dashboard).
3. **Halaman Kasir (`/kasir`):**
   - Panel Kiri (Desktop) / Atas (HP): Listener **Scanner Kasir HID** global + tombol **Scan Kamera** + pencarian cepat barang + grid/list produk cepat klik.
   - Panel Kanan (Desktop) / Bawah (HP): Keranjang belanja, ubah qty, pilih **Tunai / QRIS / Transfer**, input bayar + kembalian, tombol **Proses & Cetak Nota 58mm**.
4. **Halaman Data Barang (`/barang`):**
   - Search & Filter (Semua / Stok Menipis / Kategori), tabel responsif adaptif di HP & PC, tombol **+ Tambah Barang Baru**, **+ Stok Masuk**, Edit, Hapus (Admin). Modal form mendukung scan barcode + upload foto otomatis ke Google Drive.
5. **Halaman Riwayat (`/riwayat`):**
   - Tab **Barang Keluar (Penjualan)** & Tab **Barang Masuk (Stok Datang)**, filter tanggal & pencarian nomor nota/barang, klik baris untuk lihat detail struk & cetak ulang thermal 58mm.
6. **Halaman Pengaturan (`/pengaturan` — Khusus Admin):**
   - Tab **Profil Toko & Struk 58mm**, Tab **Printer Thermal Bluetooth** (Test Connect & Test Print), Tab **Integrasi Google Drive** (URL Jembatan + Test Upload + panduan copy script), Tab **Manajemen Akun Admin & Kasir**.

---

## 8. Kriteria Pengujian (Acceptance Checklist)
- [ ] Login berhasil membedakan sesi **Admin** dan **Kasir**; Kasir tidak melihat harga modal/beli maupun laporan laba di halaman maupun API.
- [ ] Aplikasi dapat di-install ke layar utama HP dari Chrome (Add to Home Screen / Install App) dan menampilkan ikon dari `logo bengkel.jpeg`.
- [ ] Pergantian tema Terang (Krem Hangat tidak silau) dan Gelap (Biru-Slate tidak hitam pekat) tersimpan otomatis dan nyaman dibaca.
- [ ] Perpindahan antar menu berlangsung instan (0 detik) menggunakan cache memori dan data selalu tersinkron saat ada transaksi baru.
- [ ] Scan barcode bekerja baik dengan **alat scanner fisik (keyboard HID)** maupun **kamera HP/webcam browser**.
- [ ] Checkout kasir mendukung Tunai/QRIS/Transfer, menghitung kembalian, memotong stok atomik di Neon, membuat nomor nota `TRX-YYYYMMDD-XXX`, dan mencetak nota thermal 58mm Bluetooth (serta fallback cetak PDF/browser).
- [ ] Upload foto barang otomatis masuk ke Google Drive melalui jembatan `gdrive-bridge.gs` dan tampil di Data Barang.
- [ ] Fitur search, filter, dan pagination berjalan murni di backend PostgreSQL.

================================================================================
ZONA BAWAH: MASTER CONTEXT & LOGIKA SISTEM TERKINI (LIVING CONTEXT)
================================================================================

- **Status Arsitektur & Lingkungan Aktif:** Terimplementasi penuh pada **Next.js 15 (App Router + TypeScript + Tailwind CSS)**, siap deploy manual ke **Neon + GitHub + Vercel**. Dilengkapi PWA (`manifest.json` + `sw.js` + ikon dari `logo bengkel.jpeg`) dan jembatan Google Apps Script (`gdrive-bridge.gs`).
- **Skema Kolom Database Terkini:** `users`, `products` (termasuk `photourl` & `locationphotourl`), `stockin`, `transactions`, `transactionitems`, `settings` (tanpa karakter `_`). Auto-migrasi ringan via `src/lib/db.ts` + HTTP fetch pool (`neonConfig.poolQueryViaFetch = true`).
- **Logika Bisnis & Formula Hitung Berlaku:**
  - Autentikasi: Sesi cookie 30 hari + Login 1-Klik perangkat tersimpan (`/api/auth/quick-login`) tanpa menampilkan akun bawaan di halaman login; verifikasi JWT HS256 lokal di `requireSession()` untuk respon 0ms.
  - Dashboard: 3 kartu metrik bersih (Penjualan Hari Ini, Total Jenis Barang, Barang Menipis) tanpa kartu Laba Kotor Hari Ini.
  - Kasir & Data Barang: Filter per kategori, pendengar alat scanner HID otomatis (`useHidScanner`), kamera HD + native `BarcodeDetector` (EAN-13/Code-128/QR), serta modal perbesaran Foto Produk & Foto Tempat Penyimpanan (`PhotoPreviewModal`).
  - Form Barang Baru: Kategori & Satuan dropdown baku (`catalog-presets.ts`), input angka bebas hapus `0`, pencegah submit `Enter` saat scan barcode, dan upload 2 foto ke Google Drive (Produk + Tempat Penyimpanan).
  - Penomoran otomatis berbasis `MAX + 1`: `TRX-YYYYMMDD-XXX` (Penjualan), `IN-YYYYMMDD-XXX` (Stok Masuk), `BRG-YYYYMM-XXX` (Barcode internal).
  - Status Stok Menipis: `stock <= minstock`.
  - Cetak Struk Thermal 58mm: Web Bluetooth ESC/POS langsung (`src/lib/thermal-printer.ts`) + cadangan Print/PDF 58mm & Share teks WhatsApp.
  - Performa & Real-time: Client-side In-Memory Cache + Optimistic UI (`src/lib/client-cache.ts`) + Sync selektif (`/api/sync`).
- **Log Pembaruan Resmi:**
  - `2026-12-18`: Penyusunan Blueprint awal `prd.md` berdasarkan hasil wawancara ZettBOT Jalur A.
  - `2026-12-18`: Implementasi penuh seluruh halaman, API Neon PostgreSQL, dual barcode scanner, printer thermal 58mm Bluetooth, jembatan upload foto Google Drive, tema terang/gelap selaras logo, serta PWA installable.
  - `2026-12-18`: Revisi 8 poin (login 30 hari + 1-klik tanpa teks akun bawaan, hapus kartu laba kotor di dashboard, filter kategori di kasir + scan HID otomatis + kamera HD BarcodeDetector, upload & zoom foto produk + tempat penyimpanan, pilihan dropdown kategori & satuan, fix input angka 0, hapus menu Barang Datang dari bar navigasi, dan optimasi performa DB/HTTP + JWT 0ms).
