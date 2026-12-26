import { bindings, defineConfig, triggers } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	accountId: "a60255d95147992b71c9e2887add3033",
	worker: {
		name: "newyear-og-proxy",
		entrypoint,
		compatibilityDate: "2026-12-26",
		observability: {
			enabled: true,
			logs: { enabled: true },
			traces: { enabled: true, headSamplingRate: 0.05 },
			issues: { enabled: true },
		},
		triggers: [
			triggers.fetch({
				pattern: "newyear.sysout.co.kr/*",
				zone: "sysout.co.kr",
			}),
		],
		env: {
			IMAGES: bindings.images(),
		},
	},
});
