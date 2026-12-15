import type {
  AppError,
  HistoryRequest,
  BookmarkRef,
  CachedProjection,
  RegistrySnapshot,
  RepositoryDraft,
  RepositorySourceDraft,
  RepositoryRecord,
  HandoffTarget,
  FileHandoffTarget,
  FileDiffRequest,
  FileDiffProjection,
  FileTimelineProjection,
  OperationLogProjection,
  RevisionFileProjection,
  RevisionFileRequest,
  RevisionTreeEntry,
  RevisionTreeProjection,
  ExecuteMutationRequest,
  MutationExecution,
  MutationIntent,
  MutationPreview,
  ChangeRow,
  WorkspaceRow,
} from "./types";
import {
  repositoryLocationKey,
  repositoryReadiness,
} from "./lib/repositorySources";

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

function projection(repositoryId: string, cachedAt: string, limit = 200): CachedProjection {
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
    change("000000000000", "000000000000", "(root)", 2880, { empty: true }),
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
      history: { operationId: "demo-history", hasMore: rows.length > limit },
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

const DEMO_REVISION_PATHS = [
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

function demoRevisionTree(change: ChangeRow): RevisionTreeEntry[] {
  const statusByPath = new Map(change.files.map((file) => [file.path, file.status]));
  return DEMO_REVISION_PATHS.map((path) => ({
    path,
    fileType: "file",
    conflict: path === "src-tauri/src/driver.rs" && change.conflict,
    executable: false,
    status: statusByPath.get(path) ?? null,
  }));
}

function demoFileContent(path: string) {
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

export class DemoBridge {
  private snapshot: RegistrySnapshot;
  private active = new Map<string, AbortController>();
  private historyPhase = new Map<string, "normal" | "undone" | "redone">();
  private mutationPreviews = new Map<
    string,
    { repositoryId: string; intent: MutationIntent; preview: MutationPreview }
  >();

  constructor() {
    const now = new Date().toISOString();
    const stale = new Date(Date.now() - 18 * 60_000).toISOString();
    this.snapshot = {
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

  async loadRegistry() {
    return structuredClone(this.snapshot);
  }

  async loadChangeDetails(
    repositoryId: string,
    changeId: string,
    commitId: string,
  ): Promise<ChangeRow> {
    const selected = this.snapshot.registry.cachedProjections[
      repositoryId
    ]?.projection.changes.find(
      (candidate) =>
        candidate.changeId === changeId && candidate.commitId === commitId,
    );
    if (!selected) {
      throw {
        kind: "notFound",
        message: "The selected revision is not in the current projection.",
      } satisfies AppError;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 40));
    return structuredClone(selected);
  }

  async loadFileDiff(request: FileDiffRequest): Promise<FileDiffProjection> {
    const selected = this.snapshot.registry.cachedProjections[request.repositoryId]?.projection.changes
      .find((candidate) => candidate.changeId === request.changeId && candidate.commitId === request.commitId);
    const file = selected?.files.find((candidate) => candidate.path === request.path);
    if (!file) {
      throw { kind: "notFound", message: "The selected file is not in this change." } satisfies AppError;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 80));
    const fileName = file.path.split("/").pop() ?? file.path;
    const whitespaceLine = request.whitespaceMode === "preserve"
      ? [{ kind: "addition" as const, oldLine: null, newLine: 4, content: "  const spacing = true;" }]
      : [];
    return {
      repositoryId: request.repositoryId,
      changeId: request.changeId,
      commitId: request.commitId,
      file,
      whitespaceMode: request.whitespaceMode,
      binary: false,
      truncated: false,
      additions: 2 + whitespaceLine.length,
      deletions: 1,
      hunks: [
        {
          header: `@@ -1,3 +1,${3 + whitespaceLine.length} @@ ${fileName}`,
          lines: [
            {
              kind: "context",
              oldLine: 1,
              newLine: 1,
              content:
                `// ${fileName}: long context stays clipped while both comparison panes scroll together`,
            },
            { kind: "deletion", oldLine: 2, newLine: null, content: "const mode = \"legacy\";" },
            { kind: "addition", oldLine: null, newLine: 2, content: "const mode = \"jjcat\";" },
            { kind: "addition", oldLine: null, newLine: 3, content: "const remoteReady = true;" },
            ...whitespaceLine,
            { kind: "context", oldLine: 3, newLine: 3 + whitespaceLine.length, content: "export { mode };" },
          ],
        },
      ],
    };
  }

  async loadRevisionTree(
    repositoryId: string,
    changeId: string,
    commitId: string,
  ): Promise<RevisionTreeProjection> {
    const change = this.snapshot.registry.cachedProjections[
      repositoryId
    ]?.projection.changes.find(
      (candidate) =>
        candidate.changeId === changeId && candidate.commitId === commitId,
    );
    if (!change) {
      throw {
        kind: "notFound",
        message: "The selected revision is not in this repository.",
      } satisfies AppError;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 70));
    return {
      repositoryId,
      changeId,
      commitId,
      entries: demoRevisionTree(change),
      truncated: false,
    };
  }

  async loadRevisionFile(
    request: RevisionFileRequest,
  ): Promise<RevisionFileProjection> {
    const projection = this.snapshot.registry.cachedProjections[
      request.repositoryId
    ]?.projection;
    const change = projection?.changes.find(
      (candidate) =>
        candidate.changeId === request.changeId &&
        candidate.commitId === request.commitId,
    ) ?? projection?.changes[0];
    const entry = change
      ? demoRevisionTree(change).find((candidate) => candidate.path === request.path)
      : undefined;
    if (!entry) {
      throw {
        kind: "notFound",
        message: "The selected file is not present in this revision.",
      } satisfies AppError;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 55));
    return {
      repositoryId: request.repositoryId,
      changeId: request.changeId,
      commitId: request.commitId,
      entry,
      content: demoFileContent(request.path),
      binary: false,
      truncated: false,
    };
  }

  async loadFileTimeline(
    request: RevisionFileRequest,
  ): Promise<FileTimelineProjection> {
    const content = demoFileContent(request.path).split("\n");
    const now = Date.now();
    const completeHistory = [
      {
        changeId: "7f3a2b1c9d8e",
        commitId: "8b1c2d3e4f5a60718293a4b5c6d7e8f901234567",
        summary: "feat: add revision file inspection",
        author: "Avery Clark",
        timestamp: new Date(now - 20 * 60_000).toISOString(),
      },
      {
        changeId: "6079f94b91cd",
        commitId: "6079f94b91cdf7665c9fd282927f7d2d8f51b01a",
        summary: "feat: add file context actions",
        author: "Jordan Lee",
        timestamp: new Date(now - 4 * 24 * 60 * 60_000).toISOString(),
      },
      {
        changeId: "a1dc4f65930b",
        commitId: "a1dc4f65930b5c1203350b2391e004b512a4e744",
        summary: "feat: improve diff comparison readability",
        author: "Avery Clark",
        timestamp: "2026-02-04T09:30:00.000Z",
      },
      {
        changeId: "d88a6d54e430",
        commitId: "d88a6d54e430b3e68651685b9a9e5d5fe86e9637",
        summary: "feat: implement read-only repository cockpit",
        author: "Jordan Lee",
        timestamp: "2025-04-28T04:20:00.000Z",
      },
      {
        changeId: "0d0709a0e813",
        commitId: "0d0709a0e8134e24c87de7c5fb71c1cdf72a0ea1",
        summary: "feat: separate transcribe request for whisper model",
        author: "Avery Clark",
        timestamp: "2023-11-20T08:00:00.000Z",
      },
      {
        changeId: "9fbe961d35e1",
        commitId: "9fbe961d35e14e9391158c2d644f199aad934a25",
        summary: "feat: apply secure channel to online-onprem",
        author: "Jordan Lee",
        timestamp: "2023-07-31T02:10:00.000Z",
      },
      {
        changeId: "08113e4943f9",
        commitId: "08113e4943f9ecf26f3f29ce3f53242da27f8eed",
        summary: "test: make integration tests executable",
        author: "Avery Clark",
        timestamp: "2022-08-04T06:20:00.000Z",
      },
      {
        changeId: "2912fd10ad2b",
        commitId: "2912fd10ad2b8d32804f02219f2effd4b9a4c68d",
        summary: "fix: correct test fixture permissions",
        author: "Jordan Lee",
        timestamp: "2022-08-04T05:15:00.000Z",
      },
      {
        changeId: "d6fa44b2fa1a",
        commitId: "d6fa44b2fa1a632ee764726d9f0d98c3e12345a6",
        summary: "feat: initialize repository cockpit",
        author: "Avery Clark",
        timestamp: "2022-01-04T01:00:00.000Z",
      },
    ];
    const selectedHistoryIndex = completeHistory.findIndex(
      (entry) => entry.commitId === request.commitId,
    );
    const history = completeHistory.slice(Math.max(0, selectedHistoryIndex));
    await new Promise((resolve) => window.setTimeout(resolve, 90));
    return {
      repositoryId: request.repositoryId,
      changeId: request.changeId,
      commitId: request.commitId,
      path: request.path,
      history,
      lines: content.map((line, index) => {
        const source = index >= Math.max(1, content.length - 4) ? history[0] : history.at(-1)!;
        return {
          lineNumber: index + 1,
          originalLineNumber: index + 1,
          firstLineInHunk:
            index === 0 ||
            (index === Math.max(1, content.length - 4) && source.commitId === history[0].commitId),
          changeId: source.changeId,
          commitId: source.commitId,
          summary: source.summary,
          author: source.author,
          timestamp: source.timestamp,
          content: `${line}${index < content.length - 1 ? "\n" : ""}`,
        };
      }),
      binary: false,
      truncated: false,
    };
  }

  async loadOperationLog(repositoryId: string): Promise<OperationLogProjection> {
    if (!this.snapshot.registry.repositories.some((repository) => repository.id === repositoryId)) {
      throw { kind: "notFound", message: "Repository is not registered." } satisfies AppError;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 80));
    const now = Date.now();
    const phase = this.historyPhase.get(repositoryId) ?? "normal";
    const current =
      phase === "undone"
        ? {
            id: "a1b2c3d4e5f6",
            description: "undo: restore to operation e2d3c4b5a697",
            startedAt: new Date(now - 10_000).toISOString(),
            snapshot: false,
            current: true,
            undoEligible: true,
          }
        : phase === "redone"
          ? {
              id: "b2c3d4e5f6a7",
              description: "redo: restore to operation f1e2d3c4b5a6",
              startedAt: new Date(now - 10_000).toISOString(),
              snapshot: false,
              current: true,
              undoEligible: true,
            }
          : {
              id: "f1e2d3c4b5a6",
              description: "describe commit fixture",
              startedAt: new Date(now - 60_000).toISOString(),
              snapshot: false,
              current: true,
              undoEligible: true,
            };
    return {
      repositoryId,
      undoTarget: current.id,
      redoTarget: phase === "undone" ? current.id : null,
      operations: [
        current,
        ...(phase === "undone" || phase === "redone"
          ? [
              {
                id: "f1e2d3c4b5a6",
                description: "describe commit fixture",
                startedAt: new Date(now - 60_000).toISOString(),
                snapshot: false,
                current: false,
                undoEligible: false,
              },
            ]
          : []),
        {
          id: "e2d3c4b5a697",
          description: "snapshot working copy",
          startedAt: new Date(now - 4 * 60_000).toISOString(),
          snapshot: true,
          current: false,
          undoEligible: false,
        },
        {
          id: "d3c4b5a69788",
          description: "new empty commit",
          startedAt: new Date(now - 12 * 60_000).toISOString(),
          snapshot: false,
          current: false,
          undoEligible: false,
        },
      ],
    };
  }

  async previewMutation(
    repositoryId: string,
    intent: MutationIntent,
  ): Promise<MutationPreview> {
    const projection =
      this.snapshot.registry.cachedProjections[repositoryId]?.projection;
    const repository = this.snapshot.registry.repositories.find(
      (candidate) => candidate.id === repositoryId,
    );
    if (!projection || !repository) {
      throw {
        kind: "notFound",
        message: "Repository is not registered.",
      } satisfies AppError;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 100));
    const candidates =
      intent.kind === "pruneEmpty"
        ? projection.changes
            .filter(
              (change) =>
                change.empty &&
                !change.workingCopy &&
                (change.workspaceCopies?.length ?? 0) === 0 &&
                !/^0+$/.test(change.commitId) &&
                change.bookmarks.length === 0,
            )
            .map((change) => ({
              changeId: change.changeId,
              commitId: change.commitId,
              summary: change.summary,
            }))
        : [];
    if (intent.kind === "removeWorkspace") {
      const workspace = projection.workspaces.find(
        (candidate) => candidate.name === intent.name,
      );
      if (!workspace || workspace.current || !workspace.empty) {
        throw {
          kind: "invalidInput",
          message:
            "Only a registered, non-current workspace with an empty working copy can be removed.",
        } satisfies AppError;
      }
    }
    const content = mutationPreviewContent(
      intent,
      projection.changes,
      projection.workspaces,
    );
    const token = crypto.randomUUID();
    const preview: MutationPreview = {
      token,
      repositoryId,
      repositoryDisplayName: repository.displayName,
      kind: intent.kind,
      expectedOperationId: "f1e2d3c4b5a697887766554433221100",
      candidates,
      ...content,
    };
    this.mutationPreviews.set(token, { repositoryId, intent, preview });
    return structuredClone(preview);
  }

  async executeMutation(
    request: ExecuteMutationRequest,
  ): Promise<MutationExecution> {
    const stored = this.mutationPreviews.get(request.token);
    if (!stored) {
      throw {
        kind: "stale",
        message: "Mutation preview is missing, expired, or already used.",
      } satisfies AppError;
    }
    if (!request.confirmed) {
      throw {
        kind: "confirmation",
        message: "Confirm the exact mutation preview before execution.",
      } satisfies AppError;
    }
    this.mutationPreviews.delete(request.token);
    const cached = this.snapshot.registry.cachedProjections[stored.repositoryId];
    const removedWorkspaceName =
      stored.intent.kind === "removeWorkspace" ? stored.intent.name : null;
    const removedWorkspaceCommitId = removedWorkspaceName
      ? cached.projection.workspaces.find(
          (workspace) => workspace.name === removedWorkspaceName,
        )?.commitId
      : undefined;
    applyDemoMutation(cached.projection.changes, stored.intent, stored.preview.candidates);
    this.historyPhase.set(
      stored.repositoryId,
      stored.intent.kind === "undo"
        ? "undone"
        : stored.intent.kind === "redo"
          ? "redone"
          : "normal",
    );
    if (stored.intent.kind === "removeWorkspace") {
      const workspaceName = stored.intent.name;
      cached.projection.workspaces = cached.projection.workspaces.filter(
        (workspace) => workspace.name !== workspaceName,
      );
      cached.projection.changes.forEach((change) => {
        change.workspaceCopies = (change.workspaceCopies ?? []).filter(
          (name) => name !== workspaceName,
        );
      });
      if (removedWorkspaceCommitId) {
        const changeIndex = cached.projection.changes.findIndex(
          (change) => change.commitId === removedWorkspaceCommitId,
        );
        if (changeIndex >= 0) cached.projection.changes.splice(changeIndex, 1);
      }
    }
    const now = new Date().toISOString();
    cached.cachedAt = now;
    cached.projection.refreshedAt = now;
    const operationLog = await this.loadOperationLog(stored.repositoryId);
    return {
      previewToken: request.token,
      repositoryId: stored.repositoryId,
      kind: stored.intent.kind,
      previousOperationId: stored.preview.expectedOperationId,
      operationId: "a1b2c3d4e5f607182736455463728190",
      message: `${stored.preview.title} completed`,
      recoveryRequired: false,
      projection: structuredClone(cached.projection),
      operationLog,
    };
  }

  async registerRepository(draft: RepositoryDraft) {
    const repository: RepositoryRecord = {
      id: crypto.randomUUID(),
      displayName: draft.displayName,
      location: draft.location,
      pinned: false,
      lastOpenedAt: new Date().toISOString(),
    };
    this.snapshot.registry.repositories.push(repository);
    this.snapshot.registry.selectedRepository = repository.id;
    this.snapshot.registry.openRepositoryIds.push(repository.id);
    return this.loadRegistry();
  }

  async registerRepositorySource(draft: RepositorySourceDraft) {
    const locationKey = repositoryLocationKey(draft.location);
    let source = this.snapshot.registry.repositorySources.find(
      (source) => repositoryLocationKey(source.location) === locationKey,
    );
    if (source) {
      source.displayName = draft.displayName;
      source.scanDepth = draft.scanDepth;
    } else {
      source = {
        id: crypto.randomUUID(),
        displayName: draft.displayName,
        location: draft.location,
        scanDepth: draft.scanDepth,
      };
      this.snapshot.registry.repositorySources.push(source);
    }
    const existingCatalog = this.snapshot.registry.sourceCatalogs[source.id];
    this.snapshot.registry.sourceCatalogs[source.id] = {
      sourceId: source.id,
      scannedAt: new Date().toISOString(),
      repositories: existingCatalog?.repositories ?? [],
    };
    return this.loadRegistry();
  }

  async scanRepositorySource(sourceId: string) {
    const source = this.snapshot.registry.repositorySources.find(
      (candidate) => candidate.id === sourceId,
    );
    if (!source) {
      throw { kind: "notFound", message: "Repository source is not registered." } satisfies AppError;
    }
    await new Promise((resolve) => window.setTimeout(resolve, 220));
    const existing = this.snapshot.registry.sourceCatalogs[sourceId];
    this.snapshot.registry.sourceCatalogs[sourceId] = {
      sourceId,
      scannedAt: new Date().toISOString(),
      repositories: existing?.repositories ?? [],
    };
    return this.loadRegistry();
  }

  async openDiscoveredRepository(sourceId: string, relativePath: string) {
    const discovered = this.snapshot.registry.sourceCatalogs[sourceId]?.repositories.find(
      (candidate) => candidate.relativePath === relativePath,
    );
    if (!discovered) {
      throw { kind: "notFound", message: "Discovered repository is not available." } satisfies AppError;
    }
    if (repositoryReadiness(discovered) === "gitOnly") {
      throw {
        kind: "invalidInput",
        message: "Set up Jujutsu before opening this Git repository.",
      } satisfies AppError;
    }
    let repository = this.snapshot.registry.repositories.find(
      (candidate) =>
        JSON.stringify(candidate.location) === JSON.stringify(discovered.location),
    );
    if (!repository) {
      repository = {
        id: crypto.randomUUID(),
        displayName: discovered.displayName,
        location: discovered.location,
        pinned: false,
        lastOpenedAt: new Date().toISOString(),
        readiness: discovered.readiness,
      };
      this.snapshot.registry.repositories.push(repository);
    }
    return this.selectRepository(repository.id);
  }

  async initializeRepository(repositoryId: string) {
    const repository = this.snapshot.registry.repositories.find(
      (candidate) => candidate.id === repositoryId,
    );
    if (!repository) {
      throw {
        kind: "notFound",
        message: "Repository is not registered.",
      } satisfies AppError;
    }
    repository.readiness = "ready";
    return this.selectRepository(repositoryId);
  }

  async initializeDiscoveredRepository(
    sourceId: string,
    relativePath: string,
  ) {
    const discovered =
      this.snapshot.registry.sourceCatalogs[sourceId]?.repositories.find(
        (candidate) => candidate.relativePath === relativePath,
      );
    if (!discovered) {
      throw {
        kind: "notFound",
        message: "Discovered repository is not available.",
      } satisfies AppError;
    }
    discovered.readiness = "ready";
    let repository = this.snapshot.registry.repositories.find(
      (candidate) =>
        repositoryLocationKey(candidate.location) ===
        repositoryLocationKey(discovered.location),
    );
    if (!repository) {
      repository = {
        id: crypto.randomUUID(),
        displayName: discovered.displayName,
        location: discovered.location,
        pinned: false,
        lastOpenedAt: null,
        readiness: "ready",
      };
      this.snapshot.registry.repositories.push(repository);
    } else {
      repository.readiness = "ready";
    }
    return this.selectRepository(repository.id);
  }

  async removeRepositorySource(sourceId: string) {
    const previousLength = this.snapshot.registry.repositorySources.length;
    this.snapshot.registry.repositorySources =
      this.snapshot.registry.repositorySources.filter((source) => source.id !== sourceId);
    if (this.snapshot.registry.repositorySources.length === previousLength) {
      throw { kind: "notFound", message: "Repository source is not registered." } satisfies AppError;
    }
    delete this.snapshot.registry.sourceCatalogs[sourceId];
    return this.loadRegistry();
  }

  async removeRepository(repositoryId: string) {
    const index = this.snapshot.registry.repositories.findIndex(
      (repository) => repository.id === repositoryId,
    );
    if (index < 0) {
      throw { kind: "notFound", message: "Repository is not registered." } satisfies AppError;
    }
    this.snapshot.registry.repositories.splice(index, 1);
    delete this.snapshot.registry.cachedProjections[repositoryId];
    const openIndex = this.snapshot.registry.openRepositoryIds.indexOf(repositoryId);
    this.snapshot.registry.openRepositoryIds = this.snapshot.registry.openRepositoryIds.filter(
      (candidate) => candidate !== repositoryId,
    );
    if (this.snapshot.registry.selectedRepository === repositoryId) {
      this.snapshot.registry.selectedRepository =
        this.snapshot.registry.openRepositoryIds[openIndex] ??
        this.snapshot.registry.openRepositoryIds[openIndex - 1] ??
        null;
    }
    return this.loadRegistry();
  }

  async listSshHosts() {
    return ["fixture-host", "staging-fixture"];
  }

  async listRemoteDirectories(_host: string, path: string) {
    const normalized = path === "~/" ? "/fixtures/remote" : path.replace(/\/$/, "") || "/";
    const fixtures: Record<string, string[]> = {
      "/fixtures/remote": ["/fixtures/remote/projects", "/fixtures/remote/sandboxes"],
      "/fixtures/remote/projects": [
        "/fixtures/remote/projects/infra-lab",
        "/fixtures/remote/projects/product-app",
      ],
    };
    const parent =
      normalized === "/"
        ? null
        : normalized.slice(0, normalized.lastIndexOf("/")) || "/";
    return {
      path: normalized,
      parent,
      directories: fixtures[normalized] ?? [],
    };
  }

  async selectRepository(repositoryId: string) {
    const repository = this.snapshot.registry.repositories.find(
      (candidate) => candidate.id === repositoryId,
    );
    if (!repository) {
      throw { kind: "notFound", message: "Repository is not registered." } satisfies AppError;
    }
    if (repositoryReadiness(repository) === "gitOnly") {
      throw {
        kind: "invalidInput",
        message: "Set up Jujutsu before opening this Git repository.",
      } satisfies AppError;
    }
    if (!this.snapshot.registry.openRepositoryIds.includes(repositoryId)) {
      this.snapshot.registry.openRepositoryIds.push(repositoryId);
    }
    this.snapshot.registry.selectedRepository = repositoryId;
    repository.lastOpenedAt = new Date().toISOString();
    return this.loadRegistry();
  }

  async updateOpenRepositories(openRepositoryIds: string[], selectedRepository: string | null) {
    const known = new Set(this.snapshot.registry.repositories.map((repository) => repository.id));
    if (
      new Set(openRepositoryIds).size !== openRepositoryIds.length ||
      openRepositoryIds.some((repositoryId) => !known.has(repositoryId)) ||
      (selectedRepository !== null && !openRepositoryIds.includes(selectedRepository))
    ) {
      throw { kind: "invalidInput", message: "Open repository state is invalid." } satisfies AppError;
    }
    if (
      openRepositoryIds.some((repositoryId) => {
        const repository = this.snapshot.registry.repositories.find(
          (candidate) => candidate.id === repositoryId,
        );
        return repository && repositoryReadiness(repository) === "gitOnly";
      })
    ) {
      throw {
        kind: "invalidInput",
        message: "Set up Jujutsu before opening this Git repository.",
      } satisfies AppError;
    }
    this.snapshot.registry.openRepositoryIds = [...openRepositoryIds];
    this.snapshot.registry.selectedRepository = selectedRepository;
    if (selectedRepository) {
      const selected = this.snapshot.registry.repositories.find(
        (repository) => repository.id === selectedRepository,
      );
      if (selected) selected.lastOpenedAt = new Date().toISOString();
    }
    return this.loadRegistry();
  }

  async setRepositoryPinned(repositoryId: string, pinned: boolean) {
    const repository = this.snapshot.registry.repositories.find(
      (candidate) => candidate.id === repositoryId,
    );
    if (!repository) {
      throw { kind: "notFound", message: "Repository is not registered." } satisfies AppError;
    }
    repository.pinned = pinned;
    return this.loadRegistry();
  }

  async refreshRepository(repositoryId: string, requestId: string, historyRequest?: HistoryRequest) {
    const controller = new AbortController();
    this.active.set(requestId, controller);
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(resolve, 650);
      controller.signal.addEventListener("abort", () => {
        window.clearTimeout(timer);
        reject({ kind: "cancelled", message: "Repository refresh was cancelled." } satisfies AppError);
      });
    }).finally(() => this.active.delete(requestId));
    const repository = this.snapshot.registry.repositories.find((item) => item.id === repositoryId);
    if (repository?.location.kind === "ssh") {
      throw { kind: "driver", message: "SSH repository is disconnected; cached data is still available." } satisfies AppError;
    }
    const cached = this.snapshot.registry.cachedProjections[repositoryId];
    if (!cached) {
      throw { kind: "notFound", message: "Repository projection is missing." } satisfies AppError;
    }
    if (historyRequest) {
      if (cached.projection.history?.operationId !== historyRequest.operationId || cached.projection.changes.length !== historyRequest.loadedCount) {
        throw { kind: "stale", message: "History changed. Retry using the current history view." } satisfies AppError;
      }
      const next = projection(repositoryId, cached.cachedAt, historyRequest.loadedCount + 200).projection;
      cached.projection.changes.push(...next.changes.slice(historyRequest.loadedCount));
      cached.projection.history = next.history;
      return structuredClone(cached);
    }
    const refreshedAt = new Date().toISOString();
    cached.cachedAt = refreshedAt;
    cached.projection.refreshedAt = refreshedAt;
    return structuredClone(cached);
  }

  async cancelRefresh(requestId: string) {
    const active = this.active.get(requestId);
    active?.abort();
    return Boolean(active);
  }

  async previewRepositoryHandoff(repositoryId: string, target: HandoffTarget) {
    const repository = this.repository(repositoryId);
    return {
      repositoryDisplayName: repository.displayName,
      target,
      actionLabel: target === "editor" ? "Open in VS Code" : "Open terminal",
    } as const;
  }

  async launchRepositoryHandoff(repositoryId: string, target: HandoffTarget) {
    return this.previewRepositoryHandoff(repositoryId, target);
  }

  async launchFileHandoff(
    repositoryId: string,
    path: string,
    target: FileHandoffTarget,
  ) {
    const repository = this.repository(repositoryId);
    if (target === "reveal" && repository.location.kind !== "local") {
      throw {
        kind: "invalidInput",
        message: "Show in Finder is available only for local repositories",
      } satisfies AppError;
    }
    return {
      repositoryDisplayName: repository.displayName,
      filePath: path,
      target,
      actionLabel: target === "editor" ? "Open in VS Code" : "Show in Finder",
    } as const;
  }

  private repository(repositoryId: string) {
    const repository = this.snapshot.registry.repositories.find(
      (candidate) => candidate.id === repositoryId,
    );
    if (!repository) {
      throw { kind: "notFound", message: "Repository is not registered." } satisfies AppError;
    }
    return repository;
  }
}

