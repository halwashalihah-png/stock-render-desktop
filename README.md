# StockRender 4K Studio

Aplikasi desktop portabel untuk melakukan **batch render** file `.html` maupun arsip `.zip` menjadi video **MP4 standar Adobe Stock** (minimal resolusi 4K, **60 fps CFR**, H.264 High@L5.2, `yuv420p`), lengkap dengan output **HTML Report Gallery** (`render-report.html`) dan **ZIP Bundle** (`StockRender-Batch-*.zip`).

## Fitur Utama
- **Batch Input**: Drag & drop atau pilih banyak file `.html` / `.zip` / folder sekaligus.
- **Deterministic 60fps Capture**: Menggunakan virtual-time stepping (`requestAnimationFrame`, `performance.now()`, `Date.now()`, `setTimeout`, dan CSS/Web Animations API) sehingga tidak ada frame yang terlewat (*dropped frames*) saat merender animasi 4K 60fps.
- **Preset Aspect Ratio & Resolusi Minimal 4K**:
  - `16:9` — 4K UHD Landscape (`3840 × 2160`)
  - `16:9` — DCI 4K Cinema (`4096 × 2160`)
  - `9:16` — 4K Vertical / Portrait (`2160 × 3840`)
  - `1:1` — 4K Square (`2160 × 2160`) & Ultra 4K Square (`3840 × 3840`)
  - `4:5` — 4K Portrait Social (`3072 × 3840`)
  - `4:3` — 4K Classic (`3840 × 2880`)
  - `21:9` — 4K Ultrawide (`3840 × 1646`)
  - `Custom` (dengan validasi otomatis standar 4K & dimensi genap)
- **Output Lengkap**:
  - `.mp4` standar Adobe Stock (`libx264`, `-profile:v high`, `-level:v 5.2`, `-pix_fmt yuv420p`, `-r 60`, `-vsync cfr`, `-movflags +faststart`)
  - `render-report.html` — galeri preview video & status kepatuhan Adobe Stock
  - `StockRender-Batch-*.zip` — arsip ZIP siap distribusi berisi seluruh MP4, HTML report, dan `manifest.json`

## Cara Pakai di Laptop Windows Lain
1. Salin file portabel **`dist/StockRender-4K-Studio-Portable-1.0.0.exe`** ke laptop Windows tujuan (tidak perlu instalasi, sudah termasuk Chromium & `ffmpeg.exe`).
2. Jalankan `.exe` tersebut.
3. Masukkan file `.html` / `.zip` ke dalam antrean, pilih Aspect Ratio & durasi, lalu klik **Start Batch Render**.

## Build Ulang dari Source
```bash
npm install
npm run build:win
```
