import * as React from "react";
import { cn } from "@/lib/utils";

export interface PortalTableSkeletonProps {
  /** Number of placeholder rows to render. */
  rows?: number;
  /** Number of columns per row. */
  cols?: number;
  className?: string;
}

const WIDTH_PATTERN = ["w-3/4", "w-1/2", "w-2/3", "w-1/3", "w-4/5"];

/**
 * Soft skeleton loader for portal tables and recent lists.
 */
export function PortalTableSkeleton({
  rows = 5,
  cols = 4,
  className,
}: PortalTableSkeletonProps) {
  return (
    <div
      className={cn("space-y-3", className)}
      role="status"
      aria-label="Carregando dados..."
    >
      {Array.from({ length: rows }).map((_, rowIdx) => (
        <div
          key={rowIdx}
          className="grid gap-4 py-2.5 border-b border-[#F0F1F6] last:border-b-0 items-center"
          style={{
            gridTemplateColumns: `repeat(${Math.max(1, cols)}, minmax(0, 1fr))`,
          }}
        >
          {Array.from({ length: Math.max(1, cols) }).map((__, colIdx) => {
            const widthCls =
              WIDTH_PATTERN[(rowIdx + colIdx) % WIDTH_PATTERN.length];
            return (
              <div
                key={colIdx}
                className={cn(
                  "h-3.5 bg-[#ECEEF4] animate-pulse rounded",
                  widthCls
                )}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}
