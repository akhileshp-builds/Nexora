"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { signOut } from "next-auth/react";
import {
  MessageCircle,
  LayoutDashboard,
  ListChecks,
  Folder,
  SquareCheck,
  Clock,
  Users,
  Layers,
  ChartColumn,
  Calendar,
  Star,
  History,
  Settings,
  Shield,
  LogOut,
  PanelLeft,
  PanelRight,
  Menu,
  Search,
  Bell,
  ChevronDown,
  Building2,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/Dialog";
import { Dropdown, DropdownTrigger, DropdownContent, DropdownItem } from "@/components/ui/Dropdown";
import { Input } from "@/components/ui/Input";
import ThemeSelector from "@/components/layout/ThemeSelector";
import Brand from "@/components/layout/Brand";
import { Unread } from "@/features/chat/components/ChatProvider";
import Inbox from "./Inbox";
import { cn } from "@/lib/utils";
import { sections } from "../navigation";

const icons = {
  notifications: Bell,
  dashboard: LayoutDashboard,
  work: ListChecks,
  projects: Folder,
  tasks: SquareCheck,
  time: Clock,
  messages: MessageCircle,
  team: Users,
  resources: Layers,
  reports: ChartColumn,
  calendar: Calendar,
  starred: Star,
  recents: History,
  admin: Shield,
  settings: Settings,
};
const control = "grid size-10 shrink-0 place-items-center rounded-lg hover:bg-muted";
const subscribe = () => () => {};
function usePreference(key, fallback) {
  const [choice, setChoice] = useState(null);
  const saved = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(key) ?? fallback;
      } catch {
        return fallback;
      }
    },
    () => fallback,
  );
  return [
    choice ?? saved,
    (value) => {
      setChoice(value);
      try {
        localStorage.setItem(key, value);
      } catch {
        /* Private browsing can disable storage. */
      }
    },
  ];
}
export default function Shell({ name, actor, space, view, views, people, projects, children }) {
  const key = "nexora:" + actor.userId + ":" + space._id;
  const [left, setLeft] = usePreference(key + ":navigation", "expanded");
  const [right, setRight] = usePreference(key + ":inbox", "open");
  const [tab, setTab] = usePreference(key + ":tab", "Notifications");
  const [modal, setModal] = useState("");
  const opener = useRef(null);
  const [query, setQuery] = useState("");
  const compact = left === "compact";
  const close = () => setModal("");
  const href = (item) => "/workspace/" + space._id + "?view=" + item;
  useEffect(() => {
    function shortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setModal("search");
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  const matches = (value) => value.toLowerCase().includes(query.trim().toLowerCase());
  const results = [
    ...views
      .filter((item) => matches(sections[item]))
      .map((item) => ({ label: sections[item], url: href(item) })),
    ...people
      .filter((person) => matches(person.name + " " + person.email))
      .map((person) => ({
        label: person.name + " · " + person.email,
        url: href("team") + "&q=" + person._id,
      })),
    ...projects
      .filter((project) => matches(project.name))
      .map((project) => ({ label: project.name, url: href("projects") + "&q=" + project._id })),
  ];
  function navigation(small) {
    const row = cn(
      "flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium hover:bg-muted",
      small && "justify-center px-0",
    );
    return (
      <nav aria-label="Workspace navigation" className="flex min-h-full flex-col gap-1 p-3">
        <div className="mb-2 flex h-11 shrink-0 items-center justify-center">
          {small ? (
            <Link href="/" aria-label="Nexora home">
              <Layers className="text-primary" />
            </Link>
          ) : (
            <Brand />
          )}
        </div>
        <Link
          href="/workspace"
          title={space.name}
          aria-label="Workspaces"
          className={cn(row, "mb-3 border-y py-3")}
        >
          <Building2 className="shrink-0 text-primary" size={19} />
          {!small && (
            <span className="min-w-0 flex-1 truncate">
              {space.name}
              <span className="block text-xs font-normal text-muted-foreground">Workspace</span>
            </span>
          )}
          {!small && <ChevronDown size={15} />}
        </Link>
        {views.map((item) => {
          const Icon = icons[item];
          return (
            <Link
              key={item}
              href={href(item)}
              onClick={close}
              aria-label={sections[item]}
              title={sections[item]}
              aria-current={item === view ? "page" : undefined}
              className={cn(
                row,
                item === "settings" && "mt-auto",
                item === view && "bg-accent text-accent-foreground hover:bg-accent",
              )}
            >
              <Icon size={18} />
              {!small && sections[item]}
              {item === "messages" && !small && <Unread />}
            </Link>
          );
        })}
        <button
          className={row}
          aria-label="Sign Out"
          title="Sign Out"
          onClick={() => signOut({ callbackUrl: "/login" })}
        >
          <LogOut size={18} />
          {!small && "Sign Out"}
        </button>
      </nav>
    );
  }
  const inbox = (
    <Inbox close={close} tab={tab === "Messages" ? tab : "Notifications"} select={setTab} />
  );
  const drawer = modal === "navigation" || modal === "inbox";
  return (
    <div className="flex min-h-dvh">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-card focus:p-3"
      >
        Skip to content
      </a>
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 overflow-y-auto border-r bg-card md:block",
          compact ? "w-16" : "w-54",
        )}
      >
        {navigation(compact)}
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-1 border-b bg-card px-2 sm:gap-2 sm:px-5">
          <button
            className={cn(control, "md:hidden")}
            aria-label="Open navigation"
            onClick={() => setModal("navigation")}
          >
            <Menu size={20} />
          </button>
          <button
            className={cn(control, "hidden md:grid")}
            aria-label="Toggle navigation"
            aria-expanded={!compact}
            onClick={() => setLeft(compact ? "expanded" : "compact")}
          >
            <PanelLeft size={19} />
          </button>
          <button
            className="mr-auto flex h-10 min-w-0 items-center gap-2 rounded-lg border bg-background px-3 text-sm text-muted-foreground sm:w-full sm:max-w-md"
            aria-label="Search workspace"
            onClick={() => setModal("search")}
          >
            <Search className="shrink-0" size={17} />
            <span className="hidden truncate sm:block">Search projects, people, pages…</span>
            <kbd className="ml-auto hidden rounded border bg-card px-2 py-0.5 text-xs lg:block">
              Ctrl K
            </kbd>
          </button>
          <button
            className={control}
            aria-label="Notifications"
            aria-pressed={right === "open" && tab === "Notifications"}
            onClick={() => {
              setTab("Notifications");
              if (window.matchMedia("(min-width: 1280px)").matches) setRight("open");
              else setModal("inbox");
            }}
          >
            <Bell size={19} />
          </button>
          <ThemeSelector />
          <Dropdown>
            <DropdownTrigger
              aria-label="User profile"
              className="flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-1 hover:bg-muted"
            >
              <span className="grid size-9 place-content-center rounded-full bg-accent font-semibold text-primary">
                {name.slice(0, 1).toUpperCase()}
              </span>
              <span className="hidden max-w-36 truncate text-left text-sm font-semibold lg:block">
                {name}
                <span className="block text-xs font-normal text-muted-foreground capitalize">
                  {actor.role}
                </span>
              </span>
              <ChevronDown className="hidden sm:block" size={15} />
            </DropdownTrigger>
            <DropdownContent>
              <div className="max-w-56 break-words border-b p-3 text-sm">
                {name} · {actor.role}
              </div>
              <DropdownItem asChild>
                <Link href={href("settings")}>Settings</Link>
              </DropdownItem>
              <DropdownItem asChild>
                <Link href="/workspace">Switch workspace</Link>
              </DropdownItem>
              <DropdownItem onSelect={() => signOut({ callbackUrl: "/login" })}>
                Sign Out
              </DropdownItem>
            </DropdownContent>
          </Dropdown>
          <button
            aria-label="Toggle inbox"
            aria-expanded={right === "open"}
            className={cn(control, "hidden xl:grid")}
            onClick={() => setRight(right === "open" ? "closed" : "open")}
          >
            <PanelRight size={19} />
          </button>
        </header>
        <div className="flex items-start gap-5 p-4 sm:p-6">
          <main className="min-w-0 flex-1" id="content">
            {children}
          </main>
          {right === "open" && modal !== "inbox" && (
            <aside
              aria-label="Inbox previews"
              className="sticky top-20 hidden w-80 shrink-0 xl:block"
            >
              {inbox}
            </aside>
          )}
        </div>
      </div>
      <Dialog
        open={!!modal}
        onOpenChange={(open) => {
          if (!open) close();
        }}
      >
        <DialogContent
          onOpenAutoFocus={() => {
            opener.current = document.activeElement;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            opener.current?.focus();
          }}
          className={cn(
            drawer &&
              "top-0 h-dvh max-h-dvh w-[min(92vw,360px)] translate-x-0 translate-y-0 rounded-none p-2 pt-14",
            modal === "navigation" ? "left-0" : modal === "inbox" ? "right-0 left-auto" : "",
          )}
        >
          <DialogTitle className={drawer ? "sr-only" : "text-lg font-semibold"}>
            {modal === "navigation"
              ? "Navigation"
              : modal === "inbox"
                ? "Inbox"
                : "Search workspace"}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Choose a workspace view or item.
          </DialogDescription>
          {modal === "navigation" ? (
            navigation(false)
          ) : modal === "inbox" ? (
            inbox
          ) : (
            <>
              <Input
                aria-label="Search"
                placeholder="Projects, people and pages"
                className="my-4"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <div className="grid max-h-[50dvh] overflow-y-auto">
                {results.length ? (
                  results.map((item) => (
                    <Link
                      className="rounded-lg p-3 text-sm break-all hover:bg-muted"
                      key={item.url}
                      href={item.url}
                      onClick={close}
                    >
                      {item.label}
                    </Link>
                  ))
                ) : (
                  <p role="status">No matches in this workspace.</p>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
