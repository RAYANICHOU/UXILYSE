import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { fetch as undiciFetch } from "undici";
import {
  assertPublicAddresses,
  assertPublicHostname,
  createPublicNetworkAgent,
  isPublicIpAddress,
  NonPublicAddressError,
  parsePublicHttpUrl,
} from "./safe-outbound.server.ts";

test("allows public IPv4 and global IPv6 addresses", () => {
  assert.equal(isPublicIpAddress("8.8.8.8"), true);
  assert.equal(isPublicIpAddress("2001:4860:4860::8888"), true);
});

test("rejects local, reserved and documentation addresses", () => {
  for (const address of [
    "127.0.0.1",
    "10.0.0.1",
    "172.20.1.1",
    "169.254.169.254",
    "192.0.2.1",
    "::1",
    "fe80::1",
    "2001:db8::1",
    "::ffff:127.0.0.1",
  ]) {
    assert.equal(isPublicIpAddress(address), false, address);
  }
});

test("public URL parsing rejects unsafe schemes, private hosts, and embedded credentials", () => {
  assert.equal(parsePublicHttpUrl("file:///etc/passwd"), null);
  assert.equal(parsePublicHttpUrl("http://127.0.0.1"), null);
  assert.equal(parsePublicHttpUrl("https://user:password@example.com"), null);
  assert.equal(parsePublicHttpUrl("https://example.com")?.hostname, "example.com");
});

test("rejects DNS results that include any non-public address", () => {
  assert.throws(() =>
    assertPublicAddresses([
      { address: "8.8.8.8", family: 4 },
      { address: "127.0.0.1", family: 4 },
    ]),
  );
  assert.throws(() => assertPublicAddresses([]));
});

test("rejects hostnames that resolve to loopback", async () => {
  await assert.rejects(assertPublicHostname("localhost"), NonPublicAddressError);
});

test("DNS-pinned requests cannot connect to loopback", async () => {
  const server = createServer((_request, response) => response.end("private"));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");

  const agent = createPublicNetworkAgent();
  try {
    await assert.rejects(
      undiciFetch(`http://localhost:${address.port}`, {
        dispatcher: agent,
      }),
    );
  } finally {
    await agent.close();
    server.close();
  }
});
