import type { ReactNode } from "react";
import { PanelCard } from "@/components/layout/panel-card";
import { panelCardClassName } from "@/components/layout/panel-card";
import { cn } from "@/lib/utils";
import { Palette, KeyRound, Mail, Clock, Download } from "lucide-react";

export function SettingsHelp({ children, label = "About these settings" }: { children: ReactNode; label?: string }) {
  return <details className="text-sm text-slate-600 dark:text-slate-300">
    <summary className="min-h-10 cursor-pointer py-2 font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500">ⓘ {label}</summary>
    <div className="space-y-2 pb-3">{children}</div>
  </details>;
}

export function SettingsSection({ title, status, description, children, help, open = false, compact = false, summary }: {
  title: string; status: string; description: string; children?: ReactNode; help: ReactNode; open?: boolean; compact?: boolean; summary?: string;
}) {
  if (compact) {
    const importing = title === "Import existing settings";
    const Icon = title === "Appearance & session" ? Palette : title === "Microsoft Entra sign-in" ? KeyRound : title === "Email settings" ? Mail : title === "Timezone" ? Clock : Download;
    return <details name="installation-editor" className={cn(panelCardClassName, "group min-w-0 p-4 open:col-span-full")}>
      <summary className={cn("cursor-pointer list-none rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500", importing ? "flex min-h-10 flex-wrap items-center gap-3" : "min-h-24")}>
        <span className="flex items-start gap-2"><Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" /><span className="font-semibold">{title}</span></span>
        <span className={cn("block text-sm text-slate-600 dark:text-slate-300", !importing && "mt-2")}>{status}</span>
        {summary && <span className="mt-1 block truncate text-xs text-slate-600 dark:text-slate-300" title={summary}>{summary}</span>}
        <span className={cn("block text-xs font-medium text-orange-700 dark:text-orange-300", importing ? "ml-auto" : "mt-2")}><span className="group-open:hidden">{importing ? "Review settings" : "Edit settings"}</span><span className="hidden group-open:inline">Close editor</span></span>
      </summary>
      <div className="mt-3 min-w-0 space-y-3 border-t border-slate-200 pt-3 dark:border-slate-600">
        <p className="text-sm">{description}</p>
        <SettingsHelp label={`About ${title.toLowerCase()}`}>{help}</SettingsHelp>
        {children}
      </div>
    </details>;
  }
  return <PanelCard><details open={open}>
    <summary className="min-h-11 cursor-pointer py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500">
      <span className="text-lg font-semibold">{title}</span>{" "}
      <span className="ml-2 inline-block text-sm font-normal text-slate-600 dark:text-slate-300">{status}</span>
    </summary>
    <div className="min-w-0 space-y-3 pt-2">
      <p className="text-sm">{description}</p>
      <SettingsHelp label={`About ${title.toLowerCase()}`}>{help}</SettingsHelp>
      {children}
    </div>
  </details></PanelCard>;
}

// Submit the existing server-approved value only after an explicit user choice.
// Keep review IDs and version checks in Form/the action; never use a hidden approval.
export function SettingsApproval({ value = "ENABLE", children }: { value?: string; children?: ReactNode }) {
  return <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm">
    <input type="checkbox" name="confirmation" value={value} required className="mt-1 h-4 w-4 shrink-0 accent-orange-500" />
    <span>{children}</span>
  </label>;
}
