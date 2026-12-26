import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import worker from "../src/index.ts";

const SAMPLE_HTML = `<!DOCTYPE html>
<html lang="ko">
<head>
  <title>2027 새해 복 많이 받으세요 — 황도연 드림</title>
  <meta name="description" content="화려한 불꽃놀이와 함께 전하는 2027년 새해 인사 — 황도연 드림" />
  <meta property="og:url" content="https://newyear.sysout.co.kr/" />
  <meta property="og:title" content="2027 새해 복 많이 받으세요 — 황도연 드림" />
  <meta property="og:description" content="2027년 새해, 건강과 웃음 가득한 한 해 되시길 기원합니다." />
  <meta property="og:image" content="https://newyear.sysout.co.kr/og-image.png" />
</head>
<body><h1>새해 복 많이 받으세요</h1></body>
</html>`;

describe("newyear-og-proxy", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it("keeps default HTML metadata when from param is absent", async () => {
		vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
			new Response(SAMPLE_HTML, {
				status: 200,
				headers: { "content-type": "text/html; charset=utf-8" },
			}),
		);

		const ctx = createExecutionContext();
		const res = await worker.fetch(new Request("https://newyear.sysout.co.kr/"), env, ctx);
		await waitOnExecutionContext(ctx);

		const html = await res.text();
		expect(res.status).toBe(200);
		expect(html).toContain("<title>2027 새해 복 많이 받으세요 — 황도연 드림</title>");
		expect(html).toContain('content="https://newyear.sysout.co.kr/og-image.png"');
	});

	it("rewrites title, og:title, og:description, and og:image when from param is present", async () => {
		vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
			new Response(SAMPLE_HTML, {
				status: 200,
				headers: { "content-type": "text/html; charset=utf-8" },
			}),
		);

		const ctx = createExecutionContext();
		const res = await worker.fetch(
			new Request("https://newyear.sysout.co.kr/?from=%EA%B9%80%EC%B2%A0%EC%88%98"),
			env,
			ctx,
		);
		await waitOnExecutionContext(ctx);

		const html = await res.text();
		expect(res.status).toBe(200);
		expect(html).toContain("<title>2027 새해 복 많이 받으세요 — 김철수 드림</title>");
		expect(html).toContain(
			'property="og:title" content="2027 새해 복 많이 받으세요 — 김철수 드림"',
		);
		expect(html).toContain(
			'property="og:description" content="김철수 님이 보낸 2027년 새해 인사 — 건강과 웃음 가득한 한 해 되시길 기원합니다."',
		);
		expect(html).toContain(
			'property="og:image" content="https://newyear.sysout.co.kr/og-image.png?from=%EA%B9%80%EC%B2%A0%EC%88%98&v=2"',
		);
	});

	it("escapes unsafe HTML and attribute-breaking characters in from param", async () => {
		vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
			new Response(SAMPLE_HTML, {
				status: 200,
				headers: { "content-type": "text/html; charset=utf-8" },
			}),
		);

		const ctx = createExecutionContext();
		const res = await worker.fetch(
			new Request("https://newyear.sysout.co.kr/?from=%22%3E%3Cscript%3E"),
			env,
			ctx,
		);
		await waitOnExecutionContext(ctx);

		const html = await res.text();
		expect(html).toContain('<title>2027 새해 복 많이 받으세요 — "&gt;&lt;script&gt; 드림</title>');
		expect(html).toContain(
			'property="og:title" content="2027 새해 복 많이 받으세요 — &quot;><script> 드림"',
		);
	});

	it("returns PNG response for dynamic /og-image.png?from= request", async () => {
		const samplePng = new Uint8Array([
			137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0,
			0, 0, 31, 21, 196, 137, 0, 0, 0, 9, 112, 72, 89, 115, 0, 0, 3, 232, 0, 0, 3, 232, 1, 181, 123,
			82, 107, 0, 0, 0, 13, 73, 68, 65, 84, 8, 153, 99, 224, 18, 80, 249, 15, 0, 1, 164, 1, 62, 126,
			65, 50, 143, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
		]);
		vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
			return new Response(samplePng, {
				status: 200,
				headers: { "content-type": "image/png" },
			});
		});

		const ctx = createExecutionContext();
		const res = await worker.fetch(
			new Request("https://newyear.sysout.co.kr/og-image.png?from=%EA%B9%80%EC%B2%A0%EC%88%98"),
			env,
			ctx,
		);
		await waitOnExecutionContext(ctx);

		expect(res.status).toBe(200);
		expect(res.headers.get("content-type")).toContain("image/png");
		expect(res.headers.get("cache-control")).toBe("public, max-age=86400");
		const outBytes = new Uint8Array(await res.arrayBuffer());
		expect(Array.from(outBytes.slice(0, 4))).toEqual([137, 80, 78, 71]);
	});
});
