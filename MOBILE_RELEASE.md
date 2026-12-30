# Build Android Kagenime v1.0.0

## Lingkungan

Build utama menggunakan Tauri v2, JDK 21, Node.js 22, Rust stable dan Android command-line tools. Tetapkan JAVA_HOME dan ANDROID_HOME. Siapkan toolchain dengan perintah berikut pada Linux

```sh
"$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" "platform-tools" "ndk;27.1.12297006" "platforms;android-37.0" "build-tools;36.0.0"
export NDK_HOME="$ANDROID_HOME/ndk/27.1.12297006"
export PATH="$ANDROID_HOME/platform-tools:$PATH"
rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
```

Jika ingin memasang alamat layanan secara bawaan, ekspor VITE_KAGENIME_API dengan origin HTTPS sebelum menjalankan build. Lihat [panduan pengguna dan layanan](KAGENIME.md)

## Paket uji dan unduhan GitHub

Buka Actions → Kagenime Android → run yang berhasil → Artifacts. Ambil Kagenime-debug-apk lalu ekstrak APK. Paket com.kagenime.app.debug terpisah dari com.kagenime.app. Lihat SHA-1 di langkah Verify application and ABI metadata dan daftarkan pasangan paket serta sertifikat sebagai klien OAuth Android. Jika sertifikat berubah, simpan cadangan sebelum berpindah APK uji

Kagenime-release-apk dan Kagenime-release-aab berisi paket unsigned. CI menguji pemasangannya dengan kunci sementara dan tidak menerbitkan kunci. Tanpa kunci asli, jangan memakai kunci pengganti untuk memperbarui APK yang didistribusikan langsung. Untuk aplikasi yang dikelola Play App Signing, periksa sertifikat penandatangan aplikasi dan prosedur pemulihan kunci upload melalui Play Console

Buka Actions → Kagenime source ZIP untuk arsip sumber. Artefak berisi Kagenime-source.zip tanpa APK lama, folder dist-electron dan materi signing lokal

## Build lengkap dalam satu perintah

Setelah toolchain siap, jalankan perintah ini dari direktori utama hasil ekstraksi pada Linux

```sh
bash scripts/build-kagenime.sh
```

Script memasang dependensi, menjalankan tes, membangun APK Debug, APK Release dan AAB Release lalu meminta password melalui terminal untuk signing. Jika belum ada keystore, konfirmasikan pembuatan hanya untuk rilis pertama. Lokasi bawaan adalah `$HOME/.config/kagenime/Kagenime-release.p12`. Gunakan KAGENIME_KEYSTORE untuk menunjuk kunci yang sudah ada

Tiga paket dan SHA256SUMS akan disimpan di direktori baru di sebelah proyek. Jika memakai langkah otomatis, lewati bagian kompilasi dan signing manual di bawah

## Kompilasi manual

```sh
npm ci
npm ci --prefix backend --ignore-scripts --no-audit
npm run build
npm run android:sync
export CARGO_PROFILE_DEV_DEBUG=0 CARGO_INCREMENTAL=0
npm run tauri -- android build --ci --debug --apk
npm run tauri -- android build --ci --apk --aab
out=src-tauri/gen/android/app/build/outputs
find "$out" -type f \( -name '*.apk' -o -name '*.aab' \)
```

Jalankan setiap varian pada ruang kerja bersih jika hasil sebelumnya bercampur. Berkas di src-tauri/gen/android dibuat ulang oleh skrip persiapan. Ubah sumber di src-tauri/mobile/android, android/app/src/main dan scripts/prepare-tauri-android.mjs

Workflow GitHub Actions Kagenime Android menguji metadata versi dan empat ABI. Unduh ketiga artefak dari run yang sama dan cocokkan SHA-256 arsip sebelum ekstraksi. APK Debug ditandatangani memakai sertifikat pengembangan. CI juga memeriksa alignment ELF 16 KiB untuk kedua ABI 64-bit, memvalidasi AAB melalui bundletool dan meluncurkan kedua APK serta split APK dari AAB di emulator API 35. Proses ini memakai kunci sementara khusus pengujian yang tidak diunggah. Kedua berkas Release di Actions masih memerlukan signing lokal

## Pemeriksaan saat aplikasi dibuka

WorkManager memuat implementasi database Room melalui refleksi saat proses dimulai. Skrip android:sync menyertakan src-tauri/mobile/room-rules.pro di varian Release. Pertahankan aturan ini saat memperbarui SDK iklan. Periksa bahwa proses tetap hidup setelah startup pada APK Release dan hasil instalasi AAB

## Signing lokal

Simpan satu berkas PKCS12 terenkripsi di luar folder proyek. Gunakan alias kagenime dan rahasia yang sama untuk kontainer dan key. Pertahankan kunci yang sama untuk pembaruan. Hanya jika belum memiliki identitas untuk rilis pertama, buat kunci baru dengan prompt interaktif

```sh
umask 077
mkdir -p "$HOME/.config/kagenime"
export KAGENIME_KEYSTORE="$HOME/.config/kagenime/Kagenime-release.p12"
test ! -e "$KAGENIME_KEYSTORE" && keytool -genkeypair -storetype PKCS12 -keystore "$KAGENIME_KEYSTORE" -alias kagenime -keyalg RSA -keysize 3072 -validity 13000
```

Simpan sandi unik dalam pengelola sandi dan buat cadangan terenkripsi terpisah. Hindari berkas properti dengan sandi mentah, argumen terminal berisi rahasia, repository, artifact CI dan log. Script meminta sandi tanpa menampilkan input. Untuk otomasi lokal, pengelola sandi dapat memasok variabel KAGENIME_PASS pada proses signing saja

```sh
bash scripts/sign-kagenime.sh Kagenime-unsigned.apk Kagenime-unsigned.aab ../hasil-kagenime
```

Script memakai apksigner untuk APK dan jarsigner untuk bundle. Periksa SHA-1 dan SHA-256 sertifikat lalu cocokkan dengan catatan rilis milik pengelola. Gunakan versi kode yang lebih tinggi untuk pembaruan berikutnya dan sesuaikan pemeriksaan versi di workflow serta script

## Pengujian

```sh
node --test community/test.mjs
node --experimental-strip-types --test tests/kagenime-text.mjs
bash scripts/smoke-android.sh Kagenime-debug.apk ../hasil-kagenime/Kagenime-1.0.0-release.apk
```

Script smoke memerlukan satu emulator atau perangkat uji dengan ADB yang diizinkan. APK dipasang memakai opsi -r. Script memeriksa versi, meluncurkan aplikasi dan memastikan proses masih hidup sesudah 15 detik. Periksa fitur secara manual mengikuti KAGENIME.md

AAB digunakan untuk distribusi. Untuk mengujinya dengan [bundletool](https://developer.android.com/tools/bundletool), buat APK set pada emulator terpisah menggunakan sertifikat uji. Perintah berikut mengasumsikan berkas bundletool resmi ada di direktori kerja

```sh
java -jar bundletool.jar validate --bundle=../hasil-kagenime/Kagenime-1.0.0-release.aab
java -jar bundletool.jar build-apks --bundle=../hasil-kagenime/Kagenime-1.0.0-release.aab --output=kagenime.apks
java -jar bundletool.jar install-apks --apks=kagenime.apks
```

Jangan pasang APK uji dengan sertifikat berbeda di atas instalasi Release yang menyimpan data penting. Untuk uji dengan tanda tangan Play, gunakan pengujian internal Play Console
