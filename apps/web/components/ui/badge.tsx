import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border-[1.5px] px-2.5 py-0.5 text-xs font-bold tracking-tight transition-colors",
  {
    variants: {
      variant: {
        cobalt: "border-[#14121B] bg-[#EDE9FF] text-[#371AD6]",
        emerald: "border-[#14121B] bg-[#14EB9B] text-[#14121B]",
        amber: "border-[#14121B] bg-[#FFD22B] text-[#14121B]",
        rose: "border-[#14121B] bg-[#FFF0F3] text-[#BE123C]",
        slate: "border-[#14121B]/25 bg-[#F3EDE0] text-[#4D4A5E]",
        vermilion: "border-[#14121B] bg-[#FF4D24] text-[#14121B]",
        violet: "border-[#14121B] bg-[#4B2BFF] text-white",
        ink: "border-[#14121B] bg-[#14121B] text-[#FAF7F0]",
        darkEmerald: "border-[#14EB9B]/45 bg-[#14EB9B]/15 text-[#14EB9B]",
        darkCobalt: "border-[#8C78FF]/45 bg-[#4B2BFF]/25 text-[#D8D0FF]",
        darkVermilion: "border-[#FF785A]/45 bg-[#FF4D24]/20 text-[#FF8C70]",
        darkMarigold: "border-[#FFD22B]/45 bg-[#FFD22B]/15 text-[#FFD22B]",
        darkZinc: "border-[#363248] bg-[#1D1A27] text-[#D8D3E8]",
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
