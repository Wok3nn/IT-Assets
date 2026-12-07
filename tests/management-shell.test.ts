import test from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { readFileSync } from "node:fs";
import { AppShellClient } from "../src/components/navigation/app-shell.client";

const props = {
  appTitle: "Fixture Assets", branding: { lightLogoUrl: "/light.png", darkLogoUrl: "/dark.png" },
  initialSidebarCollapsed: false, visibleNavItemIds: [], children: h("p", null, "Protected content supplied by route"),
};
function render(mode: "management" | "control" | "inventory", pathname = "/settings/database-management") {
  return renderToStaticMarkup(h(PathnameContext.Provider, { value: pathname }, h(AppShellClient, { ...props, mode })));
}
test("management renders shared desktop/mobile navigation for entry and authenticated route without inventory roles", () => {
  for (const pathname of ["/settings/database-management", "/settings/database-management/workspace"]) {
    const html = render("management", pathname);
    for (const route of ["dashboard", "assets", "borrowed-items", "categories", "scopes", "labels", "users", "locations", "settings"]) assert.match(html, new RegExp(`href="/${route}"`));
    assert.doesNotMatch(html, /Setup progress|Database Connections|\/api\/auth\/logout/);
    assert.match(html, /Mobile navigation/);
    assert.match(html, /Collapse sidebar/);
    assert.match(html, /Dark mode/);
    assert.match(html, /dark:/);
    assert.match(html, /lg:hidden/);
  }
});
test("fresh setup retains setup navigation and inventory still filters navigation by permission", () => {
  assert.match(render("control"), /Setup progress/);
  assert.doesNotMatch(render("control"), /href="\/assets"/);
  assert.doesNotMatch(render("inventory"), /href="\/assets"/);
});
test("management adapter is local-only; workspace and installation guards remain separate", () => {
  const shell = readFileSync("src/modules/database-management/management-shell.tsx", "utf8");
  assert.doesNotMatch(shell, /getCurrentSession|AppShellRoot|settings.service|prisma/);
  assert.match(shell, /store.setupCompleted\(\) \|\| active/);
  assert.match(shell, /app-shell-sidebar-collapsed/);
  const client = readFileSync("src/components/navigation/app-shell.client.tsx", "utf8");
  assert.match(client, /prefetch=\{mode === "management" \? false : undefined\}/);
  assert.match(readFileSync("src/app/(control)/settings/database-management/workspace/page.tsx", "utf8"), /store.authorized\(token\)/);
});
