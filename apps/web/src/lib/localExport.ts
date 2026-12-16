/**
 * Optional browser-local export. Only text is written to a folder explicitly
 * selected by the user. No absolute path is requested, retained or sent to API.
 * Supported in Chromium/Edge on localhost and secure HTTPS contexts.
 */
export type LocalWritable = {
  write: (contents: string | Blob) => Promise<void>;
  close: () => Promise<void>;
};
export type LocalDirectory = {
  readonly name: string;
  getFileHandle: (name: string, options: {create: true}) =>
    Promise<{createWritable: () => Promise<LocalWritable>}>;
};
type PickerWindow = Window & {showDirectoryPicker?: () => Promise<LocalDirectory>};

export const supportsLocalFolder = (): boolean =>
  typeof (window as PickerWindow).showDirectoryPicker === "function";

export async function selectLocalFolder(): Promise<LocalDirectory> {
  const pick = (window as PickerWindow).showDirectoryPicker;
  if (!pick) throw new Error("Este navegador não permite escolher pastas. Use o Edge/Chrome em HTTPS ou localhost.");
  return pick.call(window);
}
export async function writeRawToFolder(directory: LocalDirectory, raw: {
  id: string; title: string; body: string;
}): Promise<string> {
  // Safe plain text filename, stable unique suffix to prevent overwrites.
  const basename = raw.title.normalize("NFC").replace(/[\\/:*?"<>|\x00-\x1F]/g, "-").trim().slice(0, 90) || "transcricao";
  const filename = basename + "-" + raw.id.slice(0, 8) + ".raw.txt";
  const target = await directory.getFileHandle(filename, {create: true});
  const stream = await target.createWritable();
  try { await stream.write(raw.body); }
  finally { await stream.close(); }
  return filename;
}
