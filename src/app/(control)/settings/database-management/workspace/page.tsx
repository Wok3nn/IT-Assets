import { ActiveDatabaseIndicator } from "@/modules/database-management/compact-dashboard";
import { InstallationSettings } from "@/modules/database-management/installation-settings";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { PageHero } from "@/components/layout/page-hero";
import { ManagementShell } from "@/modules/database-management/management-shell";
import { Form } from "@/modules/database-management/action-form";
import { Button } from "@/components/ui/button";
import { schemaFingerprint } from "@/modules/database-management/setup-service";
import {
  control,
  controlCookie,
  managed,
  managementPath,
  visitFingerprint,
} from "@/modules/database-management/control-store";
import { DatabasePanel } from "@/modules/database-management/panel";

import { ManagementVisitGuard } from "@/modules/database-management/visit-guard";
import { ActivationStatus } from "@/modules/database-management/activation-status";
export const dynamic = "force-dynamic";
export default async function ManagementWorkspace({
  searchParams,
}: {
  searchParams: Promise<{ message?: string; history?: string; activationProfile?: string; activationRevision?: string }>;
}) {
  if (!managed()) notFound();
  const store = control(),
    token = (await cookies()).get(controlCookie)?.value ?? "";
  if (!store.authorized(token)) redirect(managementPath);
  const state = store.state(),
    profiles = store.profiles();
  const { message, history, activationProfile, activationRevision } = await searchParams;
  const revision = Number(activationRevision);
  const activation = activationProfile && Number.isSafeInteger(revision) && revision > 0
    ? { profile: activationProfile, revision }
    : null;
  return (
    <ManagementShell><div className="space-y-5">
      <ManagementVisitGuard fingerprint={visitFingerprint(token)} />
      <PageHero className="p-4 sm:p-5">
        <p className="text-sm font-semibold uppercase tracking-wider">
          Installation administrator
        </p>
        <h1 className="mt-2 text-3xl font-semibold">Database Management</h1>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-start gap-3">
          {state.active && <Form op="exit"><input type="hidden" name="destination" value="settings" /><Button className="min-h-10" type="submit" variant="secondary">Back to Settings</Button></Form>}
          <Form op="logout"><Button className="min-h-10" type="submit" variant="secondary">Sign out</Button></Form>
        </div>
        <div className="ml-auto min-w-0 text-right"><ActiveDatabaseIndicator name={profiles.find(profile => profile.id === state.active)?.name} /></div>
        </div>
      </PageHero>
      {message && !activation && <p role="status">{message}</p>}
      {activation && <ActivationStatus {...activation} />}
      <InstallationSettings compact />
      <DatabasePanel
        {...state}
        profiles={profiles}
        activity={store.activity(history === "all")}
        activityComplete={history === "all"}
        inspections={Object.fromEntries(
          profiles.map((p) => {
            const evidence = store.inspection(p.id);
            return [
              p.id,
              evidence?.fingerprint === schemaFingerprint(p.provider)
                ? evidence
                : null,
            ];
          }),
        )}
      />
    </div></ManagementShell>
  );
}
