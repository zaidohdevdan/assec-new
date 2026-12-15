"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface MetricSparkCardProps {
  /** Metric title displayed at top-left. */
  label: string;
  /** Formatted metric figure or count. */
  value: string | number;
  /** Optional timeframe or contextual footer note. */
  subtitle?: string;
  /** Optional inline percentage/status pill beside the value. */
  badge?: string;
  badgeVariant?: "success" | "info" | "warning" | "neutral";
  /** Optional numeric series for the inline SVG sparkline. */
  sparkline?: number[];
  /** Stroke and area accent hex color for the sparkline. */
  sparkColor?: string;
  /** Optional top-right icon. */
  icon?: React.ReactNode;
  /** Optional target route making the entire card clickable. */
  href?: string;
  /** Displays subtle skeleton placeholders while data loads. */
  loading?: boolean;
  className?: string;
}

const BADGE_STYLE: Record<
  NonNullable<MetricSparkCardProps["badgeVariant"]>,
  string
> = {
  success: "bg-emerald-50 text-emerald-700 border-emerald-200/70",
  info: "bg-[#EFF4FF] text-[#1D4ED8] border-[#BFDBFE]/80",
  warning: "bg-amber-50 text-amber-800 border-amber-200/80",
  neutral: "bg-[#F3F4F6] text-[#4B5563] border-[#E5E7EB]",
};

function buildSparklinePaths(values: number[] | undefined) {
  const width = 88;
  const height = 32;
  const padX = 2;
  const padY = 4;

  if (!values || values.length < 2) {
    const midY = height - padY - 2;
    return {
      linePath: `M ${padX} ${midY} L ${width - padX} ${midY}`,
      areaPath: "",
      hasData: false,
    };
  }

  const max = Math.max(...values);
  const min = Math.min(...values);
  if (max === 0 && min === 0) {
    const baseY = height - padY - 2;
    return {
      linePath: `M ${padX} ${baseY} L ${width - padX} ${baseY}`,
      areaPath: "",
      hasData: false,
    };
  }

  const span = max - min || 1;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const coords = values.map((val, idx) => {
    const x = padX + (idx / (values.length - 1)) * innerW;
    const normalized = max === min ? 0.5 : (val - min) / span;
    const y = height - padY - normalized * innerH;
    return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
  });

  const linePath = coords
    .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${pt.x} ${pt.y}`)
    .join(" ");
  const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${height} L ${coords[0].x} ${height} Z`;

  return { linePath, areaPath, hasData: true };
}

/**
 * KPI metric card with an inline SVG sparkline matching the Hostinger hPanel overview grid.
 */
export function MetricSparkCard({
  label,
  value,
  subtitle,
  badge,
  badgeVariant = "info",
  sparkline,
  sparkColor = "#1D4ED8",
  icon,
  href,
  loading = false,
  className,
}: MetricSparkCardProps) {
  const gradientId = React.useId().replace(/:/g, "");
  const { linePath, areaPath, hasData } = React.useMemo(
    () => buildSparklinePaths(sparkline),
    [sparkline]
  );

  const content = (
    <div
      className={cn(
        "bg-white border border-[#E6E8F0] rounded-xl p-5 flex flex-col justify-between h-full transition-colors",
        href && "hover:border-[#CBD5E1] group",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#4B5563] truncate">
          {label}
        </span>
        <div className="flex items-center gap-1.5 text-[#6B7280] shrink-0">
          {icon}
          {href && (
            <ArrowUpRight className="h-3.5 w-3.5 text-[#9CA3AF] group-hover:text-[#1D4ED8] transition-colors" />
          )}
        </div>
      </div>

      {loading ? (
        <div className="mt-3 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="h-7 w-24 bg-[#ECEEF4] animate-pulse rounded" />
            <div className="h-8 w-[88px] bg-[#F3F4F8] animate-pulse rounded" />
          </div>
          <div className="h-3 w-32 bg-[#F3F4F8] animate-pulse rounded" />
        </div>
      ) : (
        <>
          <div className="mt-2.5 flex items-end justify-between gap-3">
            <div className="flex items-baseline gap-2 min-w-0">
              <span className="text-2xl sm:text-[26px] font-semibold tracking-tight text-[#111827] tabular-nums leading-none truncate">
                {value}
              </span>
              {badge && (
                <span
                  className={cn(
                    "inline-flex items-center text-[11px] font-medium px-2 py-0.5 rounded-full border shrink-0",
                    BADGE_STYLE[badgeVariant]
                  )}
                >
                  {badge}
                </span>
              )}
            </div>

            {sparkline && (
              <svg
                viewBox="0 0 88 32"
                width="88"
                height="32"
                className="shrink-0 overflow-visible"
                aria-hidden="true"
              >
                {hasData && (
                  <defs>
                    <linearGradient
                      id={gradientId}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor={sparkColor}
                        stopOpacity="0.18"
                      />
                      <stop
                        offset="100%"
                        stopColor={sparkColor}
                        stopOpacity="0"
                      />
                    </linearGradient>
                  </defs>
                )}
                {hasData && areaPath && (
                  <path d={areaPath} fill={`url(#${gradientId})`} />
                )}
                <path
                  d={linePath}
                  fill="none"
                  stroke={hasData ? sparkColor : "#D8DCE6"}
                  strokeWidth={hasData ? 2 : 1.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </div>

          {subtitle && (
            <p className="text-xs text-[#6B7280] mt-2 leading-snug">
              {subtitle}
            </p>
          )}
        </>
      )}
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block h-full focus-visible:rounded-xl">
        {content}
      </Link>
    );
  }

  return content;
}
