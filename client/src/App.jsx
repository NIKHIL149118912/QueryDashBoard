import { useState, useRef, useEffect } from "react";
import { queryDashboard, uploadCSV } from "./api";
import ChartRenderer from "./components/ChartRenderer";
import KpiCard from "./components/KpiCard";

const EXAMPLES = [
	"Show me total revenue by region for 2024",
	"Monthly sales trend for Q3 2024 by category",
	"Compare revenue vs targets by quarter for 2024",
];

export default function App() {
	const [prompt, setPrompt] = useState("");
	const [history, setHistory] = useState([]);
	const [dashboard, setDashboard] = useState(null);
	const [data, setData] = useState([]);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState(null);
	const [uploadedSchema, setUploadedSchema] = useState(null);
	const [uploadedFile, setUploadedFile] = useState(null);
	const [uploadLoading, setUploadLoading] = useState(false);
	const inputRef = useRef(null);

	useEffect(() => {
		inputRef.current?.focus();
	}, []);

	const handleSubmit = async (e, override) => {
		e?.preventDefault();
		const finalPrompt = override ?? prompt;
		if (!finalPrompt.trim() || loading) return;
		setLoading(true);
		setError(null);
		setPrompt("");
		try {
			const result = await queryDashboard({
				prompt: finalPrompt,
				history,
				uploadedSchema,
			});
			if (result.error) {
				setError(result.error);
			} else {
				setDashboard(result.dashboard);
				setData(result.data);
				setHistory((h) => [
					...h,
					{ role: "user", content: finalPrompt },
					{ role: "assistant", content: JSON.stringify(result.dashboard) },
				]);
			}
		} catch (err) {
			setError(err.message);
		} finally {
			setLoading(false);
		}
	};

	const handleUpload = async (e) => {
		const file = e.target.files?.[0];
		if (!file) return;
		setUploadLoading(true);
		try {
			const result = await uploadCSV(file);
			setUploadedSchema(result.schema);
			setUploadedFile({ name: file.name, rows: result.rowCount });
			setDashboard(null);
			setData([]);
			setHistory([]);
		} catch (err) {
			setError(err.message);
		} finally {
			setUploadLoading(false);
		}
	};

	return (
		<div className="min-h-screen bg-gray-950 text-white flex flex-col">
			{/* Header */}
			<header className="border-b border-gray-800 px-6 py-4 flex items-center justify-between">
				<div className="flex items-center gap-3">
					<div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-sm font-bold">
						BI
					</div>
					<span className="font-semibold text-lg tracking-tight">
						QueryDash
					</span>
				</div>
				<div className="flex items-center gap-3">
					{uploadedFile ?
						<div className="flex items-center gap-2 bg-indigo-900/40 border border-indigo-700 rounded-lg px-3 py-1.5 text-sm">
							<span className="text-indigo-300">📄 {uploadedFile.name}</span>
							<span className="text-gray-400">({uploadedFile.rows} rows)</span>
							<button
								onClick={() => {
									setUploadedFile(null);
									setUploadedSchema(null);
								}}
								className="text-gray-500 hover:text-red-400 ml-1"
							>
								✕
							</button>
						</div>
					:	<label className="cursor-pointer flex items-center gap-2 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-lg px-3 py-1.5 text-sm transition-colors">
							{uploadLoading ? "Uploading..." : "⬆ Upload CSV"}
							<input
								type="file"
								accept=".csv"
								className="hidden"
								onChange={handleUpload}
							/>
						</label>
					}
				</div>
			</header>

			{/* Main */}
			<main className="flex-1 overflow-y-auto px-4 py-8 max-w-6xl mx-auto w-full">
				{/* Empty state */}
				{!dashboard && !loading && !error && (
					<div className="flex flex-col items-center justify-center gap-8 mt-12">
						<div className="text-center">
							<h1 className="text-3xl font-bold mb-2">
								Ask your data anything
							</h1>
							<p className="text-gray-400">
								Type a business question and get an instant interactive
								dashboard.
							</p>
						</div>
						<div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full max-w-2xl">
							{EXAMPLES.map((q) => (
								<button
									key={q}
									onClick={() => handleSubmit(null, q)}
									className="text-left bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-xl p-4 text-sm text-gray-300 transition-colors"
								>
									"{q}"
								</button>
							))}
						</div>
					</div>
				)}

				{/* Loading skeleton */}
				{loading && (
					<div className="space-y-6 animate-pulse">
						<div className="flex gap-4">
							{[1, 2, 3].map((i) => (
								<div key={i} className="h-24 bg-gray-800 rounded-xl flex-1" />
							))}
						</div>
						<div className="h-72 bg-gray-800 rounded-xl" />
						<div className="h-72 bg-gray-800 rounded-xl" />
						<p className="text-center text-gray-500 text-sm">
							Generating your dashboard...
						</p>
					</div>
				)}

				{/* Error */}
				{error && !loading && (
					<div className="bg-red-900/30 border border-red-700 rounded-xl p-5 text-red-300 text-sm">
						<strong>Error:</strong> {error}
					</div>
				)}

				{/* Dashboard */}
				{dashboard && !loading && (
					<div className="space-y-6">
						{dashboard.insight && (
							<div className="bg-indigo-900/30 border border-indigo-700 rounded-xl px-5 py-3 text-indigo-200 text-sm">
								💡 {dashboard.insight}
							</div>
						)}
						{dashboard.kpis?.length > 0 && (
							<div className="flex gap-4 flex-wrap">
								{dashboard.kpis.map((kpi, i) => (
									<KpiCard key={i} {...kpi} />
								))}
							</div>
						)}
						{dashboard.charts?.map((chart, i) => (
							<div
								key={i}
								className="bg-gray-900 border border-gray-800 rounded-xl p-5"
							>
								<h2 className="font-semibold text-white mb-1">{chart.title}</h2>
								{chart.description && (
									<p className="text-gray-400 text-sm mb-3">
										{chart.description}
									</p>
								)}
								<ChartRenderer chart={chart} data={data} />
							</div>
						))}
						{dashboard.followUps?.length > 0 && (
							<div>
								<p className="text-gray-500 text-xs uppercase tracking-wider mb-2">
									Ask a follow-up
								</p>
								<div className="flex flex-wrap gap-2">
									{dashboard.followUps.map((q) => (
										<button
											key={q}
											onClick={() => handleSubmit(null, q)}
											className="bg-gray-800 hover:bg-indigo-900/50 border border-gray-700 hover:border-indigo-600 rounded-full px-4 py-1.5 text-sm text-gray-300 transition-colors"
										>
											{q}
										</button>
									))}
								</div>
							</div>
						)}
					</div>
				)}
			</main>

			{/* Input bar */}
			<div className="border-t border-gray-800 px-4 py-4 bg-gray-950">
				<form onSubmit={handleSubmit} className="max-w-6xl mx-auto flex gap-3">
					<input
						ref={inputRef}
						value={prompt}
						onChange={(e) => setPrompt(e.target.value)}
						placeholder={
							uploadedFile ?
								`Ask about ${uploadedFile.name}...`
							:	"e.g. Show me monthly revenue for Q3 by region..."
						}
						disabled={loading}
						className="flex-1 bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-sm text-white placeholder-gray-500 outline-none focus:border-indigo-500 transition-colors disabled:opacity-50"
					/>
					<button
						type="submit"
						disabled={!prompt.trim() || loading}
						className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-xl px-5 py-3 text-sm font-medium transition-colors"
					>
						{loading ? "..." : "Generate →"}
					</button>
				</form>
			</div>
		</div>
	);
}