import {
	BarChart,
	Bar,
	LineChart,
	Line,
	AreaChart,
	Area,
	PieChart,
	Pie,
	Cell,
	ScatterChart,
	Scatter,
	XAxis,
	YAxis,
	CartesianGrid,
	Tooltip,
	Legend,
	ResponsiveContainer,
} from "recharts";

const COLORS = [
	"#6366f1",
	"#22d3ee",
	"#f59e0b",
	"#10b981",
	"#f43f5e",
	"#a855f7",
	"#3b82f6",
	"#84cc16",
];

// ─── Format values nicely ──────────────────────────────────────────────────────
const fmt = (value, unit) => {
	if (value == null || isNaN(value)) return value;
	if (unit === "$") {
		if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
		if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
		return `$${Number(value).toFixed(2)}`;
	}
	if (unit === "%") return `${Number(value).toFixed(1)}%`;
	if (typeof value === "number")
		return Number(value).toLocaleString(undefined, {
			maximumFractionDigits: 2,
		});
	return value;
};

// ─── Auto-detect keys from actual data if chart config keys are wrong ──────────
function resolveKeys(chart, data) {
	if (!data || !data.length) return chart;

	const dataKeys = Object.keys(data[0]);
	const numericKeys = dataKeys.filter((k) => typeof data[0][k] === "number");
	const stringKeys = dataKeys.filter((k) => typeof data[0][k] === "string");

	let { xKey, yKeys = [], dataKey, nameKey } = chart;

	// Fix xKey — must exist in data
	if (!xKey || !dataKeys.includes(xKey)) {
		xKey = stringKeys[0] || dataKeys[0];
	}

	// Fix yKeys — each must exist and be numeric in data
	const validYKeys = yKeys.filter(
		(k) => dataKeys.includes(k) && typeof data[0][k] === "number",
	);
	if (!validYKeys.length) {
		// Fall back to all numeric keys that aren't the xKey
		yKeys = numericKeys.filter((k) => k !== xKey);
		if (!yKeys.length) yKeys = numericKeys;
	} else {
		yKeys = validYKeys;
	}

	// Fix pie/donut keys
	if (!dataKey || !dataKeys.includes(dataKey)) {
		dataKey = numericKeys[0];
	}
	if (!nameKey || !dataKeys.includes(nameKey)) {
		nameKey = stringKeys[0] || xKey;
	}

	return { ...chart, xKey, yKeys, dataKey, nameKey };
}

