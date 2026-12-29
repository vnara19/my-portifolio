import assert from "node:assert/strict";
import test from "node:test";
import { validateDockerEnvironment } from "../../scripts/docker-local.mjs";
const config = {
  POSTGRES_DB: "portfolio_local", POSTGRES_USER: "portfolio_local",
  POSTGRES_PASSWORD: "test-only", POSTGRES_PORT: "5433",
  DATABASE_URL: "postgresql://portfolio_local:test-only@127.0.0.1:5433/portfolio_local?schema=public",
};
test("Docker commands accept only the dedicated matching loopback connection", () => {
  assert.equal(validateDockerEnvironment(config), config);
  for (const [from, to] of [["127.0.0.1", "remote.neon.tech"], ["5433/", "5432/"], ["/portfolio_local?", "/another?"], ["schema=public", "schema=private"], ["schema=public", "sslmode=require"], ["test-only@", "different@"]]) {
    assert.throws(() => validateDockerEnvironment({ ...config, DATABASE_URL: config.DATABASE_URL.replace(from, to) }));
  }
});
test("Docker commands reject invalid ports and identifiers", () => {
  for (const POSTGRES_PORT of ["0", "65536", "abc"]) assert.throws(() => validateDockerEnvironment({ ...config, POSTGRES_PORT }));
  assert.throws(() => validateDockerEnvironment({ ...config, POSTGRES_DB: "other" }));
  assert.throws(() => validateDockerEnvironment({ ...config, POSTGRES_PASSWORD: "" }));
});

test('background site service uses only the guarded Docker launcher and survives terminal closure', async () => {
  const {servicePlist}=await import('../../scripts/docker-site-service.mjs');
  const plist=servicePlist('/tmp/Portfolio & Review','/tmp/logs');
  assert.ok(plist.includes('/tmp/Portfolio &amp; Review/scripts/docker-local.sh'));
  assert.ok(plist.includes('<string>start</string>'));
  assert.ok(plist.includes('<key>KeepAlive</key><true/>'));
  assert.ok(plist.includes('<key>RunAtLoad</key><true/>'));
  assert.ok(!plist.includes('DATABASE_URL'));
  assert.ok(!plist.includes('start-local.sh'));
});
