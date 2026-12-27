import { contextBridge, ipcRenderer } from "electron";
import {
  BookConfig,
  BookEntry,
  ChapterData,
  ChapterMeta,
  ExportIndividualRequest,
  ExportRequest,
  SaveAssetResult,
  ThemeName,
  UiPreferences,
  UpdateCheckResult,
  WorkspaceConfig,
} from "./types";

const mbvApi = {
  // Workspace & Multi-Folder Books
  getAssetBaseUrl: (): Promise<string> => ipcRenderer.invoke("mbv:getAssetBaseUrl"),
  getWorkspace: (): Promise<WorkspaceConfig> => ipcRenderer.invoke("mbv:getWorkspace"),
  consumePendingOpen: (): Promise<{ bookId: string | null; relPath: string | null; workspace: WorkspaceConfig } | null> =>
    ipcRenderer.invoke("mbv:consumePendingOpen"),
  onOpenTarget: (
    callback: (payload: { bookId: string | null; relPath: string | null; workspace: WorkspaceConfig }) => void
  ): (() => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      payload: { bookId: string | null; relPath: string | null; workspace: WorkspaceConfig }
    ) => callback(payload);
    ipcRenderer.on("mbv:openTarget", listener);
    return () => ipcRenderer.removeListener("mbv:openTarget", listener);
  },
  pickFolder: (): Promise<string | null> => ipcRenderer.invoke("mbv:pickFolder"),
  pickFolders: (): Promise<string[]> => ipcRenderer.invoke("mbv:pickFolders"),
  openFiles: (): Promise<{ bookId: string | null; relPath: string | null; workspace: WorkspaceConfig } | null> =>
    ipcRenderer.invoke("mbv:openFiles"),
  importFilesToBook: (bookId: string): Promise<string[]> => ipcRenderer.invoke("mbv:importFilesToBook", bookId),
  saveChapterAs: (defaultName: string, content: string): Promise<{ saved: boolean; filePath?: string }> =>
    ipcRenderer.invoke("mbv:saveChapterAs", defaultName, content),
  addBook: (folderPath: string, name?: string): Promise<{ book: BookEntry; workspace: WorkspaceConfig }> =>
    ipcRenderer.invoke("mbv:addBook", folderPath, name),
  addBooks: (folderPaths: string[]): Promise<WorkspaceConfig> =>
    ipcRenderer.invoke("mbv:addBooks", folderPaths),
  removeBook: (bookId: string): Promise<WorkspaceConfig> => ipcRenderer.invoke("mbv:removeBook", bookId),
  renameBook: (bookId: string, newName: string): Promise<WorkspaceConfig> =>
    ipcRenderer.invoke("mbv:renameBook", bookId, newName),
  setActiveBook: (bookId: string | null): Promise<void> => ipcRenderer.invoke("mbv:setActiveBook", bookId),
  setTheme: (theme: ThemeName): Promise<void> => ipcRenderer.invoke("mbv:setTheme", theme),
  setUiPreferences: (prefs: Partial<UiPreferences>): Promise<WorkspaceConfig> =>
    ipcRenderer.invoke("mbv:setUiPreferences", prefs),

  // Book Config & Chapters
  getBookConfig: (bookId: string): Promise<BookConfig> => ipcRenderer.invoke("mbv:getBookConfig", bookId),
  saveBookConfig: (bookId: string, partial: Partial<BookConfig>): Promise<BookConfig> =>
    ipcRenderer.invoke("mbv:saveBookConfig", bookId, partial),
  listChapters: (bookId: string): Promise<ChapterMeta[]> => ipcRenderer.invoke("mbv:listChapters", bookId),
  readChapter: (bookId: string, relPath: string): Promise<ChapterData> =>
    ipcRenderer.invoke("mbv:readChapter", bookId, relPath),
  saveChapter: (bookId: string, relPath: string, content: string): Promise<{ savedAt: string; sizeBytes: number }> =>
    ipcRenderer.invoke("mbv:saveChapter", bookId, relPath, content),
  createChapter: (bookId: string, relPath: string, content?: string): Promise<ChapterData> =>
    ipcRenderer.invoke("mbv:createChapter", bookId, relPath, content),
  renameChapter: (bookId: string, oldRelPath: string, newRelPath: string): Promise<ChapterData> =>
    ipcRenderer.invoke("mbv:renameChapter", bookId, oldRelPath, newRelPath),
  duplicateChapter: (bookId: string, relPath: string): Promise<ChapterData> =>
    ipcRenderer.invoke("mbv:duplicateChapter", bookId, relPath),
  deleteChapter: (bookId: string, relPath: string): Promise<boolean> =>
    ipcRenderer.invoke("mbv:deleteChapter", bookId, relPath),
  removeChapterFromWorkspace: (bookId: string, relPath: string): Promise<boolean> =>
    ipcRenderer.invoke("mbv:removeChapterFromWorkspace", bookId, relPath),
  reorderChapters: (bookId: string, order: string[]): Promise<void> =>
    ipcRenderer.invoke("mbv:reorderChapters", bookId, order),
  revealPath: (bookId: string, relPath?: string): Promise<void> =>
    ipcRenderer.invoke("mbv:revealPath", bookId, relPath),

  // App Updater
  checkForUpdate: (): Promise<UpdateCheckResult> => ipcRenderer.invoke("mbv:checkForUpdate"),
  setUpdatePaths: (releaseDir?: string, sourceProjectDir?: string): Promise<UpdateCheckResult> =>
    ipcRenderer.invoke("mbv:setUpdatePaths", releaseDir, sourceProjectDir),
  pickUpdateInstaller: (): Promise<string | null> => ipcRenderer.invoke("mbv:pickUpdateInstaller"),
  installUpdate: (installerPath: string): Promise<boolean> => ipcRenderer.invoke("mbv:installUpdate", installerPath),
  rebuildUpdateExe: (bumpVersion = true): Promise<{ check: UpdateCheckResult; log: string }> =>
    ipcRenderer.invoke("mbv:rebuildUpdateExe", bumpVersion),

  // Native Menu Events & Window Commands
  windowCommand: (cmd: "zoomIn" | "zoomOut" | "resetZoom" | "toggleDevTools" | "quit"): Promise<void> =>
    ipcRenderer.invoke("mbv:windowCommand", cmd),
  onMenuAction: (callback: (action: string) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, action: string) => callback(action);
    ipcRenderer.on("mbv:menuAction", listener);
    return () => ipcRenderer.removeListener("mbv:menuAction", listener);
  },

  // Assets (Images & Excalidraw)
  saveAsset: (bookId: string, filename: string, bytes: Uint8Array, overwrite = false): Promise<SaveAssetResult> =>
    ipcRenderer.invoke("mbv:saveAsset", bookId, filename, bytes, overwrite),
  readAssetText: (bookId: string, relPath: string): Promise<string> =>
    ipcRenderer.invoke("mbv:readAssetText", bookId, relPath),

  // Exports
  exportBook: (req: ExportRequest): Promise<{ saved: boolean; filePath?: string }> =>
    ipcRenderer.invoke("mbv:exportBook", req),
  exportIndividualChapters: (
    req: ExportIndividualRequest
  ): Promise<{ saved: boolean; outputDir?: string; count?: number }> =>
    ipcRenderer.invoke("mbv:exportIndividualChapters", req),
  pickExportFolder: (): Promise<string | null> => ipcRenderer.invoke("mbv:pickExportFolder"),
  saveBinaryToDir: (dirPath: string, filename: string, bytes: Uint8Array): Promise<void> =>
    ipcRenderer.invoke("mbv:saveBinaryToDir", dirPath, filename, bytes),
  saveBinaryFile: (
    defaultFilename: string,
    filterName: string,
    extensions: string[],
    bytes: Uint8Array
  ): Promise<{ saved: boolean; filePath?: string }> =>
    ipcRenderer.invoke("mbv:saveBinaryFile", defaultFilename, filterName, extensions, bytes),
};

contextBridge.exposeInMainWorld("mbvApi", mbvApi);

export type MbvApi = typeof mbvApi;
