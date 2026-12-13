# Kala Push Worker (Cloudflare Workers + KV + Dual Cron)

Worker ini menjalankan arsitektur **Split Notification (Hybrid Local-First)** untuk Kala PWA di iOS Safari:

1. **Morning Briefing (`0 0 * * *` / 07:00 WIB):** Mengirim *Zero-Data Ping* `{ type: "MORNING_PING" }` ke perangkat. Service Worker di iPhone membaca IndexedDB lokal (`priorities` & `recurring_schedules`) dan menampilkan ringkasan maksimal 3 baris. **Data prioritas tidak pernah dikirim ke server.**
2. **Pengingat Rutinitas (`*/15 * * * *` / tiap 15 menit):** Mengecek `routines` tipis di Cloudflare KV (`id`, `title`, `dayOfWeek`, `startTime`, `skippedDates`) berdasarkan waktu WIB (`timezoneOffset`). Jika ada jadwal 1–15 menit lagi, Worker mengirim `{ type: "ROUTINE_REMINDER", title, startTime }`. Jika tidak ada, Worker diam.

---

## Cara Deploy (Gratis di Cloudflare Free Tier)

### 1. Masuk ke folder `worker` & install dependensi
```bash
cd worker
npm install
```

### 2. Generate VAPID Keys
```bash
npm run generate-vapid
```
Salin `VAPID_PUBLIC_KEY` dan `VAPID_PRIVATE_KEY` yang muncul.

### 3. Login Cloudflare & Buat Namespace KV
```bash
npx wrangler login
npx wrangler kv namespace create KALA_KV
```
Salin `id` KV yang muncul, lalu tempel ke `worker/wrangler.toml` menggantikan `REPLACE_WITH_YOUR_KV_NAMESPACE_ID`.

### 4. Simpan Secret VAPID di Cloudflare
```bash
npx wrangler secret put VAPID_PUBLIC_KEY
npx wrangler secret put VAPID_PRIVATE_KEY
```

### 5. Deploy Worker
```bash
npm run deploy
```

Setelah deploy, Anda akan mendapatkan URL seperti `https://kala-push-worker.<subdomain>.workers.dev`.
Masukkan URL tersebut di tab **Profile → Notifikasi → Konfigurasi Cloudflare Worker** (atau di `.env` frontend: `VITE_PUSH_WORKER_URL` dan `VITE_VAPID_PUBLIC_KEY`).
