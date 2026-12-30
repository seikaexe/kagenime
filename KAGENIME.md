# Kagenime 1.0.0 untuk Android

Kagenime memakai React, Tauri dan Rust untuk katalog anime, pemutar, unduhan serta pembaca manga dan novel. Masuk dengan Google diperlukan saat pemasangan pertama. Sesi perangkat tersimpan hingga 30 hari. Akun lokal tidak memerlukan server Kagenime

## Memasang aplikasi

| Paket | ID Android | Tujuan |
| --- | --- | --- |
| APK Debug | `com.kagenime.app.debug` | Pengembangan |
| APK Release | `com.kagenime.app` | Pemasangan langsung setelah signing |
| AAB Release | `com.kagenime.app` | Distribusi melalui Google Play atau bundletool |

1. Untuk pengujian, pasang APK Debug di samping aplikasi rilis. APK Release dan AAB dari GitHub belum ditandatangani. Simpan kunci rilis di luar repo dan ikuti [panduan signing](MOBILE_RELEASE.md) sebelum distribusi
2. Buka APK di perangkat dan konfirmasi pemasangan. Jika memakai ADB, jalankan `adb install -r Kagenime-1.0.0-release.apk`
3. Pertahankan instalasi lama hingga koleksi selesai dipindahkan. Ekspor cadangan JSON dari menu Data dan penyimpanan. Impor cadangan milikmu di Kagenime dan periksa hasilnya
4. ID aplikasi berbeda, sehingga berkas video, gambar offline, sesi dan data privat instalasi lama tidak berpindah otomatis. Unduh ulang media yang diperlukan. Jangan hapus data lama sebelum memeriksa hasil impor

## Masuk dan memakai aplikasi

Pilih ID atau EN. Geser ke atas dua kali untuk berpindah dari sambutan ke informasi lalu masuk. Di bagian bawah layar ketiga, ketuk **Lanjutkan dengan Google** lalu pilih akun Android. Pengguna tidak perlu mengisi alamat apa pun. Untuk berganti akun, buka Pengaturan lalu ketuk **Logout** berwarna merah di bagian paling bawah

Logo K digambar lalu mengecil saat aplikasi dibuka. Animasi hanya muncul sekali dan tidak diulang sesudah masuk maupun keluar. Nama profil berasal dari nama Google. Username awal memakai bagian email sebelum @ dan sebelum tanda plus, dalam huruf kecil, angka dan garis bawah. Username yang sudah dipilih sendiri tetap dipakai

