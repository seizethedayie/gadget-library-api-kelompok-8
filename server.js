
const http = require("http");
const fs = require("fs/promises");
const path = require("path");
console.log("=== GADGET LIBRARY API ===");
console.log("Kelompok: [8]");
console.log("Anggota:");
console.log("1. Adelia Hafsani - F5512520054");
console.log("2. Khalifah Azarine - F5512520062");
console.log("3. Mulya Zazillah - F5512520068");
console.log("4. Nurul Asma - F5512520078");
const PORT = 3000;
const DATA_FILE = path.join(__dirname, "data", "gadgets.json");
const STORE_FILE = path.join(__dirname, "data", "stores.json");
const SUNSET_DATE = "Fri, 31 Dec 2027 23:59:59 GMT";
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
  return kirimJSON(res, statusCode, { error: pesan });
}
function beriHeaderV1(res) {
  res.setHeader("Sunset", SUNSET_DATE);
  res.setHeader("Deprecation", "true");
  res.setHeader("Link", '</v2/gadgets>; rel="successor-version"');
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
async function bacaStores() {
  const isi = await fs.readFile(STORE_FILE, "utf-8");
  return JSON.parse(isi);
}
async function storeTersedia(storeId) {
  const stores = await bacaStores();
  return stores.some((store) => store.id === storeId);
}
// ==========================================
// KONVERSI FORMAT V1 DAN V2
// Data internal tetap memakai format Sub-CPMK 4.
// ==========================================
function formatGadgetV1(gadget) {
  return {
    id: gadget.id,
    name: gadget.name,
    brand: gadget.brand,
    os: gadget.os,
    price: gadget.price,
  };
}
function formatGadgetV2(gadget, stores) {
  const store = stores.find((item) => item.id === gadget.storeId);
  return {
    id: gadget.id,
    model: gadget.name,
    manufacturer: gadget.brand,
    operatingSystem: gadget.os,
    price: {
      amount: gadget.price,
      currency: "IDR",
    },
    storeId: gadget.storeId,
    store: store
      ? {
          id: store.id,
          name: store.name,
          address: store.address,
          city: store.city,
        }
      : null,
  };
}
function validasiInputV2(input) {
  const errors = [];
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return ["Body harus berupa object JSON"];
  }
  if (typeof input.model !== "string" || !input.model.trim()) {
    errors.push("model wajib diisi sebagai teks");
  }
  if (typeof input.manufacturer !== "string" || !input.manufacturer.trim()) {
    errors.push("manufacturer wajib diisi sebagai teks");
  }
  if (typeof input.operatingSystem !== "string" || !input.operatingSystem.trim()) {
    errors.push("operatingSystem wajib diisi sebagai teks");
  }
  if (
    !input.price ||
    typeof input.price !== "object" ||
    Array.isArray(input.price) ||
    typeof input.price.amount !== "number" ||
    !Number.isFinite(input.price.amount) ||
    input.price.amount < 0
  ) {
    errors.push("price.amount wajib berupa angka nol atau lebih");
  } else if (
    input.price.currency !== undefined &&
    input.price.currency !== "IDR"
  ) {
    errors.push("Mata uang yang didukung saat ini hanya IDR");
  }
  if (!Number.isInteger(input.storeId) || input.storeId < 1) {
    errors.push("storeId wajib berupa bilangan bulat positif");
  }
  return errors;
}
function ubahInputV2KeInternal(input, id) {
  return {
    id,
    name: input.model.trim(),
    brand: input.manufacturer.trim(),
    os: input.operatingSystem.trim(),
    price: input.price.amount,
    storeId: input.storeId,
  };
}
// ==========================================
// VALIDASI REQUEST BODY V1 / LEGACY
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
      if (body.trim() === "") return resolve(null);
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
  if (!input || typeof input !== "object" || Array.isArray(input)) {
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
// OPERASI GADGET FORMAT LAMA / LEGACY
// ==========================================
async function daftarGadget(req, res, url) {
  let data = await bacaData();
  const brand = url.searchParams.get("brand");
  if (brand) {
    data = data.filter(
      (item) => item.brand.toLowerCase() === brand.toLowerCase()
    );
  }
  return kirimJSON(res, 200, {
    total: data.length,
    data,
  });
}
async function detailGadget(req, res, id) {
  const data = await bacaData();
  const item = data.find((gadget) => gadget.id === id);
  if (!item) {
    return kirimError(res, 404, `Gadget dengan id ${id} tidak ditemukan`);
  }
  return kirimJSON(res, 200, item);
}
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
    return kirimError(res, 400, "storeId harus merujuk pada store yang tersedia");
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
    return kirimError(res, 400, "storeId harus merujuk pada store yang tersedia");
  }
  const data = await bacaData();
  const index = data.findIndex((gadget) => gadget.id === id);
  if (index === -1) {
    return kirimError(res, 404, `Gadget dengan id ${id} tidak ditemukan`);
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
async function hapusGadget(req, res, id) {
  const data = await bacaData();
  const index = data.findIndex((gadget) => gadget.id === id);
  if (index === -1) {
    return kirimError(res, 404, `Gadget dengan id ${id} tidak ditemukan`);
  }
  const terhapus = data.splice(index, 1)[0];
  await simpanData(data);
  return kirimJSON(res, 200, {
    message: "Gadget berhasil dihapus",
    data: terhapus,
  });
}
// ==========================================
// OPERASI GADGET V2: FIELD DAN HARGA BARU
// ==========================================
async function daftarGadgetV2(req, res, url) {
  let data = await bacaData();
  const stores = await bacaStores();
  const manufacturer = url.searchParams.get("manufacturer");
  const storeIdParam = url.searchParams.get("storeId");
  if (manufacturer) {
    data = data.filter(
      (item) => item.brand.toLowerCase() === manufacturer.toLowerCase()
    );
  }
  if (storeIdParam !== null) {
    const storeId = Number(storeIdParam);
    if (!Number.isInteger(storeId) || storeId < 1) {
      return kirimError(res, 400, "storeId harus berupa bilangan bulat positif");
    }
    data = data.filter((item) => item.storeId === storeId);
  }
  return kirimJSON(res, 200, {
    total: data.length,
    data: data.map((item) => formatGadgetV2(item, stores)),
  });
}
async function detailGadgetV2(req, res, id) {
  const data = await bacaData();
  const gadget = data.find((item) => item.id === id);
  if (!gadget) {
    return kirimError(res, 404, `Gadget dengan id ${id} tidak ditemukan`);
  }
  const stores = await bacaStores();
  return kirimJSON(res, 200, {
    data: formatGadgetV2(gadget, stores),
  });
}
async function tambahGadgetV2(req, res) {
  const input = await bacaBody(req);
  const errors = validasiInputV2(input);
  if (errors.length) {
    return kirimJSON(res, 400, {
      error: "Input V2 tidak valid",
      details: errors,
    });
  }
  if (!(await storeTersedia(input.storeId))) {
    return kirimError(res, 400, "storeId harus merujuk pada store yang tersedia");
  }
  const data = await bacaData();
  const idBaru =
    data.length === 0
      ? 1
      : Math.max(...data.map((item) => item.id)) + 1;
  const item = ubahInputV2KeInternal(input, idBaru);
  data.push(item);
  await simpanData(data);
  const stores = await bacaStores();
  res.setHeader("Location", `/v2/gadgets/${idBaru}`);
  return kirimJSON(res, 201, {
    message: "Gadget berhasil ditambahkan",
    data: formatGadgetV2(item, stores),
  });
}
async function ubahGadgetV2(req, res, id) {
  const data = await bacaData();
  const index = data.findIndex((item) => item.id === id);
  if (index === -1) {
    return kirimError(res, 404, `Gadget dengan id ${id} tidak ditemukan`);
  }
  const input = await bacaBody(req);
  const errors = validasiInputV2(input);
  if (errors.length) {
    return kirimJSON(res, 400, {
      error: "Input V2 tidak valid",
      details: errors,
    });
  }
  if (!(await storeTersedia(input.storeId))) {
    return kirimError(res, 400, "storeId harus merujuk pada store yang tersedia");
  }
  data[index] = ubahInputV2KeInternal(input, id);
  await simpanData(data);
  const stores = await bacaStores();
  return kirimJSON(res, 200, {
    message: "Gadget berhasil diperbarui",
    data: formatGadgetV2(data[index], stores),
  });
}
async function hapusGadgetV2(req, res, id) {
  const data = await bacaData();
  const index = data.findIndex((item) => item.id === id);
  if (index === -1) {
    return kirimError(res, 404, `Gadget dengan id ${id} tidak ditemukan`);
  }
  const terhapus = data.splice(index, 1)[0];
  await simpanData(data);
  const stores = await bacaStores();
  return kirimJSON(res, 200, {
    message: "Gadget berhasil dihapus",
    data: formatGadgetV2(terhapus, stores),
  });
}
// ==========================================
// OPEN LIBRARY: KOMPATIBEL DENGAN V1 DAN V2
// ==========================================
async function cariBukuTerkait(req, res, id, versi = "legacy", url = null) {
  const data = await bacaData();
  const gadget = data.find((item) => item.id === id);
  if (!gadget) {
    return kirimError(res, 404, `Gadget dengan id ${id} tidak ditemukan`);
  }
  const topikOS = {
    Android: "Android development",
    iOS: "iOS development",
    macOS: "programming",
    Windows: "computer programming",
  };
  const query =
    versi === "v2" && url?.searchParams.get("q")
      ? url.searchParams.get("q").trim()
      : topikOS[gadget.os] || "computer technology";
  const rawLimit = versi === "v2"
    ? Number(url?.searchParams.get("limit") || 5)
    : 5;
  const limit =
    Number.isInteger(rawLimit) && rawLimit >= 1 && rawLimit <= 20
      ? rawLimit
      : 5;
  try {
    const apiURL = new URL("https://openlibrary.org/search.json");
    apiURL.searchParams.set("q", query);
    apiURL.searchParams.set("limit", String(limit));
    apiURL.searchParams.set(
      "fields",
      "title,author_name,first_publish_year,key"
    );
    const response = await fetch(apiURL, {
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      if (versi === "v2") {
        return kirimJSON(res, 200, {
          gadget: {
            id: gadget.id,
            model: gadget.name,
            operatingSystem: gadget.os,
          },
          source: "Open Library",
          available: false,
          query,
          total: 0,
          data: [],
          message: "Data buku sementara tidak tersedia",
        });
      }
      return kirimError(res, 502, "Public API Open Library gagal merespons");
    }
    const hasil = await response.json();
    const buku = (hasil.docs || []).map((item) => ({
      title: item.title || "Judul tidak tersedia",
      authors: item.author_name || [],
      first_publish_year: item.first_publish_year || null,
      url: item.key ? `https://openlibrary.org${item.key}` : null,
    }));
    if (versi === "v2") {
      return kirimJSON(res, 200, {
        gadget: {
          id: gadget.id,
          model: gadget.name,
          operatingSystem: gadget.os,
        },
        source: "Open Library",
        available: true,
        query,
        total: hasil.numFound || 0,
        data: buku,
      });
    }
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
  } catch (error) {
    if (versi === "v2") {
      return kirimJSON(res, 200, {
        gadget: {
          id: gadget.id,
          model: gadget.name,
          operatingSystem: gadget.os,
        },
        source: "Open Library",
        available: false,
        query,
        total: 0,
        data: [],
        message:
          error.name === "TimeoutError" || error.name === "AbortError"
            ? "Open Library tidak merespons dalam batas waktu"
            : "Data buku sementara tidak tersedia",
      });
    }
    return kirimError(
      res,
      502,
      "Tidak dapat terhubung ke Open Library. Coba lagi nanti."
    );
  }
}
// ==========================================
// PUBLIC API: OPEN LIBRARY SEARCH
// GET /v2/external/books?q=programming&limit=5
// ==========================================
async function cariBukuExternal(req, res, url) {
  const query = (url.searchParams.get("q") || "programming").trim();
  const limitParam = url.searchParams.get("limit");
  const limit = limitParam === null ? 5 : Number(limitParam);
  if (!query || query.length > 100) {
    return kirimError(res, 400, "Parameter q wajib diisi dan maksimal 100 karakter");
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 20) {
    return kirimError(res, 400, "limit harus berupa bilangan bulat antara 1 dan 20");
  }
  try {
    const apiURL = new URL("https://openlibrary.org/search.json");
    apiURL.searchParams.set("q", query);
    apiURL.searchParams.set("limit", String(limit));
    apiURL.searchParams.set(
      "fields",
      "title,author_name,first_publish_year,edition_count,cover_i,key"
    );
    const response = await fetch(apiURL, {
      headers: { "User-Agent": "GadgetLibraryAPI-Kelompok8/2.0" },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      return kirimJSON(res, 200, {
        source: "Open Library",
        available: false,
        query,
        total: 0,
        data: [],
        message: "Data buku sementara tidak tersedia",
      });
    }
    const hasil = await response.json();
    const books = (hasil.docs || []).map((item) => ({
      title: item.title || "Judul tidak tersedia",
      authors: item.author_name || [],
      firstPublishYear: item.first_publish_year || null,
      editionCount: item.edition_count || 0,
      coverId: item.cover_i || null,
      url: item.key ? `https://openlibrary.org${item.key}` : null,
    }));
    return kirimJSON(res, 200, {
      source: "Open Library",
      available: true,
      query,
      total: hasil.numFound || 0,
      data: books,
    });
  } catch (error) {
    return kirimJSON(res, 200, {
      source: "Open Library",
      available: false,
      query,
      total: 0,
      data: [],
      message:
        error.name === "TimeoutError" || error.name === "AbortError"
          ? "Open Library tidak merespons dalam batas waktu"
          : "Data buku sementara tidak tersedia",
    });
  }
}
// ==========================================
// PUBLIC API: DUMMYJSON PRODUCTS
// GET /v2/external/products?q=phone&limit=10
// ==========================================
async function cariProdukDummyJSON(req, res, url) {
  const query = (url.searchParams.get("q") || "phone").trim();
  const limitParam = url.searchParams.get("limit");
  const limit = limitParam === null ? 10 : Number(limitParam);
  if (!query || query.length > 100) {
    return kirimError(res, 400, "Parameter q wajib diisi dan maksimal 100 karakter");
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 30) {
    return kirimError(res, 400, "limit harus berupa bilangan bulat antara 1 dan 30");
  }
  try {
    const apiURL = new URL("https://dummyjson.com/products/search");
    apiURL.searchParams.set("q", query);
    apiURL.searchParams.set("limit", String(limit));
    apiURL.searchParams.set(
      "select",
      "id,title,description,category,brand,price,rating,stock,thumbnail"
    );
    const response = await fetch(apiURL, {
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      return kirimJSON(res, 200, {
        source: "DummyJSON",
        available: false,
        query,
        total: 0,
        data: [],
        message: "Data produk sementara tidak tersedia",
      });
    }
    const hasil = await response.json();
    const products = (hasil.products || []).map((item) => ({
      id: item.id,
      title: item.title || "Nama produk tidak tersedia",
      description: item.description || "",
      category: item.category || "",
      brand: item.brand || null,
      price: item.price ?? null,
      rating: item.rating ?? null,
      stock: item.stock ?? null,
      thumbnail: item.thumbnail || null,
    }));
    return kirimJSON(res, 200, {
      source: "DummyJSON",
      available: true,
      query,
      total: hasil.total || 0,
      data: products,
    });
  } catch (error) {
    return kirimJSON(res, 200, {
      source: "DummyJSON",
      available: false,
      query,
      total: 0,
      data: [],
      message:
        error.name === "TimeoutError" || error.name === "AbortError"
          ? "DummyJSON tidak merespons dalam batas waktu"
          : "Data produk sementara tidak tersedia",
    });
  }
}
// ==========================================
// RESOURCE STORE DAN RELASI GADGET
// ==========================================
async function daftarStore(req, res) {
  const stores = await bacaStores();
  return kirimJSON(res, 200, {
    total: stores.length,
    data: stores,
  });
}
async function detailStore(req, res, id) {
  const stores = await bacaStores();
  const store = stores.find((item) => item.id === id);
  if (!store) {
    return kirimError(res, 404, `Store dengan id ${id} tidak ditemukan`);
  }
  const gadgets = await bacaData();
  const terkait = gadgets.filter((item) => item.storeId === id);
  return kirimJSON(res, 200, {
    data: store,
    total_gadgets: terkait.length,
    gadgets: terkait,
  });
}
async function daftarGadgetStore(req, res, id) {
  const stores = await bacaStores();
  const store = stores.find((item) => item.id === id);
  if (!store) {
    return kirimError(res, 404, `Store dengan id ${id} tidak ditemukan`);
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
// RESOURCE STORE V2
// ==========================================
async function daftarStoreV2(req, res) {
  const stores = await bacaStores();
  return kirimJSON(res, 200, {
    total: stores.length,
    data: stores,
  });
}
async function detailStoreV2(req, res, id) {
  const stores = await bacaStores();
  const store = stores.find((item) => item.id === id);
  if (!store) {
    return kirimError(res, 404, `Store dengan id ${id} tidak ditemukan`);
  }
  const gadgets = (await bacaData()).filter((item) => item.storeId === id);
  return kirimJSON(res, 200, {
    data: store,
    total_gadgets: gadgets.length,
    gadgets: gadgets.map((item) => formatGadgetV2(item, stores)),
  });
}
async function daftarGadgetStoreV2(req, res, id) {
  const stores = await bacaStores();
  const store = stores.find((item) => item.id === id);
  if (!store) {
    return kirimError(res, 404, `Store dengan id ${id} tidak ditemukan`);
  }
  const gadgets = (await bacaData()).filter((item) => item.storeId === id);
  return kirimJSON(res, 200, {
    store,
    total: gadgets.length,
    data: gadgets.map((item) => formatGadgetV2(item, stores)),
  });
}
// ==========================================
// VALIDASI ID
// ==========================================
function ambilId(res, segment) {
  const id = Number(segment);
  if (!Number.isInteger(id) || id < 1) {
    kirimError(res, 400, "id harus berupa bilangan bulat positif");
    return null;
  }
  return id;
}
// ==========================================
// ROUTER V1: HANYA GET, FORMAT DATA LAMA
// ==========================================
async function routerV1(req, res, segmen, url) {
  beriHeaderV1(res);
  if (segmen[1] !== "gadgets") {
    return kirimError(res, 404, "Endpoint V1 tidak ditemukan");
  }
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return kirimError(res, 405, "V1 hanya menyediakan method GET");
  }
  if (segmen.length === 2) {
    const data = await bacaData();
    const brand = url.searchParams.get("brand");
    const filtered = brand
      ? data.filter((item) => item.brand.toLowerCase() === brand.toLowerCase())
      : data;
    return kirimJSON(res, 200, {
      total: filtered.length,
      data: filtered.map(formatGadgetV1),
    });
  }
  if (segmen.length === 3) {
    const id = ambilId(res, segmen[2]);
    if (id === null) return;
    const data = await bacaData();
    const gadget = data.find((item) => item.id === id);
    if (!gadget) {
      return kirimError(res, 404, `Gadget dengan id ${id} tidak ditemukan`);
    }
    return kirimJSON(res, 200, formatGadgetV1(gadget));
  }
  if (segmen.length === 4 && segmen[3] === "books") {
    const id = ambilId(res, segmen[2]);
    if (id === null) return;
    return cariBukuTerkait(req, res, id, "v1", url);
  }
  return kirimError(res, 404, "Endpoint V1 tidak ditemukan");
}
// ==========================================
// ROUTER V2: FORMAT BARU DAN CRUD LENGKAP
// ==========================================
async function routerV2(req, res, segmen, url) {
  const resource = segmen[1];
  if (resource === "gadgets") {
    if (segmen.length === 2) {
      if (req.method === "GET") return daftarGadgetV2(req, res, url);
      if (req.method === "POST") return tambahGadgetV2(req, res);
      res.setHeader("Allow", "GET, POST");
      return kirimError(res, 405, `Method ${req.method} tidak didukung pada endpoint ini`);
    }
    if (segmen.length === 3) {
      const id = ambilId(res, segmen[2]);
      if (id === null) return;
      if (req.method === "GET") return detailGadgetV2(req, res, id);
      if (req.method === "PUT") return ubahGadgetV2(req, res, id);
      if (req.method === "DELETE") return hapusGadgetV2(req, res, id);
      res.setHeader("Allow", "GET, PUT, DELETE");
      return kirimError(res, 405, `Method ${req.method} tidak didukung pada endpoint ini`);
    }
    if (segmen.length === 4 && segmen[3] === "books" && req.method === "GET") {
      const id = ambilId(res, segmen[2]);
      if (id === null) return;
      return cariBukuTerkait(req, res, id, "v2", url);
    }
    return kirimError(res, 404, "Endpoint V2 tidak ditemukan");
  }
  if (resource === "external") {
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET");
      return kirimError(res, 405, "Public API hanya menyediakan method GET");
    }
    if (segmen.length !== 3) {
      return kirimError(res, 404, "Endpoint Public API tidak ditemukan");
    }
    if (segmen[2] === "books") {
      return cariBukuExternal(req, res, url);
    }
    if (segmen[2] === "products") {
      return cariProdukDummyJSON(req, res, url);
    }
    return kirimError(res, 404, "Endpoint Public API tidak ditemukan");
  }
  if (resource === "stores") {
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET");
      return kirimError(res, 405, "Store hanya menyediakan method GET");
    }
    if (segmen.length === 2) {
      return daftarStoreV2(req, res);
    }
    if (
      segmen.length === 3 ||
      (segmen.length === 4 && segmen[3] === "gadgets")
    ) {
      const id = ambilId(res, segmen[2]);
      if (id === null) return;
      if (segmen.length === 3) {
        return detailStoreV2(req, res, id);
      }
      return daftarGadgetStoreV2(req, res, id);
    }
    return kirimError(res, 404, "Endpoint V2 tidak ditemukan");
  }
  return kirimError(res, 404, "Endpoint V2 tidak ditemukan");
}
// ==========================================
// ROUTER LAMA: MENJAGA ENDPOINT SEBELUM VERSIONING
// ==========================================
async function routerLegacy(req, res, segmen, url) {
  if (segmen[0] === "stores") {
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET");
      return kirimError(res, 405, `Method ${req.method} tidak didukung pada endpoint Store`);
    }
    if (segmen.length === 1) {
      return daftarStore(req, res);
    }
    if (
      segmen.length === 2 ||
      (segmen.length === 3 && segmen[2] === "gadgets")
    ) {
      const id = ambilId(res, segmen[1]);
      if (id === null) return;
      if (segmen.length === 2) {
        return detailStore(req, res, id);
      }
      return daftarGadgetStore(req, res, id);
    }
    return kirimError(res, 404, "Endpoint tidak ditemukan");
  }
  if (segmen[0] !== "gadgets") {
    return kirimError(res, 404, "Endpoint tidak ditemukan");
  }
  if (segmen.length === 1) {
    if (req.method === "GET") return daftarGadget(req, res, url);
    if (req.method === "POST") return tambahGadget(req, res);
    res.setHeader("Allow", "GET, POST");
    return kirimError(res, 405, `Method ${req.method} tidak didukung pada endpoint ini`);
  }
  if (segmen.length !== 2 && segmen.length !== 3) {
    return kirimError(res, 404, "Endpoint tidak ditemukan");
  }
  const id = ambilId(res, segmen[1]);
  if (id === null) return;
  if (segmen.length === 3) {
    if (segmen[2] === "books" && req.method === "GET") {
      return cariBukuTerkait(req, res, id);
    }
    return kirimError(res, 404, "Endpoint tidak ditemukan");
  }
  if (req.method === "GET") return detailGadget(req, res, id);
  if (req.method === "PUT") return ubahGadget(req, res, id);
  if (req.method === "DELETE") return hapusGadget(req, res, id);
  res.setHeader("Allow", "GET, PUT, DELETE");
  return kirimError(res, 405, `Method ${req.method} tidak didukung pada endpoint ini`);
}
// ==========================================
// ROUTER UTAMA
// ==========================================
async function router(req, res) {
  const url = new URL(req.url, "http://localhost");
  const segmen = url.pathname.split("/").filter(Boolean);
  if (segmen[0] === "v1") {
    return routerV1(req, res, segmen, url);
  }
  if (segmen[0] === "v2") {
    return routerV2(req, res, segmen, url);
  }
  return routerLegacy(req, res, segmen, url);
}
// ==========================================
// MENJALANKAN SERVER
// ==========================================
const server = http.createServer(async (req, res) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.url}`);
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
