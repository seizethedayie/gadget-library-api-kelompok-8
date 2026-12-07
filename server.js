
const http = require("http");
const fs = require("fs/promises");
const path = require("path");

console.log("=== GADGET LIBRARY API ===");
console.log("Kelompok: [8]");
console.log("Anggota:");
console.log("1. Adelia Hafsani - F5512520054");
console.log("2. Khalifah Azarine - F5512520062");
console.log("1. Mulya Zazillah - F5512520068");
console.log("1. Nurul Asma - F5512520078");

const PORT = 3000;
const DATA_FILE = path.join(__dirname, "data", "gadgets.json");
const STORE_FILE = path.join(__dirname, "data", "stores.json");

// ==========================================
// HELPER RESPONSE
// ==========================================
function kirimJSON(res, statusCode, data) {
  const body = JSON.stringify(data, null, 2);

  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });

  res.end(body);
}

function kirimError(res, statusCode, pesan) {
  kirimJSON(res, statusCode, { error: pesan });
}

// ==========================================
// BACA DAN SIMPAN DATA JSON
// ==========================================
async function bacaData() {
  const isi = await fs.readFile(DATA_FILE, "utf-8");
  return JSON.parse(isi);
}

async function simpanData(data) {
  await fs.writeFile(DATA_FILE, JSON.stringify(data, null, 2));
}

// Tambahan: membaca data Store
async function bacaStores() {
  const isi = await fs.readFile(STORE_FILE, "utf-8");
  return JSON.parse(isi);
}

// Tambahan: memeriksa keberadaan Store
async function storeTersedia(storeId) {
  const stores = await bacaStores();
  return stores.some((store) => store.id === storeId);
}

// ==========================================
// VALIDASI REQUEST BODY
// ==========================================
const FIELD_WAJIB = ["name", "brand", "os", "price", "storeId"];

function buatError(statusCode, pesan) {
  const err = new Error(pesan);
  err.statusCode = statusCode;
  return err;
}

function bacaBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";

    req.on("data", (chunk) => {
      body += chunk;

      if (body.length > 1_000_000) {
        reject(buatError(400, "Body request terlalu besar"));
        req.destroy();
      }
    });

    req.on("end", () => {
      if (body.trim() === "") {
        return resolve(null);
      }

      try {
        resolve(JSON.parse(body));
      } catch {
        reject(buatError(400, "Body request bukan JSON yang valid"));
      }
    });

    req.on("error", reject);
  });
}

function cekFieldWajib(input) {
  if (
    input === null ||
    typeof input !== "object" ||
    Array.isArray(input)
  ) {
    return FIELD_WAJIB;
  }

  return FIELD_WAJIB.filter((field) => {
    if (field === "price") {
      return (
        typeof input[field] !== "number" ||
        !Number.isFinite(input[field]) ||
        input[field] < 0
      );
    }

    if (field === "storeId") {
      return !Number.isInteger(input[field]) || input[field] < 1;
    }

    return (
      typeof input[field] !== "string" ||
      input[field].trim() === ""
    );
  });
}

// ==========================================
// GET /gadgets
// Menampilkan semua gadget dan filter brand
// ==========================================
async function daftarGadget(req, res, url) {
  let data = await bacaData();

  const brand = url.searchParams.get("brand");

  if (brand) {
    data = data.filter(
      (item) =>
        item.brand.toLowerCase() === brand.toLowerCase()
    );
  }

  return kirimJSON(res, 200, {
    total: data.length,
    data,
  });
}

// ==========================================
// GET /gadgets/:id
// Menampilkan detail gadget
// ==========================================
async function detailGadget(req, res, id) {
  const data = await bacaData();
  const item = data.find((gadget) => gadget.id === id);

  if (!item) {
    return kirimError(
      res,
      404,
      `Gadget dengan id ${id} tidak ditemukan`
    );
  }

  return kirimJSON(res, 200, item);
}

