# Kagenime 1.0.0 untuk Android

Kagenime memakai React, Tauri dan Rust untuk katalog, player, unduhan, pembaca manga serta novel. Login Google diperlukan saat pemasangan pertama. Mode perangkat menyimpan sesi lokal hingga 30 hari. Mode komunitas dapat memulihkan profil terenkripsi selama 24 jam saat layanan tidak terjangkau. Ketersediaan streaming dan chapter bergantung pada sumber yang dipilih

## Memasang aplikasi

| Paket | ID Android | Tujuan |
| --- | --- | --- |
| APK Debug | `com.kagenime.app.debug` | Pengembangan |
| APK Release | `com.kagenime.app` | Pemasangan langsung setelah signing |
| AAB Release | `com.kagenime.app` | Distribusi melalui Google Play atau bundletool |

1. Gunakan APK Release yang sudah ditandatangani. Periksa sertifikat jika berkas berasal dari pihak lain
2. Buka APK di perangkat dan konfirmasi pemasangan. Jika memakai ADB, jalankan `adb install -r Kagenime-1.0.0-release.apk`
3. Pertahankan instalasi lama hingga koleksi selesai dipindahkan. Pada Yorumi, buka **Data and storage** dan ekspor cadangan JSON. Pada Kagenime buka menu yang sama, impor berkas dari perangkat sendiri, lalu periksa riwayat dan daftar bacaan
4. ID aplikasi berbeda, sehingga berkas video, gambar offline, sesi dan data privat instalasi lama tidak berpindah otomatis. Unduh ulang media yang diperlukan. Jangan hapus data lama sebelum memeriksa hasil impor

## Masuk dan memakai aplikasi

Pilih ID atau EN. Geser ke atas dua kali untuk berpindah dari sambutan ke informasi lalu masuk. Di bagian bawah layar ketiga, ketuk **Lanjutkan dengan Google** lalu pilih akun Android. Pengguna tidak perlu mengisi alamat apa pun. Untuk berganti akun, buka Pengaturan lalu ketuk **Logout** berwarna merah di bagian paling bawah

Secara bawaan, profil dan preferensi akun disimpan di perangkat. Fitur lintas perangkat seperti komentar, profil publik, peringkat, clan, teman dan koordinasi koneksi chat memerlukan build dengan layanan komunitas. Dokumen ini menandai pengaturan layanan tersebut sebagai opsional