// ─── Clean label — turn "avg_price" into "Avg Price" ──────────────────────────
function cleanLabel(key = "") {
	return key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

// ─── Shared tooltip style ──────────────────────────────────────────────────────
const tipStyle = {
	contentStyle: {
		background: "#111827",
		border: "1px solid #374151",
		borderRadius: 8,
		fontSize: 12,
	},
};

const axisStyle = { fill: "#9ca3af", fontSize: 11 };
const gridStyle = { strokeDasharray: "3 3", stroke: "#1f2937" };

// ─── Main component ────────────────────────────────────────────────────────────
export default function ChartRenderer({ chart, data }) {
	if (!data || data.length === 0)
		return (
			<div className="flex items-center justify-center h-48 text-gray-400 text-sm">
				No data returned for this query.
			</div>
		);

	// Auto-fix keys to match actual data
	const resolved = resolveKeys(chart, data);
	const {
		type,
		xKey,
		yKeys = [],
		dataKey,
		nameKey,
		stacked,
		unit = "",
	} = resolved;

	const commonProps = {
		data,
		margin: { top: 8, right: 24, left: 8, bottom: 48 },
	};

	const tooltipFormatter = (value, name) => [
		fmt(value, unit),
		cleanLabel(name),
	];

	const renderBars = () =>
		yKeys.map((key, i) => (
			<Bar
				key={key}
				dataKey={key}
				name={cleanLabel(key)}
				fill={COLORS[i % COLORS.length]}
				stackId={stacked ? "s" : undefined}
				radius={[4, 4, 0, 0]}
			/>
		));

	const renderLines = (Comp = Line) =>
		yKeys.map((key, i) => (
			<Comp
				key={key}
				type="monotone"
				dataKey={key}
				name={cleanLabel(key)}
				stroke={COLORS[i % COLORS.length]}
				strokeWidth={2}
				dot={false}
				fill={Comp === Area ? COLORS[i % COLORS.length] : undefined}
				fillOpacity={Comp === Area ? 0.15 : undefined}
				stackId={stacked ? "s" : undefined}
			/>
		));

	// ── Bar ──────────────────────────────────────────────────────────────────────
	if (type === "bar")
		return (
			<ResponsiveContainer width="100%" height={300}>
				<BarChart {...commonProps}>
					<CartesianGrid {...gridStyle} />
					<XAxis
						dataKey={xKey}
						tick={{ ...axisStyle }}
						label={{
							value: cleanLabel(xKey),
							position: "insideBottom",
							offset: -36,
							fill: "#6b7280",
							fontSize: 12,
						}}
						interval={0}
						angle={data.length > 6 ? -35 : 0}
						textAnchor={data.length > 6 ? "end" : "middle"}
					/>
					<YAxis
						tick={axisStyle}
						tickFormatter={(v) => fmt(v, unit)}
						label={{
							value: yKeys.map(cleanLabel).join(" / "),
							angle: -90,
							position: "insideLeft",
							offset: 10,
							fill: "#6b7280",
							fontSize: 11,
						}}
						width={70}
					/>
					<Tooltip formatter={tooltipFormatter} {...tipStyle} />
					<Legend
						formatter={(value) => cleanLabel(value)}
						wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
					/>
					{renderBars()}
				</BarChart>
			</ResponsiveContainer>
		);

	// ── Line ─────────────────────────────────────────────────────────────────────
	if (type === "line")
		return (
			<ResponsiveContainer width="100%" height={300}>
				<LineChart {...commonProps}>
					<CartesianGrid {...gridStyle} />
					<XAxis
						dataKey={xKey}
						tick={axisStyle}
						label={{
							value: cleanLabel(xKey),
							position: "insideBottom",
							offset: -36,
							fill: "#6b7280",
							fontSize: 12,
						}}
						interval={0}
						angle={data.length > 6 ? -35 : 0}
						textAnchor={data.length > 6 ? "end" : "middle"}
					/>
					<YAxis
						tick={axisStyle}
						tickFormatter={(v) => fmt(v, unit)}
						label={{
							value: yKeys.map(cleanLabel).join(" / "),
							angle: -90,
							position: "insideLeft",
							offset: 10,
							fill: "#6b7280",
							fontSize: 11,
						}}
						width={70}
					/>
					<Tooltip formatter={tooltipFormatter} {...tipStyle} />
					<Legend
						formatter={(value) => cleanLabel(value)}
						wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
					/>
					{renderLines(Line)}
				</LineChart>
			</ResponsiveContainer>
		);

	// ── Area ─────────────────────────────────────────────────────────────────────
	if (type === "area")
		return (
			<ResponsiveContainer width="100%" height={300}>
				<AreaChart {...commonProps}>
					<CartesianGrid {...gridStyle} />
					<XAxis
						dataKey={xKey}
						tick={axisStyle}
						label={{
							value: cleanLabel(xKey),
							position: "insideBottom",
							offset: -36,
							fill: "#6b7280",
							fontSize: 12,
						}}
						interval={0}
						angle={data.length > 6 ? -35 : 0}
						textAnchor={data.length > 6 ? "end" : "middle"}
					/>
					<YAxis
						tick={axisStyle}
						tickFormatter={(v) => fmt(v, unit)}
						label={{
							value: yKeys.map(cleanLabel).join(" / "),
							angle: -90,
							position: "insideLeft",
							offset: 10,
							fill: "#6b7280",
							fontSize: 11,
						}}
						width={70}
					/>
					<Tooltip formatter={tooltipFormatter} {...tipStyle} />
					<Legend
						formatter={(value) => cleanLabel(value)}
						wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
					/>
					{renderLines(Area)}
				</AreaChart>
			</ResponsiveContainer>
		);

	// ── Pie / Donut ───────────────────────────────────────────────────────────────
	if (type === "pie" || type === "donut")
		return (
			<ResponsiveContainer width="100%" height={320}>
				<PieChart>
					<Pie
						data={data}
						dataKey={dataKey}
						nameKey={nameKey}
						cx="50%"
						cy="50%"
						innerRadius={type === "donut" ? 70 : 0}
						outerRadius={110}
						paddingAngle={2}
						label={({ name, percent }) =>
							`${name} (${(percent * 100).toFixed(1)}%)`
						}
						labelLine={true}
					>
						{data.map((_, i) => (
							<Cell key={i} fill={COLORS[i % COLORS.length]} />
						))}
					</Pie>
					<Tooltip
						formatter={(value, name) => [fmt(value, unit), cleanLabel(name)]}
						{...tipStyle}
					/>
					<Legend
						formatter={(value) => cleanLabel(value)}
						wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
					/>
				</PieChart>
			</ResponsiveContainer>
		);

	// ── Scatter ───────────────────────────────────────────────────────────────────
	if (type === "scatter")
		return (
			<ResponsiveContainer width="100%" height={300}>
				<ScatterChart {...commonProps}>
					<CartesianGrid {...gridStyle} />
					<XAxis
						dataKey={xKey}
						tick={axisStyle}
						name={cleanLabel(xKey)}
						label={{
							value: cleanLabel(xKey),
							position: "insideBottom",
							offset: -36,
							fill: "#6b7280",
							fontSize: 12,
						}}
					/>
					<YAxis
						dataKey={yKeys[0]}
						tick={axisStyle}
						name={cleanLabel(yKeys[0])}
						tickFormatter={(v) => fmt(v, unit)}
						label={{
							value: cleanLabel(yKeys[0]),
							angle: -90,
							position: "insideLeft",
							fill: "#6b7280",
							fontSize: 11,
						}}
						width={70}
					/>
					<Tooltip
						cursor={{ strokeDasharray: "3 3" }}
						formatter={tooltipFormatter}
						{...tipStyle}
					/>
					<Scatter data={data} fill={COLORS[0]} name={cleanLabel(yKeys[0])} />
				</ScatterChart>
			</ResponsiveContainer>
		);

	return (
		<div className="text-gray-400 text-sm p-4">
			Unsupported chart type: {type}
		</div>
	);
}