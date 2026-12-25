import { defineConfig } from "vite-plus";

export default defineConfig({
	test: {
		include: ["test/library/**/*.test.ts"],
		environment: "node",
	},
});
