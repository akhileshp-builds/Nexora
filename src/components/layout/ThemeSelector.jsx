"use client";
import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Monitor, Sun, Moon } from "lucide-react";
import {
  Dropdown,
  DropdownTrigger,
  DropdownContent,
  DropdownRadioGroup,
  DropdownRadioItem,
} from "@/components/ui/Dropdown";
const subscribe = () => () => {};
export default function ThemeSelector({ onChange } = {}) {
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const { theme, setTheme } = useTheme();
  const Icon = mounted && theme === "light" ? Sun : mounted && theme === "dark" ? Moon : Monitor;
  return (
    <Dropdown>
      <DropdownTrigger
        aria-label="Change theme"
        className="grid size-11 place-items-center rounded-lg border bg-card hover:bg-muted"
      >
        <Icon size={18} />
      </DropdownTrigger>
      <DropdownContent>
        <DropdownRadioGroup
          value={mounted ? theme : "system"}
          onValueChange={(theme) => {
            setTheme(theme);
            onChange?.(theme);
          }}
        >
          <DropdownRadioItem value="light">Light</DropdownRadioItem>
          <DropdownRadioItem value="dark">Dark</DropdownRadioItem>
          <DropdownRadioItem value="system">System</DropdownRadioItem>
        </DropdownRadioGroup>
      </DropdownContent>
    </Dropdown>
  );
}
