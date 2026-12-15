import * as React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SettingsRowListProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Divided vertical list of Hostinger-style action/configuration rows.
 */
export function SettingsRowList({ children, className }: SettingsRowListProps) {
  return (
    <div className={cn("divide-y divide-[#F0F1F6]", className)}>{children}</div>
  );
}

export interface SettingsRowProps {
  /** Leading icon element. */
  icon?: React.ReactNode;
  /** Primary row title. */
  title: string;
  /** Supporting description below the title. */
  description?: string;
  /** Optional inline metadata badge or text. */
  meta?: React.ReactNode;
  /** Custom trailing control (button, switch, link). */
  action?: React.ReactNode;
  /** Makes the entire row a `<Link>` when `action` is not provided. */
  href?: string;
  className?: string;
}

/**
 * Single row item with icon, title/description, and trailing action or link chevron.
 */
export function SettingsRow({
  icon,
  title,
  description,
  meta,
  action,
  href,
  className,
}: SettingsRowProps) {
  const inner = (
    <div
      className={cn(
        "flex items-center justify-between gap-4 py-3.5 first:pt-1 last:pb-1",
        href && !action && "group rounded-lg px-2 -mx-2 hover:bg-[#F8F9FC] transition-colors",
        className
      )}
    >
      <div className="flex items-start gap-3 min-w-0">
        {icon && (
          <div className="h-9 w-9 rounded-lg bg-[#F5F6FA] border border-[#E6E8F0] text-[#4B5563] flex items-center justify-center shrink-0">
            {icon}
          </div>
        )}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-[#111827] leading-snug">
              {title}
            </span>
            {meta}
          </div>
          {description && (
            <p className="text-xs text-[#6B7280] mt-0.5 leading-relaxed">
              {description}
            </p>
          )}
        </div>
      </div>

      {action ? (
        <div className="shrink-0">{action}</div>
      ) : href ? (
        <ChevronRight className="h-4 w-4 text-[#9CA3AF] group-hover:text-[#111827] group-hover:translate-x-0.5 transition-all shrink-0" />
      ) : null}
    </div>
  );

  if (href && !action) {
    return (
      <Link href={href} className="block focus-visible:rounded-lg">
        {inner}
      </Link>
    );
  }

  return inner;
}
