import { useEffect, useMemo, useState } from "react";
import { Background, Controls, Handle, Position, ReactFlow, type Node, type NodeProps } from "@xyflow/react";
import { Box, Braces, CheckCircle2, CircleDashed, Layers3, ListFilter, XCircle } from "lucide-react";
import type { ImpactEdge, ImpactNode } from "@/src/engine/graph";
import type { VersionId } from "@/src/engine/types";

type Graph = { nodes: ImpactNode[]; edges: ImpactEdge[] };
type Block = Node<{
  item: ImpactNode;
  side: "left" | "center" | "right";
  selected: boolean;
  tone: string;
}, "block">;

function BlockCard({ data }: NodeProps<Block>) {
  const { item, side, selected, tone } = data;
  const center = side === "center";
  const Icon = item.kind === "library" ? Box : item.kind === "policy" ? ListFilter : item.kind === "shared" ? Layers3 : Braces;
  const Status = tone === "bad" ? XCircle : tone === "ok" ? CheckCircle2 : CircleDashed;
  return (
    <div className={`block-card ${tone} ${item.kind} ${selected ? "selected" : ""}`} title={`${item.fileId}:${item.line}`}>
      {item.kind !== "library" && item.id !== "policy:logistics" &&
        <Handle type="target" position={center ? Position.Top : side === "left" ? Position.Right : Position.Left} />}
      {item.kind === "wrapper" && <Handle id="policy" type="target" position={Position.Bottom} />}
      {center ? <Icon size={18} /> : <Status size={15} />}
      <div>
        <small>{center ? item.kind : item.id.slice(9)}</small>
        <strong>{center ? item.label : item.label.slice(item.id.slice(9).length + 1)}</strong>
      </div>
      {item.id === "policy:logistics" ? <Handle id="up" type="source" position={Position.Top}/> : center && <>
        <Handle id="left" type="source" position={Position.Left} />
        <Handle id="right" type="source" position={Position.Right} />
        <Handle id="down" type="source" position={Position.Bottom} />
      </>}
    </div>
  );
}

const nodeTypes = { block: BlockCard };
const fitOptions = { padding: 0.12, maxZoom: 1.25 };

function layout(graph: Graph, selected: string, changed: Set<string> | null, version: VersionId) {
  const path = new Set([`consumer:${selected}`]);
  for (const id of path) {
    for (const edge of graph.edges) if (edge.target === id) path.add(edge.source);
  }
  const leaves = graph.nodes.filter(n => n.kind === "consumer");
  const split = Math.ceil(leaves.length / 2);
  const centers = graph.nodes.filter(n => n.kind !== "consumer");
  const height = (split - 1) * 72;
  const sideFor = (item: ImpactNode) => item.kind !== "consumer" ? "center" : leaves.indexOf(item) < split ? "left" : "right";
  const toneFor = (id: string) => {
    if (!id.startsWith("consumer:") || !changed) return "";
    if (version === "base") return "reference";
    return changed.has(id.slice(9)) ? "bad" : "ok";
  };
  const nodes = graph.nodes.map((item): Block => {
    const side = sideFor(item);
    const y = side === "center"
      ? (centers.length === 2 ? [80, 205] : [0, 126, height, 250])[centers.indexOf(item)]
      : (leaves.indexOf(item) % split) * 72;
    return {
      id: item.id, type: "block", ariaLabel: item.label,
      position: { x: side === "center" ? 293 : side === "left" ? 0 : 586, y },
      data: { item, side, selected: path.has(item.id), tone: toneFor(item.id) }
    };
  });
  const edges = graph.edges.map(edge => {
    const side = nodes.find(n => n.id === edge.target)?.data.side;
    const active = path.has(edge.target) && path.has(edge.source);
    const tone = toneFor(edge.target);
    return {
      ...edge, sourceHandle: edge.source === "policy:logistics" ? "up" : side === "center" ? "down" : side,
      targetHandle: edge.source === "policy:logistics" ? "policy" : undefined,
      className: `${active ? "traced" : ""} ${tone} ${edge.kind}`,
      animated: active && Boolean(changed),
      zIndex: active ? 1 : 0
    };
  });
  return { nodes, edges };
}

export default function ImpactMap({graph, selected, changed, version, onSelect}: {
  graph: Graph; selected: string; changed: Set<string> | null; version: VersionId; onSelect: (id: string) => void;
}) {
  const flow = useMemo(() => layout(graph, selected, changed, version), [graph, selected, changed, version]);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 650px)");
    const resize = () => setCompact(query.matches);
    resize();
    query.addEventListener("change", resize);
    return () => query.removeEventListener("change", resize);
  }, []);
  const phase = changed ? `phase-${version}` : "";
  if (compact) return <div className={`compact-map ${phase}`}>
    <div className="route">
      {flow.nodes.filter(n => n.data.side === "center" && n.data.selected).map(n =>
        <code key={n.id}>{n.data.item.label}</code>)}
    </div>
    <div className="endpoints">
      {flow.nodes.filter(n => n.data.side !== "center").map(({id,data}) => {
        const Status = data.tone === "bad" ? XCircle : data.tone === "ok" ? CheckCircle2 : CircleDashed;
        return <button key={id} className={data.tone} aria-label={data.item.label} aria-pressed={data.selected} onClick={() => onSelect(id.slice(9))}>
          <Status size={14} className={data.tone}/>{id.slice(9)}
        </button>;
      })}
    </div>
  </div>;
  return (
    <div className={`map ${phase}`}>
      <ReactFlow {...flow} nodeTypes={nodeTypes} fitView fitViewOptions={fitOptions} minZoom={0.25} maxZoom={2}
        nodesDraggable={false} nodesConnectable={false} edgesFocusable={false} zoomOnScroll={false}
        onNodeClick={(_, node) => {
          if (node.id.startsWith("consumer:")) onSelect(node.id.slice(9));
        }}>
        <Background gap={18} size={1.1} color="#34363b" />
        <Controls orientation="horizontal" showInteractive={false} fitViewOptions={fitOptions}/>
      </ReactFlow>
    </div>
  );
}
