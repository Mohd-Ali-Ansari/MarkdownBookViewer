import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { app, BrowserWindow, dialog, ipcMain, Menu, protocol, shell } from "electron";
import { AssetService } from "./services/assetService";
import { BookService, resolveSafeBookPath } from "./services/bookService";
import {
  buildStandaloneHtmlDocument,
  exportDocxBuffer,
  exportPdfBatchWithElectron,
  exportPdfWithElectron,
} from "./services/exportService";
import { WorkspaceService } from "./services/workspaceService";
import { BookConfig, ExportIndividualRequest, ExportRequest, ThemeName, UiPreferences, UpdateCheckResult } from "./types";

protocol.registerSchemesAsPrivileged([
  {
    scheme: "mbv-asset",
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
  },
]);

let mainWindow: BrowserWindow | null = null;
let workspaceService: WorkspaceService;
let bookService: BookService;
let assetService: AssetService;
let assetServerUrl = "";
let pendingFileArg: string | null = null;
let pendingOpenTarget: { bookId: string | null; relPath: string | null; workspace: any } | null = null;

function extractOpenTargetArg(argv: string[]): string | null {
  const appRoot = path.resolve(__dirname, "..");
  for (let i = argv.length - 1; i >= 1; i--) {
    const raw = (argv[i] || "").trim().replace(/^"+|"+$/g, "");
    if (!raw || raw.startsWith("-") || raw === ".") continue;
    try {
      const resolved = path.resolve(raw);
      if (resolved === path.resolve(process.execPath) || resolved === appRoot) continue;
      if (!fs.existsSync(resolved)) continue;
      const st = fs.statSync(resolved);
      if (st.isFile() && /\.(md|markdown|mdx|mdown|mkd|txt)$/i.test(resolved)) {
        return resolved;
      }
      if (st.isDirectory()) {
        return resolved;
      }
    } catch {
      // ignore invalid path arg
    }
  }
  return null;
}

function openExternalTarget(targetPath: string, notifyWindow = true): void {
  if (!workspaceService || !fs.existsSync(targetPath)) return;
  const st = fs.statSync(targetPath);
  if (st.isDirectory()) {
    const { book } = workspaceService.addBook(targetPath);
    pendingOpenTarget = { bookId: book.id, relPath: null, workspace: workspaceService.loadWorkspace() };
  } else if (st.isFile()) {
    const parentDir = path.dirname(targetPath);
    const { book } = workspaceService.addBook(parentDir);
    const relPath = path.basename(targetPath);
    const cfg = workspaceService.getBookConfig(book.id);
    if (cfg.excludedChapters?.includes(relPath)) {
      workspaceService.saveBookConfig(book.id, {
        excludedChapters: cfg.excludedChapters.filter((p) => p !== relPath),
      });
    }
    pendingOpenTarget = { bookId: book.id, relPath, workspace: workspaceService.loadWorkspace() };
  }
  if (notifyWindow && pendingOpenTarget && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("mbv:openTarget", pendingOpenTarget);
  }
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", (_event, commandLine) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
    const target = extractOpenTargetArg(commandLine);
    if (target) {
      openExternalTarget(target, true);
    }
  });
}

app.on("open-file", (event, filePath) => {
  event.preventDefault();
  if (workspaceService) {
    openExternalTarget(filePath, true);
  } else {
    pendingFileArg = filePath;
  }
});

