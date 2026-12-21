import { useCallback, useEffect, useState } from "react";
import { ArrowUp, Cable, Folder, FolderOpen, Laptop, Server, X } from "lucide-react";
import { open } from "@tauri-apps/plugin-dialog";
import { bridge, isTauriRuntime } from "../bridge";
import type { AppError, RepositoryDraft, RepositorySourceDraft } from "../types";
import { CliSpinner } from "./CliSpinner";

function repositoryNameFromPath(path: string) {
  const normalized = path.replace(/[\\/]+$/, "");
  return normalized.split(/[\\/]/).pop() || "repository";
}

const dialogOptions = {
  repository: {
    titleId: "add-title",
    pickerTitle: "Choose a local Git or Jujutsu repository",
    locationLabel: "Repository location type",
    pathLabel: "Repository path",
    pathPlaceholder: "~/projects/repository",
    submitLabel: "Add repository",
    remoteTitleId: "remote-folder-title",
    remoteTitle: "Open remote folder",
    loadingLabel: "Connecting and reading folders…",
    chooseLabel: "Use this folder",
  },
  source: {
    titleId: "add-source-title",
    pickerTitle: "Choose a folder containing Git or Jujutsu repositories",
    locationLabel: "Repository source location type",
    pathLabel: "Source folder",
    pathPlaceholder: "~/code/src",
    submitLabel: "Add and scan",
    remoteTitleId: "source-folder-title",
    remoteTitle: "Choose source folder",
    loadingLabel: "Reading folders…",
    chooseLabel: "Choose folder",
  },
};

type AddRepositoryProps = { onClose: () => void } & (
  | { mode: "repository"; onSubmit: (draft: RepositoryDraft) => Promise<void> }
  | { mode: "source"; onSubmit: (draft: RepositorySourceDraft) => Promise<void> }
);

