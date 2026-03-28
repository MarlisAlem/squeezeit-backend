const express = require("express");
const cors = require("cors");
const multer = require("multer");
const fs = require("fs");
const { exec } = require("child_process");
const archiver = require("archiver");
const sharp = require("sharp");
const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);

const app = express();
app.use(cors());
app.use(express.json());

const upload = multer({ dest: "uploads/" });

// ensure uploads folder exists
if (!fs.existsSync("uploads")) fs.mkdirSync("uploads");

/* ================= COMPRESS ================= */
app.post("/compress", upload.array("files", 5), async (req, res) => {
  try {
    if (!req.files) return res.status(400).send("No files");

    const zipName = `compressed-${Date.now()}.zip`;
    const output = fs.createWriteStream(zipName);
    const archive = archiver("zip");

    archive.pipe(output);

    for (let file of req.files) {
      const outputPath = `compressed-${file.filename}.jpg`;

      await sharp(file.path)
        .jpeg({ quality: 60 })
        .toFile(outputPath);

      archive.file(outputPath, { name: file.originalname });
    }

    await archive.finalize();

    output.on("close", () => {
      res.json({
        zipUrl: `${process.env.BACKEND_URL}/download/${zipName}`,
      });
    });
  } catch (err) {
    console.error(err);
    res.status(500).send("Error compressing");
  }
});

/* ================= DOWNLOAD ================= */
app.get("/download/:name", (req, res) => {
  const path = req.params.name;

  if (fs.existsSync(path)) {
    res.download(path, () => fs.unlinkSync(path));
  } else {
    res.status(404).send("Not found");
  }
});

/* ================= STRIPE ================= */
app.post("/create-checkout-session", async (req, res) => {
  const session = await stripe.checkout.sessions.create({
    payment_method_types: ["card"],
    mode: "payment",
    line_items: [
      {
        price_data: {
          currency: "usd",
          product_data: { name: "SqueezeIt Pro" },
          unit_amount: 499,
        },
        quantity: 1,
      },
    ],
    success_url: process.env.FRONTEND_URL,
    cancel_url: process.env.FRONTEND_URL,
  });

  res.json({ url: session.url });
});

/* ================= START ================= */
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log("Server running"));