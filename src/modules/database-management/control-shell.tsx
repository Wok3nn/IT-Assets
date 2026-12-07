import { AppShellClient } from "@/components/navigation/app-shell.client";
import { SidebarSignOutButton } from "@/components/navigation/sidebar-footer";
import { Button } from "@/components/ui/button";
import { Form } from "./action-form";
import { control, managed } from "./control-store";
export function ControlShell({
  children,
  title,
  active,
  completed = false,
  initialSidebarCollapsed = false,
}: {
  children: React.ReactNode;
  title: string;
  active: boolean;
  completed?: boolean;
  initialSidebarCollapsed?: boolean;
}) {
  const presentation = managed() ? control().presentation() : null;
  return (
    <AppShellClient
      mode={completed ? "management" : "control"}
      appTitle={presentation?.appTitle ?? title}
      branding={presentation?.branding ?? {
        lightLogoUrl: "/branding/asset-tracker-logo-light-transparent.png",
        darkLogoUrl: "/branding/asset-tracker-logo-dark-transparent.png",
      }}
      initialSidebarCollapsed={initialSidebarCollapsed}
      visibleNavItemIds={[]}
      controlActions={!completed && <ControlExit active={active} />}
      managementSignOut={{
        expanded: <Form op="logout"><SidebarSignOutButton label="Sign out of Database Management" /></Form>,
        collapsed: <Form op="logout"><SidebarSignOutButton collapsed label="Sign out of Database Management" /></Form>,
      }}
    >
      {children}
    </AppShellClient>
  );
}
export function ControlExit({ active, completed = false }: { active: boolean; completed?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {(active || !completed) && <Form op="exit">
        <input type="hidden" name="destination" value="inventory" />
        <Button variant="secondary" type="submit">
          {active ? "Back to IT Assets" : "First-run setup"}
        </Button>
      </Form>}
      {active && (
        <Form op="exit">
          <input type="hidden" name="destination" value="settings" />
          <Button variant="ghost" type="submit">
            Settings
          </Button>
        </Form>
      )}
      <Form op="logout">
        <Button variant="ghost" type="submit">
          Sign out of Database Management
        </Button>
      </Form>
    </div>
  );
}
