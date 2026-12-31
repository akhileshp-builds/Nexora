"use client";
import { Bell, MessageCircle } from "lucide-react";
import { Preview } from "@/features/chat/components/ChatProvider";
import { cn } from "@/lib/utils";
export default function Inbox({ tab, select, close }) {
  return (
    <div className="rounded-lg border bg-card shadow-xs">
      <div role="tablist" aria-label="Inbox" className="flex border-b px-2">
        {[
          [Bell, "Notifications"],
          [MessageCircle, "Messages"],
        ].map(([Icon, label]) => (
          <button
            key={label}
            role="tab"
            id={"tab-" + label}
            aria-controls="preview"
            aria-selected={tab === label}
            tabIndex={tab === label ? 0 : -1}
            onKeyDown={(event) => {
              if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
                event.preventDefault();
                const next =
                  event.key === "Home"
                    ? "Notifications"
                    : event.key === "End"
                      ? "Messages"
                      : tab === "Notifications"
                        ? "Messages"
                        : "Notifications";
                select(next);
                document.getElementById("tab-" + next).focus();
              }
            }}
            onClick={() => select(label)}
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 border-b-2 border-transparent px-1 py-4 text-sm font-medium",
              tab === label && "border-primary text-primary",
            )}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>
      <div
        id="preview"
        role="tabpanel"
        tabIndex={0}
        aria-labelledby={"tab-" + tab}
        className={
          tab === "Messages"
            ? "min-w-0 p-3 text-sm"
            : "grid justify-items-center gap-4 px-4 py-16 text-center text-sm"
        }
      >
        {tab === "Notifications" ? (
          <>
            <Bell className="text-primary" />
            No notifications yet
          </>
        ) : (
          <Preview close={close} />
        )}
      </div>
    </div>
  );
}
