import type {
  MutationIntent,
  MutationPreview,
  ChangeRow,
  WorkspaceRow,
} from "../types";

export function mutationPreviewContent(
  intent: MutationIntent,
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

export function applyMutation(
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
