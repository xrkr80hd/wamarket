import { locations } from "./preview-store";
import { canAccessAsset } from "./chat-media";

// Every file and folder belongs to one main folder: the group, a dealership or
// Misc. The main folders are virtual: nothing is written for them to exist.
export const GROUP_LIBRARY = "locfolder-group";
// Misc keeps the group dealership value, so no record ever carries a
// dealership name the rest of the app does not know.
export const MISC_LIBRARY = "locfolder-misc";
export const GROUP_NAME = "Walker Automotive Group";
export const libraries = [
  { id: GROUP_LIBRARY, title: GROUP_NAME, dealership: GROUP_NAME },
  ...locations.map(([title], i) => ({
    id: "locfolder-" + i,
    title,
    dealership: title,
  })),
  { id: MISC_LIBRARY, title: "Misc", dealership: GROUP_NAME },
];
export const libraryIds = new Set(libraries.map((l) => l.id));
export const rootFor = (dealership: string) =>
  /^(misc|miscellaneous)$/i.test(dealership || "")
    ? MISC_LIBRARY
    : libraries.find((l) => l.dealership === dealership)?.id || GROUP_LIBRARY;

export function assetTree(records: any[]) {
  const byId = new Map<string, any>();
  for (const r of records) byId.set(r.id, r);
  // Where an item lives, without rewriting old records: its folder if that
  // still exists, otherwise its dealership's main folder, otherwise the group.
  function parentOf(r: any): string {
    if (r.locationRoot || libraryIds.has(r.id)) return "";
    if (
      r.folder &&
      (libraryIds.has(r.folder) || byId.get(r.folder)?.kind === "folder")
    )
      return r.folder;
    return rootFor(r.dealership || "");
  }
  function chain(id: string) {
    const out: any[] = [];
    const seen = new Set<string>();
    let cur = id;
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      const lib = libraries.find((l) => l.id === cur);
      if (lib) {
        out.unshift(lib);
        break;
      }
      const f = byId.get(cur);
      if (!f) break;
      out.unshift(f);
      cur = parentOf(f);
    }
    return out;
  }
  const libraryOf = (id: string) => chain(id)[0]?.id || GROUP_LIBRARY;
  const dealershipOf = (id: string) =>
    libraries.find((l) => l.id === libraryOf(id))?.dealership || GROUP_NAME;
  const isInside = (id: string, ancestor: string) =>
    chain(id).some((c) => c.id === ancestor);
  const foldersIn = (id: string) =>
    records
      .filter(
        (r: any) =>
          r.kind === "folder" &&
          !r.archived &&
          !r.locationRoot &&
          !libraryIds.has(r.id) &&
          parentOf(r) === id,
      )
      .sort((a: any, b: any) => a.title.localeCompare(b.title));
  const filesIn = (id: string, state?: any) =>
    records
      .filter(
        (r: any) =>
          r.kind === "asset" &&
          !r.archived &&
          !r.chatUploadPending &&
          canAccessAsset(r, state) &&
          parentOf(r) === id,
      )
      .sort((a: any, b: any) =>
        String(b.updated || "").localeCompare(String(a.updated || "")),
      );
  return {
    byId,
    parentOf,
    chain,
    libraryOf,
    dealershipOf,
    isInside,
    foldersIn,
    filesIn,
  };
}