export function AddRepositoryDialog(props: AddRepositoryProps) {
  const { onClose, mode } = props;
  const isSource = mode === "source";
  const options = dialogOptions[mode];
  const [kind, setKind] = useState<"local" | "ssh">("local");
  const [displayName, setDisplayName] = useState("");
  const [localPath, setLocalPath] = useState("");
  const [remotePath, setRemotePath] = useState("");
  const [host, setHost] = useState("");
  const [hosts, setHosts] = useState<string[]>([]);
  const [hostsLoading, setHostsLoading] = useState(true);
  const [hostsError, setHostsError] = useState<string | null>(null);
  const [scanDepth, setScanDepth] = useState(3);
  const [nameEdited, setNameEdited] = useState(false);
  const [browsingLocal, setBrowsingLocal] = useState(false);
  const [browsingRemote, setBrowsingRemote] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let current = true;
    bridge
      .listSshHosts()
      .then((aliases) => {
        if (!current) return;
        setHosts(aliases);
        setHost((selected) => selected || aliases[0] || "");
      })
      .catch((hostError: AppError) => {
        if (current) setHostsError(hostError.message);
      })
      .finally(() => {
        if (current) setHostsLoading(false);
      });
    return () => {
      current = false;
    };
  }, []);

  function suggestName(selectedPath: string, selectedHost = host) {
    if (nameEdited) return;
    if (!isSource) {
      setDisplayName(repositoryNameFromPath(selectedPath));
      return;
    }
    const folder = selectedPath.replace(/\/+$/, "").split("/").pop() || "Repositories";
    setDisplayName(kind === "ssh" && selectedHost ? `${selectedHost} · ${folder}` : folder);
  }

  async function browseLocal() {
    setBrowsingLocal(true);
    setError(null);
    try {
      const selectedPath =
        import.meta.env.DEV && !isTauriRuntime
          ? isSource ? "/fixtures" : "/fixtures/example-repository"
          : await open({
              directory: true,
              multiple: false,
              title: options.pickerTitle,
            });
      if (!selectedPath || Array.isArray(selectedPath)) return;
      setLocalPath(selectedPath);
      suggestName(selectedPath);
    } catch (browseError) {
      setError(
        typeof browseError === "object" && browseError && "message" in browseError
          ? String(browseError.message)
          : "The local folder could not be opened.",
      );
    } finally {
      setBrowsingLocal(false);
    }
  }

  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const location =
      kind === "local"
        ? { kind, path: localPath }
        : { kind, host, path: remotePath };
    try {
      if (props.mode === "source") {
        await props.onSubmit({ displayName, location, scanDepth });
      } else {
        await props.onSubmit({ displayName, location });
      }
    } catch (submitError) {
      setError((submitError as AppError).message);
      setSaving(false);
    }
  }

  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={onClose}>
      <form
        className={isSource ? "repository-dialog source-dialog" : "repository-dialog"}
        aria-labelledby={options.titleId}
        onSubmit={submit}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header>
          {isSource ? (
            <div>
              <h2 id={options.titleId}>Add repository source</h2>
              <p>
                Scan one local or SSH folder and keep its Git and Jujutsu
                repositories in a tree.
              </p>
            </div>
          ) : (
            <h2 id={options.titleId}>Add repository</h2>
          )}
          <button type="button" aria-label="Close dialog" onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </header>
        <div className="transport-toggle" aria-label={options.locationLabel}>
          <button
            type="button"
            className={kind === "local" ? "selected" : ""}
            onClick={() => setKind("local")}
          >
            <Laptop aria-hidden="true" /> Local
          </button>
          <button
            type="button"
            className={kind === "ssh" ? "selected" : ""}
            onClick={() => setKind("ssh")}
          >
            <Server aria-hidden="true" /> SSH
          </button>
        </div>
        <label>
          Display name
          <input
            autoFocus
            value={displayName}
            onChange={(event) => {
              setDisplayName(event.target.value);
              setNameEdited(true);
            }}
            placeholder={
              isSource ? (kind === "local" ? "Local projects" : "Dev box projects") : "my-repository"
            }
            required
            maxLength={80}
          />
        </label>
        {kind === "ssh" && (
          <label>
            OpenSSH host alias
            <select
              value={host}
              onChange={(event) => {
                setHost(event.target.value);
                if (isSource && remotePath) suggestName(remotePath, event.target.value);
              }}
              required
              disabled={hostsLoading || hosts.length === 0}
            >
              {hostsLoading && <option value="">Reading OpenSSH config…</option>}
              {!hostsLoading && hosts.length === 0 && (
                <option value="">No explicit host aliases found</option>
              )}
              {hosts.map((alias) => (
                <option value={alias} key={alias}>
                  {alias}
                </option>
              ))}
            </select>
            <span className="field-hint">
              {hostsError ?? "Aliases come from your machine-local OpenSSH config."}
            </span>
          </label>
        )}
        <label>
          {options.pathLabel}
          <span className="path-input">
            <input
              value={kind === "local" ? localPath : remotePath}
              onChange={(event) =>
                kind === "local"
                  ? setLocalPath(event.target.value)
                  : setRemotePath(event.target.value)
              }
              placeholder={options.pathPlaceholder}
              required
            />
            <button
              type="button"
              aria-label={kind === "local" ? "Browse local folders" : "Browse folders over SSH"}
              title={kind === "local" ? "Browse local folders" : "Browse folders over SSH"}
              onClick={() =>
                kind === "local" ? void browseLocal() : setBrowsingRemote(true)
              }
              disabled={kind === "local" ? browsingLocal : !host}
            >
              {kind === "local" ? <FolderOpen aria-hidden="true" /> : <Cable aria-hidden="true" />}
            </button>
          </span>
          {!isSource && (
            <span className="field-hint">
              {kind === "local"
                ? "Use an absolute path or a path starting with ~/"
                : "Use an absolute remote path or a path starting with ~/"}
            </span>
          )}
        </label>
        {isSource && (
          <label>
            Scan depth
            <select value={scanDepth} onChange={(event) => setScanDepth(Number(event.target.value))}>
              {[1, 2, 3, 4, 5, 6].map((depth) => (
                <option value={depth} key={depth}>
                  {depth} folder {depth === 1 ? "level" : "levels"}
                </option>
              ))}
            </select>
            <span className="field-hint">
              Scanning stops inside a repository and skips hidden and generated folders.
            </span>
          </label>
        )}
        {error && <p className="dialog-error">{error}</p>}
        <footer>
          <button type="button" className="secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" disabled={saving}>
            {saving ? (
              <span className="button-activity">
                <CliSpinner /> Adding…
              </span>
            ) : (
              options.submitLabel
            )}
          </button>
        </footer>
      </form>
      {browsingRemote && (
        <RemoteFolderDialog
          mode={mode}
          host={host}
          initialPath={remotePath || "~/"}
          onClose={() => setBrowsingRemote(false)}
          onChoose={(selectedPath) => {
            setRemotePath(selectedPath);
            suggestName(selectedPath);
            setBrowsingRemote(false);
          }}
        />
      )}
    </div>
  );
}

