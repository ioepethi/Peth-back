/**
 * Stream compatibility shim for Cloudflare Workers.
 *
 * iconv-lite (used by body-parser via raw-body) calls require("stream").Transform
 * at module load time. On Workers, this may not be a function even with nodejs_compat.
 * This shim ensures Transform, Readable, and Writable are available.
 *
 * This file MUST be imported before any module that transitively imports Express.
 */

import { Transform, Readable, Writable, Duplex, pipeline, finished } from "node:stream";

// Patch the stream module to ensure all constructors are available
try {
  const streamModule = await import("node:stream");
  const streamRequire = (globalThis as any).require?.cache?.stream;
  
  // Also patch require("stream") if it exists
  if (typeof (globalThis as any).require === "function") {
    const origRequire = (globalThis as any).require;
    const patchedRequire = function (id: string) {
      const mod = origRequire(id);
      if (id === "stream" && mod) {
        if (typeof mod.Transform !== "function") mod.Transform = Transform;
        if (typeof mod.Readable !== "function") mod.Readable = Readable;
        if (typeof mod.Writable !== "function") mod.Writable = Writable;
        if (typeof mod.Duplex !== "function") mod.Duplex = Duplex;
        if (typeof mod.pipeline !== "function") mod.pipeline = pipeline;
        if (typeof mod.finished !== "function") mod.finished = finished;
      }
      return mod;
    };
    patchedRequire.resolve = origRequire.resolve;
    (globalThis as any).require = patchedRequire;
  }
} catch {
  // If the patch fails, continue — the app may still work without body-parser
}