function startAssetHttpServer(): Promise<string> {
  return new Promise((resolve) => {
    const mimeMap: Record<string, string> = {
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".gif": "image/gif",
      ".webp": "image/webp",
      ".svg": "image/svg+xml",
      ".excalidraw": "application/json; charset=utf-8",
    };
    const srv = http.createServer((req, res) => {
      try {
        const parsed = new URL(req.url || "/", "http://127.0.0.1");
        if (!parsed.pathname.startsWith("/asset/")) {
          res.writeHead(404);
          res.end("Not Found");
          return;
        }
        const rest = parsed.pathname.slice("/asset/".length);
        const slash = rest.indexOf("/");
        if (slash <= 0) {
          res.writeHead(404);
          res.end("Not Found");
          return;
        }
        const bookId = decodeURIComponent(rest.slice(0, slash));
        const relPath = decodeURIComponent(rest.slice(slash + 1));
        const target = assetService.resolveAssetPath(bookId, relPath);
        const ext = path.extname(target).toLowerCase();
        const data = fs.readFileSync(target);
        res.writeHead(200, {
          "Content-Type": mimeMap[ext] || "application/octet-stream",
          "Content-Length": String(data.length),
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "no-store",
        });
        res.end(data);
      } catch {
        res.writeHead(404);
        res.end("Asset Not Found");
      }
    });
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      if (addr && typeof addr === "object") {
        resolve(`http://127.0.0.1:${addr.port}`);
      } else {
        resolve("");
      }
    });
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: "#121212",
    title: "Markdown Book Viewer",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  Menu.setApplicationMenu(null);
  mainWindow.setMenuBarVisibility(false);

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });
}

function compareSemver(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va !== vb) return va - vb;
  }
  return 0;
}

function getEffectiveUpdateDirs(): { releaseDir: string; sourceProjectDir: string } {
  const ws = workspaceService.loadWorkspace();
  let sourceProjectDir = (ws.sourceProjectDir || "").trim();
  let releaseDir = (ws.updateReleaseDir || "").trim();

  if (!sourceProjectDir) {
    const candidateRoot = path.resolve(__dirname, "..");
    const pkgPath = path.join(candidateRoot, "package.json");
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
        if (pkg?.name === "markdown-book-viewer") {
          sourceProjectDir = candidateRoot;
        }
      } catch {
        // ignore
      }
    }
  }
  if (!releaseDir && sourceProjectDir) {
    const candidateRel = path.join(sourceProjectDir, "release");
    if (fs.existsSync(candidateRel)) {
      releaseDir = candidateRel;
    }
  }
  return { releaseDir, sourceProjectDir };
}

function checkForAppUpdate(): UpdateCheckResult {
  const currentVersion = app.getVersion();
  const { releaseDir, sourceProjectDir } = getEffectiveUpdateDirs();
  const installers: UpdateCheckResult["installers"] = [];

  if (releaseDir && fs.existsSync(releaseDir) && fs.statSync(releaseDir).isDirectory()) {
    for (const name of fs.readdirSync(releaseDir)) {
      if (!name.toLowerCase().endsWith(".exe")) continue;
      if (name.startsWith("__uninstaller")) continue;
      const fullPath = path.join(releaseDir, name);
      try {
        const st = fs.statSync(fullPath);
        if (!st.isFile()) continue;
        const vm = name.match(/(\d+\.\d+\.\d+)/);
        installers.push({
          name,
          path: fullPath,
          version: vm ? vm[1] : null,
          sizeBytes: st.size,
          modifiedMs: st.mtimeMs,
        });
      } catch {
        // ignore unreadable file
      }
    }
  }

  installers.sort((a, b) => {
    if (a.version && b.version) {
      const cmp = compareSemver(b.version, a.version);
      if (cmp !== 0) return cmp;
    } else if (a.version && !b.version) {
      return -1;
    } else if (!a.version && b.version) {
      return 1;
    }
    return b.modifiedMs - a.modifiedMs;
  });

  const latest = installers[0] || null;
  let installedExeMtime = 0;
  try {
    if (app.isPackaged) {
      installedExeMtime = fs.statSync(process.execPath).mtimeMs;
    }
  } catch {
    // ignore
  }

  const updateAvailable = Boolean(latest?.version && compareSemver(latest.version, currentVersion) > 0);
  const sameVersionNewerBuild = Boolean(
    latest &&
      !updateAvailable &&
      (!latest.version || compareSemver(latest.version, currentVersion) === 0) &&
      installedExeMtime > 0 &&
      latest.modifiedMs > installedExeMtime + 30_000
  );

  return {
    currentVersion,
    releaseDir,
    sourceProjectDir,
    latestVersion: latest?.version || null,
    latestInstallerPath: latest?.path || null,
    latestInstallerModified: latest?.modifiedMs || null,
    updateAvailable,
    sameVersionNewerBuild,
    installers,
  };
}

