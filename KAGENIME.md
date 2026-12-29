# Kagenime 1.0.0 untuk Android

Kagenime memakai React, Tauri dan Rust untuk katalog, player, unduhan, pembaca manga serta novel. Layanan akun dan percakapan dijalankan terpisah. Saat layanan belum dikonfigurasi, pengguna tetap bisa memakai fitur lokal. Ketersediaan streaming dan chapter bergantung pada sumber yang dipilih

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

## Pengaturan

- Buka **Pengaturan Kagenime** dari menu aplikasi. Tekan foto untuk memilih JPG, PNG atau WebP maksimum 8 MB. Foto dipotong persegi dan dikompresi di perangkat
- Masukkan nickname sepanjang 1–30 karakter dan username sepanjang 3–24 karakter memakai huruf kecil, angka atau garis bawah. Simpan profil
- Pilih warna nama, bingkai, latar profil, kualitas video atau sakelar lewati intro. Pilihan resolusi berlaku bila sumber menyediakan kualitas tersebut. Pemutar memakai mode Auto ketika pilihan tidak tersedia. Lewati intro memerlukan informasi waktu episode
- Preferensi tamu tersimpan di perangkat. Setelah masuk, profil diambil dari akun. Aktifkan sinkronisasi koleksi secara terpisah melalui **Data and storage**. Lakukan ekspor sebelum beralih akun di perangkat bersama
- Global Chat memakai server yang sama dengan akun. Pesan, nama, foto dan warna terlihat oleh pengguna yang masuk. Jangan masukkan informasi sensitif. Komunitas Telegram tersedia di [t.me/kagenime](https://t.me/kagenime)

## Menyiapkan Google OAuth

1. Buka [Google Auth Platform](https://console.cloud.google.com/auth/overview) pada proyek milik pengelola. Atur branding, audiens dan pengguna penguji jika aplikasi masih dalam tahap pengujian
2. Buat klien **Web application** untuk audience server. Simpan Client ID publik yang berakhiran `.apps.googleusercontent.com` di variabel server `GOOGLE_WEB_CLIENT_ID`. Tidak perlu mengirim client secret ke ponsel
3. Buat klien **Android** di proyek Google yang sama untuk setiap pasangan ID paket dan SHA-1 sertifikat APK. Lihat sidik jari dengan perintah berikut

```sh
"$ANDROID_HOME/build-tools/36.0.0/apksigner" verify --print-certs Kagenime-1.0.0-release.apk
"$ANDROID_HOME/build-tools/36.0.0/apksigner" verify --print-certs Kagenime-1.0.0-debug.apk
```

4. Bila Play App Signing digunakan, daftarkan SHA-1 sertifikat aplikasi dari Play Console untuk pemasangan melalui Play. Sertifikat upload dapat berbeda. Sertifikat Debug pada runner sementara juga dapat berubah di setiap build
5. Buka **Pengaturan Kagenime**, masukkan origin HTTPS server tepercaya dan tekan tombol panah. Ketuk **Masuk atau daftar dengan Google**. Login pertama membuat akun, login selanjutnya memakai akun dengan Google sub yang sama

Android menggunakan Credential Manager. Server memvalidasi ID token Google, audience, verifikasi email dan nonce sekali pakai yang berlaku tiga menit. Token sesi disimpan terenkripsi memakai Android Keystore. Server menyimpan digest sesi selama maksimal 30 hari. Logout menghapus sesi lokal dan meminta pencabutan di server. Jika koneksi putus, sesi di server dapat tetap berlaku hingga kedaluwarsa

## Menjalankan server akun dan chat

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

Gunakan HTTPS dengan sertifikat valid, tanpa prefiks path dan tanpa redirect. Biarkan reverse proxy menunggu respons minimal 35 detik. Jangan simpan header Authorization dalam log. Gunakan backup konsisten SQLite termasuk WAL. Hindari disk sementara dan replika tambahan karena notifikasi long polling berada dalam satu proses

Masukkan origin server di aplikasi atau tentukan `VITE_KAGENIME_API` sebelum build. Jangan menaruh password, client secret atau kredensial server pada variabel VITE. Tanpa server dan klien Google yang terdaftar, chat dan sinkronisasi online belum aktif

## Verifikasi dua perangkat

1. Masuk memakai dua akun Google berbeda. Buka chat lalu kirim pesan dari masing-masing akun
2. Ubah nickname, foto dan warna. Periksa pesan baru di perangkat kedua. Pengiriman dibatasi hingga 500 karakter per pesan
3. Mulai ulang server dan buka kembali chat. Pastikan riwayat masih tersedia. Keluar lalu periksa bahwa fitur akun meminta login lagi
4. Uji episode dengan beberapa pilihan kualitas dan timestamp intro. Unduh satu chapter manga dan buka saat offline. Buka kembali aplikasi untuk memastikan preferensi dipulihkan
5. Gunakan [panduan build dan signing](MOBILE_RELEASE.md) untuk membuat serta memverifikasi paket baru

Rujukan teknis tersedia pada [Credential Manager](https://developer.android.com/identity/sign-in/credential-manager-siwg), [validasi token Google](https://developers.google.com/identity/sign-in/web/backend-auth) dan [Android App Signing](https://developer.android.com/studio/publish/app-signing)
