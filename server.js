import http from "http";
import https from "https";

const VPS_HOST = "VPS-DOMAIN";
const VPS_PORT = 443;
const PORT = process.env.PORT || 10000;

const server = http.createServer((req, res) => {
  const proxyReq = https.request(
    {
      host: VPS_HOST,
      port: VPS_PORT,
      path: req.url,
      method: req.method,
      headers: { ...req.headers, host: VPS_HOST },
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode, proxyRes.headers);
      proxyRes.pipe(res);
    }
  );
  proxyReq.on("error", () => {
    res.writeHead(502);
    res.end("Bad gateway");
  });
  req.pipe(proxyReq);
});

// WebSocket / upgrade
server.on("upgrade", (req, socket, head) => {
  const proxyReq = https.request({
    host: VPS_HOST,
    port: VPS_PORT,
    path: req.url,
    method: req.method,
    headers: { ...req.headers, host: VPS_HOST },
  });
  proxyReq.on("upgrade", (proxyRes, proxySocket, proxyHead) => {
    let raw = "HTTP/1.1 101 Switching Protocols\r\n";
    for (const [k, v] of Object.entries(proxyRes.headers)) raw += `${k}: ${v}\r\n`;
    socket.write(raw + "\r\n");
    if (proxyHead?.length) socket.write(proxyHead);
    proxySocket.pipe(socket).pipe(proxySocket);
  });
  proxyReq.on("error", () => socket.destroy());
  proxyReq.end(head);
});

server.listen(PORT, () => console.log("Proxy rodando na porta " + PORT));
