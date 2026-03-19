// server/routes/dashboard.js

import express from "express";
import mongoose from "mongoose";
import { buildSystemPrompt, buildUserMessage } from "../prompt.js";
import { Sale, Target, Customer } from "../db.js";
import { uploadState } from "../state.js";

const router    = express.Router();
const MOCK_MODE = process.env.MOCK_MODE === "true" || !process.env.ANTHROPIC_API_KEY;

let anthropic = null;
if (!MOCK_MODE) {
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
}

const SEEDED_COLLECTIONS = { sales: Sale, targets: Target, customers: Customer };

// ─── Mock responses for seeded data ───────────────────────────────────────────

const MOCK_RESPONSES = {
  default: {
    collection: "sales",
    pipeline: [
      { $match: { year: 2024 } },
      { $group: { _id: "$region", revenue: { $sum: "$revenue" }, units_sold: { $sum: "$units_sold" } } },
      { $project: { _id: 0, region: "$_id", revenue: { $round: ["$revenue", 2] }, units_sold: 1 } },
      { $sort: { revenue: -1 } },
    ],
    charts: [
      { type: "bar", title: "Total Revenue by Region — 2024", xKey: "region", yKeys: ["revenue"], unit: "$" },
      { type: "pie", title: "Revenue Share by Region", dataKey: "revenue", nameKey: "region", unit: "$" },
    ],
    kpis: [
      { label: "Total Revenue",    value: "$8.4M",  delta: "+12.3%", trend: "up" },
      { label: "Top Region",       value: "North",  delta: "+18.5%", trend: "up" },
      { label: "Total Units Sold", value: "52,400", delta: "+7.1%",  trend: "up" },
    ],
    insight: "The North region leads 2024 revenue at $2.1M, outperforming the next closest region by 18%.",
    followUps: ["Break down North region by category", "Compare 2024 vs 2023 revenue", "Which region has the highest profit margin?"],
    error: null,
  },
  monthly: {
    collection: "sales",
    pipeline: [
      { $match: { year: 2024 } },
      { $group: { _id: "$month", revenue: { $sum: "$revenue" }, profit: { $sum: "$profit" } } },
      { $project: { _id: 0, month: "$_id", revenue: { $round: ["$revenue", 2] }, profit: { $round: ["$profit", 2] } } },
    ],
    charts: [
      { type: "area", title: "Monthly Revenue Trend — 2024", xKey: "month", yKeys: ["revenue", "profit"], unit: "$" },
    ],
    kpis: [
      { label: "Best Month",   value: "October", delta: "+22%",   trend: "up" },
      { label: "Peak Revenue", value: "$980K",   delta: "+22%",   trend: "up" },
      { label: "Total Profit", value: "$2.9M",   delta: "+14.2%", trend: "up" },
    ],
    insight: "Q4 2024 shows the strongest performance with October reaching $980K.",
    followUps: ["Which category drove October peak?", "Show Q4 by region", "Compare monthly profit margins"],
    error: null,
  },
  category: {
    collection: "sales",
    pipeline: [
      { $match: { year: 2024 } },
      { $group: { _id: "$category", revenue: { $sum: "$revenue" }, units_sold: { $sum: "$units_sold" } } },
      { $project: { _id: 0, category: "$_id", revenue: { $round: ["$revenue", 2] }, units_sold: 1 } },
      { $sort: { revenue: -1 } },
    ],
    charts: [
      { type: "bar",   title: "Revenue by Category — 2024", xKey: "category", yKeys: ["revenue"], unit: "$" },
      { type: "donut", title: "Category Share", dataKey: "revenue", nameKey: "category", unit: "$" },
    ],
    kpis: [
      { label: "Top Category",    value: "Electronics", delta: "+24%", trend: "up" },
      { label: "Electronics Rev", value: "$2.3M",       delta: "+24%", trend: "up" },
    ],
    insight: "Electronics dominates 2024 with $2.3M revenue (27% of total).",
    followUps: ["Show Electronics monthly trend", "Which region sells most Electronics?", "Compare 2023 vs 2024 by category"],
    error: null,
  },
  hallucination: {
    collection: null, pipeline: [], charts: [], kpis: [], insight: "", followUps: [],
    error: "I can't answer that — the database doesn't contain that data. I can help with sales, revenue, targets, or customer data.",
  },
};

