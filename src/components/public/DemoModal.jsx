"use client";
import { useRef } from "react";
import { Play, Film } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/Dialog";
export default function DemoModal({ src, captions }) {
  const video = useRef(null);
  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open && video.current) {
          video.current.pause();
          video.current.currentTime = 0;
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <Play size={17} aria-hidden="true" />
          Watch Demo
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogTitle className="pr-10 text-xl font-semibold">Nexora demo</DialogTitle>
        <DialogDescription className="mt-2 text-sm text-muted-foreground">
          {src
            ? "Explore Nexora in the product walkthrough."
            : "Demo video placeholder. The recording has not been supplied yet."}
        </DialogDescription>
        {src ? (
          <video
            ref={video}
            src={src}
            controls
            playsInline
            preload="metadata"
            className="mt-5 aspect-video w-full rounded-lg bg-black"
          >
            {captions && (
              <track kind="captions" src={captions} srcLang="en" label="English" default />
            )}
          </video>
        ) : (
          <div className="mt-5 grid aspect-video place-content-center justify-items-center gap-3 rounded-lg border bg-muted p-4 text-center">
            <Film size={36} aria-hidden="true" className="text-muted-foreground" />
            <span className="font-medium">Video coming soon</span>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
