import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

test("managed image applies least-privilege copy metadata without recursive overlay mutation", () => {
  const dockerfile = readFileSync("docker/managed.Dockerfile", "utf8");
  assert.match(dockerfile, /^# syntax=docker\/dockerfile:1\.14/);
  const copies = dockerfile.split(/\r?\n/).filter(line => line.startsWith("COPY --link"));
  assert.equal(copies.length, 7);
  for (const copy of copies) {
    assert.match(copy, /--from=build/);
    assert.match(copy, /--chmod=u=rwX,go=rX/);
    assert.ok(copy.includes(copy.includes("/app/.next-managed") ? "--chown=1000:1000" : "--chown=0:0"));
  }
  for (const asset of ["node_modules", ".next-managed", "public", "src", "scripts", "prisma", "package.json", "tsconfig.json", "next.config.ts", "prisma.managed.config.ts"]) assert.ok(copies.some(copy => copy.includes(`/app/${asset}`)));
  assert.doesNotMatch(dockerfile, /(?:chown|chmod)\s+-R/);
  const writable = dockerfile.indexOf("install -d -o 1000 -g 1000 -m 0700 /data/control");
  assert.ok(writable > 0);
  assert.ok(dockerfile.indexOf("USER node") > writable);
  assert.ok(dockerfile.indexOf("RUN node scripts/check-managed-image-permissions.mjs") > dockerfile.indexOf("USER node"));
  assert.equal(dockerfile.match(/^USER .+$/gm)?.at(-1), "USER node");
});

test("managed dependency installation and shared OS packages stay ahead of UI build invalidation", () => {
  const dockerfile = readFileSync("docker/managed.Dockerfile", "utf8");
  assert.equal(dockerfile.match(/apt-get install/g)?.length, 1);
  assert.ok(dockerfile.indexOf("COPY package.json package-lock.json") < dockerfile.indexOf("RUN npm ci"));
  assert.ok(dockerfile.indexOf("RUN npm ci") < dockerfile.indexOf("COPY . ."));
  assert.match(dockerfile, /FROM base AS build/);
  assert.match(dockerfile, /FROM base AS runtime/);
  const audit = readFileSync("scripts/check-managed-image-permissions.mjs", "utf8");
  assert.match(audit, /process.getuid\?\.\(\) !== 1000/);
  assert.match(audit, /for \(const entry of readdirSync\("\/app"\)\)/);
  assert.match(audit, /Runtime code must not be writable/);
});

test("image mode normalization repairs restrictive checkout modes without making code writable or data executable", { skip: process.platform === "win32" }, () => {
  const root = mkdtempSync(path.join(tmpdir(), "managed-permissions-"));
  try {
    const source = path.join(root, "src");
    mkdirSync(source);
    writeFileSync(path.join(source, "control-store.ts"), "fixture");
    chmodSync(path.join(source, "control-store.ts"), 0o600);
    writeFileSync(path.join(source, "engine"), "fixture");
    chmodSync(path.join(source, "engine"), 0o700);
    chmodSync(source, 0o700);
    const result = spawnSync("chmod", ["-R", "u=rwX,go=rX", root]);
    assert.equal(result.status, 0, result.stderr?.toString());
    assert.equal(statSync(source).mode & 0o777, 0o755);
    assert.equal(statSync(path.join(source, "control-store.ts")).mode & 0o777, 0o644);
    assert.equal(statSync(path.join(source, "engine")).mode & 0o777, 0o755);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