function mutationPreviewContent(
  intent: MutationIntent,
  changes: ChangeRow[],
  workspaces: WorkspaceRow[],
): Omit<
  MutationPreview,
  | "token"
  | "repositoryId"
  | "repositoryDisplayName"
  | "kind"
  | "expectedOperationId"
  | "candidates"
> {
  const target = (label: string, commitId: string) => ({
    label,
    value: commitId,
    commitId,
  });
  const details: Record<
    MutationIntent["kind"],
    { title: string; effect: string; risk: MutationPreview["risk"] }
  > = {
    new: {
      title: "Create change",
      effect: "Create a new working-copy change on the selected parent.",
      risk: "workingCopy",
    },
    edit: {
      title: "Edit change",
      effect: "Move the working copy to the selected change.",
      risk: "workingCopy",
    },
    describe: {
      title: "Describe change",
      effect: "Replace the full description of the selected change.",
      risk: "workingCopy",
    },
    fetch: {
      title: "Fetch remote",
      effect: "Contact the Git remote and refresh stored remote bookmarks.",
      risk: "network",
    },
    rebase: {
      title: "Rebase change",
      effect: "Rewrite the source change onto the exact destination.",
      risk: "rewrite",
    },
    squash: {
      title: "Squash change",
      effect: "Move the source diff into the selected destination.",
      risk: "rewrite",
    },
    split: {
      title: "Split change",
      effect: "Move the selected paths into a new change.",
      risk: "rewrite",
    },
    abandon: {
      title: "Abandon change",
      effect: "Remove the selected change while preserving descendants.",
      risk: "destructive",
    },
    pruneEmpty: {
      title: "Prune empty changes",
      effect:
        "Abandon only mutable, unreferenced empty changes; current, root, and bookmarked changes stay protected.",
      risk: "destructive",
    },
    removeWorkspace: {
      title: "Remove workspace",
      effect:
        "Abandon its empty working-copy change, unregister the workspace, and permanently delete its directory, including untracked and ignored files.",
      risk: "destructive",
    },
    undo: {
      title: "Undo operation",
      effect: "Undo the exact current repository operation.",
      risk: "recovery",
    },
    redo: {
      title: "Redo operation",
      effect: "Redo the most recently undone repository operation.",
      risk: "recovery",
    },
    bookmarkMove: {
      title: "Move bookmark",
      effect: "Move the local bookmark to the exact selected change.",
      risk: "rewrite",
    },
    push: {
      title: "Push bookmark",
      effect: "Update the remote bookmark using Jujutsu safety checks.",
      risk: "remoteWrite",
    },
  };
  let targets: MutationPreview["targets"] = [];
  switch (intent.kind) {
    case "new":
      targets = intent.parentCommitIds.map((id) => target("Parent", id));
      break;
    case "edit":
    case "describe":
      targets = [target("Change", intent.targetCommitId)];
      break;
    case "fetch":
      targets = [{ label: "Remote", value: intent.remote ?? "Configured default", commitId: null }];
      break;
    case "rebase":
    case "squash":
      targets = [
        target("Source", intent.sourceCommitId),
        target("Destination", intent.destinationCommitId),
      ];
      break;
    case "split":
      targets = [
        target("Source", intent.sourceCommitId),
        ...intent.paths.map((path) => ({ label: "Path", value: path, commitId: null })),
      ];
      break;
    case "abandon":
      targets = intent.targetCommitIds.map((id) => target("Change", id));
      break;
    case "pruneEmpty":
      targets = [];
      break;
    case "removeWorkspace": {
      const workspace = workspaces.find((candidate) => candidate.name === intent.name);
      targets = [
        { label: "Workspace", value: intent.name, commitId: null },
        {
          label: "Directory",
          value: workspace?.root || "Path unavailable",
          commitId: null,
        },
        {
          label: "Working-copy change",
          value: workspace?.commitId || "Unavailable",
          commitId: workspace?.commitId ?? null,
        },
      ];
      break;
    }
    case "undo":
    case "redo":
      targets = [{ label: "Operation", value: intent.operationId, commitId: null }];
      break;
    case "bookmarkMove":
      targets = [
        { label: "Bookmark", value: intent.name, commitId: null },
        target("Destination", intent.targetCommitId),
      ];
      break;
    case "push":
      targets = [
        { label: "Bookmark", value: intent.name, commitId: null },
        { label: "Remote", value: intent.remote, commitId: null },
      ];
      break;
  }
  return {
    ...details[intent.kind],
    title:
      intent.kind === "push"
        ? `Push ${intent.name} to ${intent.remote}`
        : details[intent.kind].title,
    targets,
  };
}

