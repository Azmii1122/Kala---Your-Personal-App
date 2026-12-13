# Product Requirements Document (PRD)
## Kala — Local-First Personal Management PWA

| Metadata | Detail |
| :--- | :--- |
| **Nama Produk** | Kala |
| **Versi Dokumen** | 1.0 (MVP) |
| **Tanggal** | 13 Desember 2026 |
| **Platform Target** | Progressive Web App (PWA) — Mobile-First |
| **Perangkat Utama** | iPhone 13 (iOS Safari PWA, viewport `390 × 844 px`) |
| **Arsitektur Data** | 100% Local-First (IndexedDB di perangkat pengguna) |

---

## 1. Latar Belakang & Tujuan Produk
**Kala** adalah aplikasi manajemen waktu dan tugas personal yang dirancang untuk berjalan cepat, bebas distraksi, dan menjaga privasi pengguna dengan menyimpan seluruh data secara lokal di HP tanpa ketergantungan pada database cloud.

**Tujuan Utama:**
1. Memisahkan secara jelas antara **Jadwal Rutin (Looping)** seperti kelas/agenda mingguan dengan **Prioritas (Non-Looping)** seperti tugas ber-deadline dan catatan harian.
2. Memberikan visibilitas instan terhadap jadwal terdekat hari ini melalui mekanisme *auto-snap horizontal carousel*.
3. Menyediakan gambaran kepadatan jadwal bulanan dalam satu tampilan kalender minimalis.

---

## 2. Ruang Lingkup Rilis (Release Scope)

### v1.0 — MVP (Fokus Implementasi Saat Ini)
*   **Tab Today:** Jadwal Hari Ini (*Auto-Snap Carousel*), daftar Prioritas (Progress Bar & warna urgensi), dan Catatan Harian (*Auto-Delete* + *Undo Toast*).
*   **Tab Rutin:** Manajemen jadwal mingguan berulang (*CRUD* + fitur *Skip* tanggal tertentu).
*   **Tab Calendar:** Kalender bulanan dengan *Density Heatmap* dan detail agenda per tanggal.
*   **Quick Add:** *Bottom Sheet* untuk input cepat dengan validasi ketat.
*   **Settings:** *Backup & Restore* via Export/Import JSON serta panduan instalasi PWA di iOS.
*   **PWA Core:** Dukungan offline penuh, `manifest.json`, dan pembaruan otomatis (*autoUpdate*).

### Roadmap Selanjutnya (Di Luar Scope v1.0)
*   **v1.1:** Habit Tracker (Streak harian) dan Mode Fokus (*Desk Timer* berbasis timestamp + *Screen Wake Lock API*).
*   **v1.2:** Notifikasi *Morning Briefing* harian di iOS menggunakan arsitektur *Daily Ping* (Serverless Cron + Web Push + pembacaan IndexedDB di Service Worker).

---

## 3. Arsitektur & Standar Teknis

### 3.1 Tech Stack
*   **Frontend:** React (Vite), TypeScript, Tailwind CSS
*   **Ikon:** `lucide-react`
*   **Database Lokal:** IndexedDB menggunakan `dexie` dan `dexie-react-hooks`
*   **PWA:** `vite-plugin-pwa` dengan strategi `registerType: 'autoUpdate'`

### 3.2 Aturan Kritis (Wajib Dipatuhi)
1.  **Standar Tanggal Lokal:** Seluruh tanggal wajib disimpan dan dibandingkan sebagai string tanggal lokal murni (`YYYY-MM-DD`). **Dilarang** menggunakan `new Date().toISOString()` untuk menghindari pergeseran tanggal akibat perbedaan zona waktu UTC.
2.  **Kompatibilitas iOS Safari (iPhone 13):**
    *   Menggunakan `viewport-fit=cover` dan `apple-mobile-web-app-status-bar-style="black-translucent"`.
    *   Header dan *bottom navigation* wajib menerapkan `env(safe-area-inset-top)` dan `env(safe-area-inset-bottom)`.
    *   Seluruh `<input>`, `<select>`, dan `<textarea>` wajib berukuran minimal `16px` (`text-base`) untuk mencegah *auto-zoom* pada iOS Safari.
    *   Tinggi minimal area sentuh (*touch target*) adalah `44px`.

---

## 4. Skema Database Lokal (IndexedDB)

### 4.1 Tabel `recurring_schedules`
Menyimpan jadwal rutin mingguan (misalnya kelas, rapat rutin, olahraga).

