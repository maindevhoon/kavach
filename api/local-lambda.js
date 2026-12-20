import { localDemo } from "./local-demo.js";

// This entry point belongs only to the loopback SAM demo template.
export function handler(event) {
  if (process.env.AWS_SAM_LOCAL !== "true") {
    return { statusCode: 403, body: '{"error":"Local SAM demo only"}' };
  }
  return localDemo.http(
    "loopback-demo",
    event.requestContext.http.method,
    event.rawPath,
    event.body,
  );
}
