const assert = require("node:assert/strict");

async function exercise(sdk) {
  let exported = 0;
  sdk.initTracer({ spanExporter: {
    export(spans, callback) { exported += spans.length; callback({ code: 0 }); },
    shutdown() { return Promise.resolve(); },
  } });
  await sdk.withStep("smoke", "chain", async () => { await Promise.resolve(); });
  await sdk.flush();
  assert.equal(exported, 1);
  assert.equal(sdk.tracingStatus().exportSuccesses, 1);
  await sdk.shutdown();
}

async function main() {
  await exercise(require("@memtrace-ai/sdk"));
  await exercise(await import("@memtrace-ai/sdk"));
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
