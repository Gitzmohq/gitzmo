import { Handle, type NodeProps, Position } from "@xyflow/react";
import { FileCode2, Folder } from "lucide-react";

export type MapNodeData = {
  label: string;
  path: string;
  kind: "folder" | "file";
  accent: string;
  metricLabel?: string;
  selected?: boolean;
  fileCount?: number;
  loc?: number | null;
};

export function MapGraphNode(props: NodeProps) {
  const data = props.data as MapNodeData;
  const isFolder = data.kind === "folder";
  const Icon = isFolder ? Folder : FileCode2;

  return (
    <div
      className={`gz-map-node ${props.selected || data.selected ? "is-selected" : ""}`}
      style={{ ["--gz-map-accent" as string]: data.accent }}
    >
      <Handle type="target" position={Position.Left} className="gz-map-handle" />
      <div className="gz-map-node-accent" />
      <div className="gz-map-node-body">
        <div className="gz-map-node-title">
          <Icon size={14} aria-hidden />
          <span title={data.path}>{data.label}</span>
        </div>
        <div className="gz-map-node-meta">
          {isFolder ? (
            <span className="gz-map-pill">{data.fileCount ?? 0} files</span>
          ) : (
            <span className="gz-map-pill">{data.loc ?? 0} loc</span>
          )}
          {data.metricLabel ? <span className="gz-map-pill accent">{data.metricLabel}</span> : null}
        </div>
      </div>
      <Handle type="source" position={Position.Right} className="gz-map-handle" />
    </div>
  );
}

export const mapNodeTypes = {
  mapNode: MapGraphNode,
};
