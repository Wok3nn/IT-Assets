import test from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { readFileSync } from "node:fs";
import { AppShellClient } from "../src/components/navigation/app-shell.client";
import { SidebarFooter, SidebarSignOutButton } from "../src/components/navigation/sidebar-footer";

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

test("shared footer keeps branding, version and identical sign-out styling for both session contexts", () => {
  for (const collapsed of [false, true]) {
    const workspace = renderToStaticMarkup(h(SidebarSignOutButton, { collapsed }));
    const installation = renderToStaticMarkup(h(SidebarSignOutButton, { collapsed, label: "Sign out of Database Management" }));
    assert.equal(installation.replaceAll("Sign out of Database Management", "Sign out"), workspace);
    const footer = renderToStaticMarkup(h(SidebarFooter, { appTitle: "Fixture Assets", collapsed, signOut: h("form", { action: "/fixture" }, h(SidebarSignOutButton, { collapsed })) }));
    assert.match(footer, /bg-\[#F69629\]/);
    assert.match(footer, /Dark mode/);
    if (!collapsed) { assert.match(footer, /Fixture Assets/); assert.match(footer, /Version 0.6.0/); assert.match(footer, /w-full/); }
    else assert.doesNotMatch(footer, /Version/);
  }
  const shell = readFileSync("src/modules/database-management/control-shell.tsx", "utf8");
  assert.match(shell, /controlActions=\{!completed &&/);
  assert.match(shell, /expanded: <Form op="logout">/);
  assert.match(shell, /collapsed: <Form op="logout">/);
  assert.doesNotMatch(shell, /\/api\/auth\/logout/);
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