| Field | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `number` (PK, Auto) | ID unik jadwal |
| `title` | `string` | Nama jadwal (wajib diisi) |
| `dayOfWeek` | `number` (`0–6`) | Hari dalam seminggu (`0` = Minggu, `6` = Sabtu) |
| `startTime` | `string` (`HH:mm`) | Jam mulai |
| `endTime` | `string` (`HH:mm`) | Jam selesai (wajib > `startTime`) |
| `location` | `string?` | Lokasi atau catatan singkat (opsional) |
| `skippedDates` | `string[]` | Daftar tanggal (`YYYY-MM-DD`) saat jadwal diliburkan |

### 4.2 Tabel `priorities`
Menyimpan tugas ber-deadline dan catatan harian yang tidak berulang.

| Field | Tipe | Keterangan |
| :--- | :--- | :--- |
| `id` | `number` (PK, Auto) | ID unik item |
| `title` | `string` | Judul tugas atau isi catatan (wajib diisi) |
| `type` | `'task' \| 'note'` | Pembeda antara tugas (dengan progress) atau catatan cepat |
| `dueDate` | `string` (`YYYY-MM-DD`) | Tanggal target/deadline (wajib diisi) |
| `dueTime` | `string \| null` | Jam target (`HH:mm`), boleh kosong (`null`) |
| `progress` | `number` (`0–100`) | Persentase pengerjaan (khusus `task`) |
| `isCompleted` | `boolean` | Status penyelesaian |

### 4.3 Tabel `settings`
| Field | Tipe | Keterangan |
| :--- | :--- | :--- |
| `key` | `string` (PK) | Nama kunci pengaturan |
| `value` | `any` | Nilai preferensi pengguna |

---

## 5. Spesifikasi Fungsional

### 5.1 Navigasi Utama
*   *Fixed Bottom Navigation Bar* dengan 3 tab utama: **Today**, **Rutin**, **Calendar**.
*   1 tombol *Floating Action Button* (`+`) untuk membuka *Quick Add Bottom Sheet*.

### 5.2 Tab Today (Layar Utama)
*   **Header:** Menampilkan tanggal hari ini (format lokal Indonesia), ringkasan jumlah agenda & deadline H-1, serta tombol ikon Pengaturan (kanan atas).
*   **iOS Install Banner:** Jika dibuka di browser Safari biasa (bukan mode *standalone* PWA), tampilkan banner singkat yang dapat ditutup berisi instruksi *"Share > Add to Home Screen"*.
*   **Section 1 — Jadwal Hari Ini (*Horizontal Snap Carousel*):**
    *   Menampilkan jadwal dari `recurring_schedules` sesuai hari ini yang tidak termasuk dalam `skippedDates`, diurutkan dari `startTime` paling awal.
    *   Menggunakan `scroll-snap-type: x mandatory` dengan lebar kartu ~85% agar kartu berikutnya sedikit terlihat (*peeking*).
    *   Menampilkan status waktu dinamis (*real-time* per menit):
        *   *Akan datang:* Badge hitung mundur (contoh: `"30 menit lagi"`, `"2 jam 15 menit lagi"`).
        *   *Sedang berlangsung:* Badge `"Sedang berlangsung"`.
        *   *Sudah lewat:* Kartu diredupkan (*opacity* ~60%) dengan label `"Selesai"`.
    *   **Auto-Snap UX:** Saat halaman dimuat atau aplikasi dibuka kembali (`visibilitychange`), carousel otomatis bergulir ke jadwal pertama yang `endTime`-nya lebih besar dari jam sekarang. Pengguna tetap dapat menggeser ke kiri untuk melihat jadwal yang sudah lewat.
    *   **Aksi Kartu:** Menu tiga titik dengan opsi *"Liburkan hari ini"* (menambahkan tanggal hari ini ke `skippedDates`), Edit, dan Hapus.
*   **Section 2 — Prioritas (Non-Looping):**
    *   Menampilkan daftar `priorities` diurutkan berdasarkan `dueDate` terdekat.
    *   **Indikator Urgensi (Garis Kiri 3px):**
        *   H-1 / Hari ini / Terlambat: Merah Redup (`#C45C5C`)
        *   H-2 s.d. H-3: Kuning Ochre (`#C7A052`)
        *   H-4 s.d. H-7: Hijau Sage (`#5E9E76`)
    *   **Waktu Fleksibel:** Jika `dueTime` kosong, tampilkan tanggal dan H-X saja; jika diisi, tampilkan tanggal, jam, dan H-X.
    *   **Tugas (`task`):** Dilengkapi slider *progress bar* interaktif (`0%–100%`) yang langsung tersimpan ke IndexedDB.
    *   **Catatan (`note`):** Dilengkapi checkbox bulat. Saat dicentang, catatan langsung dihapus dari IndexedDB dan memunculkan *Undo Toast* selama 3 detik (*"Catatan dihapus — Batal"*).

