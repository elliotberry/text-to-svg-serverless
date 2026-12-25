import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import TextToSVG from "../../src/text-to-svg.js";

const fontPath = join(import.meta.dirname, "../../fonts/ipag.ttf");

function loadFontBuffer(): ArrayBuffer {
	const bytes = readFileSync(fontPath);
	return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

const textToSVG = new TextToSVG(loadFontBuffer());

function expectAlmostEqual(actual: number, expected: number, epsilon = 0.001) {
	expect(Math.abs(actual - expected)).toBeLessThan(epsilon);
}

describe("TextToSVG", () => {
	it("parses IPA Gothic from an ArrayBuffer", () => {
		expect(textToSVG.font.unitsPerEm).toBeGreaterThan(0);
	});

	describe("getMetrics", () => {
		it("measures hello with the original IPA Gothic fixtures", () => {
			const metrics = textToSVG.getMetrics("hello");
			expectAlmostEqual(metrics.width, 180);
			expectAlmostEqual(metrics.height, 72);
			expectAlmostEqual(metrics.ascender, 63.3515625);
			expectAlmostEqual(metrics.descender, -8.6484375);
			expectAlmostEqual(metrics.y, -63.3515625);
			expectAlmostEqual(metrics.baseline, 0);
		});

		it("scales hello metrics with fontSize", () => {
			const small = textToSVG.getMetrics("hello", { fontSize: 10 });
			expectAlmostEqual(small.width, 25);
			expectAlmostEqual(small.height, 10);

			const large = textToSVG.getMetrics("hello", { fontSize: 100 });
			expectAlmostEqual(large.width, 250);
			expectAlmostEqual(large.height, 100);
		});

		it("applies letterSpacing and tracking to hello", () => {
			expectAlmostEqual(textToSVG.getMetrics("hello", { letterSpacing: 0.2 }).width, 252);
			expectAlmostEqual(textToSVG.getMetrics("hello", { tracking: 200 }).width, 252);
		});

		it("measures CJK 宇治", () => {
			const metrics = textToSVG.getMetrics("宇治");
			expectAlmostEqual(metrics.width, 144);
			expectAlmostEqual(metrics.height, 72);
			expectAlmostEqual(textToSVG.getMetrics("宇治", { fontSize: 10 }).width, 20);
			expectAlmostEqual(textToSVG.getMetrics("宇治", { letterSpacing: 0.2 }).width, 172.8);
			expectAlmostEqual(textToSVG.getMetrics("宇治", { tracking: 200 }).width, 172.8);
		});

		it("honors kerning flags without changing hello width for this font", () => {
			expectAlmostEqual(textToSVG.getMetrics("hello", { kerning: false }).width, 180);
			expectAlmostEqual(textToSVG.getMetrics("hello", { kerning: true }).width, 180);
		});
	});

	describe("anchors", () => {
		it("places left/center/right relative to width", () => {
			expectAlmostEqual(textToSVG.getMetrics("hello", { anchor: "left" }).x, 0);
			expectAlmostEqual(textToSVG.getMetrics("hello", { anchor: "center" }).x, -90);
			expectAlmostEqual(textToSVG.getMetrics("hello", { anchor: "right" }).x, -180);
		});

		it("places baseline/top/middle/bottom relative to height", () => {
			expectAlmostEqual(textToSVG.getMetrics("hello", { anchor: "baseline" }).baseline, 0);
			expectAlmostEqual(textToSVG.getMetrics("hello", { anchor: "top" }).y, 0);
			expectAlmostEqual(textToSVG.getMetrics("hello", { anchor: "top" }).baseline, 63.3515625);
			expectAlmostEqual(textToSVG.getMetrics("hello", { anchor: "middle" }).y, -36);
			expectAlmostEqual(textToSVG.getMetrics("hello", { anchor: "bottom" }).y, -72);
		});
	});

	describe("path data", () => {
		it("keeps baseline glyphs above the origin in SVG coordinates", () => {
			const d = textToSVG.getD("hello");
			expect(d.startsWith("M5.27-3.66")).toBe(true);
			expect(d).toContain("-54.07");
			expect(d).not.toMatch(/M5\.27 59\.70/);
		});

		it("keeps top-anchored glyphs inside a downward SVG viewBox", () => {
			const d = textToSVG.getD("hello", { anchor: "top" });
			expect(d.startsWith("M5.27 59.70")).toBe(true);
			expect(d).toContain("9.28");
		});

		it("renders CJK path data", () => {
			const d = textToSVG.getD("宇治");
			expect(d.startsWith("M")).toBe(true);
			expect(d.length).toBeGreaterThan(100);
		});

		it("shifts path data when letterSpacing is applied", () => {
			const spaced = textToSVG.getD("hello", { letterSpacing: 0.2 });
			expect(spaced).toContain("76.45");
			expect(spaced).not.toBe(textToSVG.getD("hello"));
		});
	});

	describe("SVG output", () => {
		it("emits a valid viewBox and escaped attributes", () => {
			const svg = textToSVG.getSVG("hello", {
				anchor: "top",
				attributes: { fill: 'red" onclick="alert(1)', stroke: "black" },
			});

			expect(svg).toContain('viewBox="0 0 180 72"');
			expect(svg).toContain('stroke="black"');
			expect(svg).toContain('fill="red&quot; onclick=&quot;alert(1)"');
			expect(svg.startsWith("<svg ")).toBe(true);
			expect(svg.endsWith("</svg>")).toBe(true);
		});

		it("includes a path for CJK text", () => {
			const svg = textToSVG.getSVG("宇治", { anchor: "top", attributes: { fill: "black" } });
			expect(svg).toContain('viewBox="0 0 144 72"');
			expect(svg).toContain("<path ");
			expect(svg).toContain('fill="black"');
		});
	});
});
