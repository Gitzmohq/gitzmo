import type { ReviewFinding } from "@gitzmo/ai";
import type { Octokit } from "@octokit/rest";

export type PostReviewInput = {
  owner: string;
  repo: string;
  pullNumber: number;
  headSha: string;
  summary: string;
  findings: ReviewFinding[];
  outcome: "success" | "failure" | "neutral";
  /** Existing check run id to update; creates a new one when omitted. */
  checkRunGithubId?: string | null;
};

export type PostReviewResult = {
  checkRunGithubId: string;
  reviewId?: string;
  issueCommentId?: string;
  inlineCommentCount: number;
};

function severityEmoji(severity: string) {
  if (severity === "high") return "🔴";
  if (severity === "medium") return "🟡";
  return "🟢";
}

export function buildReviewSummaryMarkdown(input: {
  summary: string;
  findings: ReviewFinding[];
  outcome: string;
}): string {
  const lines = [
    "## Gitzmo AI review",
    "",
    input.summary.trim(),
    "",
    `**Outcome:** \`${input.outcome}\` · **Findings:** ${input.findings.length}`,
  ];
  if (input.findings.length) {
    lines.push("", "| Severity | File | Note |", "| --- | --- | --- |");
    for (const finding of input.findings.slice(0, 40)) {
      const loc = finding.line ? `${finding.path}:${finding.line}` : finding.path;
      const note = finding.message.replace(/\|/g, "\\|").replace(/\n/g, " ");
      lines.push(
        `| ${severityEmoji(finding.severity)} ${finding.severity} | \`${loc}\` | ${note} |`,
      );
    }
  }
  lines.push("", "_Re-run by commenting `@<app-slug> review` on this PR._");
  return lines.join("\n");
}

/** Create/update a check run, post a summary issue comment, and inline review comments. */
export async function postPullRequestReview(
  octokit: Octokit,
  input: PostReviewInput,
): Promise<PostReviewResult> {
  const body = buildReviewSummaryMarkdown(input);
  const conclusion =
    input.outcome === "failure" ? "failure" : input.outcome === "success" ? "success" : "neutral";

  let checkRunGithubId = input.checkRunGithubId ?? null;
  if (checkRunGithubId) {
    await octokit.rest.checks.update({
      owner: input.owner,
      repo: input.repo,
      check_run_id: Number(checkRunGithubId),
      status: "completed",
      conclusion,
      completed_at: new Date().toISOString(),
      output: {
        title: "Gitzmo AI review",
        summary: body.slice(0, 65000),
      },
    });
  } else {
    const created = await octokit.rest.checks.create({
      owner: input.owner,
      repo: input.repo,
      name: "Gitzmo AI review",
      head_sha: input.headSha,
      status: "completed",
      conclusion,
      completed_at: new Date().toISOString(),
      output: {
        title: "Gitzmo AI review",
        summary: body.slice(0, 65000),
      },
    });
    checkRunGithubId = String(created.data.id);
  }

  const issueComment = await octokit.rest.issues.createComment({
    owner: input.owner,
    repo: input.repo,
    issue_number: input.pullNumber,
    body,
  });

  const inline = input.findings
    .filter((f) => f.path && f.line != null)
    .slice(0, 30)
    .map((f) => ({
      path: f.path,
      line: f.line as number,
      body: `${severityEmoji(f.severity)} **${f.severity}**: ${f.message}${
        f.suggestion ? `\n\nSuggestion: ${f.suggestion}` : ""
      }`,
    }));

  let reviewId: string | undefined;
  if (inline.length) {
    const review = await octokit.rest.pulls.createReview({
      owner: input.owner,
      repo: input.repo,
      pull_number: input.pullNumber,
      commit_id: input.headSha,
      event: "COMMENT",
      body: `Gitzmo left ${inline.length} inline comment(s). See the summary above.`,
      comments: inline,
    });
    reviewId = String(review.data.id);
  }

  return {
    checkRunGithubId,
    reviewId,
    issueCommentId: String(issueComment.data.id),
    inlineCommentCount: inline.length,
  };
}

/**
 * Post a completed neutral check run only (no PR comments).
 * Used when reviews are skipped for configuration reasons (e.g. unverified AI key).
 */
export async function postNeutralCheckRun(
  octokit: Octokit,
  input: {
    owner: string;
    repo: string;
    headSha: string;
    title?: string;
    summary: string;
  },
): Promise<string> {
  const created = await octokit.rest.checks.create({
    owner: input.owner,
    repo: input.repo,
    name: "Gitzmo AI review",
    head_sha: input.headSha,
    status: "completed",
    conclusion: "neutral",
    completed_at: new Date().toISOString(),
    output: {
      title: input.title ?? "Gitzmo AI review",
      summary: input.summary.slice(0, 65000),
    },
  });
  return String(created.data.id);
}

/** Mark the check run as in progress when a review starts. */
export async function startReviewCheckRun(
  octokit: Octokit,
  input: { owner: string; repo: string; headSha: string; checkRunGithubId?: string | null },
): Promise<string> {
  if (input.checkRunGithubId) {
    await octokit.rest.checks.update({
      owner: input.owner,
      repo: input.repo,
      check_run_id: Number(input.checkRunGithubId),
      status: "in_progress",
      output: {
        title: "Gitzmo AI review",
        summary: "Review in progress…",
      },
    });
    return input.checkRunGithubId;
  }
  const created = await octokit.rest.checks.create({
    owner: input.owner,
    repo: input.repo,
    name: "Gitzmo AI review",
    head_sha: input.headSha,
    status: "in_progress",
    started_at: new Date().toISOString(),
    output: {
      title: "Gitzmo AI review",
      summary: "Review in progress…",
    },
  });
  return String(created.data.id);
}
