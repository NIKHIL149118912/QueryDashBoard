const BASE = "/api";

export async function queryDashboard({
	prompt,
	history = [],
	uploadedSchema = null,
}) {
	const res = await fetch(`${BASE}/dashboard`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ prompt, history, uploadedSchema }),
	});
	if (!res.ok) throw new Error(`Server error: ${res.status}`);
	return res.json();
}

export async function uploadCSV(file) {
	const form = new FormData();
	form.append("file", file);
	const res = await fetch(`${BASE}/upload`, { method: "POST", body: form });
	if (!res.ok) throw new Error(`Upload failed: ${res.status}`);
	return res.json();
}