export interface TextToSVGOptions {
	x?: number;
	y?: number;
	fontSize?: number;
	kerning?: boolean;
	letterSpacing?: number | false;
	tracking?: number | false;
	anchor?: string;
	attributes?: Record<string, string>;
}

export interface TextMetrics {
	x: number;
	y: number;
	baseline: number;
	width: number;
	height: number;
	ascender: number;
	descender: number;
}

export default class TextToSVG {
	font: {
		unitsPerEm: number;
		ascender: number;
		descender: number;
	};

	constructor(fontOrBuffer: ArrayBuffer | ArrayBufferView | object);
	static from(fontOrBuffer: ArrayBuffer | ArrayBufferView | object): TextToSVG;
	getWidth(text: string, options?: TextToSVGOptions): number;
	getHeight(fontSize?: number): number;
	getMetrics(text: string, options?: TextToSVGOptions): TextMetrics;
	getD(text: string, options?: TextToSVGOptions): string;
	getPath(text: string, options?: TextToSVGOptions): string;
	getSVG(text: string, options?: TextToSVGOptions): string;
	getDebugSVG(text: string, options?: TextToSVGOptions): string;
}
