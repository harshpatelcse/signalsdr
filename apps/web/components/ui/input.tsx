import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type, ...props }, ref) => {
  return (
    <input
      type={type}
      ref={ref}
      className={cn(
        "flex h-10 w-full rounded-xl border-2 border-[#14121B]/80 bg-white px-3.5 py-2 text-sm text-[#14121B] placeholder:text-[#635F75] shadow-[2px_2px_0px_rgba(20,18,27,0.08)] transition-all focus-visible:outline-none focus-visible:border-[#4B2BFF] focus-visible:ring-2 focus-visible:ring-[#4B2BFF]/20 disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    />
  );
});
Input.displayName = "Input";
