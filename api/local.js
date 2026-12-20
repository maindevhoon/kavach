import { createServer } from "node:http";
import { localDemo } from "./local-demo.js";
createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (origin && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) {
    res.writeHead(403);
    return res.end();
  }
  if (origin) res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Headers", "content-type");
  res.setHeader("Content-Type", "application/json");
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 2048) {
      res.writeHead(413);
      return res.end();
    }
  }
  const out = await localDemo.http("loopback-demo", req.method, req.url, raw);
  res.writeHead(out.statusCode);
  res.end(out.body);
}).listen(4090, "127.0.0.1", () =>
  console.log("Local simulation on 127.0.0.1:4090"),
);
