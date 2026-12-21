import type {
  BookmarkRef,
  CachedProjection,
  RegistrySnapshot,
  RevisionTreeEntry,
  ChangeRow,
} from "../types";

const LOCAL_ID = "e21c6676-690c-5847-b407-137074516f66";
const SSH_ID = "60223841-0e65-5848-9ba8-35f071629176";
const LOCAL_SOURCE_ID = "source-local-fixtures";
const SSH_SOURCE_ID = "source-ssh-fixtures";

function change(
  changeId: string,
  commitId: string,
  summary: string,
  ageMinutes: number,
  options: Partial<{
    parents: string[];
    parentCommitIds: string[];
    bookmarks: BookmarkRef[];
    tags: string[];
    workingCopy: boolean;
    workspaceCopies: string[];
    empty: boolean;
    files: { status: string; path: string; displayPath?: string }[];
    conflict: boolean;
    description: string;
  }> = {},
) {
  const updatedAt = new Date(Date.now() - ageMinutes * 60_000).toISOString();
  return {
    changeId,
    commitId,
    summary,
    description: options.description ?? summary,
    author: "Avery Clark",
    authorEmail: "avery@example.invalid",
    authorTimestamp: new Date(Date.parse(updatedAt) - 45_000).toISOString(),
    committer: "Jordan Lee",
    committerEmail: "jordan@example.invalid",
    committerTimestamp: updatedAt,
    updatedAt,
    bookmarks: options.bookmarks ?? [],
    tags: options.tags ?? [],
    parents: options.parents ?? [],
    parentCommitIds: options.parentCommitIds ?? [],
    files: options.files ?? [],
    conflict: options.conflict ?? false,
    workingCopy: options.workingCopy ?? false,
    workspaceCopies: options.workspaceCopies ?? [],
    empty: options.empty ?? false,
  };
}

export function projection(repositoryId: string, cachedAt: string, limit = 200): CachedProjection {
  const fixtureHistory = Array.from({ length: 453 }, (_, index) => {
    const sequence = index + 16;
    const changeId = sequence.toString(16).padStart(12, "0");
    const commitId = (sequence + 4_096).toString(16).padStart(12, "0");
    return change(changeId, commitId, `chore: fixture history row ${sequence}`, 360 + index * 12, {
      bookmarks:
        index === 42
          ? [{ name: "feature/remote-review", remote: "origin" }]
          : index === 104
            ? [{ name: "release-candidate", remote: null }]
            : [],
      parents: [
        index === 104
          ? "000000000000"
          : index === 103
            ? (sequence + 2).toString(16).padStart(12, "0")
          : index === 452
            ? "000000000000"
            : (sequence + 1).toString(16).padStart(12, "0"),
      ],
    });
  });
  const rows = [
    change(
      "7f3a2b1c9d8e",
      "8b1c2d3e4f5a60718293a4b5c6d7e8f901234567",
      "feat: add repository identity",
      0,
      {
      parents: ["6a7b8c9d0e1f"],
      parentCommitIds: ["6b7c8d9e0f1a2031425364758697a8b9c0d1e2f3"],
      bookmarks: [
        { name: "main", remote: null },
        { name: "main", remote: "git" },
        { name: "main", remote: "origin" },
        { name: "review-ready", remote: null },
      ],
      tags: ["v0.9.15"],
      workingCopy: true,
      workspaceCopies: ["default"],
      description:
        "feat: add repository identity\n\nKeep local and SSH repository identity stable across restarts.\n\nCo-authored-by: Fixture Bot <fixture@example.invalid>",
      files: [
        { status: "A", path: "src-tauri/src/domain.rs" },
        { status: "M", path: "src/App.tsx" },
        {
          status: "R",
          path: "src-tauri/tests/driver_integration.rs",
          displayPath:
            "src-tauri/tests/{legacy_driver.rs => driver_integration.rs}",
        },
      ],
      },
    ),
    change(
      "eeeeeeeeeeee",
      "eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee",
      "(no description)",
      8,
      {
        parents: ["6a7b8c9d0e1f"],
        parentCommitIds: ["6b7c8d9e0f1a2031425364758697a8b9c0d1e2f3"],
        workspaceCopies: ["review"],
        empty: true,
      },
    ),
    change("6a7b8c9d0e1f", "6b7c8d9e0f1a", "test: cover SSH timeout", 18, {
      parents: ["5e6f7a8b9c0d"],
    }),
    change("5e6f7a8b9c0d", "5f6a7b8c9d0e", "docs: define P0 boundary", 120, {
      parents: ["4d5e6f7a8b9c"],
      conflict: true,
    }),
    change("4d5e6f7a8b9c", "4e5f6a7b8c9d", "refactor: split config loader", 300, {
      parents: ["3c4d5e6f7a8b", "2b3c4d5e6f7a"],
    }),
    change("3c4d5e6f7a8b", "3d4e5f6a7b8c", "feat: list SSH repositories", 1440, {
      parents: ["2b3c4d5e6f7a"],
    }),
    change("2b3c4d5e6f7a", "2c3d4e5f6a7b", "chore: initialize jjcat", 2880, {
      parents: ["000000000010"],
    }),
    ...fixtureHistory,
    change("000000000000", "000000000000", "", 2880, { empty: true }),
  ];
  return {
    cachedAt,
    projection: {
      repositoryId,
      refreshedAt: cachedAt,
      capability: {
        detectedVersion: "0.43.0",
        minimumVersion: "0.30.0",
        supported: true,
      },
      changes: rows.slice(0, limit),
      history: { operationId: "fixture-history", hasMore: rows.length > limit },
      conflicts: 1,
      workingCopyHasChanges: true,
      workingCopyFileCount: 3,
      workspaces: [
        {
          name: "default",
          root: "<repo-root>",
          changeId: rows[0].changeId,
          commitId: rows[0].commitId,
          summary: rows[0].summary,
          updatedAt: rows[0].updatedAt,
          current: true,
          empty: false,
          conflict: false,
          fileCount: 3,
        },
        {
          name: "review",
          root: "<workspace-root>/review",
          changeId: rows[1].changeId,
          commitId: rows[1].commitId,
          summary: rows[1].summary,
          updatedAt: rows[1].updatedAt,
          current: false,
          empty: true,
          conflict: false,
          fileCount: 0,
        },
      ],
      syncStatus: {
        available: true,
        remoteHeads: 1,
        outgoing: repositoryId === LOCAL_ID ? 3 : 1,
        behind: repositoryId === LOCAL_ID ? 1 : 0,
        basis: "lastFetched",
      },
    },
  };
}

