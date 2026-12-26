const DEFAULT_SENDER = "황도연";

export default {
  async fetch(request) {
    try {
      const url = new URL(request.url);
      const rawFrom = (url.searchParams.get("from") || "").trim();

      const res = await fetch(request);
      if (!rawFrom) {
        return res;
      }

      const contentType = (res.headers.get("content-type") || "").toLowerCase();
      if (!contentType.includes("text/html")) {
        return res;
      }

      const sender = rawFrom.slice(0, 20) || DEFAULT_SENDER;
      const fullTitle = `2027 새해 복 많이 받으세요 — ${sender} 드림`;
      const fullDesc = `${sender} 님이 보낸 2027년 새해 인사 — 건강과 웃음 가득한 한 해 되시길 기원합니다.`;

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
};
