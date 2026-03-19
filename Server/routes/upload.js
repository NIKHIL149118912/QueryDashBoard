// server/routes/upload.js

import express from "express";
import multer from "multer";
import Papa from "papaparse";
import mongoose from "mongoose";
import { uploadState } from "../state.js";

const router = express.Router();
const upload = multer({
	storage: multer.memoryStorage(),
	limits: { fileSize: 10 * 1024 * 1024 },
});

router.post("/", upload.single("file"), async (req, res) => {
	try {
		if (!req.file) return res.status(400).json({ error: "No file provided." });
		if (!req.file.originalname.endsWith(".csv"))
			return res.status(400).json({ error: "Only CSV files are supported." });

		const text = req.file.buffer.toString("utf-8");

		const {
			data: rows,
			meta,
			errors,
		} = Papa.parse(text, {
			header: true,
			skipEmptyLines: true,
			dynamicTyping: true,
			delimiter: "",
			relaxColumnCount: true,
			transformHeader: (h) => h.trim().replace(/\s+/g, "_").toLowerCase(),
			transform: (v) => (typeof v === "string" ? v.trim() : v),
		});

		const fatalErrors = errors.filter(
			(e) => e.type === "Delimiter" || e.type === "Quotes",
		);
		if (fatalErrors.length > 0)
			return res
				.status(400)
				.json({ error: `CSV parse error: ${fatalErrors[0].message}` });

		const columns = meta.fields ?? [];
		if (!rows.length || !columns.length)
			return res.status(400).json({ error: "CSV appears to be empty." });

		const collectionName = sanitize(req.file.originalname);

		// Drop old version if re-uploaded
		if (mongoose.connection.collections[collectionName]) {
			await mongoose.connection.collections[collectionName].drop();
		}

		// Insert into MongoDB
		const collection = mongoose.connection.collection(collectionName);
		await collection.insertMany(rows);

		// Build schema string for LLM with sample values
		const colDetails = columns
			.map((c) => {
				const samples = [
					...new Set(
						rows
							.slice(0, 5)
							.map((r) => r[c])
							.filter((v) => v != null),
					),
				];
				return `  ${c}  (e.g. ${samples.slice(0, 3).join(", ")})`;
			})
			.join("\n");

		const schema = `
COLLECTION: ${collectionName}
${colDetails}

Total documents: ${rows.length}
`.trim();

		// ── Save to shared state ───────────────────────────────────────────────
		uploadState.collectionName = collectionName;
		uploadState.schema = schema;

		console.log(
			`[upload] Stored collection: ${collectionName}, rows: ${rows.length}`,
		);

		return res.json({
			success: true,
			collectionName,
			rowCount: rows.length,
			columns,
			schema,
		});
	} catch (err) {
		console.error("[/api/upload]", err);
		res.status(500).json({ error: err.message });
	}
});

function sanitize(filename) {
	return (
		filename
			.replace(/\.csv$/i, "")
			.replace(/[^a-zA-Z0-9_]/g, "_")
			.toLowerCase()
			.slice(0, 40) || "uploaded_data"
	);
}

export default router;
