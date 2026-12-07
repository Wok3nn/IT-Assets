import { cookies } from "next/headers";
import { ControlShell } from "./control-shell";
import { control } from "./control-store";

export async function ManagementShell({ children }: { children: React.ReactNode }) {
  const store = control();
  // Older adopted installations may have an active selection without a wizard
  // completion record. Neither signal depends on a live inventory/session.
  const active = Boolean(store.state().active);
  const completed = store.setupCompleted() || active;
  const cookieStore = await cookies();
  return (
    <ControlShell
      title={store.organization()?.appTitle ?? "IT Assets"}
      active={active}
      completed={completed}
      initialSidebarCollapsed={cookieStore.get("app-shell-sidebar-collapsed")?.value === "true"}
    >
      {children}
    </ControlShell>
  );
}
