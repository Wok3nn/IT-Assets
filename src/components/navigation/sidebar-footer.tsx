import { LogOut } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { APP_VERSION } from "@/lib/app-metadata";

export function SidebarSignOutButton({ collapsed = false, label = "Sign out" }: { collapsed?: boolean; label?: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={collapsed
        ? "inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F69629] text-white transition-colors hover:bg-[#e5871e] hover:shadow-[0_12px_24px_rgba(246,150,41,0.28)] dark:text-[#2F3437] dark:hover:bg-[#ffab4b]"
        : "inline-flex w-full items-center justify-center rounded-2xl bg-[#F69629] px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-[#e5871e] hover:shadow-[0_12px_24px_rgba(246,150,41,0.28)] dark:text-[#2F3437] dark:hover:bg-[#ffab4b]"}
      type="submit"
    >
      {collapsed ? <LogOut className="h-4 w-4" /> : "Sign out"}
    </button>
  );
}

// The shell owns presentation; the caller supplies the appropriate session action.
export function SidebarFooter({ appTitle, collapsed = false, signOut }: { appTitle: string; collapsed?: boolean; signOut: React.ReactNode }) {
  return (
    <div className={collapsed ? "flex flex-col items-center gap-2" : "space-y-3"}>
      {!collapsed && <div className="rounded-2xl border border-[#efe8df] bg-slate-50/80 px-3.5 py-3 dark:border-[#464c4f] dark:bg-[#34393c]/80">
        <p className="text-[0.68rem] font-medium uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">Application</p>
        <p className="mt-1 truncate text-sm font-semibold text-slate-800 dark:text-[#fff3e4]" title={appTitle}>{appTitle}</p>
        <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">Version {APP_VERSION}</p>
      </div>}
      {signOut}
      <ThemeToggle collapsed={collapsed} />
    </div>
  );
}
