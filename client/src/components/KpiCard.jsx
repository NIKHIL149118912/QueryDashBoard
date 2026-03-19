export default function KpiCard({ label, value, delta, trend }) {
	const trendColor =
		trend === "up" ? "text-emerald-400"
		: trend === "down" ? "text-red-400"
		: "text-gray-400";
	const arrow =
		trend === "up" ? "▲"
		: trend === "down" ? "▼"
		: "—";

	return (
		<div className="bg-gray-800 border border-gray-700 rounded-xl p-4 flex flex-col gap-1 min-w-[140px]">
			<span className="text-gray-400 text-xs uppercase tracking-wider">
				{label}
			</span>
			<span className="text-white text-2xl font-semibold">{value}</span>
			{delta && (
				<span className={`text-xs font-medium ${trendColor}`}>
					{arrow} {delta}
				</span>
			)}
		</div>
	);
}