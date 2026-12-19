# CLAUDE.md — CAT SKD CPNS 2026 (Vanilla PWA)

Dokumen ini adalah panduan teknis dan kontekstual untuk mengembangkan aplikasi **CAT SKD CPNS 2026 — Karier ASN RPG** secara bertahap tanpa merusak fitur yang sudah berjalan.

---

## 1. Gambaran Umum & Arsitektur Proyek

Aplikasi ini adalah **Progressive Web App (PWA) murni tanpa build tools** (Vanilla HTML, CSS, JavaScript) dengan pola modul IIFE pada namespace global `window.SKD*`.

### Peta File Utama

* `index.html` — Struktur 3 tampilan utama (`lobbyView`, `examView`, `resultView`) dan 2 modal (`settingsModal`, `historyModal`).
* `style.css` — Desain responsif *light/dark mode* menggunakan CSS Variables (`data-theme`).
* `manifest.json` & `sw.js` — Konfigurasi PWA *installable* dan *Service Worker* (Network-First untuk aset lokal, tanpa intersep API Gemini/Firebase).
* `js/data.js` (`window.SKDData`) — Bank soal bawaan, manajemen `localStorage`, *Mistake Drill*, *Auto-Save* sesi, preferensi, serta *Backup/Restore* JSON.
* `js/ai-service.js` (`window.SKDAI`) — Integrasi Gemini API (generate 15 soal, rumus tanpa bocor jawaban, spoiler halus, dan *Tanya Mentor AI*).
* `js/helper.js` (`window.SKDHelper`) — *Stopwatch* per soal (target ≤54 detik), sorot kata kunci/jebakan, eliminasi 50:50, coret manual, kalkulator mini, catatan teks, dan papan coretan pena berbasis `<canvas>`.
* `js/cloud-sync.js` (`window.SKDCloud`) — Autentikasi Google & sinkronisasi Firestore lintas perangkat.
* `js/app.js` — Pengendali utama alur ujian, acak soal & opsi, proyeksi skor skala 550, grafik tren SVG, dan *event binding*.

---

## 2. Aturan Wajib Pengembangan (Constraints)

1. **Tetap Vanilla & Ringan:** Jangan menambahkan framework (React, Vue, Tailwind CLI, Webpack/Vite). Pertahankan arsitektur HTML/CSS/JS murni agar tetap bisa dijalankan langsung dan ringan di HP.
2. **Jaga Namespace & Kompatibilitas Data:**
   * Pertahankan pola `window.SKDData`, `window.SKDAI`, `window.SKDHelper`, `window.SKDCloud`.
   * Jangan ubah nama *key* `localStorage` di `js/data.js` agar progres XP, riwayat, dan bank soal pengguna lama tidak hilang.
3. **Update Service Worker:** Setiap kali menambah file JS/CSS/JSON baru, **wajib** daftarkan ke `CORE_ASSETS` dan naikkan versi `CACHE_NAME` di `sw.js`.
4. **Anti-Spoiler di Mode Ujian:** Saat `activeSimMode === 'CAT'`, seluruh asisten pengerjaan (`helper.js`) harus tetap terkunci dan nilai baru dibuka setelah ujian selesai.
5. **Keamanan & Sanitasi:** Selalu gunakan `Data.escapeHtml()` saat merender teks soal/opsi/input pengguna ke DOM.

---

## 3. Spesifikasi Kisi-Kisi SKD CPNS 2026

Seluruh bank soal statis maupun *prompt* generator AI wajib mematuhi aturan berikut:

* **Struktur Paket Penuh BKN:** 110 soal, durasi 100 menit (130 menit disabilitas sensorik netra), skor maksimal 550.
  * **TWK (30 soal):** Benar +5, Salah 0 (Maks 150).
  * **TIU (35 soal):** Benar +5, Salah 0 (Maks 175).
  * **TKP (45 soal):** Skala 1–5 per opsi (Maks 225).
