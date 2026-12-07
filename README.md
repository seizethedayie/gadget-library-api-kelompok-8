# Gadget Library API — Kelompok 8

REST API dan GraphQL untuk mengelola data gadget dan toko, menggunakan penyimpanan JSON, autentikasi API Key dan Bearer Token, serta integrasi layanan publik.

## Anggota Kelompok

| No. | Nama | NIM |
|---|---|---|
| 1 | Adelia Hafsani | F5512520054 |
| 2 | Khalifah Azarine | F5512520062 |
| 3 | Mulya Zazillah | F5512520068 |
| 4 | Nurul Asma | F5512520078 |

## Fitur Utama

- REST API CRUD gadget dan pengelolaan toko.
- API versioning `/v1` dan `/v2`.
- GraphQL Query dan Mutation.
- Integrasi Open Library dan DummyJSON.
- API Key dan Bearer Token bertanda tangan dengan masa berlaku.
- Password hashing serta role `admin` dan `reader`.
- Penyimpanan data menggunakan JSON.
- Console Client berbasis Node.js.
- Pengujian API menggunakan Postman.
- Dokumentasi OpenAPI pada `openapi.yaml`.

## Teknologi

- Node.js (versi 18 atau lebih baru).
- Node.js built-in HTTP, FS, Crypto, Readline, dan Fetch.
- GraphQL sebagai package tambahan.
- JSON sebagai media penyimpanan data.

## Instalasi

Clone repository:

```bash
git clone https://github.com/seizethedayie/gadget-library-api-kelompok-8.git
cd gadget-library-api-kelompok-8
npm install
```

Buat file `.env` di folder utama proyek:

```env
PORT=3000
API_KEY=ganti_dengan_api_key_acak_minimal_16_karakter
TOKEN_SECRET=ganti_dengan_secret_acak_minimal_32_karakter
TOKEN_TTL_SECONDS=3600
ADMIN_EMAIL=admin@gadgetlibrary.local
ADMIN_PASSWORD=ganti_password_admin
READER_EMAIL=reader@gadgetlibrary.local
READER_PASSWORD=ganti_password_reader
OPEN_LIBRARY_CONTACT=nama@email.com
```

Gunakan API Key, Token Secret, dan password yang kuat. Jangan mengunggah file `.env` atau kredensial ke GitHub.

## Menjalankan Server

```bash
node server.js
```

Server berjalan pada:

```text
http://localhost:3000
```

## Autentikasi

Request API menggunakan header:

```http
X-API-Key: API_KEY_MILIK_ANDA
Authorization: Bearer ACCESS_TOKEN
```

Login dilakukan melalui:

```http
POST /v2/auth/login
```

Kirim email dan password dalam JSON body. Respons login memberikan Bearer Token yang digunakan untuk request berikutnya.

### Role Pengguna

| Role | Hak Akses |
|---|---|
| Admin | Membaca dan mengubah data melalui REST dan GraphQL |
| Reader | Membaca data melalui REST dan GraphQL Query |

Reader tidak diizinkan melakukan operasi perubahan data.

## REST API

Semua endpoint memerlukan API Key dan Bearer Token, kecuali login yang hanya memerlukan API Key.

### Authentication

| Method | Endpoint | Fungsi |
|---|---|---|
| POST | `/v2/auth/login` | Login pengguna |

### Gadgets V2

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/v2/gadgets` | Daftar gadget |
| POST | `/v2/gadgets` | Menambah gadget |
| GET | `/v2/gadgets/{id}` | Detail gadget |
| PUT | `/v2/gadgets/{id}` | Memperbarui gadget |
| DELETE | `/v2/gadgets/{id}` | Menghapus gadget |
| GET | `/v2/gadgets/{id}/books` | Buku terkait gadget |

Contoh request body untuk menambah gadget:

```json
{
  "model": "Contoh Gadget",
  "manufacturer": "Contoh Brand",
  "operatingSystem": "Android",
  "price": {
    "amount": 2500000,
    "currency": "IDR"
  },
  "storeId": 1
}
```

### Stores V2

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/v2/stores` | Daftar toko |
| GET | `/v2/stores/{id}` | Detail toko dan gadget terkait |
| GET | `/v2/stores/{id}/gadgets` | Gadget berdasarkan toko |

