# Database Management application shell

The previous ManagementShell selected AppShellRoot only when a workspace session was
available. That adapter also queried inventory roles and branding. Without a workspace
session, or with an offline database, both installation sign-in and the authenticated
management page fell back to setup navigation. Installation authentication never
controlled that decision.

The shared AppShellClient now has a management navigation mode. ManagementShell uses
local completion evidence and local presentation settings through ControlShell, with
the same collapse cookie as inventory. A persisted completedAt record keeps the normal
sidebar after deselection; an active selection supports older adopted installations
without that record. Fresh unfinished installations keep control navigation. The
wizard's own layout is unchanged. No completion records are written by rendering.

Management displays static workspace destinations without prefetching or resolving
roles/data. Those links grant no access: destination page/API/session/permission guards
remain unchanged. Inventory pages retain role-filtered navigation. Installation
logout remains an installation action, never the workspace logout endpoint. Compact
cards, database actions, CSRF, credentials and persistence are unchanged.

## Shared footer (December 2026)

Dashboard and completed Database Management now use `SidebarFooter` and
`SidebarSignOutButton` for the same branding/version card, orange button and theme
control, including collapsed and mobile presentation. Management no longer supplies
Back to IT Assets/Settings footer actions. Genuine setup retains ControlExit.

The visible button says Sign out in both contexts. In Database Management its
accessible name and tooltip explicitly say Sign out of Database Management. It submits
the existing installation `logout` server action with management context, revoking only
the installation visit and returning to its sign-in page. Signed-out/expired clicks
return to that same sign-in page. Workspace logout still posts to `/api/auth/logout`;
neither implementation was changed. Installation logout never calls that endpoint or
clears workspace cookies, and remains usable with inventory offline.

Footer changes: `sidebar-footer.tsx`, `app-shell.client.tsx`, `control-shell.tsx`,
`tests/management-shell.test.ts`, and `scripts/test-managed-http.mjs`. Regression checks
compare actual rendered button styles and footer markup, enforce separate endpoints,
and check installation logout cookie isolation. The optional live-database HTTP suite
also checks that a real workspace session survives installation logout.

Footer validation: 101 automated tests passed (one POSIX-only skip), typecheck, lint,
managed build and isolated HTTP checks passed. Signed-in/out/expired and offline
provider states render the shared footer; management logout emits only the installation
cookie. Responsive/theme/collapse presentation is covered by rendered-component tests;
fresh interactive visual checks and the optional real two-session database test remain
operator checks. No existing control store or inventory was accessed.

## Changed files

- `src/components/navigation/app-shell.client.tsx`: reuse regular navigation and styles.
- `src/modules/database-management/management-shell.tsx`: local-only shell adapter.
- `src/modules/database-management/control-shell.tsx`: select shared navigation mode.
- `src/modules/database-management/control-store.ts`: read-only completion accessor.
- `tests/management-shell.test.ts`, `tests/unified-setup.test.ts`: rendering, isolation and completion regressions.
- `scripts/test-managed-http.mjs`, `tests/fixtures/management-shell.ts`: isolated HTTP matrix.
- This guide, architecture and progress documentation.

## Validation

Automated suite, typecheck, lint, managed build and isolated managed HTTP checks passed.
HTTP checks cover direct entry, signed-in/out, expired and revoked installation visits, completed
no-selection recovery, synthetic selected MariaDB/SQL Server profiles pointing at
unreachable loopback port 1, and unchanged wizard/authorization behavior. Provider
fixture selection is render-only, not activation or readiness evidence. The existing
origin/action/session isolation suite also passes. No real database was contacted.

Rendered component checks cover desktop/mobile navigation, theme classes, collapse
controls and inventory permission filtering. Edge browser checks verify desktop
branding, Settings highlight, light/dark mode and collapse on the signed-out page.
Mobile pixel/interaction testing, live MariaDB/SQL workspace sessions and navigation
from authenticated Settings remain operator acceptance checks. No Docker execution
or deployment occurred. Temporary HTTP/browser servers were stopped.

## Existing Phase 5E acceptance update (operator only)

Transfer the reviewed local commit to the Ubuntu acceptance checkout using your
existing offline bundle workflow. Do not overwrite local compose overrides or private
RUN files. From the updated repository root, follow the managed-image rebuild/audit
and single `ACCEPTANCE_MANAGED_IMAGE` repin commands in
[the permission repair procedure](docker-upgrade-acceptance.md#managed-image-permission-repair-2026-11-19).
Use a tag such as `it-assets-acceptance:shell-$(git rev-parse --short HEAD)`.
Keep the previous image ID privately for rollback. Preserve all other pins, especially
SQL Server, the public URL, credentials and existing project/volume names.

Equivalent rebuild/repin commands, followed by application-only recreation:

```bash
set -e
RUN=/absolute/path/TO_EXISTING_DISPOSABLE_ACCEPTANCE_RUN
test -f "$RUN/compose.env"
test -f "$RUN/phase5e/compose.env"
TAG="it-assets-acceptance:shell-$(git rev-parse --short HEAD)"
docker build -f docker/managed.Dockerfile -t "$TAG" .
IMAGE_ID=$(docker image inspect --format '{{.Id}}' "$TAG")
docker run --rm --network none --entrypoint node "$IMAGE_ID" \
  scripts/check-managed-image-permissions.mjs
python3 - "$RUN/compose.env" "$IMAGE_ID" <<'PY'
import pathlib, re, sys
p = pathlib.Path(sys.argv[1])
image = sys.argv[2]
assert re.fullmatch(r"sha256:[0-9a-f]{64}", image)
with p.open(newline="") as f:
    original = f.read()
updated, count = re.subn(r"^ACCEPTANCE_MANAGED_IMAGE=[^\r\n]*",
                        "ACCEPTANCE_MANAGED_IMAGE=" + image, original, flags=re.M)
assert count == 1, "Expected exactly one existing managed image pin"
with p.open("w", newline="") as f:
    f.write(updated)
PY
dce() { docker compose --env-file "$RUN/compose.env" --env-file "$RUN/phase5e/compose.env" \
  -p it-assets-v060-upgrade-acceptance -f docker/compose.acceptance.yml \
  -f docker/compose.acceptance-sql-local.yml --profile phase5e "$@"; }
# Inspect first: this procedure requires app to be the active application.
dce --profile legacy --profile rollback ps
# Stop here if legacy-check or rollback is active; do not start another app.
export ACCEPTANCE_INGRESS_TARGET=app
dce config --quiet
dce stop ingress app
dce up -d --no-deps --force-recreate app ingress
dce ps app ingress
dce port ingress 4050
curl --fail --silent --show-error -o /dev/null -w '%{http_code}\n' \
  http://localhost:4053/settings/database-management
```

The port must remain 127.0.0.1:4053. Open the same public URL/tunnel and check direct
entry, sign-in/out, Settings navigation, narrow viewport and themes. Check offline
recovery only within the existing approved Phase 5E procedure. Do not run adoption,
restore, provisioning, initialization, migrations, `down`, or volume recreation for
this UI update. The commands above recreate only app/ingress; they do not recreate
inventory or SQL Server. This is an operator procedure, not an executed deployment.
