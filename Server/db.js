import mongoose from "mongoose";

// ─── Schemas ───────────────────────────────────────────────────────────────────

const saleSchema = new mongoose.Schema({
	date: String,
	quarter: String,
	year: Number,
	month: String,
	region: String,
	category: String,
	product: String,
	units_sold: Number,
	revenue: Number,
	cost: Number,
	profit: Number,
	sales_rep: String,
	channel: String,
});

const targetSchema = new mongoose.Schema({
	year: Number,
	quarter: String,
	region: String,
	category: String,
	target_revenue: Number,
});

const customerSchema = new mongoose.Schema({
	name: String,
	region: String,
	segment: String,
	join_date: String,
	lifetime_value: Number,
	orders: Number,
});

export const Sale = mongoose.model("Sale", saleSchema);
export const Target = mongoose.model("Target", targetSchema);
export const Customer = mongoose.model("Customer", customerSchema);

// ─── Connect ───────────────────────────────────────────────────────────────────

export async function connectDB() {
	const uri =
		process.env.MONGODB_URI || "mongodb://localhost:27017/bi_dashboard";
	await mongoose.connect(uri);
	console.log("✅ MongoDB connected");
	await seedIfEmpty();
}

// ─── Schema string for the LLM ─────────────────────────────────────────────────

export const DB_SCHEMA = `
COLLECTION: sales
  date        String   -- "YYYY-MM-DD"
  quarter     String   -- "Q1" | "Q2" | "Q3" | "Q4"
  year        Number
  month       String   -- "January" ... "December"
  region      String   -- "North" | "South" | "East" | "West" | "International"
  category    String   -- "Electronics" | "Apparel" | "Home Goods" | "Sports" | "Beauty"
  product     String
  units_sold  Number
  revenue     Number   -- USD
  cost        Number   -- USD
  profit      Number   -- revenue - cost
  sales_rep   String
  channel     String   -- "Online" | "In-Store" | "Partner"

COLLECTION: targets
  year           Number
  quarter        String
  region         String
  category       String
  target_revenue Number

COLLECTION: customers
  name            String
  region          String
  segment         String  -- "Enterprise" | "SMB" | "Consumer"
  join_date       String
  lifetime_value  Number
  orders          Number
`;

// ─── Seed ──────────────────────────────────────────────────────────────────────

async function seedIfEmpty() {
	const count = await Sale.countDocuments();
	if (count > 0) return;
	console.log("🌱 Seeding database...");

	const regions = ["North", "South", "East", "West", "International"];
	const categories = [
		"Electronics",
		"Apparel",
		"Home Goods",
		"Sports",
		"Beauty",
	];
	const channels = ["Online", "In-Store", "Partner"];
	const reps = [
		"Alice Wang",
		"Bob Patel",
		"Clara Singh",
		"David Osei",
		"Eva Müller",
	];
	const months = [
		"January",
		"February",
		"March",
		"April",
		"May",
		"June",
		"July",
		"August",
		"September",
		"October",
		"November",
		"December",
	];
	const products = {
		Electronics: ["Smart TV", "Laptop Pro", "Wireless Earbuds", "Tablet X"],
		Apparel: ["Winter Jacket", "Running Shoes", "Yoga Pants", "Denim Jeans"],
		"Home Goods": ["Coffee Maker", "Air Purifier", "Bed Set", "Kitchen Kit"],
		Sports: ["Tennis Racket", "Cycling Helmet", "Gym Bag", "Protein Shake"],
		Beauty: ["Serum Pack", "Moisturiser", "Lip Kit", "Foundation Set"],
	};

	const sales = [];
	for (const year of [2023, 2024]) {
		for (let m = 0; m < 12; m++) {
			const quarter = `Q${Math.floor(m / 3) + 1}`;
			const month = months[m];
			for (const region of regions) {
				for (const category of categories) {
					const units = Math.floor(Math.random() * 900) + 100;
					const price = Math.random() * 200 + 20;
					const revenue = parseFloat((units * price).toFixed(2));
					const cost = parseFloat(
						(revenue * (0.4 + Math.random() * 0.2)).toFixed(2),
					);
					const profit = parseFloat((revenue - cost).toFixed(2));
					const day = String(Math.floor(Math.random() * 28) + 1).padStart(
						2,
						"0",
					);
					sales.push({
						date: `${year}-${String(m + 1).padStart(2, "0")}-${day}`,
						quarter,
						year,
						month,
						region,
						category,
						product:
							products[category][
								Math.floor(Math.random() * products[category].length)
							],
						units_sold: units,
						revenue,
						cost,
						profit,
						sales_rep: reps[Math.floor(Math.random() * reps.length)],
						channel: channels[Math.floor(Math.random() * channels.length)],
					});
				}
			}
		}
	}
	await Sale.insertMany(sales);

	const targets = [];
	for (const year of [2023, 2024]) {
		for (const quarter of ["Q1", "Q2", "Q3", "Q4"]) {
			for (const region of regions) {
				for (const category of categories) {
					targets.push({
						year,
						quarter,
						region,
						category,
						target_revenue: Math.floor(Math.random() * 150000) + 80000,
					});
				}
			}
		}
	}
	await Target.insertMany(targets);

	const segments = ["Enterprise", "SMB", "Consumer"];
	const customers = [];
	for (let i = 1; i <= 200; i++) {
		customers.push({
			name: `Customer ${i}`,
			region: regions[i % regions.length],
			segment: segments[i % segments.length],
			join_date: `2022-${String((i % 12) + 1).padStart(2, "0")}-01`,
			lifetime_value: parseFloat((Math.random() * 50000 + 500).toFixed(2)),
			orders: Math.floor(Math.random() * 80) + 1,
		});
	}
	await Customer.insertMany(customers);

	console.log("✅ Database seeded with sample business data.");
}