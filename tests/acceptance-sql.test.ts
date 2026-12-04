import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const yaml = require("js-yaml");

test("local SQL acceptance adds only isolated storage and no application network or public database port", () => {
  const base = yaml.load(readFileSync("docker/compose.acceptance.yml", "utf8"));
  const overlay = yaml.load(readFileSync("docker/compose.acceptance-sql-local.yml", "utf8"));
  assert.deepEqual(Object.keys(overlay.services).sort(), ["maintenance", "sql-acceptance"]);
  assert.equal(overlay.networks, undefined);
  assert.deepEqual(Object.keys(overlay.volumes), ["phase5e_sql"]);
  assert.equal(base.networks.isolated.internal, true);
  const sql = overlay.services["sql-acceptance"];
  assert.deepEqual(sql.networks, ["isolated"]);
  assert.equal(sql.ports, undefined);
  assert.equal(sql.network_mode, undefined);
  assert.equal(sql.privileged, undefined);
  assert.equal(sql.user, "10001:10001");
  assert.deepEqual(sql.cap_drop, ["ALL"]);
  assert.deepEqual(sql.cap_add, ["NET_BIND_SERVICE"]);
  assert.deepEqual(sql.security_opt, ["no-new-privileges:true"]);
  assert.match(sql.image, /ACCEPTANCE_SQL_IMAGE:\?/);
  assert.equal(sql.environment.MSSQL_SA_PASSWORD, undefined);
  assert.deepEqual(sql.secrets, ["phase5e_sa_password"]);
  assert.ok(!JSON.stringify(overlay).includes("docker.sock"));
  assert.equal(overlay.services.maintenance.networks, undefined);
  assert.deepEqual(overlay.services.maintenance.volumes, ["${ACCEPTANCE_RUN}/phase5e/private/sql_url:/phase5e-private/sql_url:ro"]);
});

test("SQL snapshots refuse foreign targets, arbitrary parameters and unsafe table identifiers", async () => {
  const source = "../scripts/acceptance/snapshot-sql.mjs";
  const { validateSqlSnapshotUrl, sqlRowsQuery, sqlTablesQuery } = await import(source);
  const url = `sqlserver://sql-acceptance:1433;database={it_assets_phase5e};user={phase5e_app};password={Aa1_${"a".repeat(48)}};encrypt=true;trustServerCertificate=true;connectionTimeout=5;schema=dbo`;
  assert.equal(validateSqlSnapshotUrl(url), url);
  for (const value of [url.replace("sql-acceptance", "production.invalid"), url.replace("1433", "1444"), url.replace("it_assets_phase5e", "IT-Assets_DEV"), url.replace("phase5e_app", "sa"), url + ";database=other", url.replace("encrypt=true", "encrypt=false"), url.replace("Aa1_", "bad};host={")]) assert.throws(() => validateSqlSnapshotUrl(value));
  assert.equal(sqlRowsQuery("User"), "SELECT * FROM [dbo].[User]");
  for (const name of ["User]; DROP TABLE x;--", "dbo.User", "", "a b"]) assert.throws(() => sqlRowsQuery(name));
  assert.match(sqlTablesQuery, /TABLE_SCHEMA AS schemaName/);
  assert.ok(!sqlTablesQuery.includes("TABLE_SCHEMA='dbo'")); // Unexpected schemas must reach the rejection guard.
  assert.match(sqlTablesQuery, /TABLE_CATALOG=DB_NAME\(\)/);
});
