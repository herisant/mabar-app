# MabarHost — Badminton Host Manager

Aplikasi web untuk host komunitas bulutangkis (*mabar*) dalam mengelola jadwal lapangan, daftar peserta dan *waitlist*, rotasi pasangan ganda, pembukuan kas klub, serta perhitungan dan pembayaran iuran secara otomatis.

## Fitur Utama

- **Manajemen Jadwal & Kuota**: Mengatur lokasi GOR, nomor lapangan, jam bermain, serta batas kuota peserta (pemain berlebih otomatis masuk *waitlist* tanpa ikut tertagih).
- **Perhitungan Iuran Otomatis**: Mendukung tiga skema pembagian biaya:
  1. **Bagi Rata Otomatis** (sewa lapangan + total kok terpakai + biaya tambahan dibagi rata ke peserta aktif).
  2. **Tarif Tetap Member / Tamu**.
  3. **Lapangan Rata + Kok Per Set Main**.
- **Update Shuttlecock Real-Time**: Menambah atau mengurangi jumlah kok terpakai langsung menghitung ulang tagihan seluruh peserta sesi.
- **Auto-Potong Deposit Member**: Melunasi iuran peserta secara otomatis dari saldo deposit member dalam satu klik.
- **Rekap WhatsApp & Rotasi Lapangan**: Menyalin daftar hadir beserta status iuran ke grup WhatsApp, mengirim tagihan personal, dan mengacak pasangan ganda berimbang.
- **Kas & Riwayat Transaksi**: Pencatatan otomatis iuran masuk, *top-up* deposit, pemotongan deposit, pengeluaran klub, serta ekspor CSV.

---

## Prasyarat

Pastikan perangkat Anda sudah terpasang:

- **Node.js** versi `18.0` atau lebih baru (disarankan Node.js `20+` atau `22`)
- **npm** (biasanya sudah terpasang bersama Node.js)
- Proyek **Firebase** (untuk Authentication & Cloud Firestore)

---

## Cara Instalasi & Menjalankan Secara Lokal

### 1. Unduh atau masuk ke folder proyek

```bash
git clone <url-repositori-anda>
cd <nama-folder-proyek>
```

### 2. Pasang dependensi

```bash
npm install
```

### 3. Konfigurasi Firebase

Aplikasi ini menggunakan Firebase Authentication (Google Sign-In) dan Cloud Firestore.

1. Buka [Firebase Console](https://console.firebase.google.com/) dan pilih atau buat proyek Firebase baru.
2. Aktifkan **Authentication** -> **Sign-in method** -> **Google** (tambahkan `localhost` ke *Authorized domains* jika belum ada).
3. Aktifkan **Cloud Firestore** dan buat database.
4. Salin konfigurasi Web App Firebase Anda ke file `firebase-applet-config.json` di root proyek:

```json
{
  "projectId": "YOUR_PROJECT_ID",
  "appId": "YOUR_APP_ID",
  "apiKey": "YOUR_API_KEY",
  "authDomain": "YOUR_PROJECT_ID.firebaseapp.com",
  "firestoreDatabaseId": "(default)",
  "storageBucket": "YOUR_PROJECT_ID.firebasestorage.app",
  "messagingSenderId": "YOUR_SENDER_ID",
  "measurementId": "",
  "oAuthClientId": "YOUR_OAUTH_CLIENT_ID",
  "recaptchaSiteKey": ""
}
```

> **Catatan**: Jika Anda menggunakan database Firestore bernama khusus (bukan `(default)`), isi `firestoreDatabaseId` dengan ID database tersebut.

### 4. Deploy Aturan Keamanan Firestore (`firestore.rules`)

Pasang atau jalankan Firebase CLI untuk menerapkan aturan keamanan yang sudah tersedia di `firestore.rules`:

```bash
npm install -g firebase-tools
firebase login
firebase use <YOUR_PROJECT_ID>
firebase deploy --only firestore:rules
```

*(Opsional)* Jika ada file `.env` yang ingin ditambahkan, gunakan `.env.example` sebagai acuan tanpa menyimpan kredensial rahasia di repositori.

### 5. Jalankan server pengembangan

```bash
npm run dev
```

Aplikasi akan berjalan di `http://localhost:3000`.

---

## Perintah Lain yang Tersedia

- **Build produksi**:
  ```bash
  npm run build
  ```
- **Pratinjau hasil build**:
  ```bash
  npm run preview
  ```
- **Cek tipe TypeScript**:
  ```bash
  npm run lint
  ```
- **Cek aturan keamanan Firestore dengan ESLint**:
  ```bash
  npx eslint firestore.rules
  ```