- Buka Pengaturan → Nama profil untuk mengubah nama, foto, username, bio, warna nama, bingkai VIP biru, latar dan kontak opsional. Kontak ikut terlihat oleh pengguna lain saat profil daring dibuka untuk umum. Perubahan disimpan saat mengetuk Simpan perubahan
- Pilih Banner untuk memotong gambar galeri ke 16:9. Foto disimpan sebagai 128 × 128 dan banner 640 × 360. Gunakan JPG, PNG atau WebP hingga 8 MB
- Ketuk profil untuk melihat favorit, riwayat, lama bergabung dan menit menonton. Setiap 6 detik menambah 1 EXP, tiap 100 EXP menaikkan level. Profil privat menyembunyikan statistik dan koleksi dari akun lain
- Di Pemutaran, pilih Auto, 360p, 480p, 720p atau 1080p. Ketersediaan bergantung pada sumber. Atur autoplay, kontrol kecerahan dan volume, serta durasi intro cadangan 0–300 detik. Gunakan 0 untuk menonaktifkan durasi cadangan
- Pengaturan memuat notifikasi episode, Cache gambar & efek beserta ukuran data yang bisa dibersihkan, bahasa Indonesia dan Inggris, [Join Telegram](https://t.me/kagenime), versi dan Hubungi admin. Label ADMIN berasal dari email Google terverifikasi kagenimeofficial@gmail.com. Logout merah ada di bagian terbawah

## Terjemahan ke bahasa Indonesia

Di pembaca, ketuk ikon bahasa. Untuk manga, pilih bahasa asli dan ketuk Terjemahkan halaman. Jika dua halaman terlihat, aplikasi membaca gambar dengan area terlihat terbesar. Teks dibaca di perangkat dan ditampilkan terpisah. Resolusi rendah atau huruf dekoratif dapat mengurangi ketepatan OCR

Untuk novel, gunakan Auto atau pilih bahasa asli lalu ketuk Terjemahkan bab. Inggris, Jepang, Korea dan Mandarin dapat dipilih manual. Pemakaian pertama memerlukan internet untuk mengunduh model bahasa Google ML Kit. Setelah tersedia, model dapat digunakan secara lokal. Tutup panel untuk kembali ke bacaan asli

## Leaderboard EXP

Buka Pengaturan → Leaderboard EXP. Harian dimulai pukul 00.00 WIB, Mingguan setiap Senin, dan Bulanan setiap tanggal 1. Peringkat membandingkan EXP pada periode tersebut. Level dan lambang memakai total EXP sepanjang waktu

| Pangkat | Level pertama |
| --- | ---: |
| Kayu | 1 |
| Batu | 3 |
| Perunggu | 6 |
| Perak | 10 |
| Emas | 16 |
| Platinum | 25 |
| Berlian | 40 |
| Master | 60 |
| Legenda | 100 |

- Pemutar bawaan menghitung pemutaran aktif berdasarkan gerak video dan waktu nyata. Jeda, pencarian posisi, iklan, mode samaran dan pemutar eksternal yang tidak mengirim progres tidak memperoleh EXP
- Mode perangkat menyimpan EXP per akun pada instalasi ini. Peringkat menampilkan akun sendiri dan akun publik yang pernah aktif di instalasi yang sama. Menghapus data aplikasi menghapus EXP lokal. Statistik gabungan versi lama tidak dimasukkan ke akun tertentu
- Peringkat lintas perangkat memakai layanan akun opsional di bawah. Server mencatat sampel waktu terautentikasi dan hanya menampilkan profil publik dengan EXP di periode terpilih. Total profil privat tetap terlihat oleh pemilik. Skor lokal tidak diunggah atau digabungkan dengan skor server
- Cache gambar & efek menjumlahkan data gambar di Cache Storage dan IndexedDB yang dapat dibersihkan. Bingkai dan efek bawaan aplikasi tidak memakan ruang cache tambahan

## AdMob untuk Android

1. Masuk ke [AdMob](https://admob.google.com/). Pilih Aplikasi → Tambahkan aplikasi → Android. Pilih opsi belum dipublikasikan bila belum terdaftar di Play Store. Simpan sebagai Kagenime
2. Pilih Kagenime → Unit iklan → Tambahkan unit iklan → Reward. Beri nama Sebelum episode. Gunakan hadiah satu kali melewati penawaran episode berikutnya. Aktifkan Video dan Ad pods untuk memungkinkan dua video dalam satu tayangan. Google mengatur jumlah dan waktu penutupan iklan
3. ID aplikasi dan unit Rewarded Kagenime sudah disetel untuk Release di scripts/prepare-tauri-android.mjs. Untuk menggantinya, isi KAGENIME_ADMOB_APP_ID dan KAGENIME_ADMOB_REWARDED_ID bersamaan di GitHub → Settings → Secrets and variables → Actions → Variables atau ekspor keduanya sebelum menjalankan npm run android:sync
4. Konfigurasikan pesan persetujuan di Privasi dan pesan AdMob. Privasi iklan muncul dalam Pengaturan saat diminta SDK. Siapkan tinjauan aplikasi serta verifikasi penayang sebelum mengaktifkan monetisasi. Jalankan kembali Kagenime Android setelah mengganti ID
5. Debug selalu memakai ID uji Google. Jika iklan belum siap atau tidak tersedia, video dapat diputar. Pengguna dapat memilih Lewati dan putar maupun Tonton iklan. Penawaran hanya ada sebelum episode, tanpa interupsi di tengah video. Penyelesaian yang dikonfirmasi SDK membebaskan satu penawaran berikutnya pada akun tersebut

[Lihat cara membuat unit reward](https://support.google.com/admob/answer/7311747?hl=id) dan [format iklan](https://support.google.com/admob/answer/6128738)

## Menyiapkan Google OAuth

1. Buka [Google Auth Platform](https://console.cloud.google.com/auth/overview) pada proyek milik pengelola. Atur branding, audiens dan pengguna penguji jika aplikasi masih dalam tahap pengujian
2. Untuk mode perangkat, kosongkan `VITE_KAGENIME_API`. Aplikasi menggunakan Google Play services untuk meminta akses ke identitas, email dan profil. Token akses hanya digunakan di memori untuk membaca profil terverifikasi dari [Google UserInfo](https://developers.google.com/identity/openid-connect/openid-connect). Android Keystore melindungi sesi lokal dan profil per akun. Logout menghapus sesi, tanpa menghapus akun Google dari ponsel
3. Buat klien **Android** di proyek Google yang sama untuk setiap pasangan ID paket dan SHA-1 sertifikat APK. Lihat sidik jari dengan perintah berikut

```sh
"$ANDROID_HOME/build-tools/36.0.0/apksigner" verify --print-certs Kagenime-1.0.0-release.apk
"$ANDROID_HOME/build-tools/36.0.0/apksigner" verify --print-certs Kagenime-1.0.0-debug.apk
```

4. Bila Play App Signing digunakan, daftarkan SHA-1 sertifikat aplikasi dari Play Console untuk pemasangan melalui Play. Sertifikat upload dapat berbeda. Sertifikat Debug pada runner sementara juga dapat berubah di setiap build
5. Pada [Clients](https://console.cloud.google.com/auth/clients), pilih Create client → Android. Daftarkan com.kagenime.app.debug dengan SHA-1 di langkah Verify application and ABI metadata pada job android (debug). Simpan lalu coba masuk dengan akun penguji. Runner baru dapat membuat SHA-1 berbeda. Buat klien lain untuk paket produksi dan sertifikat distribusinya. Jangan mengganti klien produksi dengan sidik jari debug

## Layanan akun opsional

Buat klien **Web application** pada proyek OAuth yang sama dan isi `GOOGLE_WEB_CLIENT_ID` hanya di layanan komunitas. Di GitHub buka Settings → Secrets and variables → Actions → Variables dan isi `VITE_KAGENIME_API` dengan origin HTTPS layanan akun lalu buat ulang APK

Pada mode ini, Android menggunakan Credential Manager. Server memvalidasi ID token Google, audience, verifikasi email dan nonce sekali pakai yang berlaku tiga menit. Token sesi disimpan terenkripsi memakai Android Keystore. Server menyimpan digest sesi selama maksimal 30 hari. Logout menghapus sesi lokal dan meminta pencabutan di server. Jika koneksi putus, sesi di server dapat tetap berlaku hingga kedaluwarsa

### Menjalankan server akun

Gunakan Node.js 22.13 atau lebih baru yang mendukung node:sqlite. Jalankan satu proses dengan direktori data privat dan persisten. Pasang dependensi sekali dan simpan lockfile hasil instalasi di lingkungan deployment

```sh
cd community
npm install --ignore-scripts --no-audit
npm test
mkdir -p "$HOME/.local/share/kagenime"
chmod 700 "$HOME/.local/share/kagenime"
umask 077
export KAGENIME_DB="$HOME/.local/share/kagenime/community.sqlite"
export HOST=127.0.0.1
export PORT=8787
read -r -p 'Google Web Client ID: ' GOOGLE_WEB_CLIENT_ID
export GOOGLE_WEB_CLIENT_ID
npm start
```

Gunakan pengelola proses agar server dimulai ulang otomatis. Simpan konfigurasi di luar Git. Pada terminal lain periksa `curl -fsS http://127.0.0.1:8787/health`. Nilai google menunjukkan apakah ID tersedia. Hanya pengujian login nyata yang membuktikan konfigurasi OAuth cocok

Arahkan DNS domain milik pengelola ke server. Contoh Caddyfile berikut memakai domain ilustrasi yang harus diganti

```caddy
account.example.org {
    reverse_proxy 127.0.0.1:8787
}
```

Gunakan HTTPS dengan sertifikat valid, tanpa prefiks path dan tanpa redirect. Biarkan reverse proxy menunggu respons minimal 35 detik. Jangan simpan header Authorization dalam log. Gunakan backup konsisten SQLite termasuk WAL. Hindari disk sementara dan replika tambahan karena informasi koneksi antarpeserta berada di memori satu proses

Alamat layanan diatur saat kompilasi. Jangan menaruh password, client secret atau kredensial server pada variabel VITE. Aplikasi dengan layanan yang sudah ditentukan memerlukan koneksi ke layanan tersebut saat masuk

## Verifikasi

- Jalankan `node --experimental-strip-types --test community/test.mjs tests/kagenime-text.mjs`
- Sesudah npm ci, jalankan `node tests/kagenime-reader.mjs` dan `node tests/android-welcome.mjs` dengan Chrome terpasang. Kedua tes menyimulasikan batas native, termasuk balasan SDK iklan dan terjemahan
- Pada HP, pastikan pemilih Google berhasil masuk, nama dan preferensi tetap ada setelah aplikasi dibuka kembali, banner benar, dan Logout kembali ke pengenalan
- Unduh model, terjemahkan satu halaman dan satu bab, lalu ulangi saat offline dengan bacaan terunduh. Coba kedua pilihan sebelum episode menggunakan iklan uji. Pindah kualitas atau server pemutaran tidak boleh memulai penawaran baru
- Uji instalasi paket lewat [panduan build](MOBILE_RELEASE.md). Jangan menghapus data atau instalasi lama untuk mengatasi perbedaan sertifikat