const REVISION_PATHS = [
  ".github/workflows/ci.yml",
  "AGENTS.md",
  "docs/ARCHITECTURE.md",
  "docs/PRODUCT.md",
  "package.json",
  "src/App.tsx",
  "src/components/ChangeWorkspace.tsx",
  "src/components/DiffViewer.tsx",
  "src/lib/diffQuickLook.ts",
  "src/main.tsx",
  "src-tauri/Cargo.toml",
  "src-tauri/src/domain.rs",
  "src-tauri/src/driver.rs",
  "src-tauri/tests/driver_integration.rs",
] as const;

export function fixtureRevisionTree(change: ChangeRow): RevisionTreeEntry[] {
  const statusByPath = new Map(change.files.map((file) => [file.path, file.status]));
  return REVISION_PATHS.map((path) => ({
    path,
    fileType: "file",
    conflict: path === "src-tauri/src/driver.rs" && change.conflict,
    executable: false,
    status: statusByPath.get(path) ?? null,
  }));
}

export function fixtureFileContent(path: string) {
  const name = path.split("/").pop() ?? path;
  if (path.endsWith(".json")) {
    return `{
  "name": "jjcat",
  "version": "0.9.12",
  "description": "Revision-aware repository cockpit"
}\n`;
  }
  if (path.endsWith(".md")) {
    return `# ${name}\n\nInspect every revision without leaving jjcat.\n`;
  }
  return [
    `// ${name}`,
    'import { useMemo } from "react";',
    "",
    "export function RevisionInspector() {",
    '  const source = useMemo(() => "jj file annotate", []);',
    "  return source;",
    "}",
    "",
  ].join("\n");
}

export function createRegistrySnapshot(): RegistrySnapshot {
  const now = new Date().toISOString();
  const stale = new Date(Date.now() - 18 * 60_000).toISOString();
  return {
    recoveryNotice: null,
    registry: {
      schemaVersion: 4,
      selectedRepository: LOCAL_ID,
      openRepositoryIds: [LOCAL_ID, SSH_ID],
      repositories: [
        {
          id: LOCAL_ID,
          displayName: "jjcat",
          location: { kind: "local", path: "/fixtures/jjcat" },
          pinned: false,
          lastOpenedAt: now,
        },
        {
          id: SSH_ID,
          displayName: "infra-lab",
          location: { kind: "ssh", host: "fixture-host", path: "~/fixtures/infra-lab" },
          pinned: true,
          lastOpenedAt: stale,
        },
      ],
      cachedProjections: {
        [LOCAL_ID]: projection(LOCAL_ID, now),
        [SSH_ID]: projection(SSH_ID, stale),
      },
      repositorySources: [
        {
          id: LOCAL_SOURCE_ID,
          displayName: "Local projects",
          location: { kind: "local", path: "/fixtures" },
          scanDepth: 3,
        },
        {
          id: SSH_SOURCE_ID,
          displayName: "Fixture host",
          location: { kind: "ssh", host: "fixture-host", path: "~/fixtures" },
          scanDepth: 3,
        },
      ],
      sourceCatalogs: {
        [LOCAL_SOURCE_ID]: {
          sourceId: LOCAL_SOURCE_ID,
          scannedAt: now,
          repositories: [
            {
              relativePath: "jjcat",
              displayName: "jjcat",
              location: { kind: "local", path: "/fixtures/jjcat" },
            },
            {
              relativePath: "products/example-app",
              displayName: "example-app",
              location: { kind: "local", path: "/fixtures/products/example-app" },
              readiness: "gitOnly",
            },
          ],
        },
        [SSH_SOURCE_ID]: {
          sourceId: SSH_SOURCE_ID,
          scannedAt: stale,
          repositories: [
            {
              relativePath: "infra-lab",
              displayName: "infra-lab",
              location: {
                kind: "ssh",
                host: "fixture-host",
                path: "~/fixtures/infra-lab",
              },
            },
            {
              relativePath: "products/service-api",
              displayName: "service-api",
              location: {
                kind: "ssh",
                host: "fixture-host",
                path: "~/fixtures/products/service-api",
              },
              readiness: "gitOnly",
            },
          ],
        },
      },
    },
  };
}
