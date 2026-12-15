import * as React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface PortalBreadcrumbItem {
  label: string;
  href?: string;
}

export interface PortalPageHeaderProps {
  /** Main page title displayed in clean sans-serif sentence case. */
  title: string;
  /** Optional explanatory subtitle. */
  description?: string;
  /** Optional breadcrumb trail rendered above the title. */
  breadcrumbs?: PortalBreadcrumbItem[];
  /** Optional inline status/context badge beside the title. */
  badge?: React.ReactNode;
  /** Optional action buttons aligned to the right. */
  actions?: React.ReactNode;
  className?: string;
}

/**
 * Portal page heading block (uses `<div>` to avoid dark-theme global `<header>` CSS variables).
 */
export function PortalPageHeader({
  title,
  description,
  breadcrumbs,
  badge,
  actions,
  className,
}: PortalPageHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-1",
        className
      )}
    >
      <div className="min-w-0">
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav
            aria-label="Breadcrumb"
            className="flex items-center flex-wrap gap-1.5 text-xs text-[#6B7280] mb-1.5"
          >
            {breadcrumbs.map((crumb, idx) => (
              <React.Fragment key={`${crumb.label}-${idx}`}>
                {idx > 0 && (
                  <ChevronRight className="h-3 w-3 text-[#9CA3AF] shrink-0" />
                )}
                {crumb.href ? (
                  <Link
                    href={crumb.href}
                    className="hover:text-[#111827] transition-colors"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span className="text-[#4B5563] font-medium">
                    {crumb.label}
                  </span>
                )}
              </React.Fragment>
            ))}
          </nav>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#111827] leading-tight">
            {title}
          </h1>
          {badge}
        </div>

        {description && (
          <p className="text-sm text-[#6B7280] mt-1 max-w-2xl leading-relaxed">
            {description}
          </p>
        )}
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}
