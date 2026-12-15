import * as React from "react";
import { cn } from "@/lib/utils";

export interface PortalCardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Optional card header title. */
  title?: string;
  /** Optional muted subtitle below the title. */
  description?: string;
  /** Optional leading icon rendered inside the header. */
  icon?: React.ReactNode;
  /** Optional trailing header slot (buttons, links, filters). */
  action?: React.ReactNode;
  /** Skip default inner body padding (`p-5`) when true. */
  noPadding?: boolean;
  /** Optional extra classes for the body wrapper. */
  bodyClassName?: string;
}

/**
 * Clean flat white surface card following the Hostinger hPanel × ASSEC portal style.
 */
export function PortalCard({
  title,
  description,
  icon,
  action,
  noPadding = false,
  className,
  bodyClassName,
  children,
  ...props
}: PortalCardProps) {
  const hasHeader = Boolean(title || description || action || icon);

  return (
    <div
      className={cn(
        "bg-white border border-[#E6E8F0] rounded-xl",
        className
      )}
      {...props}
    >
      {hasHeader && (
        <div className="px-5 py-4 border-b border-[#F0F1F6] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            {icon && (
              <span className="mt-0.5 text-[#4B5563] shrink-0">{icon}</span>
            )}
            <div className="min-w-0">
              {title && (
                <h2 className="text-sm sm:text-[15px] font-semibold text-[#111827] tracking-tight leading-snug">
                  {title}
                </h2>
              )}
              {description && (
                <p className="text-xs text-[#6B7280] mt-0.5 leading-relaxed">
                  {description}
                </p>
              )}
            </div>
          </div>
          {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
        </div>
      )}
      <div className={cn(noPadding ? "" : "p-5", bodyClassName)}>
        {children}
      </div>
    </div>
  );
}
