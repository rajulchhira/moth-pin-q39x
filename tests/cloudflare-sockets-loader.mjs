/**
 * ESM loader hook for Node tests so modules importing "cloudflare:sockets"
 * can be unit-tested against a controllable in-memory mock socket.
 */
import { register } from "node:module";

const HOOK_SOURCE = `
export async function resolve(specifier, context, nextResolve) {
  if (specifier === "cloudflare:sockets") {
    return { url: "data:text/javascript," + encodeURIComponent(MOCK_MOD), shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
const MOCK_MOD = \`
export function connect(address, options) {
  if (typeof globalThis.__MOCK_CF_CONNECT__ === "function") {
    return globalThis.__MOCK_CF_CONNECT__(address, options);
  }
  throw new Error("Mock cloudflare:sockets connect handler not configured");
}
\`;
`;

register("data:text/javascript," + encodeURIComponent(HOOK_SOURCE));
