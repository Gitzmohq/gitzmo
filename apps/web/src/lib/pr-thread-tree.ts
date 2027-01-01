export const MAX_COMMENT_TREE_DEPTH = 6;

export type ThreadCommentNode = {
  id: string;
  parentId: string | null;
  createdAt: Date | string;
  deletedAt: Date | string | null;
};

export type CommentTreeNode<T extends ThreadCommentNode> = {
  comment: T;
  depth: number;
  replies: CommentTreeNode<T>[];
};

function createdMs(value: Date | string) {
  const date = typeof value === "string" ? new Date(value) : value;
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}

/** Walk parent_id links and return 0 for top-level comments. */
export function commentDepth(
  commentId: string,
  byId: Map<string, { parentId: string | null }>,
): number {
  let depth = 0;
  let current = byId.get(commentId)?.parentId ?? null;
  const seen = new Set<string>([commentId]);
  while (current) {
    if (seen.has(current)) break;
    seen.add(current);
    depth += 1;
    current = byId.get(current)?.parentId ?? null;
    if (depth > MAX_COMMENT_TREE_DEPTH + 2) break;
  }
  return depth;
}

/**
 * Build nested reply trees from a flat comment list.
 * Deleted comments stay as placeholders when they still have replies.
 * Deleted leaves are omitted so empty threads do not linger.
 */
export function buildCommentTree<T extends ThreadCommentNode>(comments: T[]): CommentTreeNode<T>[] {
  const byId = new Map(comments.map((comment) => [comment.id, comment]));
  const children = new Map<string | null, T[]>();
  for (const comment of comments) {
    const parentKey = comment.parentId && byId.has(comment.parentId) ? comment.parentId : null;
    const list = children.get(parentKey) ?? [];
    list.push(comment);
    children.set(parentKey, list);
  }
  for (const list of children.values()) {
    list.sort(
      (a, b) => createdMs(a.createdAt) - createdMs(b.createdAt) || a.id.localeCompare(b.id),
    );
  }

  const walk = (parentId: string | null, depth: number): CommentTreeNode<T>[] => {
    const nodes: CommentTreeNode<T>[] = [];
    for (const comment of children.get(parentId) ?? []) {
      const replies = walk(comment.id, depth + 1);
      if (comment.deletedAt && replies.length === 0) continue;
      nodes.push({ comment, depth, replies });
    }
    return nodes;
  };

  return walk(null, 0);
}

export function canReplyAtDepth(depth: number) {
  return depth + 1 < MAX_COMMENT_TREE_DEPTH;
}