function getMockResponse(prompt) {
  const p = prompt.toLowerCase();
  if (p.includes("salary") || p.includes("stock") || p.includes("employee"))
    return MOCK_RESPONSES.hallucination;
  if (p.includes("month") || p.includes("trend") || p.includes("q3") || p.includes("q4"))
    return MOCK_RESPONSES.monthly;
  if (p.includes("category") || p.includes("product") || p.includes("electronics"))
    return MOCK_RESPONSES.category;
  return MOCK_RESPONSES.default;
}

// Dynamically build pipeline from actual uploaded collection
async function getMockResponseForUpload(collectionName, prompt) {
	try {
		const collection = mongoose.connection.collection(collectionName);

		// Fetch sample docs to analyze the data
		const samples = await collection.find({}).limit(20).toArray();
		if (!samples.length)
			return {
				collection: null,
				pipeline: [],
				charts: [],
				kpis: [],
				insight: "",
				followUps: [],
				error: "Uploaded collection is empty.",
			};

		const allColumns = Object.keys(samples[0]).filter((k) => k !== "_id");

		// ── Classify columns by analyzing actual values ────────────────────────
		const numericCols = [];
		const stringCols = [];
		const dateCols = [];

		for (const col of allColumns) {
			const values = samples.map((s) => s[col]).filter((v) => v != null);
			const numericCount = values.filter((v) => typeof v === "number").length;
			const stringCount = values.filter((v) => typeof v === "string").length;

			if (numericCount > stringCount) {
				// Check if it looks like a year (4-digit number between 1900-2100)
				const isYear = values.every(
					(v) =>
						typeof v === "number" &&
						v >= 1900 &&
						v <= 2100 &&
						Number.isInteger(v),
				);
				// Check if it looks like an ID (all unique integers)
				const uniqueVals = new Set(values.map(String));
				const isId =
					uniqueVals.size === values.length &&
					values.every((v) => Number.isInteger(v));

				numericCols.push({
					name: col,
					isYear,
					isId,
					avg: values.reduce((a, b) => a + b, 0) / values.length,
					uniqueCount: uniqueVals.size,
				});
			} else if (stringCount > 0) {
				const uniqueVals = new Set(values.map(String));
				stringCols.push({
					name: col,
					uniqueCount: uniqueVals.size,
					values: [...uniqueVals],
				});
			}
		}

		if (!numericCols.length || !stringCols.length)
			return {
				collection: null,
				pipeline: [],
				charts: [],
				kpis: [],
				insight: "",
				followUps: [],
				error: `Not enough columns to chart. Found: ${allColumns.join(", ")}`,
			};

		// ── Pick the best groupBy column from the prompt or auto-detect ────────
		// 1. Check if the prompt mentions any column name directly
		const promptLower = prompt.toLowerCase();

		const mentionedString = stringCols.find((c) =>
			promptLower.includes(c.name.toLowerCase()),
		);
		const mentionedNumeric = numericCols.find((c) =>
			promptLower.includes(c.name.toLowerCase()),
		);

		// 2. Auto-detect best groupBy — prefer low-cardinality string cols (good for grouping)
		//    e.g. "transmission" (2 values) beats "model" (50 values) beats "name" (1000 values)
		const bestGroupBy =
			mentionedString ??
			stringCols.sort((a, b) => {
				// Ideal group-by has 2-20 unique values
				const scoreA = Math.abs(a.uniqueCount - 10);
				const scoreB = Math.abs(b.uniqueCount - 10);
				return scoreA - scoreB;
			})[0];

		// 3. Auto-detect best value column — skip years, ids, prefer high-value metrics
		const bestValueCol =
			mentionedNumeric ??
			numericCols
				.filter((c) => !c.isId) // skip ID columns
				.sort((a, b) => {
					// Prefer non-year columns with high averages (likely prices/amounts)
					if (a.isYear && !b.isYear) return 1;
					if (!a.isYear && b.isYear) return -1;
					return b.avg - a.avg; // higher average = more interesting metric
				})[0] ??
			numericCols[0];

		const groupBy = bestGroupBy.name;
		const valueCol = bestValueCol.name;

		// ── Determine aggregation type from prompt ─────────────────────────────
		const isAverage =
			promptLower.includes("average") ||
			promptLower.includes("avg") ||
			promptLower.includes("mean");
		const isCount =
			promptLower.includes("count") ||
			promptLower.includes("how many") ||
			promptLower.includes("number of");
		const isMax =
			promptLower.includes("highest") ||
			promptLower.includes("maximum") ||
			promptLower.includes("max") ||
			promptLower.includes("top");
		const isMin =
			promptLower.includes("lowest") ||
			promptLower.includes("minimum") ||
			promptLower.includes("min");

		let aggOperator, aggLabel;
		if (isAverage) {
			aggOperator = { $avg: `$${valueCol}` };
			aggLabel = `avg_${valueCol}`;
		} else if (isCount) {
			aggOperator = { $sum: 1 };
			aggLabel = "count";
		} else if (isMax) {
			aggOperator = { $max: `$${valueCol}` };
			aggLabel = `max_${valueCol}`;
		} else if (isMin) {
			aggOperator = { $min: `$${valueCol}` };
			aggLabel = `min_${valueCol}`;
		} else {
			aggOperator = { $sum: `$${valueCol}` };
			aggLabel = `total_${valueCol}`;
		}

		// ── Build pipeline ─────────────────────────────────────────────────────
		const pipeline = [
			{ $group: { _id: `$${groupBy}`, [aggLabel]: aggOperator } },
			{
				$project: {
					_id: 0,
					[groupBy]: "$_id",
					[aggLabel]: { $round: [`$${aggLabel}`, 2] },
				},
			},
			{ $sort: { [aggLabel]: -1 } },
		];

		// ── Run it to get real data ────────────────────────────────────────────
		const rows = await collection.aggregate(pipeline).toArray();
		const total = rows.reduce((sum, r) => sum + (r[aggLabel] || 0), 0);
		const top = rows[0];
		const avg = total / (rows.length || 1);

		// ── Pick best chart type based on data shape ───────────────────────────
		const uniqueGroups = rows.length;
		const chartType =
			uniqueGroups <= 6 ? "pie"
			: uniqueGroups <= 15 ? "bar"
			: "bar";

		const charts = [
			{
				type: "bar",
				title: `${aggLabel.replace(/_/g, " ")} by ${groupBy}`,
				description: `Grouped by ${groupBy}`,
				xKey: groupBy,
				yKeys: [aggLabel],
				unit: "",
			},
		];

		// Add pie only if cardinality is low enough
		if (uniqueGroups <= 10) {
			charts.push({
				type: chartType,
				title: `${aggLabel.replace(/_/g, " ")} distribution`,
				dataKey: aggLabel,
				nameKey: groupBy,
				unit: "",
			});
		}

		// ── Build follow-up questions from actual columns ──────────────────────
		const otherStringCols = stringCols
			.filter((c) => c.name !== groupBy)
			.slice(0, 2);
		const otherNumericCols = numericCols
			.filter((c) => c.name !== valueCol && !c.isYear)
			.slice(0, 2);

		const followUps = [
			otherStringCols[0] ?
				`Show ${aggLabel.replace(/_/g, " ")} by ${otherStringCols[0].name}`
			:	`Show top 5 ${groupBy}s by ${valueCol}`,
			otherNumericCols[0] ?
				`Compare average ${otherNumericCols[0].name} by ${groupBy}`
			:	`What is the average ${valueCol}?`,
			otherStringCols[1] ?
				`Break down by ${otherStringCols[1].name}`
			:	`Which ${groupBy} has the lowest ${valueCol}?`,
		];

		return {
			collection: collectionName,
			pipeline,
			charts,
			kpis: [
				{
					label: `Total ${valueCol}`,
					value: total.toLocaleString(undefined, { maximumFractionDigits: 2 }),
					delta: "",
					trend: "neutral",
				},
				{
					label: `Top ${groupBy}`,
					value: String(top?.[groupBy] ?? "—"),
					delta: "",
					trend: "up",
				},
				{
					label: `Avg ${valueCol}`,
					value: avg.toLocaleString(undefined, { maximumFractionDigits: 2 }),
					delta: "",
					trend: "neutral",
				},
				{
					label: "Total Records",
					value: rows.length.toLocaleString(),
					delta: "",
					trend: "neutral",
				},
			],
			insight: `${top?.[groupBy]} leads with ${top?.[aggLabel]?.toLocaleString()} ${aggLabel.replace(/_/g, " ")} across ${rows.length} ${groupBy}s.`,
			followUps,
			error: null,
		};
	} catch (err) {
		console.error("[mock-upload] error:", err);
		return {
			collection: null,
			pipeline: [],
			charts: [],
			kpis: [],
			insight: "",
			followUps: [],
			error: err.message,
		};
	}
}

