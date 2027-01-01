import type {
  NotificationView,
  PrThreadCommentView,
  PrThreadView,
} from "#/lib/pr-comments.functions";
import type { MentionableMember } from "#/lib/pr-mentions";

export const previewDiscussionMembers: MentionableMember[] = [
  {
    userId: "user_ada",
    name: "Ada Lovelace",
    email: "ada@example.com",
    image: null,
  },
  {
    userId: "user_grace",
    name: "Grace Hopper",
    email: "grace@example.com",
    image: null,
  },
  {
    userId: "user_linus",
    name: "Linus Torvalds",
    email: "linus@example.com",
    image: null,
  },
];

const now = Date.UTC(2026, 0, 1, 15, 30, 0);

function comment(
  partial: Omit<PrThreadCommentView, "canReply"> & { canReply?: boolean },
): PrThreadCommentView {
  return {
    ...partial,
    canReply: partial.canReply ?? !partial.deletedAt,
  };
}

export const previewMarkdownComment = [
  "## Empty state checklist",
  "",
  "Please keep **risk chips** out of the empty state and use *plain copy*.",
  "",
  "- [x] Mention @GraceHopper",
  "- [ ] Confirm the table still scrolls on a 390px screen",
  "",
  "| Surface | Owner |",
  "| --- | --- |",
  "| Blast radius | Ada |",
  "| Map layout | Linus |",
  "",
  "```ts",
  "export function emptyStateLabel(count: number) {",
  '  return count === 0 ? "No impact yet" : count + " files";',
  "}",
  "```",
  "",
  "> Mentions inside code like `@LinusTorvalds` should stay plain.",
  "",
  "See https://example.com/gitzmo for the design notes.",
].join("\n");

export const previewDiscussionThreads: PrThreadView[] = [
  {
    depth: 0,
    comment: comment({
      id: "prtc_root1",
      parentId: null,
      body: previewMarkdownComment,
      createdAt: new Date(now - 1000 * 60 * 45),
      updatedAt: new Date(now - 1000 * 60 * 45),
      deletedAt: null,
      author: {
        userId: "user_ada",
        name: "Ada Lovelace",
        email: "ada@example.com",
        image: null,
      },
      mentionUserIds: ["user_grace"],
      canEdit: true,
      canDelete: true,
      depth: 0,
    }),
    replies: [
      {
        depth: 1,
        comment: comment({
          id: "prtc_reply1",
          parentId: "prtc_root1",
          body: "Agreed. I will tighten the copy and keep the risk chips out of the empty state.",
          createdAt: new Date(now - 1000 * 60 * 20),
          updatedAt: new Date(now - 1000 * 60 * 20),
          deletedAt: null,
          author: {
            userId: "user_grace",
            name: "Grace Hopper",
            email: "grace@example.com",
            image: null,
          },
          mentionUserIds: [],
          canEdit: false,
          canDelete: false,
          depth: 1,
        }),
        replies: [
          {
            depth: 2,
            comment: comment({
              id: "prtc_reply1a",
              parentId: "prtc_reply1",
              body: "Thanks. Leaving @LinusTorvalds a note in case the graph layout also needs a pass.",
              createdAt: new Date(now - 1000 * 60 * 8),
              updatedAt: new Date(now - 1000 * 60 * 8),
              deletedAt: null,
              author: {
                userId: "user_ada",
                name: "Ada Lovelace",
                email: "ada@example.com",
                image: null,
              },
              mentionUserIds: ["user_linus"],
              canEdit: true,
              canDelete: true,
              depth: 2,
            }),
            replies: [
              {
                depth: 3,
                comment: comment({
                  id: "prtc_reply1a1",
                  parentId: "prtc_reply1a",
                  body: "I can take the layout pass after this lands.",
                  createdAt: new Date(now - 1000 * 60 * 3),
                  updatedAt: new Date(now - 1000 * 60 * 3),
                  deletedAt: null,
                  author: {
                    userId: "user_linus",
                    name: "Linus Torvalds",
                    email: "linus@example.com",
                    image: null,
                  },
                  mentionUserIds: [],
                  canEdit: false,
                  canDelete: false,
                  depth: 3,
                }),
                replies: [],
              },
            ],
          },
        ],
      },
      {
        depth: 1,
        comment: comment({
          id: "prtc_deleted",
          parentId: "prtc_root1",
          body: "",
          createdAt: new Date(now - 1000 * 60 * 12),
          updatedAt: new Date(now - 1000 * 60 * 10),
          deletedAt: new Date(now - 1000 * 60 * 10),
          author: {
            userId: "user_grace",
            name: "Grace Hopper",
            email: "grace@example.com",
            image: null,
          },
          mentionUserIds: [],
          canEdit: false,
          canDelete: false,
          canReply: false,
          depth: 1,
        }),
        replies: [
          {
            depth: 2,
            comment: comment({
              id: "prtc_after_delete",
              parentId: "prtc_deleted",
              body: "Keeping this reply so the thread stays intact.",
              createdAt: new Date(now - 1000 * 60 * 9),
              updatedAt: new Date(now - 1000 * 60 * 9),
              deletedAt: null,
              author: {
                userId: "user_ada",
                name: "Ada Lovelace",
                email: "ada@example.com",
                image: null,
              },
              mentionUserIds: [],
              canEdit: true,
              canDelete: true,
              depth: 2,
            }),
            replies: [],
          },
        ],
      },
    ],
  },
];

export const previewNotifications: NotificationView[] = [
  {
    id: "ntf_preview1",
    type: "pr_mention",
    title: "Ada Lovelace mentioned you",
    body: "On acme/platform#142: Please keep risk chips out of the empty state.",
    href: "/ui-gallery/pr-discussion?collapsed=false#comment-prtc_root1",
    readAt: null,
    createdAt: new Date(now - 1000 * 60 * 40),
    actor: {
      userId: "user_ada",
      name: "Ada Lovelace",
      email: "ada@example.com",
      image: null,
    },
  },
  {
    id: "ntf_preview2",
    type: "pr_reply",
    title: "Grace Hopper replied to your comment",
    body: "On acme/platform#142: Agreed. I will tighten the copy and keep the risk chips out of the empty state.",
    href: "/ui-gallery/pr-discussion?collapsed=false#comment-prtc_reply1",
    readAt: new Date(now - 1000 * 60 * 5),
    createdAt: new Date(now - 1000 * 60 * 18),
    actor: {
      userId: "user_grace",
      name: "Grace Hopper",
      email: "grace@example.com",
      image: null,
    },
  },
];
