# Panduan Build & Unduh APK Android MyPersonal (Otomatis via GitHub Actions)

Proyek **MyPersonal** sudah dilengkapi konfigurasi **Capacitor Android** (`capacitor.config.json`) dan workflow otomatis **GitHub Actions** (`.github/workflows/build-android-apk.yml`) untuk menghasilkan berkas **`MyPersonal-release.apk`** yang sudah ditandatangani dan langsung siap dipasang di HP Android.

## 1. Cara Mendapatkan Berkas `.apk` Otomatis di GitHub

1. Hubungkan dan unggah (push/sync) proyek ini ke repositori GitHub Anda.
2. Buka repositori Anda di GitHub, lalu masuk ke tab **Actions**.
3. Pilih workflow **Build Android APK (MyPersonal)** (berjalan otomatis setiap kali ada push ke `main`/`master`, atau klik **Run workflow** untuk menjalankan secara manual).
4. Tunggu hingga build selesai (sekitar 3–5 menit).
5. Gulir ke bagian **Artifacts** di halaman hasil workflow, lalu klik **`MyPersonal-Android-APK`** untuk mengunduh berkas ZIP yang berisi **`MyPersonal-release.apk`**.
6. Ekstrak ZIP tersebut, pindahkan **`MyPersonal-release.apk`** ke HP Android Anda, lalu ketuk untuk memasang (izinkan *Instal aplikasi tidak dikenal* jika diminta Android).

## 2. Opsional: Menggunakan Keystore Tetap (Untuk Update Versi Tanpa Hapus Data)

Secara bawaan, workflow menandatangani APK menggunakan keystore yang dibuat otomatis agar bisa langsung dipasang tanpa konfigurasi tambahan. Jika Anda ingin memperbarui aplikasi di kemudian hari tanpa mencopot versi lama, simpan 4 *Repository Secrets* berikut di **Settings → Secrets and variables → Actions**:

- `ANDROID_KEYSTORE_BASE64`: isi berkas `.jks`/`.keystore` dalam format Base64 (`base64 -w 0 mypersonal.jks`)
- `ANDROID_KEYSTORE_PASSWORD`: kata sandi keystore
- `ANDROID_KEY_ALIAS`: alias kunci
- `ANDROID_KEY_PASSWORD`: kata sandi kunci
