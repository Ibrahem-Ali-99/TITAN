"use client";

import { Pause, Play, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";

type PlaybackToolbarProps = {
  playing: boolean;
  speed: number;
  index: number;
  total: number;
  onPlayToggle: () => void;
  onReset: () => void;
  onSpeedChange: (speed: number) => void;
  onScrub: (index: number) => void;
};

export function PlaybackToolbar({
  playing,
  speed,
  index,
  total,
  onPlayToggle,
  onReset,
  onSpeedChange,
  onScrub,
}: PlaybackToolbarProps) {
  const progress = total > 0 ? ((index + 1) / total) * 100 : 0;
  const maxIndex = Math.max(0, total - 1);

  return (
    <Card aria-label="Stream playback controls" className="gap-0 py-3">
      <CardContent className="flex flex-col gap-2.5 px-4">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium">Recorded replay</p>
          <p className="text-muted-foreground text-xs">Viewer-only · does not change API metrics</p>
          <p className="text-muted-foreground ml-auto text-xs tabular-nums">
            Frame {total ? index + 1 : 0} / {total}
          </p>
        </div>
        <Progress value={progress} className="h-1.5" aria-label="Replay progress" />
        <div className="flex flex-wrap items-center gap-2">
          <Slider
            className="min-w-[10rem] flex-1"
            aria-label="Replay timeline"
            min={0}
            max={maxIndex}
            step={1}
            value={[index]}
            disabled={total === 0}
            onValueChange={(value) => onScrub(value[0] ?? 0)}
          />
          <Button type="button" size="sm" className="h-8" onClick={onPlayToggle} disabled={total === 0}>
            {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
            {playing ? "Pause" : "Play"}
          </Button>
          <Button type="button" size="sm" variant="outline" className="h-8" onClick={onReset} disabled={total === 0}>
            <RotateCcw className="size-4" aria-hidden />
            Reset
          </Button>
          <div className="flex items-center gap-1.5">
            <Label htmlFor="replay-speed" className="text-muted-foreground text-xs">
              Speed
            </Label>
            <Select value={String(speed)} onValueChange={(value) => onSpeedChange(Number(value))}>
              <SelectTrigger id="replay-speed" className="h-8 w-[68px]" aria-label="Replay speed">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">1×</SelectItem>
                <SelectItem value="2">2×</SelectItem>
                <SelectItem value="4">4×</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
