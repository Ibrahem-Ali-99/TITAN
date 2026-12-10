"use client";

import { Pause, Play, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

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
  return (
    <section className="playback-toolbar" aria-label="Stream playback controls">
      <div className="playback-toolbar__bar">
        <div className="playback-toolbar__controls">
          <Button type="button" className="button primary" onClick={onPlayToggle}>
            {playing ? <Pause data-icon="inline-start" className="icon" aria-hidden /> : <Play data-icon="inline-start" className="icon" aria-hidden />}
            {playing ? "Pause" : "Play"}
          </Button>
          <Button type="button" variant="outline" className="button" onClick={onReset}>
            <RotateCcw data-icon="inline-start" className="icon" aria-hidden />
            Reset
          </Button>
          <div className="playback-toolbar__speed">
            <Label htmlFor="replay-speed">Speed</Label>
            <Select value={String(speed)} onValueChange={(value) => onSpeedChange(Number(value))}>
              <SelectTrigger id="replay-speed" className="shell-select playback-toolbar__speed-trigger" aria-label="Replay speed">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="shell-select-content">
                <SelectItem value="1">1×</SelectItem>
                <SelectItem value="2">2×</SelectItem>
                <SelectItem value="4">4×</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="playback-toolbar__meta">
          <span>
            Frame {total ? index + 1 : 0} / {total}
          </span>
          <span>{index + 1} events revealed</span>
          <span className="playback-toolbar__meta-note">Viewer control only</span>
        </div>
      </div>
      <div className="playback-toolbar__slider">
        <div className="playback-toolbar__track" aria-hidden>
          <i className="playback-toolbar__fill" style={{ width: `${progress}%` }} />
        </div>
        <input
          className="playback-toolbar__scrub"
          aria-label="Replay timeline"
          aria-valuemin={0}
          aria-valuemax={Math.max(0, total - 1)}
          aria-valuenow={index}
          type="range"
          min={0}
          max={Math.max(0, total - 1)}
          value={index}
          onChange={(event) => onScrub(Number(event.target.value))}
        />
      </div>
    </section>
  );
}