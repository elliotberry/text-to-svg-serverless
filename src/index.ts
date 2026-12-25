import ipag from "../fonts/ipag.bin";
import TextToSVG from "./text-to-svg.js";

const MAX_TEXT_LENGTH = 200;
const MIN_FONT_SIZE = 1;
const MAX_FONT_SIZE = 256;
const ALLOWED_QUERY_KEYS = new Set([
	"text",
	"fontSize",
	"fill",
	"anchor",
	"x",
	"y",
	"kerning",
	"letterSpacing",
	"tracking",
]);
const ALLOWED_ANCHORS = new Set([
	"left",
	"center",
	"right",
	"baseline",
	"top",
	"middle",
	"bottom",
	"left baseline",
	"left top",
	"left middle",
	"left bottom",
	"center baseline",
	"center top",
	"center middle",
	"center bottom",
	"right baseline",
	"right top",
	"right middle",
	"right bottom",
]);
const FILL_PATTERN = /^(?:[a-zA-Z]+|#[0-9a-fA-F]{3,8}|rgba?\([^)]{1,64}\)|hsla?\([^)]{1,64}\))$/;
const CACHE_CONTROL = "public, max-age=86400";
const CORS_HEADERS = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Methods": "GET, OPTIONS",
	"Access-Control-Allow-Headers": "Content-Type",
};

let cachedTextToSVG: TextToSVG | undefined;

function getTextToSVG(): TextToSVG {
	if (!cachedTextToSVG) {
		cachedTextToSVG = new TextToSVG(ipag);
	}
	return cachedTextToSVG;
}

function corsHeaders(extra: Record<string, string> = {}): HeadersInit {
	return { ...CORS_HEADERS, ...extra };
}

function jsonResponse(body: unknown, status: number, cacheControl: string): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: corsHeaders({
			"Content-Type": "application/json; charset=utf-8",
			"Cache-Control": cacheControl,
		}),
	});
}

function errorResponse(message: string, status: number): Response {
	return jsonResponse({ error: message }, status, "no-store");
}

function parseBoolean(value: string | null, fallback: boolean): boolean {
	if (value === null || value === "") {
		return fallback;
	}
	if (value === "true" || value === "1") {
		return true;
	}
	if (value === "false" || value === "0") {
		return false;
	}
	throw new Error("kerning must be true or false");
}

function parseOptionalNumber(value: string | null, name: string): number | undefined {
	if (value === null || value === "") {
		return undefined;
	}
	const parsed = Number(value);
	if (!Number.isFinite(parsed)) {
		throw new Error(`${name} must be a finite number`);
	}
	return parsed;
}

function readOptions(url: URL, defaults: { anchor: string; fill?: string }) {
	for (const key of url.searchParams.keys()) {
		if (!ALLOWED_QUERY_KEYS.has(key)) {
			throw new Error(`Unknown query parameter: ${key}`);
		}
	}

	const text = url.searchParams.get("text");
	if (text === null) {
		throw new Error("Missing required query parameter: text");
	}
	if (text.length > MAX_TEXT_LENGTH) {
		throw new Error(`text must be at most ${MAX_TEXT_LENGTH} characters`);
	}

	const fontSize = parseOptionalNumber(url.searchParams.get("fontSize"), "fontSize") ?? 72;
	if (fontSize < MIN_FONT_SIZE || fontSize > MAX_FONT_SIZE) {
		throw new Error(`fontSize must be between ${MIN_FONT_SIZE} and ${MAX_FONT_SIZE}`);
	}

	const anchor = url.searchParams.get("anchor") || defaults.anchor;
	if (!ALLOWED_ANCHORS.has(anchor)) {
		throw new Error("anchor is not a supported value");
	}

	const fill = url.searchParams.get("fill") || defaults.fill;
	if (fill !== undefined && !FILL_PATTERN.test(fill)) {
		throw new Error("fill must be a simple CSS color");
	}

	const options: {
		fontSize: number;
		anchor: string;
		x?: number;
		y?: number;
		kerning: boolean;
		letterSpacing?: number;
		tracking?: number;
		attributes?: { fill: string };
	} = {
		fontSize,
		anchor,
		kerning: parseBoolean(url.searchParams.get("kerning"), true),
	};

	const x = parseOptionalNumber(url.searchParams.get("x"), "x");
	const y = parseOptionalNumber(url.searchParams.get("y"), "y");
	const letterSpacing = parseOptionalNumber(url.searchParams.get("letterSpacing"), "letterSpacing");
	const tracking = parseOptionalNumber(url.searchParams.get("tracking"), "tracking");

	if (x !== undefined) {
		options.x = x;
	}
	if (y !== undefined) {
		options.y = y;
	}
	if (letterSpacing !== undefined) {
		options.letterSpacing = letterSpacing;
	}
	if (tracking !== undefined) {
		options.tracking = tracking;
	}
	if (fill !== undefined) {
		options.attributes = { fill };
	}

	return { text, options };
}

