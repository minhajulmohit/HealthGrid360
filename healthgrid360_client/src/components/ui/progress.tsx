import type { ComponentProps } from "react";
import { cn } from "cn";

type ProgressProps = ComponentProps<"div"> & {
  value: number;
};

function Progress({ value, className, ...props }: ProgressProps) {
  const progress = Number.isFinite(value)
    ? Math.max(0, Math.min(100, value))
    : 0;

  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={progress}
      className={cn(
        "h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800",
        className,
      )}
      {...props}
    >
      <div
        className="h-full rounded-full bg-gradient-to-r from-teal-600 to-cyan-400 shadow-[0_0_16px_rgba(6,182,212,0.28)] transition-[width] duration-300 ease-out"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}

export { Progress };
