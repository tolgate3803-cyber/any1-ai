"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const PORT = process.env.PORT || 10000;
const PUBLIC_DIR = path.join(__dirname, "public");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8"
};

const COMPRESSIBLE = new Set([".html", ".css", ".js", ".json", ".webmanifest", ".svg", ".txt", ".xml"]);

function send(res, status, body, headers) {
  res.writeHead(status, Object.assign({ "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin" }, headers || {}));
  res.end(body);
}

function serveFile(req, res, filePath, stat) {
  const ext = path.extname(filePath).toLowerCase();
  const type = MIME[ext] || "application/octet-stream";
  const isHashed = false; // 정적 파일 이름이 고정이라 immutable은 쓰지 않음
  const cacheControl = ext === ".html" || ext === ".webmanifest"
    ? "no-cache"
    : (isHashed ? "public, max-age=31536000, immutable" : "public, max-age=3600");

  const acceptEncoding = String(req.headers["accept-encoding"] || "");
  const headers = {
    "Content-Type": type,
    "Cache-Control": cacheControl
  };

  if (COMPRESSIBLE.has(ext) && acceptEncoding.includes("gzip")) {
    fs.readFile(filePath, (err, data) => {
      if (err) return send(res, 500, "Internal Server Error", { "Content-Type": "text/plain; charset=utf-8" });
      zlib.gzip(data, (zerr, zipped) => {
        if (zerr) return send(res, 200, data, Object.assign(headers, { "Content-Length": data.length }));
        send(res, 200, zipped, Object.assign(headers, { "Content-Encoding": "gzip", "Content-Length": zipped.length, "Vary": "Accept-Encoding" }));
      });
    });
    return;
  }

  headers["Content-Length"] = stat.size;
  res.writeHead(200, Object.assign({ "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin" }, headers));
  if (req.method === "HEAD") { res.end(); return; }
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return send(res, 405, "Method Not Allowed", { "Content-Type": "text/plain; charset=utf-8", "Allow": "GET, HEAD" });
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  } catch (e) {
    return send(res, 400, "Bad Request", { "Content-Type": "text/plain; charset=utf-8" });
  }

  if (pathname === "/health") {
    return send(res, 200, JSON.stringify({ ok: true, service: "oju-money" }), { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  }

  if (pathname === "/favicon.ico") pathname = "/icons/icon.svg";

  let rel = pathname === "/" ? "/index.html" : pathname;
  let filePath = path.join(PUBLIC_DIR, path.normalize(rel));
  if (!filePath.startsWith(PUBLIC_DIR + path.sep) && filePath !== PUBLIC_DIR) {
    return send(res, 403, "Forbidden", { "Content-Type": "text/plain; charset=utf-8" });
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      // 확장자 없는 경로는 첫 화면으로 (PWA 시작 주소 등)
      if (!path.extname(rel) && req.method === "GET") {
        return serveFile(req, res, path.join(PUBLIC_DIR, "index.html"), fs.statSync(path.join(PUBLIC_DIR, "index.html")));
      }
      return send(res, 404, "Not Found", { "Content-Type": "text/plain; charset=utf-8" });
    }
    serveFile(req, res, filePath, stat);
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("oju-money listening on " + PORT);
});
