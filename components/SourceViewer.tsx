import { useEffect, useRef } from "react";
import { X } from "lucide-react";

export type PacketFile = { fileId: string; bytes: number; content: string };
export type Location = { fileId: string; startLine?: number; endLine?: number };

export default function SourceViewer({files, location, close}: {
  files: PacketFile[]; location: Location | "release"; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const marker = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
    marker.current?.scrollIntoView({block: "center"});
  }, []);

  function snippet(file: PacketFile, first = 1, last = 0, excerpt = false) {
    return <article key={`${file.fileId}-${first}`}>
      <code>{file.fileId}</code>
      <pre>{file.content.split("\n").map((line, i) => {
        const n = i + 1;
        if (excerpt && (n < first || n > last)) return null;
        return <span key={n} ref={!excerpt && n === first && last ? marker : null}
          className={n >= first && n <= last ? "marked" : ""}>
          <em>{n}</em>{line || " "}
        </span>;
      })}</pre>
    </article>;
  }
  const sdk = files.find(f => f.fileId.endsWith("/schedulingSdk.ts"));
  const base = files.find(f => f.fileId === "node_modules/date-base/intervalToDuration/index.js");
  const candidate = files.find(f => f.fileId === "node_modules/date-candidate/intervalToDuration/index.js");
  const selected = files.find(f => f.fileId === (location === "release" ? "" : location.fileId));
  return <dialog ref={dialog} aria-label="Source evidence" onClose={close}>
    <div className="row">
      <h2>{location === "release" ? "Release change · source excerpts" : "Source evidence"}</h2>
      <button aria-label="Close source" className="plain" onClick={() => dialog.current?.close()}><X size={18}/></button>
    </div>
    {location === "release" ? <div className="release-source">
      <h3>Baseline</h3>
      {sdk ? snippet(sdk,8,8,true) : base && snippet(base,78,79,true)}
      <h3>Candidate</h3>
      {sdk ? snippet(sdk,5,7,true) : candidate && snippet(candidate,59,61,true)}
    </div> : selected ? snippet(selected, location.startLine, location.endLine ?? location.startLine) : <p>File not in this release packet.</p>}
  </dialog>;
}
