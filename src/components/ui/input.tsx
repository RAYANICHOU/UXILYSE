import { forwardRef, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return (
      <input
        ref={ref}
        className={cn(
          "h-12 w-full rounded-pill bg-surface px-5 text-base text-ink shadow-border sm:text-sm outline-none transition-[box-shadow] duration-150 ease-out placeholder:text-subtle focus-visible:shadow-border-hover focus-visible:ring-2 focus-visible:ring-accent",
          className,
        )}
        {...props}
      />
    );
  },
);
