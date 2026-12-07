import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors",
  {
    variants: {
      variant: {
        cobalt: "border-blue-200 bg-blue-50 text-blue-700",
        emerald: "border-emerald-200 bg-emerald-50 text-emerald-700",
        amber: "border-amber-200 bg-amber-50 text-amber-700",
        rose: "border-red-200 bg-red-50 text-red-700",
        slate: "border-slate-200 bg-slate-100 text-slate-700",
        darkEmerald: "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
        darkCobalt: "border-blue-500/30 bg-blue-500/10 text-blue-400",
        darkZinc: "border-zinc-700 bg-zinc-800/80 text-zinc-300",
      },
    },
    defaultVariants: {
      variant: "slate",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
