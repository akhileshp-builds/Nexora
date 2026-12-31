"use client";
import * as Primitive from "@radix-ui/react-tooltip";
export const TooltipProvider = Primitive.Provider;
export const Tooltip = Primitive.Root;
export const TooltipTrigger = Primitive.Trigger;
export function TooltipContent({ children, ...props }) {
  return (
    <Primitive.Portal>
      <Primitive.Content
        sideOffset={6}
        className="z-50 rounded-md border bg-popover px-3 py-2 text-xs shadow-sm"
        {...props}
      >
        {children}
      </Primitive.Content>
    </Primitive.Portal>
  );
}
