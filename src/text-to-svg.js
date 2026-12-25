/**
 * Copyright (c) 2016 Hideki Shiro
 *
 * Worker-safe text-to-svg: construct from a parsed opentype Font or an ArrayBuffer.
 */

import { parse } from "opentype.js/dist/opentype.mjs";

const PATH_DATA_OPTIONS = { flipY: false };
const SAFE_ATTR_NAME = /^[A-Za-z_:][\w:.-]*$/;

function parseAnchorOption(anchor) {
	const value = String(anchor || "");
	const horizontalMatch = value.match(/left|center|right/gi) || [];
	const horizontal = horizontalMatch.length === 0 ? "left" : horizontalMatch[0].toLowerCase();

	const verticalMatch = value.match(/baseline|top|bottom|middle/gi) || [];
	const vertical = verticalMatch.length === 0 ? "baseline" : verticalMatch[0].toLowerCase();

	return { horizontal, vertical };
}

function escapeXml(value) {
	return String(value)
		.replaceAll("&", "&amp;")
		.replaceAll('"', "&quot;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;");
}

function isParsedFont(value) {
	return Boolean(
		value &&
		typeof value === "object" &&
		typeof value.getPath === "function" &&
		typeof value.stringToGlyphs === "function" &&
		typeof value.unitsPerEm === "number",
	);
}

function toArrayBuffer(input) {
	if (Object.prototype.toString.call(input) === "[object ArrayBuffer]") {
		return input;
	}

	if (ArrayBuffer.isView(input)) {
		return input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength);
	}

	throw new TypeError("Font must be a parsed opentype.js Font or an ArrayBuffer");
}

function serializeAttributes(attributes) {
	if (!attributes) {
		return "";
	}

	return Object.keys(attributes)
		.filter((key) => SAFE_ATTR_NAME.test(key))
		.map((key) => `${key}="${escapeXml(attributes[key])}"`)
		.join(" ");
}

export default class TextToSVG {
	constructor(fontOrBuffer) {
		this.font = isParsedFont(fontOrBuffer) ? fontOrBuffer : parse(toArrayBuffer(fontOrBuffer));
	}

	static from(fontOrBuffer) {
		return new TextToSVG(fontOrBuffer);
	}

	getWidth(text, options = {}) {
		return this.#measure(text, options).width;
	}

	getHeight(fontSize) {
		const size = fontSize || 72;
		const fontScale = (1 / this.font.unitsPerEm) * size;
		return (this.font.ascender - this.font.descender) * fontScale;
	}

	getMetrics(text, options = {}) {
		return this.#measure(text, options).metrics;
	}

	getD(text, options = {}) {
		return this.#layout(text, options).d;
	}

	getPath(text, options = {}) {
		const { d } = this.#layout(text, options);
		const attributes = serializeAttributes(options.attributes);

		if (attributes) {
			return `<path ${attributes} d="${d}"/>`;
		}

		return `<path d="${d}"/>`;
	}

	getSVG(text, options = {}) {
		const { metrics, d } = this.#layout(text, options);
		const attributes = serializeAttributes(options.attributes);
		const path = attributes ? `<path ${attributes} d="${d}"/>` : `<path d="${d}"/>`;

		return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${metrics.width} ${metrics.height}">${path}</svg>`;
	}

	getDebugSVG(text, options = {}) {
		const debugOptions = {
			...options,
			attributes: options.attributes ? { ...options.attributes } : undefined,
		};
		debugOptions.x = debugOptions.x || 0;
		debugOptions.y = debugOptions.y || 0;

		const { metrics } = this.#layout(text, debugOptions);
		const box = {
			width: Math.max(metrics.x + metrics.width, 0) - Math.min(metrics.x, 0),
			height: Math.max(metrics.y + metrics.height, 0) - Math.min(metrics.y, 0),
		};
		const origin = {
			x: box.width - Math.max(metrics.x + metrics.width, 0),
			y: box.height - Math.max(metrics.y + metrics.height, 0),
		};

		debugOptions.x += origin.x;
		debugOptions.y += origin.y;
		const shifted = this.#layout(text, debugOptions);
		const attributes = serializeAttributes(debugOptions.attributes);
		const path = attributes ? `<path ${attributes} d="${shifted.d}"/>` : `<path d="${shifted.d}"/>`;

		let svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${box.width}" height="${box.height}">`;
		svg += `<path fill="none" stroke="red" stroke-width="1" d="M0,${origin.y}L${box.width},${origin.y}"/>`;
		svg += `<path fill="none" stroke="red" stroke-width="1" d="M${origin.x},0L${origin.x},${box.height}"/>`;
		svg += path;
		svg += "</svg>";

		return svg;
	}

	#measure(text, options) {
		const fontSize = options.fontSize || 72;
		const kerning = "kerning" in options ? options.kerning : true;
		const fontScale = (1 / this.font.unitsPerEm) * fontSize;
		const glyphs = this.font.stringToGlyphs(text);

		let width = 0;
		for (let i = 0; i < glyphs.length; i++) {
			const glyph = glyphs[i];

			if (glyph.advanceWidth) {
				width += glyph.advanceWidth * fontScale;
			}

			if (kerning && i < glyphs.length - 1) {
				width += this.font.getKerningValue(glyph, glyphs[i + 1]) * fontScale;
			}

			if (options.letterSpacing) {
				width += options.letterSpacing * fontSize;
			} else if (options.tracking) {
				width += (options.tracking / 1000) * fontSize;
			}
		}

		const height = (this.font.ascender - this.font.descender) * fontScale;
		const ascender = this.font.ascender * fontScale;
		const descender = this.font.descender * fontScale;
		const anchor = parseAnchorOption(options.anchor || "");

		let x = options.x || 0;
		switch (anchor.horizontal) {
			case "left":
				break;
			case "center":
				x -= width / 2;
				break;
			case "right":
				x -= width;
				break;
			default:
				throw new Error(`Unknown anchor option: ${anchor.horizontal}`);
		}

		let y = options.y || 0;
		switch (anchor.vertical) {
			case "baseline":
				y -= ascender;
				break;
			case "top":
				break;
			case "middle":
				y -= height / 2;
				break;
			case "bottom":
				y -= height;
				break;
			default:
				throw new Error(`Unknown anchor option: ${anchor.vertical}`);
		}

		return {
			glyphs,
			width,
			metrics: {
				x,
				y,
				baseline: y + ascender,
				width,
				height,
				ascender,
				descender,
			},
		};
	}

	#layout(text, options = {}) {
		const fontSize = options.fontSize || 72;
		const kerning = "kerning" in options ? options.kerning : true;
		const letterSpacing = "letterSpacing" in options ? options.letterSpacing : false;
		const tracking = "tracking" in options ? options.tracking : false;
		const { metrics } = this.#measure(text, options);
		const path = this.font.getPath(text, metrics.x, metrics.baseline, fontSize, {
			kerning,
			letterSpacing,
			tracking,
		});

		return {
			metrics,
			d: path.toPathData(PATH_DATA_OPTIONS),
		};
	}
}