// ─── Route ─────────────────────────────────────────────────────────────────────

router.post("/", async (req, res) => {
  try {
    const { prompt, history = [], uploadedSchema } = req.body;
    if (!prompt?.trim())
      return res.status(400).json({ dashboard: null, data: [], error: "Prompt is required." });

    // Check shared state — not just the request body
    const isUploadedQuery = !!(uploadedSchema || uploadState.schema) && !!uploadState.collectionName;

    console.log(`[dashboard] prompt: "${prompt}" | isUpload: ${isUploadedQuery} | collection: ${uploadState.collectionName}`);

    let dashboard;

    if (MOCK_MODE) {
      dashboard = isUploadedQuery
        ? await getMockResponseForUpload(uploadState.collectionName, prompt)
        : getMockResponse(prompt);
    } else {
      // ── Live AI mode ────────────────────────────────────────────────────
      const schemaToUse  = uploadedSchema || uploadState.schema;
      const systemPrompt = buildSystemPrompt(schemaToUse);
      const userMessage  = buildUserMessage({ prompt, history });
      const messages = [
        ...history.map((h) => ({ role: h.role, content: h.content })),
        { role: "user", content: userMessage },
      ];

      const response = await anthropic.messages.create({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1500,
        system: systemPrompt,
        messages,
      });

      const rawText = response.content
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("");

      dashboard = parseJson(rawText);
      if (!dashboard)
        return res.status(500).json({ dashboard: null, data: [], error: "Failed to parse AI response." });
    }

    // ── Error guard ────────────────────────────────────────────────────────
    if (dashboard.error || !dashboard.collection || !dashboard.pipeline?.length)
      return res.json({ dashboard, data: [] });

    // ── Run aggregation ────────────────────────────────────────────────────
    let data;
    const col = dashboard.collection.toLowerCase();

    if (SEEDED_COLLECTIONS[col]) {
      data = await SEEDED_COLLECTIONS[col].aggregate(dashboard.pipeline);
    } else {
      const rawCol = mongoose.connection.collection(dashboard.collection);
      data = await rawCol.aggregate(dashboard.pipeline).toArray();
    }

    return res.json({ dashboard, data });

  } catch (err) {
    console.error("[/api/dashboard]", err);
    res.status(500).json({ dashboard: null, data: [], error: err.message });
  }
});

function parseJson(raw) {
  try {
    const cleaned = raw
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```\s*$/i, "")
      .trim();
    const parsed = JSON.parse(cleaned);
    if (!Array.isArray(parsed.charts) || !Array.isArray(parsed.kpis)) return null;
    if (!Array.isArray(parsed.followUps)) parsed.followUps = [];
    return parsed;
  } catch (err) {
    console.error("[parseJson]", err.message, "\nRaw:", raw);
    return null;
  }
}

export default router;