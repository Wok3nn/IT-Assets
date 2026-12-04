# Phase 5E — isolated SQL Server switching acceptance

Status: **operator-confirmed SQL startup healthy after the corrections below; switching
acceptance still pending**. No Docker deployment was performed by the coding agent. The operator reports
Phase 5D passed at `2c4efe3`: three MariaDB assets, imported configuration, recreation
and protected fingerprints passed. Preserve all of that evidence. This phase extends
the existing project; do not rerun the Phase 5D new-project/restore/adoption instructions.

## Design and prerequisites

Target only `docker-vm-dev` (`10.200.10.71`), project
`it-assets-v060-upgrade-acceptance`, existing run
`/home/sysadmin/it-assets-upgrade-rehearsal/acceptance-20261118-141015`.
Run commands as its existing operator from the updated repository root on that VM.
Transfer this local commit by an approved method first; nothing here authorizes a push
or automatic deployment. Do not use Astra, staging, Azure or `IT-Assets_DEV`.

`docker/compose.acceptance-sql-local.yml` adds one service, `sql-acceptance`, and one
new project-scoped volume, `it-assets-v060-upgrade-acceptance_phase5e_sql`.
It joins only the existing internal `isolated` network. Application networking,
public URL `http://localhost:4053`, unchanged-byte ingress, Origin/CSRF checks and
server-side redirect routing stay unchanged. No SQL port is published. Do not combine
this overlay with `compose.acceptance-sql.yml` (the older remote-endpoint proposal).
No application container receives a new outbound bridge. No Docker socket is mounted.