// ==========================================
// POST /gadgets
// Menambahkan gadget baru
// ==========================================
async function tambahGadget(req, res) {
  const input = await bacaBody(req);
  const kurang = cekFieldWajib(input);

  if (kurang.length > 0) {
    return kirimError(
      res,
      400,
      `Field wajib belum diisi atau tidak valid: ${kurang.join(", ")}`
    );
  }

  if (!(await storeTersedia(input.storeId))) {
    return kirimError(
      res,
      400,
      "storeId harus merujuk pada store yang tersedia"
    );
  }

  const data = await bacaData();

  const idBaru =
    data.length === 0
      ? 1
      : Math.max(...data.map((gadget) => gadget.id)) + 1;

  const item = {
    id: idBaru,
    name: input.name.trim(),
    brand: input.brand.trim(),
    os: input.os.trim(),
    price: input.price,
    storeId: input.storeId,
  };

  data.push(item);
  await simpanData(data);

  res.setHeader("Location", `/gadgets/${idBaru}`);

  return kirimJSON(res, 201, item);
}

// ==========================================
// PUT /gadgets/:id
// Memperbarui gadget
// ==========================================
async function ubahGadget(req, res, id) {
  const input = await bacaBody(req);
  const kurang = cekFieldWajib(input);

  if (kurang.length > 0) {
    return kirimError(
      res,
      400,
      `Field wajib belum diisi atau tidak valid: ${kurang.join(", ")}`
    );
  }

  if (!(await storeTersedia(input.storeId))) {
    return kirimError(
      res,
      400,
      "storeId harus merujuk pada store yang tersedia"
    );
  }

  const data = await bacaData();
  const index = data.findIndex((gadget) => gadget.id === id);

  if (index === -1) {
    return kirimError(
      res,
      404,
      `Gadget dengan id ${id} tidak ditemukan`
    );
  }

  data[index] = {
    id,
    name: input.name.trim(),
    brand: input.brand.trim(),
    os: input.os.trim(),
    price: input.price,
    storeId: input.storeId,
  };

  await simpanData(data);

  return kirimJSON(res, 200, {
    message: "Gadget berhasil diperbarui",
    data: data[index],
  });
}

// ==========================================
// DELETE /gadgets/:id
// Menghapus gadget
// ==========================================
async function hapusGadget(req, res, id) {
  const data = await bacaData();
  const index = data.findIndex((gadget) => gadget.id === id);

  if (index === -1) {
    return kirimError(
      res,
      404,
      `Gadget dengan id ${id} tidak ditemukan`
    );
  }

  const terhapus = data.splice(index, 1)[0];

  await simpanData(data);

  return kirimJSON(res, 200, {
    message: "Gadget berhasil dihapus",
    data: terhapus,
  });
}

// ==========================================
// GET /gadgets/:id/books
// Integrasi public API Open Library
// ==========================================
async function cariBukuTerkait(req, res, id) {
  const data = await bacaData();
  const gadget = data.find((item) => item.id === id);

  if (!gadget) {
    return kirimError(
      res,
      404,
      `Gadget dengan id ${id} tidak ditemukan`
    );
  }

  // Menentukan topik buku berdasarkan sistem operasi gadget
  const topikOS = {
    Android: "Android development",
    iOS: "iOS development",
    macOS: "programming",
    Windows: "computer programming",
  };

  const query = topikOS[gadget.os] || "computer technology";

  try {
    const apiURL = new URL(
      "https://openlibrary.org/search.json"
    );

    apiURL.searchParams.set("q", query);
    apiURL.searchParams.set("limit", "5");
    apiURL.searchParams.set(
      "fields",
      "title,author_name,first_publish_year,key"
    );

    const response = await fetch(apiURL);

    if (!response.ok) {
      return kirimError(
        res,
        502,
        "Public API Open Library gagal merespons"
      );
    }

    const hasil = await response.json();

    const buku = (hasil.docs || []).map((item) => ({
      title: item.title || "Judul tidak tersedia",
      authors: item.author_name || [],
      first_publish_year: item.first_publish_year || null,
      url: item.key ? `https://openlibrary.org${item.key}` : null,
    }));

    return kirimJSON(res, 200, {
      gadget: {
        id: gadget.id,
        name: gadget.name,
        os: gadget.os,
      },
      search_topic: query,
      total_results: hasil.numFound || 0,
      books: buku,
    });
  } catch {
    return kirimError(
      res,
      502,
      "Tidak dapat terhubung ke Open Library. Coba lagi nanti."
    );
  }
}

// ==========================================
// RESOURCE STORE DAN RELASI GADGET
// ==========================================

// GET /stores
async function daftarStore(req, res) {
  const stores = await bacaStores();

  return kirimJSON(res, 200, {
    total: stores.length,
    data: stores,
  });
}