function applyDemoMutation(
  changes: ChangeRow[],
  intent: MutationIntent,
  candidates: MutationPreview["candidates"],
) {
  const find = (commitId: string) =>
    changes.find((candidate) => candidate.commitId === commitId);
  switch (intent.kind) {
    case "edit":
      changes.forEach((item) => {
        item.workingCopy = item.commitId === intent.targetCommitId;
      });
      break;
    case "describe": {
      const selected = find(intent.targetCommitId);
      if (selected) {
        selected.description = intent.message;
        selected.summary = intent.message.split("\n")[0] || "(no description)";
      }
      break;
    }
    case "rebase": {
      const source = find(intent.sourceCommitId);
      const destination = find(intent.destinationCommitId);
      if (source && destination) {
        source.parents = [destination.changeId];
        source.parentCommitIds = [destination.commitId];
      }
      break;
    }
    case "squash":
    case "abandon": {
      const removed =
        intent.kind === "squash"
          ? new Set([intent.sourceCommitId])
          : new Set(intent.targetCommitIds);
      for (let index = changes.length - 1; index >= 0; index -= 1) {
        if (removed.has(changes[index].commitId)) changes.splice(index, 1);
      }
      break;
    }
    case "pruneEmpty": {
      const removed = new Set(candidates.map((candidate) => candidate.commitId));
      for (let index = changes.length - 1; index >= 0; index -= 1) {
        if (removed.has(changes[index].commitId)) changes.splice(index, 1);
      }
      break;
    }
    case "removeWorkspace":
      break;
    case "bookmarkMove": {
      changes.forEach((item) => {
        item.bookmarks = item.bookmarks.filter(
          (bookmark) => bookmark.remote !== null || bookmark.name !== intent.name,
        );
      });
      find(intent.targetCommitId)?.bookmarks.push({ name: intent.name, remote: null });
      break;
    }
    case "push": {
      const local = changes.find((item) =>
        item.bookmarks.some(
          (bookmark) => bookmark.name === intent.name && bookmark.remote === null,
        ),
      );
      if (
        local &&
        !local.bookmarks.some(
          (bookmark) =>
            bookmark.name === intent.name && bookmark.remote === intent.remote,
        )
      ) {
        local.bookmarks.push({ name: intent.name, remote: intent.remote });
      }
      break;
    }
    case "new":
    case "fetch":
    case "split":
    case "undo":
    case "redo":
      break;
  }
}
