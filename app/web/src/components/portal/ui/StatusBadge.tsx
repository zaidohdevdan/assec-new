import * as React from "react";
import { cn } from "@/lib/utils";

export type StatusBadgeVariant =
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "neutral"
  | "gold";

export interface StatusBadgeProps {
  /** Visible badge label. */
  label: string;
  /** Semantic color variant. */
  variant?: StatusBadgeVariant;
  /** Whether to show a leading status dot. */
  dot?: boolean;
  className?: string;
}

const VARIANT_CLASSES: Record<StatusBadgeVariant, string> = {
  success: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  warning: "bg-amber-50 text-amber-800 border-amber-200/80",
  danger: "bg-rose-50 text-rose-700 border-rose-200/80",
  info: "bg-[#EFF4FF] text-[#1D4ED8] border-[#BFDBFE]/80",
  neutral: "bg-[#F3F4F6] text-[#374151] border-[#E5E7EB]",
  gold: "bg-[#FEF9E7] text-[#8E7400] border-[#E8D589]",
};

const DOT_CLASSES: Record<StatusBadgeVariant, string> = {
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-rose-500",
  info: "bg-[#1D4ED8]",
  neutral: "bg-[#6B7280]",
  gold: "bg-[#B8960C]",
};

/**
 * Compact status pill with optional indicator dot inspired by Hostinger hPanel.
 */
export function StatusBadge({
  label,
  variant = "neutral",
  dot = true,
  className,
}: StatusBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-0.5 rounded-full border whitespace-nowrap",
        VARIANT_CLASSES[variant],
        className
      )}
    >
      {dot && (
        <span
          className={cn("h-1.5 w-1.5 rounded-full shrink-0", DOT_CLASSES[variant])}
          aria-hidden="true"
        />
      )}
      <span>{label}</span>
    </span>
  );
}
