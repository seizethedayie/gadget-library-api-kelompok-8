const http = require("http");
const readline = require("readline");

const HOST = "localhost";
const PORT = 3000;

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function tanya(pertanyaan) {
  return new Promise((resolve) => {
    rl.question(pertanyaan, resolve);
  });
}

function requestAPI(method, path, data = null) {
  return new Promise((resolve, reject) => {
    const body = data ? JSON.stringify(data) : null;

    const options = {
      hostname: HOST,
      port: PORT,
      path,
      method,
      headers: {
        Accept: "application/json",
      },
    };

    if (body) {
      options.headers["Content-Type"] = "application/json";
      options.headers["Content-Length"] = Buffer.byteLength(body);
    }

    const req = http.request(options, (res) => {
      let hasil = "";

      res.setEncoding("utf8");
      res.on("data", (chunk) => {
        hasil += chunk;
      });

      res.on("end", () => {
        let response;

        try {
          response = hasil ? JSON.parse(hasil) : null;
        } catch {
          response = hasil;
        }

        resolve({
          status: res.statusCode,
          data: response,
        });
      });
    });

    req.setTimeout(5000, () => {
      req.destroy(new Error("Request timeout"));
    });

    req.on("error", (err) => {
      if (err.code === "ECONNREFUSED") {
        reject(new Error("Server belum berjalan. Jalankan server.js dahulu."));
      } else {
        reject(new Error("Gagal menghubungi server: " + err.message));
      }
    });

    if (body) req.write(body);
    req.end();
  });
}

async function jalankanRequest(method, path, data = null) {
  try {
    const hasil = await requestAPI(method, path, data);

    console.log("\nHTTP Status:", hasil.status);
    console.log(JSON.stringify(hasil.data, null, 2));
  } catch (err) {
    console.log("\nError:", err.message);
  }
}

async function menu() {
  while (true) {
    console.log(`
===== GADGET LIBRARY API =====
1. Lihat semua gadget
2. Lihat detail gadget
3. Tambah gadget
4. Ubah gadget
5. Hapus gadget
6. Cari buku terkait gadget
0. Keluar
`);

    const pilihan = (await tanya("Pilih menu: ")).trim();

    if (pilihan === "0") break;

    if (pilihan === "1") {
      await jalankanRequest("GET", "/gadgets");
    } else if (pilihan === "2") {
      const id = (await tanya("Masukkan ID gadget: ")).trim();
      await jalankanRequest("GET", `/gadgets/${encodeURIComponent(id)}`);
    } else if (pilihan === "3" || pilihan === "4") {
      const id =
        pilihan === "4"
          ? (await tanya("Masukkan ID gadget: ")).trim()
          : null;

      const name = await tanya("Nama gadget: ");
      const brand = await tanya("Merek: ");
      const os = await tanya("Sistem operasi: ");
      const priceText = await tanya("Harga (angka): ");
      const price = Number(priceText);

      if (
        !name.trim() ||
        !brand.trim() ||
        !os.trim() ||
        priceText.trim() === "" ||
        !Number.isFinite(price) ||
        price < 0
      ) {
        console.log("Input tidak valid. Periksa kembali data gadget.");
        continue;
      }

      const gadget = { name, brand, os, price };

      if (pilihan === "3") {
        await jalankanRequest("POST", "/gadgets", gadget);
      } else {
        await jalankanRequest(
          "PUT",
          `/gadgets/${encodeURIComponent(id)}`,
          gadget
        );
      }
    } else if (pilihan === "5") {
      const id = (await tanya("Masukkan ID gadget: ")).trim();
      await jalankanRequest(
        "DELETE",
        `/gadgets/${encodeURIComponent(id)}`
      );
    } else if (pilihan === "6") {
      const id = (await tanya("Masukkan ID gadget: ")).trim();
      await jalankanRequest(
        "GET",
        `/gadgets/${encodeURIComponent(id)}/books`
      );
    } else {
      console.log("Pilihan tidak tersedia.");
    }
  }

  rl.close();
  console.log("Client selesai.");
}

menu().catch((err) => {
  console.error("Terjadi kesalahan:", err.message);
  rl.close();
});