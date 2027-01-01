import { describe, expect, it } from "vitest";
import {
  buildCommentTree,
  canReplyAtDepth,
  commentDepth,
  MAX_COMMENT_TREE_DEPTH,
} from "./pr-thread-tree";

type Row = {
  id: string;
  parentId: string | null;
  createdAt: string;
  deletedAt: string | null;
  body: string;
};

function row(
  id: string,
  parentId: string | null,
  createdAt: string,
  extras: Partial<Row> = {},
): Row {
  return { id, parentId, createdAt, deletedAt: null, body: id, ...extras };
}

describe("pr thread tree", () => {
  it("nests replies three levels deep and keeps sibling order", () => {
    const tree = buildCommentTree([
      row("root", null, "2026-01-01T10:00:00.000Z"),
      row("r1", "root", "2026-01-01T10:05:00.000Z"),
      row("r1a", "r1", "2026-01-01T10:06:00.000Z"),
      row("r2", "root", "2026-01-01T10:07:00.000Z"),
    ]);

    expect(tree).toHaveLength(1);
    expect(tree[0]?.comment.id).toBe("root");
    expect(tree[0]?.replies.map((node) => node.comment.id)).toEqual(["r1", "r2"]);
    expect(tree[0]?.replies[0]?.replies[0]?.comment.id).toBe("r1a");
    expect(tree[0]?.replies[0]?.replies[0]?.depth).toBe(2);
  });

  it("keeps a deleted placeholder when replies remain", () => {
    const tree = buildCommentTree([
      row("root", null, "2026-01-01T10:00:00.000Z", { deletedAt: "2026-01-01T11:00:00.000Z" }),
      row("r1", "root", "2026-01-01T10:05:00.000Z"),
    ]);
    expect(tree).toHaveLength(1);
    expect(tree[0]?.comment.deletedAt).toBeTruthy();
    expect(tree[0]?.replies).toHaveLength(1);
  });

  it("drops a deleted leaf comment", () => {
    const tree = buildCommentTree([
      row("root", null, "2026-01-01T10:00:00.000Z"),
      row("gone", "root", "2026-01-01T10:05:00.000Z", { deletedAt: "2026-01-01T11:00:00.000Z" }),
    ]);
    expect(tree[0]?.replies).toHaveLength(0);
  });

  it("measures parent_id chain depth", () => {
    const rows = [
      row("a", null, "2026-01-01T10:00:00.000Z"),
      row("b", "a", "2026-01-01T10:01:00.000Z"),
      row("c", "b", "2026-01-01T10:02:00.000Z"),
    ];
    const byId = new Map(rows.map((item) => [item.id, item]));
    expect(commentDepth("a", byId)).toBe(0);
    expect(commentDepth("c", byId)).toBe(2);
  });

  it("caps replies at the configured max depth", () => {
    expect(canReplyAtDepth(0)).toBe(true);
    expect(canReplyAtDepth(MAX_COMMENT_TREE_DEPTH - 2)).toBe(true);
    expect(canReplyAtDepth(MAX_COMMENT_TREE_DEPTH - 1)).toBe(false);
  });
});
