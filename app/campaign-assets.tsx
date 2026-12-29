import { useMemo, useRef, useState } from "react";
import { FolderOpen, Upload, X } from "lucide-react";
import { useWorkspace, FilePreview } from "./operations";
import FolderBrowser from "./folder-browser";
import { addAsset, getState, mutate, saveRecord } from "../lib/preview-store";
import { assetTree, rootFor } from "../lib/asset-tree";
import { canAccessAsset } from "../lib/chat-media";

// Files a campaign uses: whatever is in its own folder, plus files picked from
// a dealership folder. Picking links the original. It never moves or copies it.
export default function CampaignAssets({ campaign, canEdit }: any) {
  const s = useWorkspace(),
    tree = useMemo(() => assetTree(s.records), [s.records]),
    [open, setOpen] = useState(false),
    [busy, setBusy] = useState(""),
    [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const folderId = "campaign-folder-" + campaign.id;
  const linked = (a: any) =>
    a.project === campaign.id ||
    a.associations?.some((x: any) => x.id === campaign.id);
  const own = (a: any) => tree.isInside(tree.parentOf(a), folderId);
  const files = s.records.filter(
    (a: any) =>
      a.kind === "asset" &&
      !a.archived &&
      canAccessAsset(a, s) &&
      (linked(a) || own(a)),
  );
  function link(ids: string[]) {
    try {
      mutate((st) => {
        for (const a of st.records) {
          if (!ids.includes(a.id)) continue;
          a.associations ||= [];
          if (!a.associations.some((x: any) => x.id === campaign.id))
            a.associations.push({
              id: campaign.id,
              kind: campaign.kind,
              label: campaign.title,
            });
          a.updated = new Date().toISOString();
        }
      }, "Added files to " + campaign.title);
      setOpen(false);
    } catch (e: any) {
      setError(e.message);
    }
  }
  function unlink(id: string) {
    try {
      mutate((st) => {
        const a = st.records.find((r: any) => r.id === id);
        a.associations = (a.associations || []).filter(
          (x: any) => x.id !== campaign.id,
        );
        a.updated = new Date().toISOString();
      }, "Removed a file from " + campaign.title);
    } catch (e: any) {
      setError(e.message);
    }
  }
  async function upload(list: FileList | null) {
    const added = Array.from(list || []);
    if (!added.length) return;
    setError("");
    try {
      if (!getState().records.some((r: any) => r.id === folderId))
        saveRecord({
          id: folderId,
          kind: "folder",
          title: campaign.title,
          dealership: campaign.dealership,
          folder: "",
          campaign: campaign.id,
          status: "Active",
        });
      for (const [i, f] of added.entries()) {
        setBusy(`Uploading ${i + 1} of ${added.length}…`);
        await addAsset(f, {
          folder: folderId,
          dealership: campaign.dealership,
        });
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  }
  return (
    <section className="campaign-assets" aria-label={"Assets for " + campaign.title}>
      <div className="sc-form-head">
        <h3>Assets</h3>
        {canEdit && (
          <div className="campaign-assets-tools">
            <button
              type="button"
              disabled={!!busy}
              onClick={() => input.current?.click()}
            >
              <Upload size={16} /> {busy || "Upload"}
            </button>
            <button type="button" className="sc-primary" onClick={() => setOpen(true)}>
              <FolderOpen size={16} /> Add assets
            </button>
          </div>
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
      {error && <p role="alert">{error}</p>}
      {files.length ? (
        <div className="campaign-assets-grid">
          {files.map((a: any) => (
            <figure key={a.id}>
              <FilePreview id={a.id} type={a.type} />
              <figcaption title={a.title}>{a.title}</figcaption>
              {canEdit && linked(a) && !own(a) && a.project !== campaign.id && (
                <button
                  type="button"
                  aria-label={"Remove " + a.title + " from this campaign"}
                  title="Remove from campaign. The file stays in its folder."
                  onClick={() => unlink(a.id)}
                >
                  <X size={14} />
                </button>
              )}
            </figure>
          ))}
        </div>
      ) : (
        <p>No files yet. Upload new ones, or add some from the dealership’s folder.</p>
      )}
      {open && (
        <FolderBrowser
          start={rootFor(campaign.dealership || "")}
          title="Add assets"
          action="Add to campaign"
          taken={files.map((a: any) => a.id)}
          onDone={link}
          onClose={() => setOpen(false)}
        />
      )}
    </section>
  );
}