### External APIs V2

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/v2/external/books?q=programming&limit=5` | Pencarian buku Open Library |
| GET | `/v2/external/products?q=phone&limit=10` | Pencarian produk DummyJSON |

Jika layanan eksternal tidak tersedia atau mengalami timeout, server menyediakan respons fallback.

### Deprecated V1

Endpoint V1 dipertahankan untuk kompatibilitas dan hanya menyediakan method GET.

| Method | Endpoint |
|---|---|
| GET | `/v1/gadgets` |
| GET | `/v1/gadgets/{id}` |
| GET | `/v1/gadgets/{id}/books` |

Endpoint V1 menyertakan informasi deprecation dan sunset. Penggunaan endpoint V2 disarankan untuk pengembangan baru.

## GraphQL

GraphQL menggunakan endpoint:

```text
POST /graphql
```

Fitur GraphQL meliputi:

**Query:**
- `gadgets`
- `gadget`
- `stores`
- `store`

**Mutation:**
- `addGadget`
- `updateGadget`
- `deleteGadget`

GraphQL mendukung relasi antara gadget dan toko. Mutation hanya dapat dilakukan oleh Admin.

## Console Client

Console Client tersedia pada file `console-client.js`.

Jalankan server terlebih dahulu, kemudian buka terminal baru:

```bash
node console-client.js
```

Fitur Console Client:
- Melihat daftar dan detail gadget.
- Melihat daftar dan detail toko.
- Mencari buku melalui Open Library.
- Mencari produk melalui DummyJSON.
- Melakukan GraphQL Query.
- Melakukan REST CRUD gadget.
- Melakukan GraphQL Mutation.

Menu perubahan data hanya tersedia untuk Admin. Bearer Token disimpan sementara selama program berjalan.

## Pengujian Postman

Import Postman Collection proyek ke Postman. Masukkan API Key dan password akun Admin serta Reader pada variabel yang tersedia.

Jalankan seluruh pengujian menggunakan Collection Runner.

Collection memiliki 8 test case:

| No. | Test Case | Expected |
|---|---|---|
| 1 | Login Admin dan menyimpan token otomatis | 200 |
| 2 | GET Stores dan menyimpan storeId | 200 |
| 3 | GET semua gadget sebagai Admin | 200 |
| 4 | POST gadget sebagai Admin | 201 |
| 5 | GET detail gadget hasil POST | 200 |
| 6 | Login Reader dan menyimpan token otomatis | 200 |
| 7 | Reader mencoba POST gadget (negatif) | 403 |
| 8 | GET gadget tanpa API Key (negatif) | 401 |

Token Admin, token Reader, storeId, dan ID gadget uji digunakan otomatis oleh request berikutnya.

Pengujian POST membuat data gadget uji baru pada file JSON. Data tersebut dapat dihapus setelah pengujian selesai.

## Dokumentasi OpenAPI

Dokumentasi REST API tersedia pada file:

```text
openapi.yaml
```

File dapat dibuka melalui Swagger Editor atau Swagger UI untuk melihat dokumentasi endpoint dan mencoba request API.

Pastikan server berjalan dan autentikasi telah diatur melalui fitur Authorize.

## Struktur Proyek

```text
gadget-library-api-kelompok-8/
├── data/
│   ├── gadgets.json
│   └── stores.json
├── postman/
│   └── [Postman Collection]
├── server.js
├── console-client.js
├── openapi.yaml
├── package.json
├── package-lock.json
├── .env.example
├── .gitignore
└── README.md
```

`data/users.json` digunakan aplikasi untuk menyimpan data pengguna dan hash password. File tersebut tidak perlu diunggah ke repository publik.

## Keamanan

- Jangan membagikan API Key, Token Secret, password, atau Bearer Token.
- Jangan mengunggah file `.env` ke GitHub.
- Gunakan secret dan password yang kuat.
- Token memiliki masa berlaku sehingga pengguna perlu login kembali setelah token kedaluwarsa.