function registerIpcHandlers() {
  ipcMain.handle("mbv:checkForUpdate", () => checkForAppUpdate());
  ipcMain.handle("mbv:setUpdatePaths", (_e, releaseDir?: string, sourceProjectDir?: string) => {
    workspaceService.setUpdatePaths(releaseDir, sourceProjectDir);
    return checkForAppUpdate();
  });
  ipcMain.handle("mbv:pickUpdateInstaller", async () => {
    const res = await dialog.showOpenDialog(mainWindow!, {
      properties: ["openFile"],
      title: "Select Windows Setup Installer (.exe)",
      filters: [{ name: "Windows Installer", extensions: ["exe"] }],
    });
    return res.canceled || res.filePaths.length === 0 ? null : res.filePaths[0];
  });
  ipcMain.handle("mbv:installUpdate", (_e, installerPath: string) => {
    const resolved = path.resolve(installerPath);
    if (!fs.existsSync(resolved) || !resolved.toLowerCase().endsWith(".exe")) {
      throw new Error("Installer .exe file not found.");
    }
    const child = spawn(resolved, [], {
      detached: true,
      stdio: "ignore",
    });
    child.unref();
    setTimeout(() => {
      app.quit();
    }, 350);
    return true;
  });
  ipcMain.handle("mbv:rebuildUpdateExe", (_e, bumpVersion = true) => {
    const { sourceProjectDir } = getEffectiveUpdateDirs();
    if (!sourceProjectDir || !fs.existsSync(path.join(sourceProjectDir, "package.json"))) {
      throw new Error("Source project folder is not configured or package.json was not found.");
    }
    const scriptPath = path.join(sourceProjectDir, "scripts", "build-update.mjs");
    if (!fs.existsSync(scriptPath)) {
      throw new Error(`Build script not found: ${scriptPath}`);
    }
    return new Promise((resolve, reject) => {
      const args = [scriptPath];
      if (!bumpVersion) args.push("--no-bump");
      execFile(
        "node",
        args,
        { cwd: sourceProjectDir, windowsHide: false, maxBuffer: 1024 * 1024 * 10 },
        (err, stdout, stderr) => {
          if (err) {
            reject(new Error(stderr || stdout || err.message));
            return;
          }
          resolve({ check: checkForAppUpdate(), log: stdout });
        }
      );
    });
  });
  ipcMain.handle("mbv:windowCommand", (_e, cmd: "zoomIn" | "zoomOut" | "resetZoom" | "toggleDevTools" | "quit") => {
    if (!mainWindow) return;
    if (cmd === "zoomIn") {
      mainWindow.webContents.setZoomLevel(mainWindow.webContents.getZoomLevel() + 0.5);
    } else if (cmd === "zoomOut") {
      mainWindow.webContents.setZoomLevel(mainWindow.webContents.getZoomLevel() - 0.5);
    } else if (cmd === "resetZoom") {
      mainWindow.webContents.setZoomLevel(0);
    } else if (cmd === "toggleDevTools") {
      mainWindow.webContents.toggleDevTools();
    } else if (cmd === "quit") {
      app.quit();
    }
  });
  ipcMain.handle("mbv:getAssetBaseUrl", () => assetServerUrl);
  ipcMain.handle("mbv:getWorkspace", () => workspaceService.loadWorkspace());
  ipcMain.handle("mbv:consumePendingOpen", () => {
    const res = pendingOpenTarget;
    pendingOpenTarget = null;
    return res;
  });

  ipcMain.handle("mbv:pickFolder", async () => {
    const res = await dialog.showOpenDialog(mainWindow!, {
      properties: ["openDirectory", "createDirectory"],
      title: "Select Book Folder",
    });
    return res.canceled || res.filePaths.length === 0 ? null : res.filePaths[0];
  });

  ipcMain.handle("mbv:pickFolders", async () => {
    const res = await dialog.showOpenDialog(mainWindow!, {
      properties: ["openDirectory", "multiSelections", "createDirectory"],
      title: "Select One or More Book Folders",
    });
    return res.canceled ? [] : res.filePaths;
  });

  ipcMain.handle("mbv:openFiles", async () => {
    const res = await dialog.showOpenDialog(mainWindow!, {
      properties: ["openFile", "multiSelections"],
      title: "Open Markdown File(s)",
      filters: [
        { name: "Markdown Files", extensions: ["md", "markdown", "txt"] },
        { name: "All Files", extensions: ["*"] },
      ],
    });
    if (res.canceled || res.filePaths.length === 0) return null;

    let lastBookId: string | null = null;
    let lastRelPath: string | null = null;
    for (const filePath of res.filePaths) {
      const parentDir = path.dirname(filePath);
      const { book } = workspaceService.addBook(parentDir);
      lastBookId = book.id;
      lastRelPath = path.basename(filePath);
    }
    return {
      bookId: lastBookId,
      relPath: lastRelPath,
      workspace: workspaceService.loadWorkspace(),
    };
  });

  ipcMain.handle("mbv:importFilesToBook", async (_e, bookId: string) => {
    const res = await dialog.showOpenDialog(mainWindow!, {
      properties: ["openFile", "multiSelections"],
      title: "Add Existing Markdown File(s) to Book",
      filters: [
        { name: "Markdown Files", extensions: ["md", "markdown", "txt"] },
        { name: "All Files", extensions: ["*"] },
      ],
    });
    if (res.canceled || res.filePaths.length === 0) return [];

    const added: string[] = [];
    for (const srcPath of res.filePaths) {
      const content = fs.readFileSync(srcPath, "utf-8");
      const base = path.basename(srcPath, path.extname(srcPath)) + ".md";
      let candidate = base;
      let idx = 1;
      while (true) {
        try {
          const created = bookService.createChapter(bookId, candidate, content);
          added.push(created.relPath);
          break;
        } catch {
          idx++;
          candidate = `${path.basename(srcPath, path.extname(srcPath))}_${idx}.md`;
        }
      }
    }
    return added;
  });

  ipcMain.handle("mbv:saveChapterAs", async (_e, defaultName: string, content: string) => {
    const res = await dialog.showSaveDialog(mainWindow!, {
      defaultPath: defaultName || "chapter.md",
      filters: [{ name: "Markdown File", extensions: ["md"] }],
    });
    if (res.canceled || !res.filePath) return { saved: false };
    fs.writeFileSync(res.filePath, content, "utf-8");
    return { saved: true, filePath: res.filePath };
  });

  ipcMain.handle("mbv:addBook", (_e, folderPath: string, name?: string) => workspaceService.addBook(folderPath, name));
  ipcMain.handle("mbv:addBooks", (_e, folderPaths: string[]) => {
    for (const p of folderPaths) {
      workspaceService.addBook(p);
    }
    return workspaceService.loadWorkspace();
  });
  ipcMain.handle("mbv:removeBook", (_e, bookId: string) => workspaceService.removeBook(bookId));
  ipcMain.handle("mbv:renameBook", (_e, bookId: string, newName: string) => workspaceService.renameBook(bookId, newName));
  ipcMain.handle("mbv:setActiveBook", (_e, bookId: string | null) => workspaceService.setActiveBook(bookId));
  ipcMain.handle("mbv:setTheme", (_e, theme: ThemeName) => workspaceService.setTheme(theme));
  ipcMain.handle("mbv:setUiPreferences", (_e, prefs: Partial<UiPreferences>) => workspaceService.setUiPreferences(prefs));

  ipcMain.handle("mbv:getBookConfig", (_e, bookId: string) => workspaceService.getBookConfig(bookId));
  ipcMain.handle("mbv:saveBookConfig", (_e, bookId: string, partial: Partial<BookConfig>) =>
    workspaceService.saveBookConfig(bookId, partial)
  );
  ipcMain.handle("mbv:listChapters", (_e, bookId: string) => bookService.listChapters(bookId));
  ipcMain.handle("mbv:readChapter", (_e, bookId: string, relPath: string) => bookService.readChapter(bookId, relPath));
  ipcMain.handle("mbv:saveChapter", (_e, bookId: string, relPath: string, content: string) =>
    bookService.saveChapter(bookId, relPath, content)
  );
  ipcMain.handle("mbv:createChapter", (_e, bookId: string, relPath: string, content?: string) =>
    bookService.createChapter(bookId, relPath, content)
  );
  ipcMain.handle("mbv:renameChapter", (_e, bookId: string, oldRelPath: string, newRelPath: string) =>
    bookService.renameChapter(bookId, oldRelPath, newRelPath)
  );
  ipcMain.handle("mbv:duplicateChapter", (_e, bookId: string, relPath: string) =>
    bookService.duplicateChapter(bookId, relPath)
  );
  ipcMain.handle("mbv:deleteChapter", (_e, bookId: string, relPath: string) => bookService.deleteChapter(bookId, relPath));
  ipcMain.handle("mbv:removeChapterFromWorkspace", (_e, bookId: string, relPath: string) =>
    bookService.removeChapterFromWorkspace(bookId, relPath)
  );
  ipcMain.handle("mbv:reorderChapters", (_e, bookId: string, order: string[]) => bookService.reorderChapters(bookId, order));
  ipcMain.handle("mbv:revealPath", (_e, bookId: string, relPath?: string) => {
    const root = workspaceService.getBookRoot(bookId);
    if (relPath) {
      const target = resolveSafeBookPath(root, relPath);
      shell.showItemInFolder(target);
    } else {
      shell.openPath(root);
    }
  });

  ipcMain.handle("mbv:saveAsset", (_e, bookId: string, filename: string, bytes: Uint8Array, overwrite = false) =>
    assetService.saveAsset(bookId, filename, bytes, overwrite)
  );
  ipcMain.handle("mbv:readAssetText", (_e, bookId: string, relPath: string) =>
    assetService.readAssetText(bookId, relPath)
  );

  ipcMain.handle("mbv:saveBinaryFile", async (_e, defaultFilename: string, filterName: string, extensions: string[], bytes: Uint8Array) => {
    const res = await dialog.showSaveDialog(mainWindow!, {
      defaultPath: defaultFilename,
      filters: [{ name: filterName, extensions }],
    });
    if (res.canceled || !res.filePath) return { saved: false };
    fs.writeFileSync(res.filePath, Buffer.from(bytes));
    return { saved: true, filePath: res.filePath };
  });

  ipcMain.handle("mbv:exportBook", async (_e, req: ExportRequest) => {
    const bookRoot = workspaceService.getBookRoot(req.bookId);
    const extMap: Record<ExportRequest["format"], { name: string; exts: string[] }> = {
      html: { name: "HTML Document", exts: ["html"] },
      pdf: { name: "PDF Document", exts: ["pdf"] },
      docx: { name: "Word Document", exts: ["docx"] },
      markdown: { name: "Markdown Document", exts: ["md"] },
    };
    const filter = extMap[req.format];
    const saveRes = await dialog.showSaveDialog(mainWindow!, {
      defaultPath: req.defaultFilename,
      filters: [{ name: filter.name, extensions: filter.exts }],
    });
    if (saveRes.canceled || !saveRes.filePath) {
      return { saved: false };
    }

    let outputBytes: Buffer;
    if (req.format === "html") {
      const html = buildStandaloneHtmlDocument(req, bookRoot, false);
      outputBytes = Buffer.from(html, "utf-8");
    } else if (req.format === "pdf") {
      outputBytes = await exportPdfWithElectron(req, bookRoot);
    } else if (req.format === "docx") {
      outputBytes = await exportDocxBuffer(req, bookRoot);
    } else {
      const md = req.chapters.map((c) => c.content.trimEnd()).join("\n\n---\n\n") + "\n";
      outputBytes = Buffer.from(md, "utf-8");
    }

    fs.writeFileSync(saveRes.filePath, outputBytes);
    return { saved: true, filePath: saveRes.filePath };
  });

  ipcMain.handle("mbv:pickExportFolder", async () => {
    const res = await dialog.showOpenDialog(mainWindow!, {
      properties: ["openDirectory", "createDirectory"],
      title: "Select Output Folder for Individual Chapter Exports",
    });
    return res.canceled || res.filePaths.length === 0 ? null : res.filePaths[0];
  });

  ipcMain.handle("mbv:saveBinaryToDir", (_e, dirPath: string, filename: string, bytes: Uint8Array) => {
    const safeName = path.basename(filename).replace(/[<>:"/\\|?*]/g, "_");
    fs.mkdirSync(dirPath, { recursive: true });
    fs.writeFileSync(path.join(dirPath, safeName), Buffer.from(bytes));
  });

  ipcMain.handle("mbv:exportIndividualChapters", async (_e, req: ExportIndividualRequest) => {
    const dirRes = await dialog.showOpenDialog(mainWindow!, {
      properties: ["openDirectory", "createDirectory"],
      title: "Select Output Folder for Individual Chapter Exports",
    });
    if (dirRes.canceled || dirRes.filePaths.length === 0) {
      return { saved: false };
    }
    const outDir = dirRes.filePaths[0];
    const bookRoot = workspaceService.getBookRoot(req.bookId);
    fs.mkdirSync(outDir, { recursive: true });

    let count = 0;
    const assetCache = new Map<string, string>();
    const prepared = req.items.map((item) => {
      const safeName = path.basename(item.filename).replace(/[<>:"/\\|?*]/g, "_");
      const targetPath = path.join(outDir, safeName);
      const singleReq: ExportRequest = {
        bookId: req.bookId,
        format: req.format,
        renderedHtml: item.renderedHtml,
        chapters: [item.chapter],
        config: {
          ...req.config,
          indexConfig: { ...req.config.indexConfig, enabled: false },
        },
        indexEntries: [],
        defaultFilename: safeName,
      };
      return { targetPath, singleReq, content: item.chapter.content };
    });

    if (req.format === "pdf") {
      await exportPdfBatchWithElectron(
        prepared.map((p) => p.singleReq),
        bookRoot,
        (idx, pdfBuffer) => {
          fs.writeFileSync(prepared[idx].targetPath, pdfBuffer);
          count++;
        }
      );
    } else {
      for (const p of prepared) {
        let outputBytes: Buffer;
        if (req.format === "html") {
          outputBytes = Buffer.from(buildStandaloneHtmlDocument(p.singleReq, bookRoot, false, assetCache), "utf-8");
        } else if (req.format === "docx") {
          outputBytes = await exportDocxBuffer(p.singleReq, bookRoot);
        } else {
          outputBytes = Buffer.from(p.content, "utf-8");
        }
        fs.writeFileSync(p.targetPath, outputBytes);
        count++;
      }
    }
    return { saved: true, outputDir: outDir, count };
  });
}

app.whenReady().then(async () => {
  workspaceService = new WorkspaceService(app.getPath("userData"));
  bookService = new BookService(workspaceService);
  assetService = new AssetService(workspaceService);
  assetServerUrl = await startAssetHttpServer();

  protocol.handle("mbv-asset", (request) => {
    try {
      const url = new URL(request.url);
      const bookId = decodeURIComponent(url.hostname);
      const relPath = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
      const target = assetService.resolveAssetPath(bookId, relPath);
      const ext = path.extname(target).toLowerCase();
      const mimeMap: Record<string, string> = {
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".gif": "image/gif",
        ".webp": "image/webp",
        ".svg": "image/svg+xml",
        ".excalidraw": "application/json; charset=utf-8",
      };
      const mime = mimeMap[ext] || "application/octet-stream";
      const data = fs.readFileSync(target);
      return new Response(data, {
        status: 200,
        headers: {
          "Content-Type": mime,
          "Content-Length": String(data.length),
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "no-store",
        },
      });
    } catch {
      return new Response("Asset Not Found", { status: 404 });
    }
  });

  registerIpcHandlers();
  const initialTarget = pendingFileArg || extractOpenTargetArg(process.argv);
  if (initialTarget) {
    openExternalTarget(initialTarget, false);
  }
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
