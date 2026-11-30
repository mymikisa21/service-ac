# Buku Service AC – Kaos Polos Jaya

Program untuk mencatat AC di setiap lokasi (Kedinding, Pakuwon City, Pucang, Wiyung, Sidoarjo),
riwayat service, dan **pengingat bersihkan AC** (bisa diatur 1, 2, 3 atau 6 bulan sekali).
Berjalan di Cloudflare (Pages + D1), bisa dibuka di HP dan laptop, dan bisa dipasang di HP seperti aplikasi.

## Panduan singkat untuk pemakai

1. Buka alamat program, lalu login dengan email kantor. Kode masuk dikirim ke email itu.
2. **Beranda**: pilih lokasi di baris atas atau *Semua lokasi*.
   - Kotak kuning **Pengingat bersihkan AC** muncul bila ada AC yang lewat jadwal (merah) atau jatuh tempo dalam 14 hari (kuning).
   - Selesai membersihkan, tekan **Sudah dibersihkan hari ini**. Jadwal berikutnya otomatis mundur.
3. **Catat service** (tombol hijau): pilih AC, tindakan, tanggal, teknisi, sisa freon (psi, boleh kosong), biaya, catatan, lalu **Simpan**.
4. **Daftar AC**: cari AC, lalu ketuk kartunya untuk melihat seluruh riwayat AC itu.
5. **Riwayat**: saring per AC atau per bulan. **Unduh Excel (CSV)** untuk laporan atau cadangan.

**Pasang di HP:** buka program di Chrome (Android), ketuk menu ⋮ lalu **Tambahkan ke layar utama** atau **Instal aplikasi**.
Di iPhone, buka di Safari, ketuk Bagikan lalu **Add to Home Screen**.

### Aturan jadwal bersihkan
- Per AC bisa diatur dibersihkan tiap 1, 2, 3 atau 6 bulan (bawaan 3 bulan).
- Jadwal berikutnya = tanggal **Pasang** atau **Bersihkan / cuci AC** terakhir + jadwal bulan.
- Isi freon, perbaikan, ganti sparepart dan cek tidak mengubah jadwal bersihkan.
- **Bongkar** membuat AC tidak aktif (tidak diingatkan lagi).

### Hak akses
| Level | Siapa | Boleh |
|---|---|---|
| Karyawan | semua email yang diizinkan login | melihat, mencatat service, tandai sudah dibersihkan |
| Admin | email di `ADMIN_EMAILS` | + tambah/ubah AC, hapus catatan yang salah |
| Supervisor | email di `SUPERVISOR_EMAILS` | + hapus AC yang belum punya riwayat |

Server selalu memeriksa ulang hak akses. Tombol yang tidak boleh dipakai juga disembunyikan di tampilan.

## Struktur folder

```
public/            tampilan (HTML, CSS, JS) + PWA (manifest, service worker, ikon)
  logika.js        logika jadwal, validasi, rupiah, CSV — dipakai tampilan, API dan tes
functions/api/     pintu masuk Cloudflare Pages Functions untuk /api/*
src/api.js         API: baca/tulis data AC dan riwayat ke D1
src/auth.js        verifikasi login Cloudflare Access + level akses
migrations/        struktur database D1 + data awal dari Excel
test/              tes logika dan tes API (memakai SQLite tiruan D1)
```

## Cara install dan menjalankan di komputer

Butuh Node.js 22.5 atau lebih baru.

```bash
npm install
npm test                    # menjalankan semua tes
npm run db:migrate:lokal    # membuat database lokal
npm run dev                 # buka http://localhost:8788 (mode coba, login dilewati, level supervisor)
```

## Cara deploy ke Cloudflare (sekali saja)

1. **Buat database D1**
   ```bash
   npx wrangler login
   npx wrangler d1 create buku-service-ac
   ```
   Salin `database_id` yang muncul ke `wrangler.toml`, lalu buat tabelnya dan isi data awal:
   ```bash
   npm run db:migrate
   ```
2. **Hubungkan ke GitHub**: Cloudflare dashboard → *Workers & Pages* → *Create* → *Pages* → *Connect to Git* → pilih repo ini.
   - Build command: *(kosongkan)*
   - Build output directory: `public`
   Setiap ada perubahan di branch `main`, Cloudflare otomatis meng-upload versi baru.
3. **Sambungkan database**: proyek Pages → *Settings* → *Bindings* → *Add* → *D1 database*, nama variabel `DB`, pilih `buku-service-ac`.
   (Bila `wrangler.toml` sudah berisi `database_id`, langkah ini terisi otomatis.)
4. **Pasang login (Cloudflare Zero Trust → Access → Applications → Add → Self-hosted)**
   - Domain: alamat Pages Anda, misal `buku-service-ac.pages.dev` (tambahkan juga `*.buku-service-ac.pages.dev` agar alamat pratinjau ikut terkunci).
   - Policy: *Allow*, *Emails* → daftar email karyawan (atau *Emails ending in* `@domainkantor`).
   - Login method: *One-time PIN* (kode ke email, gratis sampai 50 pemakai).
   - Setelah dibuat, salin **Application Audience (AUD) Tag**.
5. **Isi variabel** di proyek Pages → *Settings* → *Variables and Secrets* (Production):
   | Nama | Contoh |
   |---|---|
   | `ACCESS_TEAM_DOMAIN` | `kaospolosjaya.cloudflareaccess.com` |
   | `ACCESS_AUD` | AUD Tag dari langkah 4 |
   | `SUPERVISOR_EMAILS` | `bos@contoh.com` |
   | `ADMIN_EMAILS` | `admin1@contoh.com, admin2@contoh.com` |
   Jangan pernah mengisi `DEV_MODE` di Cloudflare: itu hanya untuk coba di komputer sendiri.
6. Deploy ulang (*Deployments* → *Retry deployment*) lalu buka alamatnya.

## Cadangan data

- Dari program: menu **Riwayat → Unduh Excel (CSV)**.
- Dari komputer: `npx wrangler d1 export buku-service-ac --remote --output cadangan.sql`.
- Cloudflare D1 juga menyimpan riwayat 30 hari (*Time Travel*) untuk mengembalikan data bila terhapus.