* **Nilai Ambang Batas:**
  * Umum: TWK ≥ 65, TIU ≥ 80, TKP ≥ 166.
  * Cum Laude & Diaspora: Total ≥ 311, TIU ≥ 85.
  * Disabilitas & Papua: Total ≥ 286, TIU ≥ 60.

### Materi Wajib 2026

* **TWK (Analisis Kasus / HOTS, bukan hafalan):**
  1. Nasionalisme
  2. Integritas
  3. Bela Negara
  4. Empat Konsensus Kebangsaan (Pancasila, UUD 1945, NKRI, Bhinneka Tunggal Ika)
  5. Bahasa Indonesia (kebahasaan & kemampuan berbahasa)
* **TIU (Perubahan Besar 2026):**
  * **Verbal:** Silogisme (perluasan premis tanpa asumsi tambahan), Penalaran Analitis (syarat & batasan), **Penalaran Induktif \[BARU\]** (pola, tren, generalisasi). *(Catatan: Analogi verbal DIHAPUS)*.
  * **Numerik:** Berhitung, Deret Angka, Perbandingan Kuantitatif (**2 atau 3 data**), Soal Cerita.
  * **Figural:** Analogi Gambar, Serial Gambar, **Penalaran Matriks 3×3 \[BARU\]**. *(Catatan: Ketidaksamaan figural DIHAPUS)*.
* **TKP (6 Aspek Lengkap):**
  1. Pelayanan Publik
  2. Jejaring Kerja
  3. Sosial Budaya *(wajib ada — hubungan sosial positif & komunitas harmonis)*
  4. Adaptasi terhadap Perkembangan TIK
  5. Profesionalisme
  6. Anti Radikalisme

### Standar Kualitas Pengecoh (Ala Try Out BKN)

* Pada TWK dan TKP, hindari opsi yang terlihat jelas negatif atau absurd. Semua opsi harus terdengar positif/masuk akal, dengan pembeda pada ketepatan peran, aksi nyata vs pasif, solusi sistemik vs imbauan, dan kepatuhan pada SOP/konstitusi.
* Distribusi posisi kunci jawaban (A–E) pada bank soal statis harus acak (tidak boleh semua kunci TKP berurutan A=5 sampai E=1).

---

## 4. Bug Kritis yang Harus Diselesaikan Pertama

1. **`initCloudSyncUI()` belum terdefinisi di `js/app.js`:** Dipanggil di dalam `init()` sebelum `bindEvents()`. Wajib diimplementasikan untuk menghubungkan tombol `#btnGoogleSignIn`, `#btnCloudPull`, `#btnCloudPush`, `#btnGoogleSignOut`, serta status `#cloudSyncStatusBadge` dan `#cloudAccountDesc` ke `window.SKDCloud`.
2. **Deserialisasi `matrixData` pasca Cloud Sync:** `cloud-sync.js` mengubah *nested array* `matrixData` menjadi string JSON agar valid di Firestore. Fungsi `restoreFromBackupJson()` di `js/data.js` (dan `normalizeQuestionList()`) wajib melakukan `JSON.parse()` kembali jika `typeof q.matrixData === 'string'`.
3. **Aspek TKP "Sosial Budaya" belum ada:** Tambahkan ke `DEFAULT_QUESTIONS` (`js/data.js`) dan ke *prompt* generator di `js/ai-service.js`.

---

## 5. Roadmap & Prompt Eksekusi Bertahap untuk Claude

Jalankan satu fase per sesi agar perubahan tetap bersih, teruji, dan mudah di-*review*.

### Fase 1 — Audit & Perbaikan Bug Kritis

