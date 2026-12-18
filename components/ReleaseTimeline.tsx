import { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import { stages, versions } from "@/src/engine/replay";
import type { VersionId } from "@/src/engine/types";

export default function ReleaseTimeline({version, change, disabled, count}: {
  version: VersionId; change: (version: VersionId) => void; disabled: boolean; count: number | undefined;
}) {
  const [playing, setPlaying] = useState(false);
  const position = stages.indexOf(version);
  useEffect(() => {
    if (!playing || disabled) return;
    if (position === stages.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      change(stages[position+1]);
      if (position + 1 === stages.length - 1) setPlaying(false);
    }, position === 0 ? 1600 : 3200);
    return () => window.clearTimeout(timer);
  }, [playing, position, disabled, change]);
  function seek(stage: VersionId) {
    setPlaying(false);
    change(stage);
  }
  const label = playing ? "Pause timeline" : "Play release timeline";
  return (
    <div className={`timeline phase-${version}`}>
      <button className="transport" aria-label={label} title={label} disabled={disabled} onClick={() => {
        if (!playing) change("base");
        setPlaying(!playing);
      }}>
        {playing ? <Pause size={14} fill="currentColor"/> : <Play size={14} fill="currentColor"/>}
      </button>
      <div className="track">
        <div>{stages.map(stage =>
          <button key={stage} disabled={disabled} aria-pressed={version === stage} onClick={() => seek(stage)}>
            {versions[stage]}
          </button>)}</div>
        <input type="range" aria-label="Release timeline" aria-valuetext={versions[version]} min={0} max={2}
          value={position} disabled={disabled} onChange={e => seek(stages[Number(e.target.value)])}/>
      </div>
      <span role="status">{count == null ? "Run to replay" : version === "base" ? "Reference" : `${count} changed`}</span>
    </div>
  );
}
