import type { ReactNode } from "react";
import { Database, Plus } from "lucide-react";
import { panelCardClassName } from "@/components/layout/panel-card";
import { cn } from "@/lib/utils";

export const dashboardGrid = "grid min-w-0 items-start gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4";

export function CompactDisclosure({ title, summary, children, add = false }: {
  title: string; summary?: ReactNode; children: ReactNode; add?: boolean;
}) {
  const Icon = add ? Plus : Database;
  return <details className={cn(panelCardClassName, "group min-w-0 p-4 open:col-span-full")}>
    <summary className="min-h-32 cursor-pointer list-none rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500">
      <span className="flex items-start gap-2"><Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" /><span className="min-w-0 truncate font-semibold" title={title}>{title}</span></span>
      {summary}
      <span className="mt-2 block text-xs font-medium text-orange-700 dark:text-orange-300"><span className="group-open:hidden">{add ? "Add connection" : "View details & actions"}</span><span className="hidden group-open:inline">Close details</span></span>
    </summary>
    <div className="mt-3 min-w-0 space-y-3 border-t border-slate-200 pt-3 dark:border-slate-600">{children}</div>
  </details>;
}

export function ActiveDatabaseIndicator({ name }: { name?: string }) {
  return <p className="min-w-0 text-sm text-slate-600 dark:text-slate-300"><span aria-hidden="true" className="mr-2 inline-block h-2 w-2 rounded-full bg-orange-500" />Active database: <span className="break-words font-medium">{name ?? "Not selected"}</span></p>;
}
