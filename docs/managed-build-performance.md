# Managed Docker build performance and combined rollout

## Cause and change

Operator measurements on docker-vm-dev: total 1,522 seconds (25m22s), Next build
68 seconds, recursive ownership/modes 1,385 seconds (23m05s, 91% of total).
The old final RUN walked node_modules and all other copied trees, changing metadata
in an additional layer. With overlay storage this can trigger expensive copy-up and
snapshot work, even when file contents do not change. The exact storage-driver
contribution has not been measured locally.

`docker/managed.Dockerfile` now applies numeric ownership and symbolic `u=rwX,go=rX`
modes during each runtime COPY. Ordinary files stay 0644, directories/existing
executables 0755, code root-owned, and only .next-managed owned by UID/GID 1000.
The private empty /data/control directory is created directly as 1000:1000 mode 0700.
No recursive chmod/chown remains. The shared base installs OS packages once. npm ci
still precedes source copying; UI-only changes do not invalidate dependency installation.
Independent COPY --link layers allow reuse of unchanged trees, although generated
Prisma artifacts can still affect the node_modules copy checksum after a build.

This requires BuildKit and Dockerfile frontend 1.14 (pinned by the syntax directive).
The frontend must be available to the builder; do not remove mode flags to accommodate
an older/offline builder. Docker documents symbolic X modes and independent copy layers
in its [Dockerfile reference](https://docs.docker.com/reference/dockerfile/#copy).

The unchanged `scripts/check-managed-image-permissions.mjs` still runs as UID 1000 at
image build time. It checks readability/traversal across all /app entries and symlink
targets, code non-writability, executable assets and writable runtime storage. This is
an intentional read-only tree walk. It does not mutate overlay metadata. USER node,
runtime dependencies, entrypoint, ports, ignored secret paths, acceptance networks and
mount restrictions are unchanged. Never copy private RUN files into the build context.

Files: Dockerfile, `tests/managed-image-permissions.test.ts`, this guide. Tests reject
recursive permission mutations, missing per-copy modes/ownership, misplaced dependency
installation and removal of the final audit. The POSIX mode fixture checks restrictive
source permissions (skipped on Windows). Actual BuildKit semantics must also pass the
image audit and restrictive-source benchmark below.

## Measurements and remaining cost

Docker is unavailable on the development workstation: no new Docker duration, Linux
image audit result or speedup is claimed. The 1,385-second RUN has been removed, but
its entire time cannot simply be subtracted: copies, layer export, cache checks, Next,
Prisma generation and the read-only audit still take time. A no-change warm build
should reuse the final audit too; a UI change rebuilds Next and reruns that audit.
Cold builds still pay for OS packages/npm downloads. Record both elapsed and per-step
times on the same host/storage before concluding whether the few-minute goal is met.

Local validation: 102 automated tests passed, one POSIX-only fixture skipped on Windows;
typecheck, lint, managed build and isolated HTTP checks passed. Docker permission/cache
regressions passed; the actual Linux image audit remains unrun locally. Desktop Edge
verified the new footer in light/dark mode, expanded branding/version/full-width button,
and collapsed icon alignment. Mobile presentation is covered by rendered tests, but
fresh mobile interaction and the optional real two-session database test remain operator
checks. Disposable servers were stopped; no existing inventory/control data was used.

## Safe benchmark on docker-vm-dev

Run these Bash commands from the checkout containing both reviewed commits. They use
only tracked source in a new temporary directory, unique benchmark image tags and
throwaway containers with no network or mounts. They do not read compose.env, start
the application, change running containers/volumes, prune caches or deploy images.
Allow for normal build CPU/disk use; use the same builder for all measurements.

```bash
set -euo pipefail
docker buildx version
REV=$(git rev-parse HEAD)
BENCH=$(mktemp -d "${TMPDIR:-/tmp}/it-assets-build-bench.XXXXXXXX")
mkdir "$BENCH/context"
git archive "$REV" | tar -x -C "$BENCH/context"
TAG="it-assets-build-bench:$(git rev-parse --short HEAD)-$(date -u +%Y%m%d%H%M%S)"
printf 'commit=%s\ncontext=%s\ntag=%s\n' "$REV" "$BENCH" "$TAG" > "$BENCH/metadata.txt"

# Cold instruction cache, without deleting any existing builder cache.
# Base/frontend images may already be cached; this is not a cold network pull.
/usr/bin/time -p -o "$BENCH/cold.time" docker buildx build --load --no-cache \
  --progress=plain -f "$BENCH/context/docker/managed.Dockerfile" \
  -t "$TAG-cold" "$BENCH/context" > "$BENCH/cold.log" 2>&1
# Identical source, warm cache.
/usr/bin/time -p -o "$BENCH/warm.time" docker buildx build --load \
  --progress=plain -f "$BENCH/context/docker/managed.Dockerfile" \
  -t "$TAG-warm" "$BENCH/context" > "$BENCH/warm.log" 2>&1

# Force a harmless source-content change, not merely a timestamp change.
printf '\n// Disposable UI-build benchmark.\n' >> "$BENCH/context/src/lib/app-metadata.ts"
/usr/bin/time -p -o "$BENCH/ui.time" docker buildx build --load \
  --progress=plain -f "$BENCH/context/docker/managed.Dockerfile" \
  -t "$TAG-ui" "$BENCH/context" > "$BENCH/ui.log" 2>&1

# Model a restrictive checkout in this disposable context only.
find "$BENCH/context/src" "$BENCH/context/scripts" "$BENCH/context/prisma" \
  "$BENCH/context/public" -type d -exec chmod 0700 {} +
find "$BENCH/context/src" "$BENCH/context/scripts" "$BENCH/context/prisma" \
  "$BENCH/context/public" -type f -exec chmod 0600 {} +
chmod 0600 "$BENCH/context/"*.json "$BENCH/context/"*.ts
/usr/bin/time -p -o "$BENCH/restrictive.time" docker buildx build --load \
  --progress=plain -f "$BENCH/context/docker/managed.Dockerfile" \
  -t "$TAG-restrictive" "$BENCH/context" > "$BENCH/restrictive.log" 2>&1

for variant in cold warm ui restrictive; do
  docker run --rm --network none --entrypoint node "$TAG-$variant" \
    scripts/check-managed-image-permissions.mjs
  printf '\n%s\n' "$variant"
  cat "$BENCH/$variant.time"
done
printf 'Logs and timing evidence retained in %s\n' "$BENCH"
```

Stop on any build/audit failure. Inspect warm.log for cached npm ci/Next/audit, and
ui.log for cached npm ci plus rebuilt Next. Compare COPY/export/audit durations; no
recursive permission RUN should appear. Keep benchmark images separate from acceptance
pins. The restrictive-context image is test evidence, not the deployment candidate.

## One deployment after both commits (operator only)

Use the single rebuild/audit/repin and app+ingress recreation procedure in
[management-shell.md](management-shell.md#existing-phase-5e-acceptance-update-operator-only)
from the checkout containing both changes. Build the pristine source once, retain its
immutable image ID and update only ACCEPTANCE_MANAGED_IMAGE in the existing private RUN.
Do not deploy the first commit separately, repull/recreate SQL Server, or rerun adoption,
initialization or migrations. Preserve the existing project, profiles, volume names,
public URL and database/legacy image pins. The procedure uses --no-deps and recreates
only app and ingress; the latter refreshes its fixed-target connection after app changes.

If the exact final image is already built and audited from pristine source, reuse that
immutable ID instead of rebuilding. If it is already running, no recreation is needed.
Read-only operator-guide changes need no application image rebuild. Never prune global
builder caches as part of routine updates. A rollback repins the previous managed
image and uses the same app/ingress-only procedure; it does not roll back databases.

After rollout, check branding/version, the full-width orange management Sign out button,
themes and collapse at desktop/mobile widths. With both sessions active, management
Sign out must return to installation sign-in while the workspace remains signed in.
Also check expired installation access and the approved offline-recovery scenario.
