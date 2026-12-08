import type { Octokit } from "@octokit/rest";

export type PullFileDiff = {
  path: string;
  patch?: string;
  status?: string;
  previousPath?: string;
};

/** Fetch changed files + patches for a pull request (paginated). */
export async function fetchPullRequestDiff(
  octokit: Octokit,
  input: { owner: string; repo: string; pullNumber: number },
): Promise<PullFileDiff[]> {
  const files: PullFileDiff[] = [];
  for await (const page of octokit.paginate.iterator(octokit.rest.pulls.listFiles, {
    owner: input.owner,
    repo: input.repo,
    pull_number: input.pullNumber,
    per_page: 100,
  })) {
    for (const file of page.data) {
      files.push({
        path: file.filename,
        patch: file.patch,
        status: file.status,
        previousPath: file.previous_filename,
      });
    }
  }
  return files;
}
