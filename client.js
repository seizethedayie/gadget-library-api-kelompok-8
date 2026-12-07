"use strict";

const fs = require("fs");
const path = require("path");
const readline = require("readline/promises");

// ================= CONFIG =================

function loadEnv() {
  const file = path.join(__dirname, ".env");
  if (!fs.existsSync(file)) return;

  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const text = line.trim();
    if (!text || text.startsWith("#")) continue;

    const i = text.indexOf("=");
    if (i < 1) continue;

    const key = text.slice(0, i).trim();
    const value = text.slice(i + 1).trim().replace(/^("|')(.*)\1$/, "$2");

    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnv();

const BASE_URL = (
  process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`
).replace(/\/+$/, "");

const API_KEY = process.env.API_KEY || "";

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

let token = "";
let user = null;

const ask = (q) => rl.question(q);
const validId = (id) => /^\d+$/.test(id) && Number(id) > 0;

// ================= REQUEST API =================

async function api(route, { method = "GET", body } = {}) {
  const headers = {
    "X-API-Key": API_KEY,
    Accept: "application/json"
  };

  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  let response;

  try {
    response = await fetch(BASE_URL + route, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10000)
    });
  } catch (err) {
    throw new Error(
      err.name === "TimeoutError"
        ? "Server tidak merespons."
        : "Tidak dapat terhubung. Pastikan server berjalan."
    );
  }

  const text = await response.text();
  let data;

  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = text;
  }

  console.log(`\nHTTP ${response.status}`);

  if (data && typeof data === "object") {
    const safe = { ...data };
    if (safe.accessToken) safe.accessToken = "[disembunyikan]";
    if (safe.token) safe.token = "[disembunyikan]";
    console.log(JSON.stringify(safe, null, 2));
  } else {
    console.log(data);
  }

  if (!response.ok) {
    console.log(
      response.status === 403
        ? "Akses ditolak: role tidak memiliki izin."
        : data.error || data.message || "Request gagal."
    );
  }

  return { ok: response.ok, status: response.status, data };
}

// ================= LOGIN =================

async function login() {
  const defaultEmail =
    process.env.ADMIN_EMAIL || "admin@gadgetlibrary.local";

  while (!user) {
    console.log("\n========== LOGIN ==========");

    const email =
      (await ask(`Email [${defaultEmail}]: `)).trim() || defaultEmail;

    const password = await ask("Password: ");

    if (!password) {
      console.log("Password wajib diisi.");
      continue;
    }

    const result = await api("/v2/auth/login", {
      method: "POST",
      body: { email, password }
    });

    const accessToken =
      result.data?.accessToken || result.data?.token;

    if (result.ok && accessToken && result.data.user) {
      if (!["admin", "reader"].includes(result.data.user.role)) {
        throw new Error("Role pengguna tidak dikenal.");
      }

      token = accessToken;
      user = result.data.user;

      console.log("\nLogin berhasil!");
      console.log("Email:", user.email);
      console.log("Role:", user.role);
      console.log("Token tersimpan sementara.");
      return;
    }

    if ((await ask("Coba login lagi? (y/n): ")).toLowerCase() !== "y") {
      throw new Error("Login dibatalkan.");
    }
  }
}

// ================= DATA GADGET =================

async function listGadgets() {
  const manufacturer = (await ask("Filter manufacturer (kosongkan untuk semua): ")).trim();
  const storeId = (await ask("Filter Store ID (kosongkan untuk semua): ")).trim();

  if (storeId && !validId(storeId)) {
    console.log("Store ID tidak valid.");
    return;
  }

  const params = new URLSearchParams();
  if (manufacturer) params.set("manufacturer", manufacturer);
  if (storeId) params.set("storeId", storeId);

  const result = await api(
    `/v2/gadgets${params.toString() ? "?" + params : ""}`
  );

  if (result.ok && result.data.data) {
    console.table(result.data.data.map(g => ({
      ID: g.id,
      Model: g.model,
      Manufacturer: g.manufacturer,
      OS: g.operatingSystem,
      Harga: g.price.amount,
      Store: g.store?.name || g.storeId
    })));
  }
}

async function gadgetDetail() {
  const id = (await ask("ID gadget: ")).trim();
  if (!validId(id)) return console.log("ID tidak valid.");

  await api(`/v2/gadgets/${id}`);
}

// ================= STORE =================

async function listStores() {
  const result = await api("/v2/stores");

  if (result.ok && result.data.data) {
    console.table(result.data.data);
  }
}

async function storeDetail() {
  const id = (await ask("ID store: ")).trim();
  if (!validId(id)) return console.log("ID tidak valid.");

  await api(`/v2/stores/${id}`);
}

// ================= INPUT GADGET =================

async function inputGadget() {
  const model = (await ask("Model gadget: ")).trim();
  const manufacturer = (await ask("Manufacturer: ")).trim();
  const operatingSystem = (await ask("Operating system: ")).trim();
  const rawPrice = (await ask("Harga (angka): ")).trim();
  const storeId = Number((await ask("Store ID: ")).trim());
  const amount = Number(rawPrice);

  if (!model || !manufacturer || !operatingSystem) {
    console.log("Semua informasi gadget wajib diisi.");
    return null;
  }

  if (!rawPrice || !Number.isFinite(amount) || amount < 0) {
    console.log("Harga tidak valid.");
    return null;
  }

  if (!Number.isInteger(storeId) || storeId < 1) {
    console.log("Store ID tidak valid.");
    return null;
  }

  return {
    model,
    manufacturer,
    operatingSystem,
    price: { amount, currency: "IDR" },
    storeId
  };
}

// ================= REST CRUD =================

async function createGadget() {
  const input = await inputGadget();
  if (!input) return;

  await api("/v2/gadgets", {
    method: "POST",
    body: input
  });
}

async function updateGadget() {
  const id = (await ask("ID gadget yang diubah: ")).trim();
  if (!validId(id)) return console.log("ID tidak valid.");

  const input = await inputGadget();
  if (!input) return;

  await api(`/v2/gadgets/${id}`, {
    method: "PUT",
    body: input
  });
}

async function deleteGadget() {
  const id = (await ask("ID gadget yang dihapus: ")).trim();
  if (!validId(id)) return console.log("ID tidak valid.");

  const confirm = (await ask(`Hapus gadget ${id}? (y/n): `)).toLowerCase();
  if (confirm !== "y") return console.log("Penghapusan dibatalkan.");

  await api(`/v2/gadgets/${id}`, { method: "DELETE" });
}

// ================= EXTERNAL API =================

async function externalSearch(type) {
  const books = type === "books";
  const keyword = books ? "programming" : "phone";
  const max = books ? 20 : 30;
  const defaultLimit = books ? 5 : 10;

  const q = (await ask(`Kata kunci [${keyword}]: `)).trim() || keyword;
  const raw = (await ask(`Jumlah hasil [${defaultLimit}]: `)).trim();
  const limit = raw ? Number(raw) : defaultLimit;

  if (!Number.isInteger(limit) || limit < 1 || limit > max) {
    return console.log(`Limit harus antara 1-${max}.`);
  }

  await api(
    `/v2/external/${type}?q=${encodeURIComponent(q)}&limit=${limit}`
  );
}

// ================= GRAPHQL QUERY =================

async function graphqlQuery() {
  console.log("\n1. Daftar gadget dan store");
  console.log("2. Detail gadget");
  console.log("3. Detail store dan gadget");

  const choice = (await ask("Pilih query: ")).trim();

  const fields = `
    id model manufacturer operatingSystem
    price { amount currency }
    storeId
    store { id name address city }
  `;

  let query, variables;

  if (choice === "1") {
    const manufacturer = (await ask("Manufacturer (opsional): ")).trim();
    const storeId = (await ask("Store ID (opsional): ")).trim();

    if (storeId && !validId(storeId)) return console.log("Store ID tidak valid.");

    query = `
      query ($manufacturer: String, $storeId: ID) {
        gadgets(manufacturer: $manufacturer, storeId: $storeId) {
          ${fields}
        }
      }`;

    variables = {
      manufacturer: manufacturer || null,
      storeId: storeId || null
    };

  } else if (choice === "2") {
    const id = (await ask("ID gadget: ")).trim();
    if (!validId(id)) return console.log("ID tidak valid.");

    query = `
      query ($id: ID!) {
        gadget(id: $id) { ${fields} }
      }`;

    variables = { id };

  } else if (choice === "3") {
    const id = (await ask("ID store: ")).trim();
    if (!validId(id)) return console.log("ID tidak valid.");

    query = `
      query ($id: ID!) {
        store(id: $id) {
          id name address city
          gadgets { ${fields} }
        }
      }`;

    variables = { id };

  } else {
    return console.log("Pilihan tidak tersedia.");
  }

  await api("/graphql", {
    method: "POST",
    body: { query, variables }
  });
}

// ================= GRAPHQL MUTATION =================

async function graphqlMutation() {
  console.log("\n1. Add gadget");
  console.log("2. Update gadget");
  console.log("3. Delete gadget");

  const choice = (await ask("Pilih mutation: ")).trim();
  const fields = `
    id model manufacturer operatingSystem
    price { amount currency }
    store { id name city }
  `;

  let query, variables;

  if (choice === "1" || choice === "2") {
    let id = null;

    if (choice === "2") {
      id = (await ask("ID gadget: ")).trim();
      if (!validId(id)) return console.log("ID tidak valid.");
    }

    const input = await inputGadget();
    if (!input) return;

    if (choice === "1") {
      query = `
        mutation ($input: GadgetInput!) {
          addGadget(input: $input) { ${fields} }
        }`;

      variables = {
        input: { ...input, storeId: String(input.storeId) }
      };
    } else {
      query = `
        mutation ($id: ID!, $input: GadgetInput!) {
          updateGadget(id: $id, input: $input) { ${fields} }
        }`;

      variables = {
        id,
        input: { ...input, storeId: String(input.storeId) }
      };
    }

  } else if (choice === "3") {
    const id = (await ask("ID gadget: ")).trim();
    if (!validId(id)) return console.log("ID tidak valid.");

    if ((await ask(`Yakin hapus gadget ${id}? (y/n): `)).toLowerCase() !== "y") {
      return console.log("Penghapusan dibatalkan.");
    }

    query = `
      mutation ($id: ID!) {
        deleteGadget(id: $id) { ${fields} }
      }`;

    variables = { id };

  } else {
    return console.log("Pilihan tidak tersedia.");
  }

  await api("/graphql", {
    method: "POST",
    body: { query, variables }
  });
}

// ================= MENU =================

function showMenu() {
  console.log("\n========== GADGET LIBRARY ==========");
  console.log(`User: ${user.email} | Role: ${user.role}`);
  console.log("------------------------------------");
  console.log("1. Daftar gadget");
  console.log("2. Detail gadget");
  console.log("3. Daftar store");
  console.log("4. Detail store");
  console.log("5. Cari buku (Open Library)");
  console.log("6. Cari produk (DummyJSON)");
  console.log("7. GraphQL Query");

  if (user.role === "admin") {
    console.log("------------------------------------");
    console.log("8. Tambah gadget (REST)");
    console.log("9. Ubah gadget (REST)");
    console.log("10. Hapus gadget (REST)");
    console.log("11. GraphQL Mutation");
  }

  console.log("------------------------------------");
  console.log("0. Keluar");
  console.log("====================================");
}

// ================= MAIN =================

async function main() {
  console.log("=== GADGET LIBRARY API - KELOMPOK 8 ===");
  console.log("Server:", BASE_URL);

  if (!API_KEY || API_KEY.length < 16) {
    throw new Error("API_KEY tidak valid. Periksa file .env.");
  }

  await login();

  while (true) {
    showMenu();

    const choice = (await ask("Pilih menu: ")).trim();

    try {
      switch (choice) {
        case "1": await listGadgets(); break;
        case "2": await gadgetDetail(); break;
        case "3": await listStores(); break;
        case "4": await storeDetail(); break;
        case "5": await externalSearch("books"); break;
        case "6": await externalSearch("products"); break;
        case "7": await graphqlQuery(); break;

        case "8":
          if (user.role === "admin") await createGadget();
          else console.log("Akses ditolak.");
          break;

        case "9":
          if (user.role === "admin") await updateGadget();
          else console.log("Akses ditolak.");
          break;

        case "10":
          if (user.role === "admin") await deleteGadget();
          else console.log("Akses ditolak.");
          break;

        case "11":
          if (user.role === "admin") await graphqlMutation();
          else console.log("Akses ditolak.");
          break;

        case "0":
          console.log("Client selesai. Token dihapus dari memori.");
          token = "";
          return;

        default:
          console.log("Pilihan tidak tersedia.");
      }
    } catch (error) {
      console.log("\nError:", error.message);
    }

    await ask("\nTekan Enter untuk kembali ke menu...");
  }
}

main()
  .catch(error => {
    console.error("\nConsole Client gagal:", error.message);
    process.exitCode = 1;
  })
  .finally(() => rl.close());