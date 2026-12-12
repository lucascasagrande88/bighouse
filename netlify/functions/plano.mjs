import { getStore } from "@netlify/blobs";

// This route serves only review copies in one dedicated store. There is no
// editor, write endpoint, bucket selector or directory listing on the site.
const common = {
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Cache-Control": "no-store"
};
const fail = (status, extra = {}) => new Response(null, {status, headers: {...common, ...extra}});
export default async function plano(req, context) {
  if (!["GET", "HEAD"].includes(req.method)) return fail(405, { Allow: "GET, HEAD" });
  const name = context.params.asset;
  const manifest = name === "current.json";
  if (!manifest && !/^[a-f0-9]{64}\.(webp|mp3)$/.test(name)) return fail(404);
  const store = getStore({name: "plano-camino", consistency: "strong"});
  const entry = await store.getWithMetadata(name, {type:"arrayBuffer"});
  if (!entry) return fail(404);
  const audio = name.endsWith(".mp3");
  const size = entry.data.byteLength;
  const tag = '"' + entry.etag.replace(/"/g, "") + '"';
  const headers = {
    ...common, ETag: tag,
    "Content-Type": manifest ? "application/json; charset=utf-8" : audio ? "audio/mpeg" : "image/webp",
    "Cache-Control": manifest ? "private, no-cache, must-revalidate" : "public, max-age=31536000, immutable",
    "Netlify-CDN-Cache-Control": manifest ? "no-store" : "public, s-maxage=604800"
  };
  if(req.headers.get("if-none-match")?.replace(/^W\//, "") === tag) {
    return new Response(null, { status:304, headers });
  }
  let data = entry.data, status = 200;
  if (audio) {
    headers["Accept-Ranges"] = "bytes";
    const range = req.headers.get("range");
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!m || (!m[1] && !m[2])) return fail(416, {"Content-Range":"bytes */"+size});
      const start = m[1] ? Number(m[1]) : Math.max(0, size-Number(m[2]));
      const end = m[1] && m[2] ? Math.min(size-1, Number(m[2])) : size-1;
      if (start > end || start >= size) return fail(416, {"Content-Range":"bytes */"+size});
      headers["Content-Range"] = "bytes "+start+"-"+end+"/"+size;
      headers["Netlify-CDN-Cache-Control"] = "no-store";
      status = 206;
      data = data.slice(start, end+1);
    }
  }
  headers["Content-Length"] = String(data.byteLength);
  return new Response(req.method==="HEAD" ? null : data, {status, headers});
}
export const config = { path: "/storyboards/datos/:asset" };