Use **SQL Server 2022 (16.x), Developer edition, Linux amd64**, a reviewed current
2022 image with tools18 (CU14 or newer), pinned by registry digest before use.
Developer edition is for this nonproduction rehearsal. The helper refuses mutable
image tags and SQL versions other than major 16. Record the resolved digest and exact
engine build in private evidence; a digest is not supplied because it must be verified
on the operator's registry/architecture. Do not change an established pin mid-rehearsal.
Microsoft documents [supported x86-64 container hosts and version inspection](https://learn.microsoft.com/en-us/sql/linux/containers/deploy?view=sql-server-ver16),
[container setup/tools18](https://learn.microsoft.com/en-us/sql/linux/quickstart-install-connect-docker?view=sql-server-ver16),
and [Linux resource minimums](https://learn.microsoft.com/en-us/sql/linux/install-upgrade/setup?view=sql-server-ver16).

Planning estimates for this small empty workspace: **2 CPUs, 4 GiB additional RAM,
25 GiB free disk** for image, system/data/log files, backups and margin. These are
rehearsal allocations, not measured production sizing. SQL is capped at 4 GiB/2 CPUs
with a 3072 MiB SQL memory limit; the VM needs headroom for its other applications
(plan at least 8 GiB total, more if existing workloads require it). Microsoft's 2 GiB
startup minimum is not a safe total VM budget. Check resources without stopping others.

Required: Docker Compose v2 supporting repeated `--env-file`, Python 3.9+, existing
managed image containing `@it-assets/sqlserver-client`, and the previously tested
acceptance kit. SQL runs as UID 10001, GID 10001 with `cap_drop: [ALL]` and only
`cap_add: [NET_BIND_SERVICE]`; the image's initial `/var/opt/mssql` ownership must
support that identity. Do not solve permission
failures by running as root or modifying existing volumes.

Independent random SA and database-login passwords are file-backed in a new private
`$RUN/phase5e` directory. Only SQL mounts the SA secret; app uses the dedicated
`phase5e_app` login entered through Database Management. That login gets `db_owner`
only in `it_assets_phase5e`, as required for explicit schema initialization, with no
server role or database-creation privilege. Do not use SA in the application.

TLS stays enabled. This isolated local container uses a self-signed certificate:
the SQL profile's trust-certificate override and sqlcmd `-N -C` apply **only to this
disposable endpoint**. This does not validate production certificate deployment.
If the operator disallows this isolated-test exception, stop and provision a trusted
certificate in a separately reviewed revision; do not turn encryption off.

## 1. Preserve Phase 5D and establish pre-switch baselines

Keep the existing `compose.env`, images, secrets, volumes and baseline labels intact.
Use a private shell without tracing or session recording. If any label below already
exists, choose a new suffix throughout; never delete evidence to rerun a command.

```bash
set -euo pipefail
umask 077
RUN=/home/sysadmin/it-assets-upgrade-rehearsal/acceptance-20261118-141015
dc() { docker compose --env-file "$RUN/compose.env" -p it-assets-v060-upgrade-acceptance \
  -f docker/compose.acceptance.yml "$@"; }
chmod 644 scripts/acceptance/*.mjs scripts/acceptance/sqlserver-entrypoint.sh
docker info --format '{{.Name}}'   # Must be docker-vm-dev; otherwise STOP.
dc stop ingress app
dc run --rm --no-deps maintenance snapshot configuration record phase5e-pre-globals
dc run --rm --no-deps maintenance snapshot inventory record phase5e-pre-maria
dc run --rm --no-deps maintenance snapshot inventory compare phase5e-pre-maria-check pre-adoption workspace
dc run --rm --no-deps -e IT_ASSETS_ACCEPTANCE_DIAGNOSTICS=1 maintenance \
  snapshot adoption record phase5e-pre-adoption
dc run --rm --no-deps --entrypoint /bin/sh maintenance -c \
  'set -euC; umask 077; tar -C /data/control -cf - . > /evidence/phase5e-control-pre.tar'
```

Expected: all PASS; inventory still has three original assets. The stopped whole-directory
archive includes encryption key and any SQLite sidecars. Treat it as a secret backup,
not a public artifact. Preserve a second encrypted copy outside this VM with restricted
access; do the same for SQL backups below. Do not back up a live SQLite file alone.
Confirm appearance, branding, timeout and `America/Toronto` in the UI before stopping;
record credential **configured/not configured** status only. Do not add credentials,
enable Entra/Graph, send email or enable workers for this test.

## 2. Prepare new SQL storage and provision an empty database

The following are future operator commands, not actions performed by this task.
Review/accept Microsoft's Developer EULA before starting the service (`ACCEPT_EULA=Y`).
Pulling an image is host-side; it does not give application containers internet access.

```bash
docker pull --platform linux/amd64 mcr.microsoft.com/mssql/server:2022-latest
SQL_IMAGE=$(docker image inspect mcr.microsoft.com/mssql/server:2022-latest \
  --format '{{index .RepoDigests 0}}')
CONFIRM=it-assets-v060-upgrade-acceptance:sql-acceptance:it_assets_phase5e
python3 scripts/acceptance/sqlserver.py prepare --run "$RUN" --image "$SQL_IMAGE" --confirm "$CONFIRM"
dce() { docker compose --env-file "$RUN/compose.env" --env-file "$RUN/phase5e/compose.env" \
  -p it-assets-v060-upgrade-acceptance -f docker/compose.acceptance.yml \
  -f docker/compose.acceptance-sql-local.yml --profile phase5e "$@"; }
python3 scripts/acceptance/sqlserver.py preflight --run "$RUN"
dce config --quiet
dce up -d --no-deps sql-acceptance
dce ps sql-acceptance
```

Wait for **healthy** (allow up to six minutes). If unhealthy, stop here; inspect its
private logs for RAM, disk, CPU, image version or UID permissions. Never restart other
projects or delete a volume to resolve it. Preparation refuses an existing `phase5e`
directory; preflight refuses an existing SQL service or named volume. Do not bypass
these checks for first creation. A subsequent restart uses the already validated service,
not prepare/provision. Keep inventory running and app/ingress stopped for SQL helpers.

```bash
SQL_ID=$(dce ps -q sql-acceptance)
test -n "$SQL_ID"
test -z "$(docker port "$SQL_ID")"
docker inspect --format '{{json .NetworkSettings.Networks}}' "$SQL_ID"
docker network inspect --format '{{.Internal}}' it-assets-v060-upgrade-acceptance_isolated
# Expect ONLY ..._isolated, internal=true, and no published SQL ports.
dce exec -T sql-acceptance /bin/bash -c \
  'export SQLCMDPASSWORD="$(cat /run/secrets/phase5e_sa_password)"; exec /opt/mssql-tools18/bin/sqlcmd -S tcp:127.0.0.1,1433 -U sa -N -C -b -Q "SELECT SERVERPROPERTY('\''ProductVersion'\''), SERVERPROPERTY('\''Edition'\'')"' \
  > "$RUN/phase5e/engine-version.txt"
python3 scripts/acceptance/sqlserver.py provision --run "$RUN" --confirm "$CONFIRM"
export ACCEPTANCE_INGRESS_TARGET=app
dce up -d --no-deps app ingress
curl --fail --silent --output /dev/null http://localhost:4053/setup
```

Provisioning verifies Docker host, project/service, pinned image, unprivileged UID,
internal-only network, no port publication, and the new volume's identity/labels.
It connects only to loopback inside that SQL container, checks its fixed server name
and major version, and refuses **any existing user database or the application login**.
It creates only the empty database/login/user. It does not run Prisma or migrate data.
If partially interrupted, preserve storage and STOP; never rerun/reset automatically.

The SA file is 0444 for a single-file UID-10001 secret mount, inside host directories
0700. Other secret files are 0600. Keep the existing operator UID (normally 1000) so
the node maintenance container can read its private SQL URL file; do not broadly chmod
the run directory or expose secrets in shell arguments, output, tickets or screenshots.

## 3. Explicit UI initialization and first switch

From the workstation, retain the existing SSH tunnel or open one if needed:

```bash
ssh -N -L 4053:127.0.0.1:4053 sysadmin@10.200.10.71
```

Browse `http://localhost:4053`. Do not change public URL/Host/Origin settings.

1. Confirm MariaDB is active with three original assets. Sign in separately as
   Installation Administrator; its credentials must not grant workspace inventory access.
2. Add **Phase 5E disposable SQL**: provider SQL Server, host `sql-acceptance`, port
   `1433`, database `it_assets_phase5e`, user `phase5e_app`, password from the private
   `phase5e/private/app_password` file via the operator's secure local editor. Enable
   only the documented self-signed certificate trust override. Never enter a DEV URL.
3. Test and inspect. Expected **empty**. Any nonempty/unknown result is a STOP, not a
   reason to reset. Inspect both endpoint and exact database name before proceeding.
4. Explicitly initialize only that empty database through the application's confirmation
   form, with a unique SQL-only workspace administrator email/password. This deliberately
   creates bootstrap roles/defaults and one workspace admin; it does not copy MariaDB
   users or give the Installation Administrator workspace privileges.
5. Re-inspect **compatible**, then activate; wait for verified readiness for this SQL
   profile/revision. Do not treat a selected connection label as proof of readiness.
6. Reauthenticate to SQL. Expected inventory/loans/assignments empty; Maria-only users
   and cookies cannot authenticate. Check SQL Users, Roles/Permissions, Scopes, settings,
   notification policy/recipients/history and integration grants. Built-in role names
   may coincide; only the explicit bootstrap user/role assignment should exist. No
   automatic provisioning or grants may occur during sign-in/switching.
7. Keep current installation settings if a database-settings review appears. Do not
   import SQL defaults over the verified installation configuration. Confirm title,
   branding, timeout, timezone and previously configured Entra/mail status unchanged.
   Workspace authentication/notification policies remain workspace-specific.

Do not invoke Entra sign-in (browser traffic is separate from server network isolation),
test email, loan mutations, workers, or asset import. Any later inventory transfer is
a separate explicit manual export/import exercise, outside this acceptance test.

## 4. Protected SQL baseline and repeatable switching matrix

Stop all acceptance application writers before snapshots. The maintenance command uses
the same private HMAC key as Phase 5D and a fixed allowlisted SQL URL, never an arbitrary
host. Only the dedicated database URL file is mounted into maintenance, never the SA
password. Unexpected table schemas are rejected. SQL snapshots cannot compare against
MariaDB snapshots. The existing `workspace`
mode permits only session rows and User login timestamps to change; all other rows
remain strict. Configuration `globals` permits only selected profile to differ; `exact`
also checks selection. Credentials/branding are fingerprinted privately, not printed.

```bash
dce stop ingress app
dce run --rm --no-deps maintenance snapshot sql-inventory record phase5e-sql-initial
dce run --rm --no-deps maintenance snapshot configuration compare phase5e-sql-globals phase5e-pre-globals globals
python3 - "$RUN/evidence/phase5e-sql-initial.json" <<'PY'
import json, sys
r = json.load(open(sys.argv[1]))['records']
for table in ['Asset', 'BorrowedItem', 'AssetScope', 'GuestProfile', 'Scope', 'UserScope',
              'BorrowedItemNotification', 'BorrowedItemReminderDedupe']:
    assert r[table]['count'] == 0, 'Unexpected workspace data'
assert r['User']['count'] == 1, 'Expected only the explicitly created SQL administrator'
assert r['UserRole']['count'] == 1, 'Unexpected role assignment'
print('PASS: SQL workspace inventory and account counts match bootstrap expectations.')
PY
python3 scripts/acceptance/sqlserver.py backup --run "$RUN" --confirm "$CONFIRM" --label sql-initial-01
dce up -d --no-deps app ingress
```

The count check is supplementary: UI checks identify the intentional SQL admin and
confirm no Maria-only policies/identities. It is not a claim that SQL has zero tables
or zero bootstrap roles. If behavior differs, investigate rather than adjusting counts
or weakening the fingerprint verifier.

Perform each row below manually; use Installation Administrator to switch, fresh workspace
login after readiness, and run commands while app/ingress are stopped. Start them with
`dce up -d --no-deps app ingress` after each group. Do not initialize either database again.

| Step | UI action and expected result | Stopped-app verification commands |
| --- | --- | --- |
| SQL → MariaDB | Activate adopted MariaDB; three original assets; SQL cookie/login cannot authorize MariaDB | `snapshot configuration compare phase5e-maria-1 phase5e-pre-globals exact`; `snapshot inventory compare phase5e-maria-rows-1 phase5e-pre-maria workspace`; `snapshot sql-inventory compare phase5e-sql-inactive-1 phase5e-sql-initial workspace` |
| MariaDB → SQL again | Activate existing SQL profile, empty inventory, SQL-only account | `snapshot configuration compare phase5e-sql-2 phase5e-pre-globals globals`; `snapshot sql-inventory compare phase5e-sql-rows-2 phase5e-sql-initial workspace`; `snapshot inventory compare phase5e-maria-inactive-2 phase5e-pre-maria workspace` |
| Recreate while SQL active | `dce up -d --force-recreate --no-deps app ingress`; same SQL readiness/profile, settings, empty inventory | Record `snapshot configuration record phase5e-sql-selected` **before** recreation; afterward `snapshot configuration compare phase5e-sql-recreated phase5e-sql-selected exact` and `snapshot sql-inventory compare phase5e-sql-recreated-rows phase5e-sql-initial workspace` |
| SQL → MariaDB again | Activate adopted MariaDB; original inventory and authorization restored | `snapshot configuration compare phase5e-maria-2 phase5e-pre-globals exact`; `snapshot inventory compare phase5e-maria-rows-2 phase5e-pre-maria workspace` |
| Recreate while MariaDB active | Force-recreate only app/ingress; same MariaDB readiness and settings | `snapshot configuration compare phase5e-maria-recreated phase5e-pre-globals exact`; `snapshot inventory compare phase5e-maria-recreated-rows phase5e-pre-maria workspace`; `snapshot sql-inventory compare phase5e-sql-final phase5e-sql-initial workspace` |

Every `snapshot ...` entry above is prefixed with `dce run --rm --no-deps maintenance`.
For example the first return-to-MariaDB check is exactly:

```bash
dce stop ingress app
dce run --rm --no-deps maintenance snapshot configuration compare phase5e-maria-1 phase5e-pre-globals exact
dce run --rm --no-deps maintenance snapshot inventory compare phase5e-maria-rows-1 phase5e-pre-maria workspace
dce run --rm --no-deps maintenance snapshot sql-inventory compare phase5e-sql-inactive-1 phase5e-sql-initial workspace
dce up -d --no-deps app ingress
```

All comparisons must PASS; no real discrepancy is waived. Preserve failed evidence and
safe diagnostic codes. Do not resave/import settings merely to force a pass. Do not
compare against a newly recorded baseline that already includes an unexplained change.

## 5. Failure/recovery exercises and backups

- **Initialization fails:** do not reset/drop/reinitialize a partial database. MariaDB
  should remain active until explicit successful activation. Preserve SQL logs privately,
  verify Maria fingerprints, and investigate the failed stage. A new test database/volume
  needs a separately reviewed name/configuration, not reuse of the existing one.
- **SQL unavailable:** while SQL is selected, `dce stop sql-acceptance` (only this service).
  Confirm workspace requests fail closed and Installation Administrator can still open
  Database Management and view persistent configuration. No default DB or automatic
  user provisioning may appear. Reactivate the compatible adopted MariaDB profile;
  verify readiness, global configuration and original inventory as above. Restart only
  SQL with `dce start sql-acceptance`, wait healthy, and verify its baseline before reuse.
- **Cannot reconnect to MariaDB:** remain in installation management; verify the original
  inventory service health, saved endpoint `inventory:3306/it_assets`, secret availability
  and same internal network. Do not initialize, restore over, retarget the adopted profile,
  or change original passwords. If only the existing acceptance service was stopped,
  `dc start inventory`, wait healthy, test/inspect and reactivate. Otherwise stop the
  rehearsal and investigate. Preserve the SQL workspace rather than automatically deleting it.
- **Control recovery:** ordinary rollback is selecting MariaDB, not restoring a control
  snapshot. The pre-switch archive is a last-resort recovery input: restore with its key
  into a **new separately reviewed control volume**, using the same compatible managed
  image, and validate offline before any replacement. Never overwrite the working control
  volume or open an upgraded store with an older binary as part of this runbook.

SQL backup is `COPY_ONLY` with checksums, followed by `RESTORE VERIFYONLY`. Each backup
uses an exclusively created directory on the SQL volume; existing labels are refused.
While application writers are stopped, export the verified backup to protected evidence:

```bash
test ! -e "$RUN/phase5e/sql-initial-01.bak"
SQL_ID=$(dce ps -q sql-acceptance)
test -n "$SQL_ID"
( set -o noclobber; docker exec "$SQL_ID" cat \
  /var/opt/mssql/phase5e-backups/sql-initial-01/database.bak > "$RUN/phase5e/sql-initial-01.bak" )
chmod 600 "$RUN/phase5e/sql-initial-01.bak"
sha256sum "$RUN/phase5e/sql-initial-01.bak" > "$RUN/phase5e/sql-initial-01.bak.sha256"
```

Encrypt/copy the backup off-VM with the private recovery material. Checksums and VERIFYONLY
do not prove a full restore. Restore testing requires another fresh isolated SQL container
and new volume/database, restore with relocated logical files, recreate the dedicated login
and repair its user mapping, run DBCC CHECKDB and compare protected SQL fingerprints.
Do not use `WITH REPLACE`, restore into this workspace, or attach original MariaDB/control
volumes to that test. This phase prepares backup/recovery but does not automate a restore.
See Microsoft's [container restore procedure](https://learn.microsoft.com/en-us/sql/linux/tutorial-restore-backup-in-sql-server-container?view=sql-server-ver16).

## 6. End state, cleanup and acceptance record

Finish with MariaDB active, readiness verified, original inventory and globals passing,
and ingress targeting `app`. Keep SQL stopped when not needed:

```bash
dce stop sql-acceptance
# Optional: remove ONLY the stopped SQL container; retain all its storage/evidence.
dce rm -f sql-acceptance
dc up -d --no-deps app ingress
```

No `down`, `down -v`, prune, volume removal, or secret-directory deletion is part of this
procedure. Retain the SQL volume and protected backups until acceptance is signed off.
Permanent disposal requires a separate explicit approval identifying only
`it-assets-v060-upgrade-acceptance_phase5e_sql`, confirming MariaDB is active, the SQL
profile is no longer needed, no containers reference the volume, and backups meet retention.
Never remove the project's inventory, rollback inventory or control volumes. The helpers
intentionally provide no destructive reset/drop/cleanup operation.

Record: commit and all image pins/build versions; resource availability; target/profile
identity; readiness after each switch/recreation; counts and PASS labels; title/branding/
timeout/timezone checks; configured credential status; workspace access-denial results;
failure/recovery outcomes; backup verification and off-VM protection; final MariaDB state.
Mark live SSO/Graph, production TLS, restore rehearsal, and any unexecuted fault tests as
**not tested**, not passed. The operator confirmed SQL startup/permissions healthy on
2026-12-04 after the fixes below. Initialization, switching and other unexecuted live
checks remain operator acceptance gates; local mocks cannot certify them.

## Local validation (2026-11-30)

93 Node tests passed, one POSIX-only test skipped; 14 offline Python tests passed.
Typecheck, lint, JavaScript syntax, Bash entrypoint/runbook syntax and diff checks passed.
Compose structure/isolation was checked through YAML regression tests. Docker is not
installed locally, so Compose CLI rendering, SQL image startup, live SQL/Prisma behavior,
backups and actual switching remain unexecuted. No Docker VM, existing database or
control volume was accessed. No application runtime code changed.

## Startup corrections and updating the existing checkout (2026-12-04)

The operator verified two fixes on the already-running acceptance SQL container:

- `/opt/mssql/bin/sqlservr: Operation not permitted` was resolved by adding only
  `NET_BIND_SERVICE` while retaining `cap_drop: [ALL]` and `no-new-privileges:true`.
- `The system directory [/.system] could not be created. Access Denied.` was resolved
  by changing `10001:0` to `10001:10001`. The existing SQL volume was owned by UID 0,
  GID 10001 with mode 770; the corrected group provides access without changing the
  volume owner/mode or running SQL as root.

SQL is now **healthy according to the operator**. The repository incorporates those
same settings. Provisioning/backup validation requires the corrected identity and
exact capability policy (Docker's optional `CAP_` name prefix is accepted). It still
rejects other identities, extra/missing capabilities, privileged/host-network operation,
ports, wrong network, image, project, service or storage. First-creation preflight still
refuses existing storage; it is not the command for checking this running installation.

Transfer the locally supplied `phase5e-startup-fix.bundle` to the VM by your approved
file-transfer method. From the existing Ubuntu repository root, substitute the reported
fix commit below. These commands change only checkout files and Git metadata:

```bash
set -euo pipefail
FIX_COMMIT=REPLACE_WITH_REPORTED_FIX_COMMIT
RUN=/home/sysadmin/it-assets-upgrade-rehearsal/acceptance-20261118-141015
BUNDLE=/home/sysadmin/phase5e-startup-fix.bundle
test "$(git branch --show-current)" = codex/docker-upgrade-compatibility
git status --short
git diff -- docker/compose.acceptance-sql-local.yml
# STOP if there are unrelated edits or staged changes; preserve/review them separately.
git diff --cached --quiet
git diff --quiet -- . ':!docker/compose.acceptance-sql-local.yml'
# Preserve the manual startup fixes without discarding them. Do not pop this stash:
# both corrections are incorporated by the incoming commit.
if ! git diff --quiet -- docker/compose.acceptance-sql-local.yml; then
  git stash push -m 'Preserve verified Phase 5E startup edits' -- docker/compose.acceptance-sql-local.yml
fi
git bundle verify "$BUNDLE"
git fetch "$BUNDLE" codex/docker-upgrade-compatibility
git merge --ff-only "$FIX_COMMIT"
git log -1 --oneline

dce() { docker compose --env-file "$RUN/compose.env" --env-file "$RUN/phase5e/compose.env" \
  -p it-assets-v060-upgrade-acceptance -f docker/compose.acceptance.yml \
  -f docker/compose.acceptance-sql-local.yml --profile phase5e "$@"; }
dce config --quiet
dce ps sql-acceptance
SQL_ID=$(dce ps -q sql-acceptance)
test -n "$SQL_ID"
docker inspect --format 'user={{.Config.User}} drop={{json .HostConfig.CapDrop}} add={{json .HostConfig.CapAdd}} health={{.State.Health.Status}} image={{.Config.Image}}' "$SQL_ID"
test -z "$(docker port "$SQL_ID")"
```

Expect `10001:10001`, drop `ALL`, add only `NET_BIND_SERVICE` (possibly with Docker's
`CAP_` prefix), `healthy`, and the existing pinned image. Keep both existing env files,
credentials and storage untouched. **No restart/recreation, image pull, rebuild, prepare,
preflight or provision command is needed to apply this checkout correction.** Do not
rerun provisioning merely to test the updated guard; it intentionally refuses an
already-created database/login. Resume the acceptance runbook at the actual unfinished
step only when ready, with its existing confirmation and stopped-writer requirements.

Local correction validation: 93 Node tests passed (one POSIX skip), 15 offline Python
tests passed, typecheck/lint and Bash runbook syntax/diff checks passed. Docker startup
is operator-reported; this correction did not access the VM or any existing data.
