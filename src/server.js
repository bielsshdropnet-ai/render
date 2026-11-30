import http from "node:http";
import httpProxy from "http-proxy";

const PORT = Number(process.env.PORT || 10000);
const TARGET = process.env.UPSTREAM_URL || "https://render.dpnet.online:443";

const proxy = httpProxy.createProxyServer({
  target: TARGET,
  changeOrigin: true,
  ws: true,
  xfwd: true,
  secure: true,
  proxyTimeout: 120000,
  timeout: 120000,
});

proxy.on("proxyReq", (proxyReq, req) => {
  // Preserve the original host for diagnostics while setting the upstream Host
  // header to the target host through changeOrigin.
  if (req.headers["user-agent"]) {
    proxyReq.setHeader("user-agent", req.headers["user-agent"]);
  }
});

proxy.on("proxyReqWs", (proxyReq, req) => {
  if (req.headers["user-agent"]) {
    proxyReq.setHeader("user-agent", req.headers["user-agent"]);
  }
});

proxy.on("error", (err, req, res) => {
  console.error("Proxy error:", err.message);
  if (res && !res.headersSent) {
    res.writeHead(502, { "content-type": "text/plain; charset=utf-8" });
    res.end("Bad Gateway: upstream connection failed");
  } else if (res && typeof res.destroy === "function") {
    res.destroy();
  }
});

const server = http.createServer((req, res) => {
  if (req.url === "/health" || req.url === "/") {
    res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({
      service: "DROPNET WebSocket reverse proxy",
      status: "online",
      websocket: "enabled",
      upstream: TARGET
    }));
    return;
  }

  proxy.web(req, res);
});

// Upgrade HTTP connections to WebSocket and tunnel them to the upstream.
server.on("upgrade", (req, socket, head) => {
  proxy.ws(req, socket, head);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`DROPNET proxy listening on 0.0.0.0:${PORT}`);
  console.log(`Upstream: ${TARGET}`);
});

process.on("SIGTERM", () => {
  console.log("SIGTERM received; shutting down");
  server.close(() => process.exit(0));
});
