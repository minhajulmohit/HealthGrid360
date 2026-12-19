import { cn } from "cn";

function ScrollArea({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="scroll-area"
      className={cn(
        "overflow-y-auto overscroll-contain focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400/60",
        className,
      )}
      {...props}
    />
  );
}

export { ScrollArea };
