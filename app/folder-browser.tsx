import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, FolderOpen, Plus, Upload, X } from "lucide-react";
import { useWorkspace, FilePreview } from "./operations";
import { addAsset, saveRecord } from "../lib/preview-store";
import { assetTree, libraries } from "../lib/asset-tree";
import { canAccessAsset } from "../lib/chat-media";

// One folder window for the whole suite. "files" picks files, "folder" picks a
// place to keep something. Both open inside a dealership's own folder.
export default function FolderBrowser({
  start = "",
  mode = "files",
  title,
  action,
  note = "",
  taken = [],
  onDone,
  onClose,
}: any) {
  const s = useWorkspace(),
    tree = useMemo(() => assetTree(s.records), [s.records]),
    [at, setAt] = useState(start),
    [picked, setPicked] = useState<string[]>([]),
    [q, setQ] = useState(""),
    [naming, setNaming] = useState(false),
    [name, setName] = useState(""),
    [busy, setBusy] = useState(""),
    [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null),
    panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const before = panel.current?.ownerDocument.activeElement as HTMLElement;
    return () => before?.focus?.();
  }, []);
  // Opening a folder removes the row that had focus, so take it back each time.
  useEffect(() => panel.current?.focus(), [at]);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const doc = panel.current!.ownerDocument;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      close.current();
    };
    doc.addEventListener("keydown", key, true);
    return () => doc.removeEventListener("keydown", key, true);
  }, []);
  const find = q.trim().toLowerCase();
  const folders = find ? [] : at ? tree.foldersIn(at) : libraries;
  const files = find
    ? s.records
        .filter(
          (a: any) =>
            a.kind === "asset" &&
            !a.archived &&
            !a.chatUploadPending &&
            canAccessAsset(a, s) &&
            (a.title + " " + (a.originalName || "")).toLowerCase().includes(find),
        )
        .slice(0, 60)
    : at
      ? tree.filesIn(at, s)
      : [];
  function go(id: string) {
    setAt(id);
    setQ("");
    setNaming(false);
    setError("");
  }
  function create() {
    if (!name.trim()) return;
    try {
      const id = saveRecord({
        kind: "folder",
        title: name.trim(),
        folder: at,
        dealership: tree.dealershipOf(at),
        status: "Active",
      });
      setName("");
      go(id);
    } catch (e: any) {
      setError(e.message);
    }
  }
  async function upload(list: FileList | null) {
    const added = Array.from(list || []);
    if (!added.length) return;
    setError("");
    try {
      for (const [i, f] of added.entries()) {
        setBusy(`Uploading ${i + 1} of ${added.length}…`);
        const id = await addAsset(f, {
          folder: at,
          dealership: tree.dealershipOf(at),
        });
        setPicked((v) => [...v, id]);
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  }
  return (
    <div
      className="overlay folder-window-overlay"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <section
        ref={panel}
        tabIndex={-1}
        className="modal folder-window"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header>
          <h2>{title}</h2>
          <button type="button" className="icon" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </header>
        {mode === "files" && (
          <input
            className="folder-window-search"
            aria-label="Search all files"
            placeholder="Search all files…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
          />
        )}
        <nav className="folder-path" aria-label="Folder path">
          <button type="button" onClick={() => go("")}>
            All
          </button>
          {tree.chain(at).map((c: any) => (
            <span key={c.id}>
              <ChevronRight size={13} aria-hidden="true" />
              <button type="button" onClick={() => go(c.id)}>
                {c.title}
              </button>
            </span>
          ))}
        </nav>
        {at && (
          <div className="folder-window-tools">
            <button type="button" onClick={() => setNaming(!naming)}>
              <Plus size={16} /> New folder
            </button>
            {mode === "files" && (
              <button
                type="button"
                disabled={!!busy}
                onClick={() => input.current?.click()}
              >
                <Upload size={16} /> {busy || "Upload"}
              </button>
            )}
            <input
              ref={input}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                void upload(e.target.files);
                e.target.value = "";
              }}
            />
          </div>
        )}
        {naming && (
          <div className="folder-window-name">
            <input
              autoFocus
              aria-label="New folder name"
              placeholder="Folder name"
              maxLength={150}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                create();
              }}
            />
            <button type="button" disabled={!name.trim()} onClick={create}>
              Create
            </button>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="folder-window-list">
          {folders.map((f: any) => (
            <button
              type="button"
              className="folder-row"
              key={f.id}
              onClick={() => go(f.id)}
            >
              <FolderOpen size={20} />
              <span>{f.title}</span>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          ))}
          {mode === "files" &&
            files.map((a: any) => {
              const already = taken.includes(a.id);
              return (
                <label className="folder-row" key={a.id}>
                  <input
                    type="checkbox"
                    disabled={already}
                    checked={already || picked.includes(a.id)}
                    onChange={() =>
                      setPicked((v) =>
                        v.includes(a.id)
                          ? v.filter((x) => x !== a.id)
                          : [...v, a.id],
                      )
                    }
                  />
                  <span className="folder-row-thumb" aria-hidden="true">
                    {/^image\//.test(a.type || "") ? (
                      <FilePreview id={a.id} type={a.type} controls={false} />
                    ) : (
                      /^(video|audio)\//.test(a.type || "")
                        ? a.type.split("/")[0]
                        : (a.originalName || a.title).split(".").pop().slice(0, 4).toUpperCase()
                    )}
                  </span>
                  <span>{a.title}</span>
                  {already && <small>Added</small>}
                </label>
              );
            })}
          {find && !files.length && (
            <p className="folder-window-empty">No files match.</p>
          )}
          {at && !find && !folders.length && (mode === "folder" || !files.length) && (
            <p className="folder-window-empty">
              {mode === "folder"
                ? "No folders in here yet. Save it here, or make a new folder."
                : "Nothing in here yet. Upload files or make a new folder."}
            </p>
          )}
        </div>
        {note && <small className="folder-window-note">{note}</small>}
        <footer>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="primary"
            disabled={!!busy || (mode === "files" ? !picked.length : !at)}
            onClick={() => onDone(mode === "files" ? picked : at)}
          >
            {action}
            {mode === "files" && picked.length ? ` (${picked.length})` : ""}
          </button>
        </footer>
      </section>
    </div>
  );
}
