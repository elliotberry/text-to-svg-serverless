import { copyFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const source = join(root, "fonts/ipag.ttf");
const dest = join(root, "fonts/ipag.bin");

if (!existsSync(source)) {
	throw new Error(`Missing IPA Gothic font at ${source}`);
}

copyFileSync(source, dest);
