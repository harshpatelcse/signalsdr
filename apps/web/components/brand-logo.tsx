import React from "react";
import { BRAND } from "@/lib/brand";
import { cn } from "@/lib/utils";

export function BrandLogo({
  dark = false,
  className,
}: {
  dark?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="4"
          y="4"
          width="26"
          height="26"
          rx="7"
          fill={dark ? "#4B2BFF" : "#14121B"}
        />
        <rect
          x="2"
          y="2"
          width="26"
          height="26"
          rx="7"
          fill="#FF4D24"
          stroke={dark ? "#FAF7F0" : "#14121B"}
          strokeWidth="2"
        />
        <path
          d="M7.5 18.5L12.5 13.5L15.5 16.5L20.5 9.5"
          stroke="#FAF7F0"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          cx="20.5"
          cy="9.5"
          r="2.6"
          fill="#FFD22B"
          stroke="#14121B"
          strokeWidth="1.3"
        />
      </svg>
      <span
        className={cn(
          "font-display text-lg font-extrabold tracking-tight",
          dark ? "text-[#FAF7F0]" : "text-[#14121B]"
        )}
      >
        {BRAND.name}
      </span>
    </span>
  );
}
