# Compact Settings dashboard

Implemented on `codex/docker-upgrade-compatibility`, 2026-12-04.

Database Management now places the active database at the bottom-right of the shared
page header. Installation settings use four compact cards on wide screens, two on
tablets and one on phones. Native, named disclosures allow only one installation
editor (including import review) open at a time. Existing forms, help, field values,
approval checkboxes, version tokens and server actions are retained. The first-run
wizard continues using the original noncompact presentation.

Connections use a responsive two/three/four-column grid with provider, truncated target,
inspection status and active state. Each card opens its own full-width editor/actions
without opening other connections. Add connection is collapsed by default. Profile
removal is separated behind an additional disclosure. Initialization still requires
the database name and separate workspace credentials; activation uses the existing
confirmation dialog and readiness flow. SQL certificate trust controls remain intact.

Import review is a compact collapsed status row, including when reviews are pending.
Review approvals, stale-review rejection and encrypted rollback protection are unchanged.
Recent activity shows five entries with an authorized complete-history link. The only
data-layer adjustment is an optional read-all audit query; the existing default limit
and audit writes are unchanged. Configuration persistence and database selection logic
are untouched. General Settings no longer renders installation/timezone notices above
its header; its managed read-only controls and authorization checks remain unchanged.

## Files

- `src/app/(control)/settings/database-management/workspace/page.tsx`: header and history orchestration.
- `src/app/(dashboard)/settings/general/page.tsx`: remove pre-header notices.
- `src/modules/database-management/compact-dashboard.tsx`: shared feature card/indicator presentation.
- `src/modules/database-management/panel.tsx`: connection grid, isolated details and recent activity.
- `src/modules/database-management/settings-section.tsx`: compact exclusive setting editors.
- `src/modules/database-management/installation-settings.tsx`: dashboard grid, retaining wizard presentation.
- `src/modules/database-management/installation-presentation-panel.tsx`: compact mode and title/session summary.
- `src/modules/database-management/installation-entra-panel.tsx`: compact mode.
- `src/modules/database-management/installation-mail-timezone-panel.tsx`: compact mode and safe summaries.
- `src/modules/database-management/configuration-review-panel.tsx`: compact import presentation.
- `src/modules/database-management/control-store.ts`: optional complete audit-history read only.
- `tests/compact-settings-ui.test.ts`: rendered disclosure and UI/security wiring regressions.
- `tests/control-store.test.ts`: complete-history/default-limit/selection-preservation regression.

## Validation and boundaries

- 97 automated tests passed; one POSIX-only test skipped on Windows.
- Typecheck, lint, managed build and diff checks passed.
- Browser checks used a newly generated, isolated local control store with synthetic
  profiles pointing at loopback port 1. No inventory database was connected.
- Verified collapsed defaults, exclusive installation editors, appearance fields,
  retained SQL certificate-trust checkbox, separated profile removal, full history and
  return-to-recent navigation. Final desktop header/card/import spacing was inspected.
- Checked light/dark mode and 390px/1280px layouts without horizontal overflow. Native
  disclosures remain keyboard-focusable; an additional final keyboard check was
  interrupted by browser-tool timeouts and is not claimed as passed. Physical touch
  and screen-reader testing remain follow-up checks.
- Live initialization/activation were not performed for this UI task. Their existing
  action and permission regression coverage passed; remaining Phase 5E acceptance is
  still a separate operator workflow. General Settings notice removal was checked in
  component/source regressions and build, not against an existing inventory session.

No Docker/acceptance tooling, volumes, stored credentials, existing MariaDB/SQL Server
data or production configuration were changed. The disposable test server was stopped.
No deployment or push was performed.
