// server/index.js

import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { connectDB } from "./db.js";
import { uploadState } from "./state.js";
import dashboardRouter from "./routes/dashboard.js";
import uploadRouter from "./routes/upload.js";

dotenv.config();

const app  = express();
const PORT = process.env.PORT || 5000;

app.use(cors({ origin: "http://localhost:5173" }));
app.use(express.json({ limit: "10mb" }));

app.use("/api/dashboard", dashboardRouter);
app.use("/api/upload",    uploadRouter);

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));

// ── Debug endpoint — tells us everything about current state ──────────────────
app.get("/api/debug", async (req, res) => {
  try {
    const info = {
      mockMode:    process.env.MOCK_MODE,
      uploadState: uploadState,
      collections: Object.keys(mongoose.connection.collections),
    };

    // If a collection is uploaded, show sample doc + count
    if (uploadState.collectionName) {
      const col    = mongoose.connection.collection(uploadState.collectionName);
      const count  = await col.countDocuments();
      const sample = await col.findOne({});
      info.uploadedCollectionCount  = count;
      info.uploadedCollectionSample = sample;
      info.uploadedCollectionFields = sample ? Object.keys(sample) : [];
      info.numericFields = sample
        ? Object.keys(sample).filter((k) => k !== "_id" && typeof sample[k] === "number")
        : [];
      info.stringFields = sample
        ? Object.keys(sample).filter((k) => k !== "_id" && typeof sample[k] === "string")
        : [];
    }

    res.json(info);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

connectDB().then(() => {
  app.listen(PORT, () => console.log(`🚀 Server running at http://localhost:${PORT}`));
}).catch((err) => {
  console.error("❌ Failed to connect to MongoDB:", err.message);
  process.exit(1);
});