function RemoteFolderDialog({
  mode,
  host,
  initialPath,
  onClose,
  onChoose,
}: {
  mode: AddRepositoryProps["mode"];
  host: string;
  initialPath: string;
  onClose: () => void;
  onChoose: (path: string) => void;
}) {
  const [pathInput, setPathInput] = useState(initialPath);
  const [listing, setListing] = useState<Awaited<
    ReturnType<typeof bridge.listRemoteDirectories>
  > | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const navigate = useCallback(
    async (path: string) => {
      setLoading(true);
      setError(null);
      try {
        const next = await bridge.listRemoteDirectories(host, path);
        setListing(next);
        setPathInput(next.path);
      } catch (navigationError) {
        setError((navigationError as AppError).message);
      } finally {
        setLoading(false);
      }
    },
    [host],
  );

  useEffect(() => {
    void navigate(initialPath);
  }, [initialPath, navigate]);

  const isSource = mode === "source";
  const options = dialogOptions[mode];
  // 소스는 입력한 경로를, 단일 저장소는 탐색이 끝난 경로만 선택한다.
  const selectedPath = isSource ? pathInput : listing?.path;

  return (
    <div
      className="dialog-backdrop remote-browser-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        event.stopPropagation();
        onClose();
      }}
    >
      <section
        className="remote-folder-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={options.remoteTitleId}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <h2 id={options.remoteTitleId}>{options.remoteTitle}</h2>
            <span><Server aria-hidden="true" /> {host}</span>
          </div>
          <button type="button" aria-label="Close remote folder browser" onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </header>
        <form
          className="remote-path-bar"
          onSubmit={(event) => {
            event.preventDefault();
            void navigate(pathInput);
          }}
        >
          <input
            aria-label="Remote path"
            value={pathInput}
            onChange={(event) => setPathInput(event.target.value)}
          />
          <button type="submit" disabled={loading}>Go</button>
        </form>
        <div className="remote-folder-list" aria-busy={loading}>
          {listing?.parent && (
            <button
              type="button"
              onClick={() => listing.parent && void navigate(listing.parent)}
            >
              {isSource ? <FolderOpen aria-hidden="true" /> : <ArrowUp aria-hidden="true" />}
              <span>..</span>
            </button>
          )}
          {listing?.directories.map((directory) => (
            <button
              type="button"
              key={directory}
              onClick={() => isSource ? setPathInput(directory) : void navigate(directory)}
              onDoubleClick={isSource ? () => void navigate(directory) : undefined}
            >
              {isSource ? <FolderOpen aria-hidden="true" /> : <Folder aria-hidden="true" />}
              <span>{repositoryNameFromPath(directory)}</span>
            </button>
          ))}
          {loading && (
            <p className="activity-copy">
              <CliSpinner />
              <span>{options.loadingLabel}</span>
            </p>
          )}
          {!isSource && !loading && listing && listing.directories.length === 0 && <p>No child folders.</p>}
          {error && <p className="dialog-error">{error}</p>}
        </div>
        <footer>
          <span className="remote-current-path" title={selectedPath ?? pathInput}>
            {selectedPath ?? pathInput}
          </span>
          <button type="button" className="secondary" onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="primary"
            onClick={() => selectedPath && onChoose(selectedPath)}
            disabled={!selectedPath || loading}
          >
            {options.chooseLabel}
          </button>
        </footer>
      </section>
    </div>
  );
}