// GET /stores/:id
async function detailStore(req, res, id) {
  const stores = await bacaStores();
  const store = stores.find((item) => item.id === id);

  if (!store) {
    return kirimError(
      res,
      404,
      `Store dengan id ${id} tidak ditemukan`
    );
  }

  const gadgets = await bacaData();
  const terkait = gadgets.filter((item) => item.storeId === id);

  return kirimJSON(res, 200, {
    data: store,
    total_gadgets: terkait.length,
    gadgets: terkait,
  });
}

// GET /stores/:id/gadgets
async function daftarGadgetStore(req, res, id) {
  const stores = await bacaStores();
  const store = stores.find((item) => item.id === id);

  if (!store) {
    return kirimError(
      res,
      404,
      `Store dengan id ${id} tidak ditemukan`
    );
  }

  const gadgets = await bacaData();
  const terkait = gadgets.filter((item) => item.storeId === id);

  return kirimJSON(res, 200, {
    store,
    total: terkait.length,
    data: terkait,
  });
}

// ==========================================
// ROUTER
// ==========================================
async function router(req, res) {
  const url = new URL(req.url, "http://localhost");
  const segmen = url.pathname.split("/").filter(Boolean);

  // ROUTE STORE
  if (segmen[0] === "stores") {
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET");
      return kirimError(
        res,
        405,
        `Method ${req.method} tidak didukung pada endpoint Store`
      );
    }

    if (segmen.length === 1) {
      return daftarStore(req, res);
    }

    if (
      segmen.length === 2 ||
      (segmen.length === 3 && segmen[2] === "gadgets")
    ) {
      const storeId = Number(segmen[1]);

      if (!Number.isInteger(storeId) || storeId < 1) {
        return kirimError(
          res,
          400,
          "id harus berupa bilangan bulat positif"
        );
      }

      if (segmen.length === 2) {
        return detailStore(req, res, storeId);
      }

      return daftarGadgetStore(req, res, storeId);
    }

    return kirimError(res, 404, "Endpoint tidak ditemukan");
  }

  // Endpoint Gadget tetap menggunakan route yang sudah ada
  if (segmen[0] !== "gadgets") {
    return kirimError(res, 404, "Endpoint tidak ditemukan");
  }

  // GET /gadgets dan POST /gadgets
  if (segmen.length === 1) {
    if (req.method === "GET") {
      return daftarGadget(req, res, url);
    }

    if (req.method === "POST") {
      return tambahGadget(req, res);
    }

    res.setHeader("Allow", "GET, POST");

    return kirimError(
      res,
      405,
      `Method ${req.method} tidak didukung pada endpoint ini`
    );
  }

  // Endpoint item harus berupa /gadgets/:id
  // atau /gadgets/:id/books
  if (segmen.length !== 2 && segmen.length !== 3) {
    return kirimError(res, 404, "Endpoint tidak ditemukan");
  }

  const id = Number(segmen[1]);

  if (!Number.isInteger(id) || id < 1) {
    return kirimError(
      res,
      400,
      "id harus berupa bilangan bulat positif"
    );
  }

  // GET /gadgets/:id/books
  if (segmen.length === 3) {
    if (segmen[2] === "books" && req.method === "GET") {
      return cariBukuTerkait(req, res, id);
    }

    return kirimError(res, 404, "Endpoint tidak ditemukan");
  }

  // GET, PUT, DELETE /gadgets/:id
  if (req.method === "GET") {
    return detailGadget(req, res, id);
  }

  if (req.method === "PUT") {
    return ubahGadget(req, res, id);
  }

  if (req.method === "DELETE") {
    return hapusGadget(req, res, id);
  }

  res.setHeader("Allow", "GET, PUT, DELETE");

  return kirimError(
    res,
    405,
    `Method ${req.method} tidak didukung pada endpoint ini`
  );
}

// ==========================================
// MENJALANKAN SERVER
// ==========================================
const server = http.createServer(async (req, res) => {
  console.log(
    `${new Date().toISOString()} ${req.method} ${req.url}`
  );

  try {
    await router(req, res);
  } catch (err) {
    if (err.statusCode) {
      return kirimError(res, err.statusCode, err.message);
    }

    console.error("Terjadi kesalahan:", err.message);

    if (!res.headersSent) {
      return kirimError(res, 500, "Terjadi kesalahan pada server");
    }

    res.end();
  }
});

server.listen(PORT, () => {
  console.log(`Server berjalan di http://localhost:${PORT}`);
});
