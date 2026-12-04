"use client";

import { FastForward } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { describeAutoSkip, type AutoSkipSettings } from "@/lib/playback/autoSkipRated";
import { cn } from "@/lib/utils";

const itemClass =
  "py-1.5 text-white/85 focus:bg-white/10 focus:text-white data-disabled:opacity-40";

export function AutoSkipMenu({
  settings,
  onChange,
  suspended,
  disabledReason,
}: {
  settings: AutoSkipSettings;
  onChange: (patch: Partial<AutoSkipSettings>) => void;
  suspended: boolean;
  /** Shown when auto-skip can't run right now (e.g. Live Session). */
  disabledReason?: string | null;
}) {
  const on = settings.enabled;
  const title = disabledReason
    ? `${describeAutoSkip(settings)} · ${disabledReason}`
    : suspended
      ? "Auto-skip paused: too many rated tracks in a row"
      : describeAutoSkip(settings);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Auto-skip rated tracks"
          title={title}
          className={cn(
            "relative size-9 rounded-full hover:bg-white/10",
            on && !disabledReason && !suspended
              ? "text-wam hover:text-wam"
              : "text-white/70 hover:text-white",
          )}
        >
          <FastForward className={cn("size-4", on && "fill-current")} />
          {on ? (
            <span
              aria-hidden
              className={cn(
                "absolute top-1.5 right-1.5 size-1.5 rounded-full",
                disabledReason || suspended ? "bg-amber-300" : "bg-wam",
              )}
            />
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="top"
        align="end"
        sideOffset={10}
        className="z-[80] w-72 border-white/10 bg-black/95 text-white backdrop-blur-xl"
      >
        <DropdownMenuLabel className="text-white/60">Auto-skip</DropdownMenuLabel>
        <DropdownMenuSeparator className="bg-white/10" />
        <DropdownMenuCheckboxItem
          className={itemClass}
          checked={on}
          onSelect={(e) => e.preventDefault()}
          onCheckedChange={(v) => onChange({ enabled: v === true })}
        >
          Skip tracks I&apos;ve already rated
        </DropdownMenuCheckboxItem>
        <DropdownMenuLabel className="pt-2 text-[11px] font-normal text-white/40">
          Only skip if the rating also has
        </DropdownMenuLabel>
        <DropdownMenuCheckboxItem
          className={itemClass}
          checked={settings.requireTempo}
          disabled={!on}
          onSelect={(e) => e.preventDefault()}
          onCheckedChange={(v) => onChange({ requireTempo: v === true })}
        >
          <span aria-hidden className="w-5 text-white/50">
            ♩
          </span>
          Tempo
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          className={itemClass}
          checked={settings.requireIntensity}
          disabled={!on}
          onSelect={(e) => e.preventDefault()}
          onCheckedChange={(v) => onChange({ requireIntensity: v === true })}
        >
          <span aria-hidden className="w-5 text-white/50">
            ⚡
          </span>
          Intensity
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          className={itemClass}
          checked={settings.requireGenre}
          disabled={!on}
          onSelect={(e) => e.preventDefault()}
          onCheckedChange={(v) => onChange({ requireGenre: v === true })}
        >
          <span aria-hidden className="w-5 text-white/50">
            #
          </span>
          Genre
        </DropdownMenuCheckboxItem>
        <DropdownMenuSeparator className="bg-white/10" />
        <p className="px-2 pt-1 pb-2 text-[11px] leading-snug text-white/40">
          {disabledReason ??
            (suspended
              ? `Paused after many rated tracks in a row. Toggle a setting to resume.`
              : `${describeAutoSkip(settings)}. Tracks you start yourself or go back to are never skipped. Saved on this device.`)}
        </p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
