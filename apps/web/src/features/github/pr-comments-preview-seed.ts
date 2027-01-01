import type { NotificationView, PrThreadView } from "#/lib/pr-comments.functions";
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

export const previewDiscussionThreads: PrThreadView[] = [
  {
    comment: {
      id: "prtc_root1",
      parentId: null,
      body: "I think the blast-radius panel still needs a clearer empty state. @GraceHopper can you take a look?",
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
    },
    replies: [
      {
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
      },
      {
        id: "prtc_reply2",
        parentId: "prtc_root1",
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
      },
    ],
  },
];

export const previewNotifications: NotificationView[] = [
  {
    id: "ntf_preview1",
    type: "pr_mention",
    title: "Ada Lovelace mentioned you",
    body: "On acme/platform#142: I think the blast-radius panel still needs a clearer empty state.",
    href: "/acme/repos/repo_platform/pulls/142#comment-prtc_root1",
    readAt: null,
    createdAt: new Date(now - 1000 * 60 * 40),
    actor: {
      userId: "user_ada",
      name: "Ada Lovelace",
      email: "ada@example.com",
      image: null,
    },
  },
];
