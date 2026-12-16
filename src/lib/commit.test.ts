import { expect, it } from "vitest";
import { changeSummary, isRootCommit } from "./commit";

it("keeps the virtual root label out of the commit summary", () => {
  const root = { commitId: "0".repeat(40), summary: "" };
  expect(isRootCommit(root.commitId)).toBe(true);
  expect(changeSummary(root)).toBe("(no description)");
  expect(changeSummary({ ...root, summary: "Original text" })).toBe("Original text");
});

it("keeps a real Root message separate from virtual root status", () => {
  const change = { commitId: "000000000001", summary: "Root" };
  expect(isRootCommit(change.commitId)).toBe(false);
  expect(changeSummary(change)).toBe("Root");
  expect(changeSummary({ ...change, summary: "" })).toBe("(no description)");
});