### 5.3 Tab Rutin (Manajemen Jadwal Mingguan)
*   Selector 7 hari horizontal (`Sen` – `Min`) dengan indikator titik kecil (`#8FA893`) pada hari yang memiliki jadwal.
*   Menampilkan seluruh jadwal rutin pada hari terpilih secara kronologis (jam mulai – jam selesai, judul, lokasi).
*   Menyediakan aksi Edit, Hapus, dan *"Skip tanggal tertentu"* (serta melihat/membatalkan tanggal yang di-*skip*).

### 5.4 Tab Calendar (Kepadatan Bulanan)
*   Grid bulanan (Senin–Minggu) dengan tombol navigasi bulan sebelumnya/berikutnya.
*   **Density Heatmap:** Menghitung total `(jadwal rutin aktif - skippedDates) + prioritas` pada setiap tanggal, divisualisasikan dengan opasitas warna `#8FA893`:
    *   `0 item`: Transparan
    *   `1–2 item`: 20% opacity
    *   `3–4 item`: 45% opacity
    *   `5+ item`: 75% opacity
*   **Indikator Deadline:** Titik kecil berwarna `#C45C5C` atau `#C7A052` di bagian bawah sel tanggal yang memiliki tugas non-looping.
*   **Detail Harian:** Mengetuk tanggal mana saja akan menampilkan daftar gabungan Jadwal Rutin dan Prioritas pada tanggal tersebut di bawah kalender.

### 5.5 Quick Add & Edit (Bottom Sheet)
*   Menggunakan *Segmented Control* untuk memilih mode: **Prioritas** atau **Jadwal Looping**.
*   **Validasi Input Wajib:**
    *   Judul tidak boleh kosong atau hanya berisi spasi.
    *   Mode *Jadwal Looping*: Hari, jam mulai, dan jam selesai wajib diisi; `endTime` **wajib lebih besar** dari `startTime` (dalam hari yang sama). Tampilkan pesan error inline jika tidak valid.
    *   Mode *Prioritas*: `dueDate` wajib diisi; `dueTime` opsional; pilihan tipe (`Tugas` vs `Catatan Harian`).

### 5.6 Settings Modal
*   **Export JSON:** Mengunduh seluruh isi IndexedDB menjadi file `kala-backup-YYYY-MM-DD.json`.
*   **Import JSON:** Mengunggah file `.json` untuk memulihkan data, dengan validasi skema terlebih dahulu sebelum menimpa data lokal.

---

## 6. Design System (Deep Olive Minimalist)

*   **Prinsip Visual:** Strictly flat, solid matte, garis batas tegas `1px solid`. **Tanpa** *glassmorphism*, *backdrop-blur*, *drop shadow*, maupun gradasi neon.
*   **Tipografi:** `Inter` atau `Plus Jakarta Sans`, wajib menggunakan `tabular-nums` untuk seluruh angka jam, rentang waktu, dan hitung mundur.

| Peran | Hex Code | Penggunaan |
| :--- | :--- | :--- |
| **Background** | `#141715` | Latar belakang utama & status bar |
| **Surface / Card** | `#1D221F` | Kartu jadwal, prioritas, bottom sheet |
| **Border** | `#2C332E` | Garis tepi kartu, divider, input |
| **Primary Text** | `#E3E7E4` | Judul, jam mulai, teks utama |
| **Secondary Text** | `#8B948D` | Subtitle, jam selesai, label tab non-aktif |
| **Primary Accent** | `#8FA893` | Tab aktif, tombol utama (`+`, Simpan), progress bar, heatmap |
| **Urgent (H-1)** | `#C45C5C` | Indikator deadline H-1 / hari ini / terlambat |
| **Warning (H-3)** | `#C7A052` | Indikator deadline H-2 s.d. H-3 |
| **Safe (H-7)** | `#5E9E76` | Indikator deadline H-4 s.d. H-7 |

---

## 7. Kriteria Penerimaan (Acceptance Criteria v1.0)
*   [ ] Aplikasi dapat di-install ke Home Screen iPhone 13 via Safari dan berjalan dalam mode *standalone* tanpa error *safe-area*.
*   [ ] Seluruh data tetap tersimpan dan dapat diakses saat perangkat dalam mode pesawat (offline).
*   [ ] *Auto-snap carousel* di tab Today otomatis fokus ke jadwal terdekat yang sedang/akan berlangsung saat aplikasi dibuka kembali.
*   [ ] Validasi form menolak jadwal dengan `endTime <= startTime` dan judul kosong.
*   [ ] Fitur *Undo Toast* pada penghapusan catatan harian berfungsi mengembalikan data jika ditekan dalam 3 detik.
*   [ ] Export dan Import JSON berhasil mencadangkan serta memulihkan data tanpa merusak struktur tabel.