function usagePage(): Response {
	const html = `<!doctype html>
<html lang="en">
<head>
	<meta charset="utf-8"/>
	<title>text-to-svg</title>
	<style>
		body { font-family: sans-serif; max-width: 42rem; margin: 2rem auto; line-height: 1.5; }
		code, pre { background: #f4f4f4; padding: 0.15rem 0.35rem; }
		img, object { max-width: 100%; border: 1px solid #ddd; }
	</style>
</head>
<body>
	<h1>text-to-svg</h1>
	<p>Convert text to SVG paths with IPA Gothic, including CJK.</p>
	<ul>
		<li><code>GET /svg?text=hello&amp;fontSize=72&amp;fill=black&amp;anchor=top</code> returns <code>image/svg+xml</code></li>
		<li><code>GET /metrics?text=hello&amp;fontSize=72&amp;anchor=top</code> returns JSON metrics</li>
	</ul>
	<p>Limits: text up to ${MAX_TEXT_LENGTH} characters, fontSize ${MIN_FONT_SIZE}–${MAX_FONT_SIZE}.</p>
	<p>Example:</p>
	<object data="/svg?text=%E5%AE%87%E6%B2%BB&amp;fontSize=72&amp;fill=black&amp;anchor=top" type="image/svg+xml" width="180" height="72">宇治</object>
</body>
</html>`;

	return new Response(html, {
		headers: corsHeaders({
			"Content-Type": "text/html; charset=utf-8",
			"Cache-Control": CACHE_CONTROL,
		}),
	});
}

export default {
	fetch(request: Request): Response {
		if (request.method === "OPTIONS") {
			return new Response(null, {
				status: 204,
				headers: corsHeaders({ "Cache-Control": "no-store" }),
			});
		}

		if (request.method !== "GET") {
			return errorResponse("Method not allowed", 405);
		}

		const url = new URL(request.url);

		try {
			if (url.pathname === "/" || url.pathname === "") {
				return usagePage();
			}

			if (url.pathname === "/svg") {
				const { text, options } = readOptions(url, { anchor: "top", fill: "black" });
				const svg = getTextToSVG().getSVG(text, options);
				return new Response(svg, {
					headers: corsHeaders({
						"Content-Type": "image/svg+xml; charset=utf-8",
						"Cache-Control": CACHE_CONTROL,
					}),
				});
			}

			if (url.pathname === "/metrics") {
				const { text, options } = readOptions(url, { anchor: "top" });
				const metrics = getTextToSVG().getMetrics(text, options);
				return jsonResponse(metrics, 200, CACHE_CONTROL);
			}

			return errorResponse("Not found", 404);
		} catch (error) {
			const message = error instanceof Error ? error.message : "Invalid request";
			return errorResponse(message, 400);
		}
	},
} satisfies ExportedHandler;
