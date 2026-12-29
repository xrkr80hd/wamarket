// Documents the team can keep next to photos, video and audio. Web pages and
// scripts are left out on purpose: files open on this site's own address.
const documents = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  csv: "text/csv",
  txt: "text/plain",
  rtf: "application/rtf",
  zip: "application/zip",
  psd: "image/vnd.adobe.photoshop",
  ai: "application/postscript",
  eps: "application/postscript",
};
const allowed = new Set(Object.values(documents));
export const isDocument = (type) => allowed.has(String(type || ""));
export const canStore = (type) =>
  /^(image|video|audio)\//.test(type || "") || isDocument(type);
// Browsers often leave the type blank or call the same file by another name.
export function fileType(name, type) {
  if (canStore(type)) return type;
  return documents[String(name || "").split(".").pop().toLowerCase()] || type || "";
}
