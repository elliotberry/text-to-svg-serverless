import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";

async function fetchWorker(path: string, init?: RequestInit): Promise<Response> {
	return exports.default.fetch(`https://example.com${path}`, init);
}

describe("text-to-svg Worker", () => {
	it("serves a usage page", async () => {
		const response = await fetchWorker("/");
		expect(response.status).toBe(200);
		expect(response.headers.get("Content-Type")).toContain("text/html");
		expect(await response.text()).toContain("/svg?text=");
	});

	it("returns SVG with cache and CORS headers", async () => {
		const response = await fetchWorker("/svg?text=hello&fontSize=72&fill=black&anchor=top");
		expect(response.status).toBe(200);
		expect(response.headers.get("Content-Type")).toBe("image/svg+xml; charset=utf-8");
		expect(response.headers.get("Cache-Control")).toBe("public, max-age=86400");
		expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");

		const svg = await response.text();
		expect(svg).toContain('viewBox="0 0 180 72"');
		expect(svg).toContain('fill="black"');
		expect(svg).toContain("<path ");
	});

	it("renders CJK text", async () => {
		const response = await fetchWorker(`/svg?text=${encodeURIComponent("宇治")}&anchor=top`);
		expect(response.status).toBe(200);
		const svg = await response.text();
		expect(svg).toContain('viewBox="0 0 144 72"');
		expect(svg).toContain("<path ");
	});

	it("returns JSON metrics", async () => {
		const response = await fetchWorker("/metrics?text=hello&fontSize=72&anchor=top");
		expect(response.status).toBe(200);
		expect(response.headers.get("Content-Type")).toContain("application/json");
		expect(response.headers.get("Cache-Control")).toBe("public, max-age=86400");

		const metrics = await response.json<{ width: number; height: number; baseline: number }>();
		expect(metrics.width).toBe(180);
		expect(metrics.height).toBe(72);
		expect(metrics.baseline).toBeCloseTo(63.3515625, 3);
	});

	it("rejects missing text, oversized text, and unknown query keys", async () => {
		const missing = await fetchWorker("/svg");
		expect(missing.status).toBe(400);
		expect(missing.headers.get("Cache-Control")).toBe("no-store");

		const oversized = await fetchWorker(`/svg?text=${"a".repeat(201)}`);
		expect(oversized.status).toBe(400);

		const unknown = await fetchWorker("/svg?text=hello&foo=1");
		expect(unknown.status).toBe(400);

		const fontSize = await fetchWorker("/svg?text=hello&fontSize=999");
		expect(fontSize.status).toBe(400);
	});

	it("handles CORS preflight and unknown routes", async () => {
		const preflight = await fetchWorker("/svg", { method: "OPTIONS" });
		expect(preflight.status).toBe(204);
		expect(preflight.headers.get("Access-Control-Allow-Methods")).toContain("GET");

		const missing = await fetchWorker("/nope");
		expect(missing.status).toBe(404);
	});
});
