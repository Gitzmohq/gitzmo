/** Pure gating helper — enable AI reviews only after a verified org key. */
export function assertCanEnableReviews(input: { enabled: boolean; aiKeyVerified: boolean }): void {
  if (input.enabled && !input.aiKeyVerified) {
    throw new Error("Add and test an AI key in workspace AI settings before enabling reviews");
  }
}
