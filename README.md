# Sistem Ujian SMK BPPI Baleendah

[![CI](https://github.com/Rizkimaulan07/WEB-UJIAN/actions/workflows/ci.yml/badge.svg)](https://github.com/Rizkimaulan07/WEB-UJIAN/actions/workflows/ci.yml)

Aplikasi ujian berbasis web untuk SMK BPPI Baleendah. Fase 2 memindahkan sumber kebenaran ujian ke server: soal, kunci jawaban, waktu, penilaian, pelanggaran, dan sesi disimpan di PostgreSQL. Browser hanya menampilkan data yang diizinkan dan mengantrekan jawaban saat koneksi bermasalah.

Antarmuka sepenuhnya berbahasa Indonesia, responsif, mendukung mode terang/gelap, dan memakai logo resmi serta palet biru-kuning BPPI.

## Fitur

### Siswa

- Login dengan NIS dan kata sandi.
- Daftar ujian dari server, lengkap dengan status, durasi, jumlah soal, dan progres.
- Halaman persiapan: aturan, pemeriksaan perangkat, token ujian, dan persetujuan.
- Soal hanya tampil setelah mode layar penuh aktif.
- Waktu ujian berasal dari server. Refresh atau ganti perangkat tidak menambah waktu.
- Autosave jawaban, penanda ragu-ragu, dan posisi soal ke server.
- Jawaban, pelanggaran, dan pengumpulan tetap diantrekan di perangkat saat offline, lalu dikirim ulang saat koneksi pulih.
- Navigasi soal, ringkasan jawaban, konfirmasi pengumpulan, dan pengumpulan otomatis saat waktu habis.
- Hasil pilihan ganda dinilai otomatis oleh server; esai menunggu penilaian guru.

### Pengawasan dan guru

- Dasbor monitoring sesi dengan pembaruan otomatis setiap 10 detik.
- Melihat progres, sisa waktu, status terkunci, dan catatan pelanggaran.
- Membuka kunci sesi siswa dan mengumpulkan jawaban secara paksa.
- Rekap hasil semua siswa, filter, dan unduh CSV.
- Detail sesi untuk guru menyertakan kunci jawaban; siswa tidak pernah menerima kunci jawaban.

### Admin

- Ringkasan sistem, status server, basis data, versi, dan penggunaan memori.
- Daftar akun beserta peran dan jumlah sesi.
- Mengubah token dan status ujian.
- Mereset seluruh data ujian demo (sesi, jawaban, nilai, dan pelanggaran).

### Anti-kecurangan

Kejadian berikut dicatat sebagai pelanggaran:

- Berpindah tab atau meminimalkan jendela.
- Jendela ujian kehilangan fokus.
- Keluar dari mode layar penuh.
- Perubahan ukuran jendela yang drastis saat layar penuh.
- Pintasan alat pengembang, cetak, simpan, dan tangkapan layar.

Setiap pelanggaran memicu sirine, lapisan peringatan merah, dan catatan di server. Setelah mencapai batas (bawaan **3**) ujian terkunci. Pengawas membuka kunci dengan PIN; hitungan pelanggaran **tidak** dihapus, waktu tetap berjalan, dan pelanggaran berikutnya dapat mengunci ulang. Tindakan klik kanan, salin, potong, dan tempel diblokir tetapi tidak dihitung sebagai pelanggaran.

## Arsitektur

| Bagian | Teknologi |
| --- | --- |
| Klien | React 19, TypeScript, Vite, Tailwind CSS, Zustand, React Router |
| Server | Node.js 22, Express 5, Helmet |
| Basis data | PostgreSQL melalui driver `pg` |
| Autentikasi | Cookie sesi HttpOnly + token di-hash, kata sandi scrypt |
| Build | `tsc -b` + Vite, disajikan langsung oleh server Express |

Server memiliki seluruh data sensitif. Kunci jawaban tidak dibundel ke JavaScript klien. Timer klien hanya representasi visual dari `deadline` yang ditetapkan server; perubahan jam perangkat tidak memperpanjang ujian.

## Menjalankan proyek

Prasyarat: **Node.js 22.9 atau lebih baru**, npm, dan **PostgreSQL** yang berjalan (diuji pada PostgreSQL 18). Aplikasi memakai database khusus `ujian_bppi`; database lain di server yang sama tidak disentuh.

Buat database satu kali (sesuaikan path `createdb.exe` bila berbeda):

```powershell
$env:PGPASSWORD = "0808"
& "C:\Program Files\PostgreSQL\18\bin\createdb.exe" -h localhost -U postgres -E UTF8 ujian_bppi
```

Salin konfigurasi contoh, lalu sesuaikan bila user, kata sandi, host, atau port PostgreSQL berbeda:

```powershell
Copy-Item .env.example .env
```

```dotenv
DATABASE_URL=postgresql://postgres:0808@localhost:5432/ujian_bppi
```

Pasang dependensi dan jalankan:

```bash
npm install
npm run dev
```

- Klien pengembangan: `http://localhost:5173`
- API pengembangan: `http://localhost:3001` (Vite mem-proxy `/api`)

Perintah lain:

```bash
npm run build     # type-check + build produksi ke dist/
npm start         # jalankan server produksi di port 3001
npm run smoke     # uji API dengan database PostgreSQL sementara
npm run lint      # Oxlint
```

`npm run smoke` membuat database sementara `bppi_smoke_*`, menjalankan 23 pemeriksaan API, lalu menghapusnya. User pada `DATABASE_URL` perlu izin `CREATEDB`; database `ujian_bppi` tidak disentuh.

Skrip npm memuat `.env` otomatis melalui `--env-file-if-exists=.env`. Variabel yang sudah diatur di shell atau service manager tetap menang. Skema tabel dan data seed dibuat otomatis saat server pertama kali dijalankan; seed aman dijalankan berulang dan tidak mereset kata sandi akun yang sudah ada.

Untuk produksi:

```bash
npm run build
$env:NODE_ENV = "production"
$env:PORT = "3001"
npm start
```

Server menyajikan `dist/` dan API dari port yang sama. Gunakan reverse proxy HTTPS (Nginx, Caddy, IIS ARR, dan sejenisnya) di depan aplikasi. Pada `NODE_ENV=production`, cookie sesi memakai atribut `Secure`, sehingga **login tidak akan bekerja lewat HTTP biasa**. Server memakai `trust proxy = 1`; pastikan reverse proxy mengirim header `X-Forwarded-*` dengan benar.

### Variabel lingkungan

| Variabel | Bawaan | Keterangan |
| --- | --- | --- |
| `PORT` | `3001` | Port HTTP server. |
| `DATABASE_URL` | — | Connection string PostgreSQL, misalnya `postgresql://postgres:0808@localhost:5432/ujian_bppi`. Wajib diisi. |
| `BPPI_DATA_DIR` | `server/data` | Direktori aset seed (`accounts.json`, `exams.json`, `questions.json`). |
| `BPPI_DEMO` | aktif | Set `false` untuk mengosongkan `/api/demo-accounts` dan tombol akun demo. Ini **tidak** menghapus akun, ujian simulasi, atau token demo yang sudah ada. |
| `BPPI_SUPERVISOR_PIN` | `246810` | PIN pengawas awal. Hanya dipakai saat baris PIN pertama kali dibuat; mengubah variabel setelah DB ada tidak mengubah PIN tersimpan. |
| `BPPI_ALLOWED_ORIGINS` | origin lokal | Daftar origin tambahan yang dipisahkan koma untuk pengembangan lintas port. |
| `NODE_ENV` | — | `production` mengaktifkan cookie `Secure` dan cache statis. |

Jangan commit berkas `.env`; `.gitignore` sudah mengecualikannya. Gunakan `.env.example` sebagai templat.

Jika sebelumnya menjalankan versi SQLite, berkas `server/data/bppi.sqlite` tidak dibaca lagi. Database PostgreSQL diisi ulang dari seed resmi; arsipkan berkas SQLite lama bila masih diperlukan.

## Hosting publik: GitHub + Render + Neon

GitHub Pages **tidak dapat** menjalankan aplikasi ini karena Pages hanya menyajikan berkas statis. Server Express, sesi, penilaian, dan PostgreSQL harus berjalan di layanan full-stack. Repository GitHub tetap menjadi sumber kode dan pemicu deploy otomatis.

Konfigurasi yang sudah disiapkan:

- **Render** — `render.yaml`, web service Node paket gratis di region Singapura, HTTPS otomatis.
- **Neon** — PostgreSQL gratis untuk produksi. Database gratis milik Render berhenti setelah 30 hari, jadi tidak dipakai di sini.
- **GitHub Actions** — `.github/workflows/ci.yml` menjalankan lint, build, dan 23 smoke test dengan PostgreSQL setiap push/PR.

```text
HP / browser
      │ HTTPS
      ▼
Render: ujian-bppi.onrender.com (Express + dist)
      │ DATABASE_URL + SSL
      ▼
Neon PostgreSQL
```

### 1. Siapkan PostgreSQL di Neon

1. Masuk ke [neon.com](https://neon.com), buat akun, lalu buat project baru (misalnya `ujian-bppi`).
2. Buka **Connect** / **Connection string** dan salin URI PostgreSQL yang berbentuk:
   `postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require`
3. Simpan URI tersebut sebagai `DATABASE_URL`. Jangan commit ke Git dan jangan tulis di README.
4. Neon gratis dapat tidur saat tidak dipakai, sehingga koneksi pertama setelah idle bisa lambat beberapa detik. Untuk ujian resmi, gunakan paket berbayar atau PostgreSQL milik sekolah.

Skema tabel dan data seed dibuat otomatis saat server pertama kali terhubung. Tidak perlu menjalankan migrasi manual.

### 2. Deploy dari GitHub ke Render

1. Masuk ke [dashboard.render.com](https://dashboard.render.com) memakai akun GitHub.
2. Pilih **New → Blueprint**, hubungkan repository `Rizkimaulan07/WEB-UJIAN`, branch `main`.
3. Render membaca `render.yaml`. Saat diminta, isi:
   - `DATABASE_URL` — URI Neon dari langkah 1, wajib menyertakan `sslmode=require`.
   - `BPPI_SUPERVISOR_PIN` — PIN pengawas baru, minimal 6 digit. Jangan memakai `246810`.
4. Klik **Apply** / **Deploy**. Build menjalankan `npm ci --include=dev && npm run build`, lalu start `npm start`.
5. Tunggu status **Live**. Render memberi URL HTTPS seperti `https://ujian-bppi.onrender.com` (nama dapat berubah bila sudah dipakai).
6. Buka `https://NAMA.onrender.com/api/health`. Respons sehat berbentuk:
   `{"ok":true,"version":"0.3.0","database":"ok","demoMode":true,...}`

Tombol pintas:

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Rizkimaulan07/WEB-UJIAN)

Setiap push ke `main` memicu deploy otomatis. Jika ingin mencegah deploy saat CI gagal, aktifkan branch protection di GitHub dan wajibkan workflow **CI** lulus sebelum merge.

> `BPPI_SUPERVISOR_PIN` hanya dipakai saat baris PIN pertama kali dibuat. Mengubah nilai di Render setelah database terisi **tidak** mengubah PIN yang tersimpan.

### 3. Buka di HP

1. Buka URL `https://NAMA.onrender.com` di Chrome atau Safari HP.
2. Login memakai akun demo:
   - Siswa: `2025001` / `bppi123`
   - Guru: `dedi` / `guru123`
   - Admin: `admin` / `admin123`
3. Untuk simulasi, buka **Simulasi Ujian Cepat**, isi token `DEMO`, setujui aturan, lalu mulai.
4. Uji sirine dengan berpindah tab, lalu masukkan PIN pengawas yang diisi saat deploy untuk membuka kunci.
5. Suara sirine baru aktif setelah interaksi pertama (tombol mulai), dan volume tetap dikendalikan tombol fisik perangkat.

Karena memakai HTTPS Render, cookie sesi `Secure` bekerja. Jangan membuka versi `http://` karena login akan gagal pada `NODE_ENV=production`.

### 4. Batas paket gratis

- Web service Render gratis **tidur setelah 15 menit tanpa trafik**. Permintaan pertama setelah tidur memerlukan sekitar 30–60 detik. Buka URL lebih awal sebelum ujian atau demo.
- Database gratis Render **kedaluwarsa setelah 30 hari**; karena itu panduan ini memakai Neon.
- Neon gratis memiliki batas penyimpanan/komputasi dan dapat autosuspend.
- Bandwidth, jam build, dan jumlah layanan gratis Render terbatas.
- Paket gratis cocok untuk demo dan uji coba di HP, **bukan untuk ujian resmi**. Untuk ujian sekolah, gunakan Render Starter + Neon berbayar, atau server sekolah, lalu siapkan cadangan otomatis.

### 5. Sebelum dipakai ujian resmi

1. Ganti seluruh akun, kata sandi, token ujian, dan PIN pengawas. Data seed ada di `server/data/*.json`; setelah database dibuat, kata sandi tersimpan sebagai hash dan tidak berubah hanya dengan mengubah seed. Gunakan database baru dengan seed yang sudah diubah, atau ubah baris `users`/`settings` secara terkontrol.
2. Set `BPPI_DEMO=false` di Environment Render, lalu redeploy. Ini menyembunyikan akun demo dari halaman login, tetapi tidak menghapus akun tersebut.
3. Hapus atau nonaktifkan ujian simulasi dan token demo.
4. Simpan `DATABASE_URL` hanya di Environment Render dan manager sandi sekolah. Jangan pernah commit `.env`.
5. Siapkan cadangan terjadwal dari Neon dengan `pg_dump` dan uji pemulihannya.
6. Uji seluruh alur dari HP siswa: login, mulai, autosave, offline, pelanggaran, kunci PIN, submit, monitoring guru, dan CSV.

## Akun dan data demo

| Peran | Username | Kata sandi | Akses |
| --- | --- | --- | --- |
| Siswa | `2025001` | `bppi123` | Aulia Rahma Putri |
| Siswa | `2025002` | `bppi123` | Bagas Pratama |
| Siswa | `2025003` | `bppi123` | Citra Lestari |
| Guru | `dedi` | `guru123` | Monitoring dan rekap hasil |
| Admin | `admin` | `admin123` | Semua fitur guru + administrasi sistem |
| Pengawas | — | PIN `246810` | Membuka ujian yang terkunci |

| Ujian | Token | Durasi | Sifat |
| --- | --- | --- | --- |
| Penilaian Tengah Semester | `MTK2026` | 60 menit | Reguler |
| Ujian Harian Bahasa Indonesia | `BIN2026` | 45 menit | Reguler |
| Simulasi Ujian Cepat | `DEMO` | 5 menit | Demo, dapat diulang |

Token reguler tidak dikirim ke klien. Token ujian demo ditampilkan pada halaman persiapan dan dapat diubah admin. Akun demo hanya ditampilkan di halaman login bila `BPPI_DEMO` aktif.

> **Penting:** seluruh akun, kata sandi, token, dan PIN di atas adalah data demo. Ganti sebelum dipakai di sekolah. Berkas seed `server/data/accounts.json` masih memuat kata sandi dalam bentuk teks biasa untuk keperluan seeding; setelah DB dibuat, kata sandi disimpan sebagai hash scrypt.

## Alur demo

1. Masuk sebagai `2025001` / `bppi123`.
2. Buka **Simulasi Ujian Cepat**, isi token `DEMO`, setujui aturan, lalu mulai.
3. Jawab soal, coba pindah tab untuk melihat sirine dan overlay pelanggaran.
4. Setelah 3 pelanggaran, ujian terkunci. Masukkan PIN `246810` untuk membuka.
5. Kumpulkan jawaban. Nilai pilihan ganda dihitung server.
6. Gunakan **Ulangi simulasi** untuk mengulang ujian demo.
7. Masuk sebagai `dedi` / `guru123` untuk melihat monitoring dan rekap.
8. Masuk sebagai `admin` / `admin123` untuk melihat token, mengubah status ujian, dan mereset data demo.

Reset data demo oleh admin menghapus **semua sesi ujian dan pelanggaran**, tetapi mempertahankan akun, ujian, bank soal, pengaturan PIN, dan audit log. Reset hanya boleh dilakukan saat tidak ada ujian berlangsung.

`npm run smoke` membuat database PostgreSQL sementara `bppi_smoke_*` di server yang sama, menjalankan pengujian pada port `3101`, lalu menghapus database tersebut. Database `ujian_bppi` tidak disentuh.

## API utama

| Metode dan jalur | Akses | Fungsi |
| --- | --- | --- |
| `GET /api/health`, `/api/time` | publik | Status server dan waktu server. |
| `GET /api/demo-accounts` | publik, hanya demo | Satu akun contoh per peran. |
| `POST /api/auth/login`, `/api/auth/logout` | publik | Masuk/keluar; sesi lewat cookie HttpOnly. |
| `GET /api/auth/me` | sesi | Profil sesi aktif. |
| `GET /api/exams`, `/api/exams/:id` | siswa | Daftar dan detail ujian tanpa kunci jawaban. |
| `POST /api/exams/:id/start` | siswa | Validasi token dan buat sesi ujian di server. |
| `GET /api/attempts/:key` | pemilik/staf | Bundle sesi, soal, dan waktu. |
| `PATCH /api/attempts/:key` | siswa | Autosave jawaban, ragu-ragu, dan posisi soal. |
| `POST /api/attempts/:key/violations` | siswa | Catat pelanggaran dan kunci bila batas tercapai. |
| `POST /api/attempts/:key/submit` | siswa | Kumpulkan dan nilai otomatis. |
| `POST /api/attempts/:key/unlock` | siswa + PIN | Buka kunci sesi. |
| `POST /api/attempts/:key/reset-demo` | siswa | Hapus sesi ujian demo yang sudah dikumpulkan. |
| `GET /api/results` | siswa | Hasil milik sendiri. |
| `GET /api/staff/overview`, `/exams`, `/attempts`, `/attempts/:key` | guru/admin | Monitoring, detail, dan kunci jawaban untuk staf. |
| `POST /api/staff/attempts/:key/unlock`, `/submit` | guru/admin | Buka kunci atau kumpulkan paksa. |
| `GET /api/staff/results`, `/results.csv` | guru/admin | Rekap dan unduhan CSV. |
| `GET /api/admin/overview`, `/users`, `/exams` | admin | Administrasi sistem. |
| `PATCH /api/admin/exams/:id` | admin | Ubah token/status ujian. |
| `POST /api/admin/reset-demo` | admin | Hapus seluruh sesi dan pelanggaran. |

## Model keamanan

- **Sesi**: token acak 256-bit dikirim sebagai cookie `HttpOnly`, `SameSite=Lax`, `Path=/`, dan `Secure` di produksi. Yang disimpan di DB hanya hash token. Masa berlaku 8 jam; maksimal 8 sesi aktif per pengguna.
- **Kata sandi**: scrypt dengan salt acak. PIN pengawas juga disimpan sebagai hash.
- **Otorisasi**: route siswa, guru/admin, dan admin dipisah. Siswa hanya dapat mengakses sesi miliknya; guru tidak dapat membuka panel admin.
- **CSRF/origin**: permintaan non-GET dengan `Origin` yang berbeda dari host dan tidak ada di allowlist akan ditolak `403`.
- **Header**: Helmet dengan CSP, `frame-ancestors 'none'`, `object-src 'none'`, dan referrer `same-origin`.
- **Batas masukan**: body JSON maksimal 64 KB.
- **Rate limit**: login 12 percobaan/5 menit per IP+username (40/5 menit per IP), mulai ujian 15/menit, buka kunci 8/5 menit, lapor pelanggaran 30/menit.
- **Waktu dan nilai**: deadline, jawaban, pelanggaran, dan skor ditetapkan server. Server juga menyapu sesi kedaluwarsa setiap 30 detik dan mengumpulkannya otomatis.
- **Audit**: login, mulai ujian, perubahan jawaban penting, pelanggaran, buka kunci, pengumpulan, reset, dan perubahan admin dicatat di tabel `audit_log`.
- **Kunci jawaban**: hanya dikirim ke route staf tertentu; bundle siswa disanitasi.

Pengawasan berbasis browser adalah alat **deteksi dan pencatatan**, bukan pencegahan absolut. Siswa yang menguasai perangkat masih dapat memanipulasi klien, memakai perangkat lain, atau mematikan suara perangkat. Kebijakan sekolah dan pengawasan manusia tetap diperlukan.

## Cadangan dan pemulihan

PostgreSQL memungkinkan cadangan konsisten tanpa menghentikan server. Contoh di PowerShell (sesuaikan path dan kredensial):

```powershell
$env:PGPASSWORD = "0808"
& "C:\Program Files\PostgreSQL\18\bin\pg_dump.exe" -h localhost -U postgres -Fc -f "C:\backup\ujian_bppi.dump" ujian_bppi
```

Pulihkan ke database baru, lalu arahkan `DATABASE_URL` ke database tersebut:

```powershell
& "C:\Program Files\PostgreSQL\18\bin\createdb.exe" -h localhost -U postgres -E UTF8 ujian_bppi_restore
& "C:\Program Files\PostgreSQL\18\bin\pg_restore.exe" -h localhost -U postgres -d ujian_bppi_restore "C:\backup\ujian_bppi.dump"
```

1. Jadwalkan `pg_dump` ke penyimpanan terpisah dari server database.
2. Simpan juga berkas seed di `server/data/*.json` dan berkas `.env` di tempat aman.
3. Uji pemulihan di lingkungan terpisah: restore dump, jalankan server dengan `DATABASE_URL` hasil restore, lalu periksa `/api/health` dan beberapa akun.
4. Jangan menaruh dump di dalam folder publik aplikasi.

## Batasan yang diketahui

- **Volume perangkat tidak dapat dikunci web app.** Sirine memakai gain aplikasi tetap dan tidak memiliki tombol bisukan di halaman, tetapi tombol volume, mute perangkat, dan pengaturan sistem tetap berlaku. Pastikan volume perangkat aktif sebelum ujian; ini didokumentasikan juga pada halaman persiapan.
- Alarm membutuhkan interaksi pengguna pertama (mulai ujian) agar browser mengizinkan audio.
- Mode layar penuh bergantung pada Fullscreen API. Safari iOS dan sebagian browser seluler tidak mendukungnya dengan baik.
- Ujian offline tetap mengantre, tetapi waktu tetap berjalan dan server dapat mengumpulkan otomatis saat deadline lewat. Offline tidak menambah waktu.
- Penilaian esai belum memiliki antarmuka khusus guru; hasil esai ditandai menunggu penilaian.
- Belum ada antarmuka untuk membuat/mengubah pengguna, mengganti kata sandi, atau memutar PIN pengawas. Untuk produksi, siapkan akun dan PIN melalui seed/DB sebelum ujian, lalu ganti kredensial demo.
- `BPPI_DEMO=false` hanya menyembunyikan akun demo dari endpoint. Hapus/ubah ujian simulasi dan akun demo di database bila benar-benar akan dipakai resmi.
- PostgreSQL memungkinkan beberapa instance server berbagi data, tetapi rate limiter masih disimpan di memori per proses. Konfigurasi yang diuji adalah satu instance server; gunakan load balancer dengan sticky session atau penyesuaian rate limiter bila ingin banyak instance.
- Verifikasi kamera/wajah **belum diaktifkan** dan menunggu persetujuan sekolah serta orang tua terkait privasi.

## Struktur proyek

```text
server/
  app.mjs           route API, keamanan, penyajian dist
  attempts.mjs      siklus sesi, pelanggaran, skor, auto-submit, reset demo
  db.mjs            skema PostgreSQL, seed, mapper, pool, dan transaksi
  security.mjs      hash kata sandi/PIN, token, rate limiter
  data/             seed akun, ujian, dan soal
scripts/
  dev.mjs           server + Vite
  smoke-api.mjs     23 pemeriksaan API dengan DB sementara
src/
  components/       UI, branding, layout, tema
  features/
    auth/           login
    exam/           daftar, persiapan, ruang ujian, hasil
    proctor/        anti-cheat, overlay, layar penuh, kunci PIN
    staff/          monitoring dan rekap guru
    admin/          panel admin
  store/            auth, ujian, pengaturan (Zustand)
  routes/           guard per peran
public/images/      logo resmi dan favicon
dist/               hasil build produksi
```

## Pemeriksaan sebelum dipakai sekolah

1. Ganti semua akun demo, kata sandi, token ujian, dan PIN pengawas.
2. Set `BPPI_DEMO=false`, hapus ujian simulasi, dan pastikan token hanya diberikan pengawas.
3. Jalankan di balik HTTPS dan uji login dari perangkat siswa.
4. Siapkan cadangan terjadwal serta uji pemulihan.
5. Uji seluruh alur di lab: login, mulai, autosave, offline, pelanggaran, kunci PIN, submit, monitoring guru, CSV, dan reset.
6. Siapkan SOP pengawas untuk membuka kunci dan mengumpulkan paksa.
7. Sampaikan batas volume perangkat dan minta siswa menaikkan volume sebelum ujian.
