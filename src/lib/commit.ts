import type { ChangeRow } from "../types";

// 실제 커밋도 Unix 기준 시각을 가질 수 있으므로 ID로만 판별한다.
export function isRootCommit(commitId: string) {
  return /^0+$/.test(commitId);
}

export function changeSummary(change: Pick<ChangeRow, "commitId" | "summary">) {
  return isRootCommit(change.commitId) ? "Root" : change.summary || "(no description)";
}
