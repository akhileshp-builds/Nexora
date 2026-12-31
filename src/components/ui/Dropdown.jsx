"use client";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { cn } from "@/lib/utils";
export const Dropdown = Menu.Root;
export const DropdownTrigger = Menu.Trigger;
export const DropdownRadioGroup = Menu.RadioGroup;
export function DropdownContent({ className, ...props }) {
  return (
    <Menu.Portal>
      <Menu.Content
        sideOffset={8}
        align="end"
        className={cn("z-50 min-w-40 rounded-lg border bg-popover p-1 shadow-md", className)}
        {...props}
      />
    </Menu.Portal>
  );
}
export function DropdownItem({ className, ...props }) {
  return (
    <Menu.Item
      className={cn(
        "cursor-default rounded-md px-3 py-2 text-sm outline-none data-highlighted:bg-muted data-disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}
export function DropdownRadioItem({ children, ...props }) {
  return (
    <Menu.RadioItem
      className="flex cursor-default items-center justify-between rounded-md px-3 py-2 text-sm outline-none data-highlighted:bg-muted"
      {...props}
    >
      {children}
      <Menu.ItemIndicator>✓</Menu.ItemIndicator>
    </Menu.RadioItem>
  );
}
