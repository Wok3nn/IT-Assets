import test from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { ActiveDatabaseIndicator, CompactDisclosure, dashboardGrid } from "../src/modules/database-management/compact-dashboard";
import { SettingsSection } from "../src/modules/database-management/settings-section";

test("compact cards retain native keyboard disclosures and exclusive installation editors", () => {
  const html = renderToStaticMarkup(h(SettingsSection, { title: "Timezone", status: "Enabled", description: "Calendar timezone", help: "Shared setting", compact: true, open: true }, h("input", { name: "timeZone", defaultValue: "America/Toronto" })));
  assert.match(html, /name="installation-editor"/);
  assert.ok(!html.includes(" open="));
  assert.match(html, /<summary/);
  assert.match(html, /name="timeZone"/);
  assert.match(html, /About timezone/);
  assert.match(html, /open:col-span-full/);
  const connection = renderToStaticMarkup(h(CompactDisclosure, { title: "SQL test", children: h("button", null, "Edit connection") }));
  assert.match(connection, /<details/);
  assert.ok(!connection.includes(" open="));
  assert.match(connection, /Edit connection/);
  for (const breakpoint of ["sm:grid-cols-2", "xl:grid-cols-3", "2xl:grid-cols-4"]) assert.ok(dashboardGrid.includes(breakpoint));
});

test("active database sits inside the management header and General Settings has no pre-header notices", () => {
  const html = renderToStaticMarkup(h(ActiveDatabaseIndicator, { name: "SQL test" }));
  assert.match(html, /Active database:/); assert.match(html, /SQL test/);
  const page = readFileSync("src/app/(control)/settings/database-management/workspace/page.tsx", "utf8");
  assert.ok(page.indexOf("<ActiveDatabaseIndicator") > page.indexOf("<PageHero"));
  assert.ok(page.indexOf("<ActiveDatabaseIndicator") < page.indexOf("</PageHero>"));
  assert.match(page, /store.authorized\(token\)/);
  assert.match(page, /activityComplete=\{history === "all"\}/);
  const general = readFileSync("src/app/(dashboard)/settings/general/page.tsx", "utf8");
  assert.match(general, /<AppShell>\s*<GeneralSettingsPanels/);
  assert.match(general, /installationManaged=\{Boolean\(managed\(\) && control\(\).presentationRuntime\(\)\)\}/);
  assert.match(general, /permissionContext.canViewSettings/);
});

test("connection editors retain version guards, trust settings and explicit initialization/activation controls", () => {
  const panel = readFileSync("src/modules/database-management/panel.tsx", "utf8");
  assert.match(panel, /<ActivationDialog profile=\{p\} revision=\{revision\}/);
  assert.match(panel, /op="initialize"[\s\S]*version=\{p.version\}[\s\S]*name="confirm"/);
  assert.match(panel, /Type \$\{p.database\} to confirm initialization/);
  assert.match(panel, /<ConnectionFields profile=\{p\}/);
  assert.match(panel, /stage !== "prepare" && stage !== "all"/);
  assert.match(panel, /activity.slice\(0, activityComplete \? undefined : 5\)/);
  assert.match(readFileSync("src/modules/database-management/connection-fields.tsx", "utf8"), /trustCertificate/);
});