- Tekan foto profil atau pilih Banner 16:9 di Pengaturan Kagenime. Pilih JPG, PNG atau WebP hingga 8 MB. Aplikasi memotong dari tengah lalu mengompres foto ke 128 × 128 dan banner ke 640 × 360
- Simpan nickname 1–30 karakter dan username 3–24 karakter dengan huruf kecil, angka dan garis bawah. Atur warna nama, bingkai dan latar
- Profil privat aktif secara bawaan. Foto, nickname, username, peringkat EXP dan komentar pada anime tetap terlihat oleh pengguna lain. Banner, statistik, komentar di profil dan daftar koleksi disembunyikan. Untuk membagikan judul favorit dan riwayat, aktifkan sinkronisasi di Data dan penyimpanan, nonaktifkan profil privat lalu pilih berbagi koleksi. Hanya judul yang dibagikan. Koleksi lokal lama tetap milik instalasi sehingga gunakan perangkat pribadi
- Setel putar episode berikutnya, kualitas, volume dan kecerahan video. Sumber embed eksternal dapat mengendalikan pemutarnya sendiri. Jika waktu intro tidak tersedia, durasi cadangan 1–300 detik akan dihitung dari awal video. Nilai 0 mematikan cadangan. Update anime mengendalikan notifikasi daftar tontonan
- Buka judul untuk melihat semua komentar atau pilih episode dan ketuk Komentar. Tekan nama untuk membuka profil dan mengirim permintaan teman. Kelola permintaan, cari atau buat clan dan lihat peringkat di Sosial
- Pemutar video mengirim sampel aktivitas setiap 15 detik tanpa judul saat akun tersambung dan mode samaran mati. Layanan menghitung 10 EXP per menit aktif dan 1 level per 100 EXP. Pemutaran yang dijeda atau terputus tidak memberi poin tambahan. Statistik lokal bisa berbeda dari peringkat
- Label ADMIN hanya berasal dari email Google terverifikasi kagenimeofficial@gmail.com. Hubungi admin membuka draf Gmail dengan penerima tersebut, atau aplikasi email lain bila Gmail tidak tersedia. [Join Telegram](https://t.me/kagenime)

## Global Chat langsung

Saat memilih Gabung percakapan, layanan akun mempertemukan perangkat melalui deskripsi koneksi sementara. STUN membantu pencarian alamat jaringan. WebRTC mengirim isi percakapan langsung antarperangkat yang sedang terhubung. Peserta dapat melihat alamat IP satu sama lain. Server tidak menyimpan atau meneruskan isi chat. Tiap akun menyimpan maksimal 300 pesan terakhir di IndexedDB perangkat itu. Hapus riwayat lewat menu chat. Perangkat yang sedang offline tidak menerima pesan susulan

Gunakan satu proses untuk layanan akun. Maksimum 64 perangkat aktif dan 3 perangkat per akun. Koneksi langsung bisa gagal pada NAT atau firewall ketat. Tidak ada relay TURN. Data sosial seperti komentar anime, EXP, clan dan teman memerlukan database bersama. Jika meningkatkan versi server lama, buat cadangan SQLite lebih dulu. Tabel pesan lama tidak dibaca, ditulisi atau dihapus oleh versi ini

## Menyiapkan Google OAuth

1. Buka [Google Auth Platform](https://console.cloud.google.com/auth/overview) pada proyek milik pengelola. Atur branding, audiens dan pengguna penguji jika aplikasi masih dalam tahap pengujian
2. Untuk mode perangkat, kosongkan `VITE_KAGENIME_API`. Aplikasi menggunakan Google Play services untuk meminta akses ke identitas, email dan profil. Token akses hanya digunakan di memori untuk membaca profil terverifikasi dari [Google UserInfo](https://developers.google.com/identity/openid-connect/openid-connect). Android Keystore melindungi sesi lokal dan profil per akun. Logout menghapus sesi, tanpa menghapus akun Google dari ponsel
3. Buat klien **Android** di proyek Google yang sama untuk setiap pasangan ID paket dan SHA-1 sertifikat APK. Lihat sidik jari dengan perintah berikut

```sh
"$ANDROID_HOME/build-tools/36.0.0/apksigner" verify --print-certs Kagenime-1.0.0-release.apk
"$ANDROID_HOME/build-tools/36.0.0/apksigner" verify --print-certs Kagenime-1.0.0-debug.apk
```

4. Bila Play App Signing digunakan, daftarkan SHA-1 sertifikat aplikasi dari Play Console untuk pemasangan melalui Play. Sertifikat upload dapat berbeda. Sertifikat Debug pada runner sementara juga dapat berubah di setiap build
5. Instal APK dan pilih akun pada layar ketiga. Untuk rilis langsung dari proyek ini, paketnya `com.kagenime.app` dan SHA-1 sertifikat rilis `55:88:83:5A:FB:8E:22:2F:C5:86:86:E0:1C:D6:D6:75:2A:ED:F2:AD`

## Mode komunitas opsional

Buat klien **Web application** pada proyek OAuth yang sama dan isi `GOOGLE_WEB_CLIENT_ID` hanya di layanan komunitas. Di GitHub buka Settings → Secrets and variables → Actions → Variables dan isi `VITE_KAGENIME_API` dengan origin HTTPS layanan akun lalu buat ulang APK

Pada mode ini, Android menggunakan Credential Manager. Server memvalidasi ID token Google, audience, verifikasi email dan nonce sekali pakai yang berlaku tiga menit. Token sesi disimpan terenkripsi memakai Android Keystore. Server menyimpan digest sesi selama maksimal 30 hari. Logout menghapus sesi lokal dan meminta pencabutan di server. Jika koneksi putus, sesi di server dapat tetap berlaku hingga kedaluwarsa

### Menjalankan server akun dan sosial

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
chat.example.org {
    reverse_proxy 127.0.0.1:8787
}
```

Gunakan HTTPS dengan sertifikat valid, tanpa prefiks path dan tanpa redirect. Biarkan reverse proxy menunggu respons minimal 35 detik. Jangan simpan header Authorization dalam log. Gunakan backup konsisten SQLite termasuk WAL. Hindari disk sementara dan replika tambahan karena informasi koneksi antarpeserta berada di memori satu proses

Alamat layanan diatur saat kompilasi. Jangan menaruh password, client secret atau kredensial server pada variabel VITE. Aplikasi dengan layanan yang sudah ditentukan memerlukan koneksi ke layanan tersebut saat masuk

## Verifikasi dua perangkat

1. Masuk memakai dua akun Google berbeda. Buka chat lalu kirim pesan dari masing-masing akun
2. Ubah nickname, foto dan warna. Periksa pesan baru di perangkat kedua. Pengiriman dibatasi hingga 500 karakter per pesan
3. Mulai ulang server dan buka kembali chat. Pastikan riwayat masih tersedia hanya di perangkat penerima dan pengirim. Keluar lalu periksa bahwa fitur akun meminta login lagi
4. Uji episode dengan beberapa pilihan kualitas dan timestamp intro. Unduh satu chapter manga dan buka saat offline. Buka kembali aplikasi untuk memastikan preferensi dipulihkan
5. Gunakan [panduan build dan signing](MOBILE_RELEASE.md) untuk membuat serta memverifikasi paket baru

Rujukan teknis tersedia pada [Credential Manager](https://developer.android.com/identity/sign-in/credential-manager-siwg), [validasi token Google](https://developers.google.com/identity/sign-in/web/backend-auth) dan [Android App Signing](https://developer.android.com/studio/publish/app-signing)
