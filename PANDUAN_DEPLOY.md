# Panduan Pemasangan Manual — BENGKEL KARANG LOAR (Neon + GitHub + Vercel + Google Drive)

Ikuti 4 langkah mudah berikut untuk menjalankan aplikasi secara online di HP dan Komputer:

## 1. Siapkan Database di Neon (PostgreSQL)
1. Masuk ke [neon.tech](https://neon.tech) dan buat Project baru (pilih region terdekat, misalnya Singapore).
2. Di halaman Dashboard Neon, salin **Connection String** (berawalan `postgresql://...`).
3. *Catatan:* Anda tidak perlu membuat tabel secara manual—saat aplikasi pertama kali dibuka, skema tabel (`users`, `products`, `stockin`, `transactions`, `transactionitems`, `settings`) dan akun awal otomatis dibuat dengan aman. (Jika ingin melihat skema SQL-nya, ada di file `schema.sql`).

## 2. Upload Kode ke GitHub
1. Buat repository baru di [github.com](https://github.com) (misal: `bengkel-karang-loar`).
2. Jalankan perintah berikut di terminal folder proyek ini:
   ```bash
   git init
   git add .
   git commit -m "Initial release Bengkel Karang Loar"
   git branch -M main
   git remote add origin https://github.com/USERNAME_ANDA/bengkel-karang-loar.git
   git push -u origin main
   ```

## 3. Deploy ke Vercel
1. Masuk ke [vercel.com](https://vercel.com), klik **Add New -> Project**, lalu pilih repository `bengkel-karang-loar`.
2. Sebelum klik **Deploy**, buka bagian **Environment Variables** dan tambahkan:
   - `DATABASE_URL` = *(paste Connection String dari Neon)*
   - `AUTH_SECRET` = *(isi teks acak panjang minimal 32 huruf/angka, contoh: `karangloar_rahasia_2026_super_aman_998877`)*
3. Klik **Deploy** dan tunggu sekitar 1 menit hingga link web (`https://....vercel.app`) aktif.

## 4. Pasang Jembatan Foto Google Drive & Install di HP
1. Login pertama kali menggunakan:
   - **Admin:** `admin` / `admin123`
   - **Kasir:** `kasir` / `kasir123`
   *(Segera ubah password di menu Pengaturan -> Akun & Kasir)*
2. Untuk mengaktifkan upload foto otomatis ke Google Drive:
   - Buka [script.google.com](https://script.google.com), buat proyek baru, salin seluruh isi file `gdrive-bridge.gs`.
   - Klik **Deploy -> New deployment -> Web app** (*Execute as: Me*, *Who has access: Anyone*).
   - Salin URL Web App berakhiran `/exec`, lalu tempel di menu **Pengaturan -> Google Drive** di dalam aplikasi dan klik **Tes Koneksi**.
3. Untuk menjadikan aplikasi di layar utama HP (ikon `logo bengkel.jpeg`):
   - Buka link Vercel Anda di **Google Chrome HP**.
   - Klik tombol **Install Aplikasi** di aplikasi atau buka menu titik tiga Chrome lalu pilih **Tambahkan ke layar utama / Install app**.
