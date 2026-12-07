import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-bold transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4B2BFF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F0] disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "border-2 border-[#14121B] bg-[#FF4D24] text-[#14121B] shadow-[3px_3px_0px_#14121B] hover:bg-[#FF633F] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[5px_5px_0px_#14121B] active:translate-x-[1px] active:translate-y-[1px] active:shadow-[1px_1px_0px_#14121B]",
        violet:
          "border-2 border-[#14121B] bg-[#4B2BFF] text-white shadow-[3px_3px_0px_#14121B] hover:bg-[#3D1FE6] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[5px_5px_0px_#14121B] active:translate-x-[1px] active:translate-y-[1px] active:shadow-[1px_1px_0px_#14121B]",
        ink:
          "border-2 border-[#14121B] bg-[#14121B] text-[#FAF7F0] shadow-[3px_3px_0px_#FF4D24] hover:bg-[#232030] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[5px_5px_0px_#FF4D24] active:translate-x-[1px] active:translate-y-[1px] active:shadow-[1px_1px_0px_#FF4D24]",
        mint:
          "border-2 border-[#14121B] bg-[#14EB9B] text-[#14121B] shadow-[3px_3px_0px_#14121B] hover:bg-[#32F2AA] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[5px_5px_0px_#14121B] active:translate-x-[1px] active:translate-y-[1px] active:shadow-[1px_1px_0px_#14121B]",
        secondary:
          "border-2 border-[#14121B] bg-[#F3EDE0] text-[#14121B] shadow-[2px_2px_0px_#14121B] hover:bg-[#FFD22B] hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[4px_4px_0px_#14121B] active:translate-x-[1px] active:translate-y-[1px] active:shadow-[1px_1px_0px_#14121B]",
        outline:
          "border-2 border-[#14121B] bg-white text-[#14121B] shadow-[2px_2px_0px_#14121B] hover:bg-[#FFF7D6] hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[4px_4px_0px_#14121B] active:translate-x-[1px] active:translate-y-[1px] active:shadow-[1px_1px_0px_#14121B]",
        ghost:
          "text-[#14121B] hover:bg-[#F3EDE0] active:scale-[0.98]",
        darkOutline:
          "border-2 border-[#3A3550] bg-[#1D1A27] text-[#FAF7F0] shadow-[3px_3px_0px_#4B2BFF] hover:border-[#FFD22B] hover:bg-[#252132] hover:-translate-x-0.5 hover:-translate-y-0.5",
        destructive:
          "border-2 border-[#14121B] bg-[#D8310E] text-white shadow-[2px_2px_0px_#14121B] hover:bg-[#B92609] active:translate-x-[1px] active:translate-y-[1px]",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 px-3 text-xs rounded-lg",
        lg: "h-12 px-6 text-base",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
