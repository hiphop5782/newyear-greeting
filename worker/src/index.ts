const DEFAULT_SENDER = "황도연";
const PRODUCTION_ORIGIN = "https://newyear.sysout.co.kr";
const IMAGE_CACHE_VERSION = "v2";
const FONT_URL =
	"https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/packages/pretendard/dist/web/static/woff2/Pretendard-Bold.woff2";

function isLocalDev(url: URL): boolean {
	return url.hostname === "localhost" || url.hostname === "127.0.0.1";
}

function fetchOrigin(request: Request, url: URL): Promise<Response> {
	if (isLocalDev(url)) {
		return fetch(`${PRODUCTION_ORIGIN}${url.pathname}${url.search}`, {
			method: request.method,
		});
	}
	return fetch(request);
}

async function handleDynamicOgImage(env: Env, ctx: ExecutionContext, url: URL): Promise<Response> {
	const rawFrom = (url.searchParams.get("from") ?? "").trim();
	const sender = (rawFrom || DEFAULT_SENDER).slice(0, 20);
	const cacheKey = new Request(
		`${url.origin}/og-image.png?v=${IMAGE_CACHE_VERSION}&from=${encodeURIComponent(sender)}`,
		{
			method: "GET",
		},
	);

	const cache = caches.default;
	const cached = await cache.match(cacheKey);
	if (cached) {
		return cached;
	}

	const baseOrigin = isLocalDev(url) ? PRODUCTION_ORIGIN : url.origin;
	const baseReq = new Request(`${baseOrigin}/og-image.png?v=${IMAGE_CACHE_VERSION}`, {
		method: "GET",
		headers: { "X-Raw-Base": "1" },
	});

	try {
		const bgRes = await fetch(baseReq);
		if (!bgRes.ok || !bgRes.body) {
			return bgRes;
		}

		const label = `— ${sender} 드림 —`;
		const baseBytes = new Uint8Array(await bgRes.arrayBuffer());
		const baseStream = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(baseBytes);
				controller.close();
			},
		});
		const rendered = await env.IMAGES.input(baseStream)
			.draw(
				env.IMAGES.text(label, {
					font: { url: FONT_URL },
					color: "#ffebb4",
					size: 42,
				}),
				{ top: 396 },
			)
			.output({ format: "image/png" });

		const outRes = rendered.response({
			headers: {
				"Cache-Control": "public, max-age=86400",
			},
		});

		ctx.waitUntil(cache.put(cacheKey, outRes.clone()));
		return outRes;
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		console.error(
			JSON.stringify({
				message: "dynamic og image failed",
				sender,
				error: message,
			}),
		);
		return fetch(baseReq);
	}
}

export default {
	async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
		try {
			if (request.headers.get("X-Raw-Base") === "1") {
				return await fetch(request);
			}

			const url = new URL(request.url);
			if (
				url.pathname === "/og-image.png" &&
				(request.method === "GET" || request.method === "HEAD")
			) {
				return await handleDynamicOgImage(env, ctx, url);
			}

			const res = await fetchOrigin(request, url);
			const rawFrom = (url.searchParams.get("from") ?? "").trim();
			if (!rawFrom) {
				return res;
			}

			const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
			if (!contentType.includes("text/html")) {
				return res;
			}

			const sender = rawFrom.slice(0, 20) || DEFAULT_SENDER;
			const fullTitle = `2027 새해 복 많이 받으세요 — ${sender} 드림`;
			const fullDesc = `${sender} 님이 보낸 2027년 새해 인사 — 건강과 웃음 가득한 한 해 되시길 기원합니다.`;
			const ogImageUrl = `${url.origin}/og-image.png?from=${encodeURIComponent(sender)}&v=2`;

			const rewriter = new HTMLRewriter()
				.on("title", {
					element(el) {
						el.setInnerContent(fullTitle);
					},
				})
				.on('meta[property="og:title"]', {
					element(el) {
						el.setAttribute("content", fullTitle);
					},
				})
				.on('meta[property="og:description"]', {
					element(el) {
						el.setAttribute("content", fullDesc);
					},
				})
				.on('meta[name="description"]', {
					element(el) {
						el.setAttribute("content", fullDesc);
					},
				})
				.on('meta[property="og:image"]', {
					element(el) {
						el.setAttribute("content", ogImageUrl);
					},
				})
				.on('meta[property="og:url"]', {
					element(el) {
						el.setAttribute("content", url.toString());
					},
				});

			return rewriter.transform(res);
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			console.error(JSON.stringify({ message: "og rewrite failed", error: message }));
			return new Response("Upstream fetch failed", { status: 502 });
		}
	},
} satisfies ExportedHandler<Env>;
