# text-to-svg-serverless

Convert text to SVG paths without native dependencies. This fork ships a Worker-safe library and a Cloudflare Worker HTTP API. The default font is IPA Gothic, which covers Latin and CJK.

## Library

Construct `TextToSVG` from a parsed [opentype.js](https://github.com/opentypejs/opentype.js) font or an `ArrayBuffer`. Filesystem helpers such as `loadSync()` are not part of the Worker path.

```js
import { readFile } from "node:fs/promises";
import TextToSVG from "text-to-svg-serverless";

const buffer = await readFile("./fonts/ipag.ttf");
const textToSVG = new TextToSVG(
	buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
);

const svg = textToSVG.getSVG("hello", {
	fontSize: 72,
	anchor: "top",
	attributes: { fill: "red", stroke: "black" },
});
```

In a Worker, import the font as an `ArrayBuffer` (copy the TTF to `.bin`, or otherwise load binary bytes) and reuse one parsed instance:

```js
import ipag from "./fonts/ipag.bin";
import TextToSVG from "./src/text-to-svg.js";

const textToSVG = new TextToSVG(ipag);
```

### API

- `getWidth(text, options)`
- `getHeight(fontSize)`
- `getMetrics(text, options)`
- `getD(text, options)`
- `getPath(text, options)`
- `getSVG(text, options)`
- `getDebugSVG(text, options)`

Common options: `x`, `y`, `fontSize` (default `72`), `kerning` (default `true`), `letterSpacing`, `tracking`, `anchor` (`left|center|right` plus `baseline|top|middle|bottom`), and `attributes` for the `<path>` element.

## Worker

```sh
npm install
npm run dev
```

Then request:

- `GET /` — short usage page
- `GET /svg?text=hello&fontSize=72&fill=black&anchor=top` — `image/svg+xml`
- `GET /metrics?text=宇治&fontSize=72&anchor=top` — JSON metrics

Successful SVG and metrics responses send `Cache-Control: public, max-age=86400`. The Worker parses IPA Gothic once per isolate and reuses that font on later requests.

Query limits:

- `text` is required and may be at most 200 characters
- `fontSize` must be between 1 and 256
- allowed query keys: `text`, `fontSize`, `fill`, `anchor`, `x`, `y`, `kerning`, `letterSpacing`, `tracking`

```sh
npm test
npm run check
```

## Font license

IPA Gothic (`fonts/ipag.ttf`) is distributed under the IPA Font License. See [`fonts/ipa_font_license_v1.html`](fonts/ipa_font_license_v1.html).

## License

MIT. Original library copyright Hideki Shiro.