> **Prompt:** Baca `CLAUDE.md`, `js/app.js`, `js/cloud-sync.js`, `js/data.js`, dan `js/ai-service.js`. Kerjakan Fase 1:
>
> 1. Implementasikan `initCloudSyncUI()` di `js/app.js` agar seluruh tombol Cloud Sync Google di `settingsModal` berfungsi penuh dan memperbarui UI saat *pull/push* selesai.
> 2. Perbaiki deserialisasi `matrixData` di `js/data.js` agar string JSON hasil sanitasi Firestore otomatis dikembalikan menjadi array 2D saat *restore*.
> 3. Tambahkan aspek TKP **Sosial Budaya** ke `js/ai-service.js` dan acak urutan skor opsi pada soal TKP bawaan di `js/data.js` agar tidak berurutan A=5..E=1.
> 4. Verifikasi tidak ada `ReferenceError` atau *console error* saat aplikasi dimuat.

### Fase 2 — Upgrade Mesin Soal (Tabel Data + SVG Figural Asli)

> **Prompt:** Baca `CLAUDE.md`, `index.html`, `js/app.js`, `js/data.js`, dan `sw.js`. Kerjakan Fase 2:
>
> 1. Buat modul baru `js/figural-svg.js` (`window.SKDFigural`) yang merender soal figural **Analogi**, **Serial**, dan **Matriks 3×3** dalam bentuk grafis SVG asli (bentuk geometris, rotasi, arsiran/warna, jumlah titik/panah) berdasarkan spesifikasi JSON terstruktur.
> 2. Tambahkan dukungan properti opsional `tableData` (header + rows) dan `statements` (daftar pernyataan bernomor 1–6) di `renderQuestion()` dan `buildReviewCardHtml()` pada `js/app.js`, lengkap dengan styling responsif di `style.css`.
> 3. Perbarui soal `tiu-5` di `js/data.js` agar menggunakan render SVG Matriks 3×3 baru.
> 4. Daftarkan `js/figural-svg.js` di `index.html` dan `sw.js` (naikkan versi cache).

### Fase 3 — UI Pembahasan ala Try Out & Mode Drilling Sub-Materi

> **Prompt:** Baca `CLAUDE.md`, `index.html`, `style.css`, dan `js/app.js`. Kerjakan Fase 3:
>
> 1. Ubah tampilan `reviewList` di `resultView` menjadi *layout* 2 kolom seperti platform try out profesional: kolom kiri menampilkan 1 soal aktif lengkap dengan opsi berwarna (hijau = kunci, merah = salah pilih), pembahasan, trik BKN, dan *Tanya Mentor AI*; kolom kanan menampilkan **Daftar Nomor 1–110 berwarna** (hijau = maksimal, merah = salah/<5) dengan tombol navigasi Sebelumnya/Selanjutnya.
> 2. Tambahkan filter **Drilling per Sub-Materi** di Lobi (misalnya khusus Silogisme, Penalaran Induktif, Matriks 3×3, Empat Konsensus Kebangsaan, Adaptasi TIK, dll.) yang otomatis membaca daftar subtopik dari `questionBank`.

### Fase 4 — Paket Penuh 110 Soal & Skrip Validasi Bank Soal

> **Prompt:** Baca `CLAUDE.md`, `js/data.js`, dan `js/ai-service.js`. Kerjakan Fase 4:
>
> 1. Tambahkan dukungan pemuatan paket soal statis eksternal dari folder `data/` (misalnya `data/paket-1.json`) melalui pemilih paket di Lobi agar bank soal 110 soal tidak membebani ukuran `js/data.js`.
> 2. Perbarui *prompt* di `js/ai-service.js` agar menghasilkan pengecoh ketat setara HOTS BKN 2026 (mencakup seluruh sub-materi TWK, TIU termasuk berhitung cepat/deret/analitis/induktif/kuantitatif 2–3 data, dan seluruh 6 aspek TKP).
> 3. Buat skrip validasi ringan `scripts/validate-bank.js` (Node.js) untuk mengecek file JSON paket soal: memastikan jumlah soal tepat (30 TWK, 35 TIU, 45 TKP), setiap soal memiliki 5 opsi, skor valid (TWK/TIU satu opsi 5; TKP unik 1–5), tidak ada duplikat pertanyaan, dan distribusi kunci jawaban A–E seimbang.