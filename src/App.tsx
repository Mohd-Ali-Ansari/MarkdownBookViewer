import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookReader } from "./components/BookView/BookReader";
import { HeaderFooterModal } from "./components/BookView/HeaderFooterModal";
import { IndexDesigner } from "./components/BookView/IndexDesigner";
import { PageSetupModal } from "./components/BookView/PageSetupModal";
import { FindReplaceBar } from "./components/Editor/FindReplaceBar";
import { FormattingRibbon } from "./components/Editor/FormattingRibbon";
import { RichPreview } from "./components/Editor/RichPreview";
import { SourceEditor } from "./components/Editor/SourceEditor";
import { AppearanceModal } from "./components/Modals/AppearanceModal";
import { ExcalidrawModal } from "./components/Modals/ExcalidrawModal";
import { ExportModal } from "./components/Modals/ExportModal";
import { FindInAllModal } from "./components/Modals/FindInAllModal";
import { ImageLightbox } from "./components/Modals/ImageLightbox";
import { InputPromptModal, PromptRequest } from "./components/Modals/InputPromptModal";
import { ShortcutsModal } from "./components/Modals/ShortcutsModal";
import { UpdateModal } from "./components/Modals/UpdateModal";
import { BookSidebar } from "./components/Sidebar/BookSidebar";
import {
  BookConfig,
  BookEntry,
  ChapterData,
  ChapterMeta,
  IndexEntry,
  ThemeName,
  UiPreferences,
  UpdateCheckResult,
} from "./types/book";
import { domToMarkdown } from "./utils/domToMarkdown";
import { applyTextareaFormat, FormatAction } from "./utils/formattingActions";
import { HistoryManager } from "./utils/historyManager";
import { buildBookIndex } from "./utils/indexBuilder";
import { setAssetBaseUrl } from "./utils/markdownParser";

type ViewMode = "split" | "preview" | "editor" | "book";

export const App: React.FC = () => {
  const [theme, setTheme] = useState<ThemeName>("dark");
  const [uiPrefs, setUiPrefs] = useState<UiPreferences>({
    editorFontSize: 13.5,
    previewFontSize: 14.5,
    lineHeight: 1.65,
    fontFamily: "system",
  });
  const [books, setBooks] = useState<BookEntry[]>([]);
  const [activeBookId, setActiveBookId] = useState<string | null>(null);
  const [bookConfig, setBookConfig] = useState<BookConfig | null>(null);
  const [chaptersMeta, setChaptersMeta] = useState<ChapterMeta[]>([]);
  const [allChaptersData, setAllChaptersData] = useState<ChapterData[]>([]);
  const [activeChapterPath, setActiveChapterPath] = useState<string | null>(null);
  const activeBook = books.find((b) => b.id === activeBookId) || null;
  const activeChapter = allChaptersData.find((c) => c.relPath === activeChapterPath) || null;

  const [markdown, setMarkdown] = useState("");
  const [savedMarkdown, setSavedMarkdown] = useState("");
  const [autoSaveEnabled, setAutoSaveEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem("mbv:autoSaveEnabled") !== "false";
    } catch {
      return true;
    }
  });
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState<{ type: "saved" | "saving" | "unsaved"; text: string }>({
    type: "saved",
    text: "Saved",
  });
  const [viewMode, setViewMode] = useState<ViewMode>("split");
  const [showFind, setShowFind] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [openMenu, setOpenMenu] = useState<"file" | "edit" | "view" | "help" | null>(null);
  const [promptReq, setPromptReq] = useState<PromptRequest | null>(null);
  const menubarRef = useRef<HTMLDivElement>(null);

  // Modals
  const [showIndexModal, setShowIndexModal] = useState(false);
  const [showHfModal, setShowHfModal] = useState(false);
  const [showPageSetup, setShowPageSetup] = useState(false);
  const [showAppearance, setShowAppearance] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showFindInAll, setShowFindInAll] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<UpdateCheckResult | null>(null);
  const pendingSelectionRef = useRef<{ start: number; end: number } | null>(null);
  const [excalidrawTarget, setExcalidrawTarget] = useState<{ open: boolean; editSvg: string | null }>({
    open: false,
    editSvg: null,
  });
  const [diagramRefreshKey, setDiagramRefreshKey] = useState(0);
  const [assetBaseUrl, setAssetBaseUrlState] = useState("");
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const pasteLockRef = useRef<{ inFlight: boolean; lastAt: number }>({ inFlight: false, lastAt: 0 });

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const bookContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const historyRef = useRef(new HistoryManager());
  const autosaveTimerRef = useRef<number | null>(null);
  const [, forceHistoryTick] = useState(0);

  // Apply theme & UI customization CSS variables
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty("--editor-font-size", `${uiPrefs.editorFontSize}px`);
    rootStyle.setProperty("--preview-font-size", `${uiPrefs.previewFontSize}px`);
    rootStyle.setProperty("--preview-line-height", String(uiPrefs.lineHeight));
    const fontMap: Record<UiPreferences["fontFamily"], string> = {
      system: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
      serif: 'Georgia, "Times New Roman", Cambria, serif',
      mono: '"Cascadia Code", "Consolas", monospace',
    };
    rootStyle.setProperty("--preview-font-family", fontMap[uiPrefs.fontFamily] || fontMap.system);
  }, [theme, uiPrefs]);

  // Initial workspace, asset server URL, and CLI file-open target load
  useEffect(() => {
    window.mbvApi.getAssetBaseUrl().then((url) => {
      if (url) {
        setAssetBaseUrl(url);
        setAssetBaseUrlState(url);
      }
    });
    (async () => {
      const [ws, pending] = await Promise.all([
        window.mbvApi.getWorkspace(),
        window.mbvApi.consumePendingOpen(),
      ]);
      const effectiveWs = pending?.workspace || ws;
      setTheme(effectiveWs.theme || "dark");
      if (effectiveWs.uiPreferences) setUiPrefs(effectiveWs.uiPreferences);
      setBooks(effectiveWs.books || []);
      if (pending?.bookId) {
        setActiveBookId(pending.bookId);
        if (pending.relPath) setActiveChapterPath(pending.relPath);
      } else {
        setActiveBookId(effectiveWs.activeBookId || effectiveWs.books[0]?.id || null);
      }
    })();

    window.mbvApi.checkForUpdate().then((res) => setUpdateStatus(res)).catch(() => {});

    return window.mbvApi.onOpenTarget((payload) => {
      if (payload.workspace?.books) {
        setBooks(payload.workspace.books);
      }
      if (payload.bookId) {
        setActiveBookId(payload.bookId);
      }
      if (payload.relPath) {
        setActiveChapterPath(payload.relPath);
      }
    });
  }, []);

  // Load book chapters & config when activeBookId changes
  const refreshBook = useCallback(async (bookId: string) => {
    const [cfg, list] = await Promise.all([
      window.mbvApi.getBookConfig(bookId),
      window.mbvApi.listChapters(bookId),
    ]);
    setBookConfig(cfg);
    setChaptersMeta(list);

    const fullData = await Promise.all(list.map((m) => window.mbvApi.readChapter(bookId, m.relPath)));
    setAllChaptersData(fullData);

    if (list.length > 0) {
      setActiveChapterPath((prev) => (prev && list.some((c) => c.relPath === prev) ? prev : list[0].relPath));
    } else {
      setActiveChapterPath(null);
      setMarkdown("");
      setSavedMarkdown("");
      historyRef.current.init("");
    }
  }, []);

  useEffect(() => {
    if (!activeBookId) {
      setBookConfig(null);
      setChaptersMeta([]);
      setAllChaptersData([]);
      setActiveChapterPath(null);
      return;
    }
    refreshBook(activeBookId);
  }, [activeBookId, refreshBook]);

  // Load selected chapter content
  useEffect(() => {
    if (!activeBookId || !activeChapterPath) return;
    window.mbvApi.readChapter(activeBookId, activeChapterPath).then((data) => {
      setMarkdown(data.content);
      setSavedMarkdown(data.content);
      setAutosaveStatus({ type: "saved", text: "Saved" });
      historyRef.current.init(data.content);
      forceHistoryTick((t) => t + 1);
      if (pendingSelectionRef.current) {
        const sel = pendingSelectionRef.current;
        pendingSelectionRef.current = null;
        requestAnimationFrame(() => {
          const ta = textareaRef.current;
          if (ta) {
            ta.focus();
            ta.setSelectionRange(sel.start, sel.end);
          }
        });
      }
    });
  }, [activeBookId, activeChapterPath]);

  const saveNow = useCallback(
    async (textToSave: string) => {
      if (!activeBookId || !activeChapterPath) return;
      setAutosaveStatus({ type: "saving", text: "Saving..." });
      try {
        const res = await window.mbvApi.saveChapter(activeBookId, activeChapterPath, textToSave);
        setSavedMarkdown(textToSave);
        setAutosaveStatus({ type: "saved", text: `Saved ${res.savedAt}` });
        setAllChaptersData((prev) =>
          prev.map((ch) => (ch.relPath === activeChapterPath ? { ...ch, content: textToSave } : ch))
        );
      } catch {
        setAutosaveStatus({ type: "unsaved", text: "Save failed" });
      }
    },
    [activeBookId, activeChapterPath]
  );

  const handleContentChange = useCallback(
    (nextMd: string, pushForce = false) => {
      setMarkdown(nextMd);
      historyRef.current.pushState(nextMd, pushForce);
      forceHistoryTick((t) => t + 1);

      setAllChaptersData((prev) =>
        prev.map((ch) => (ch.relPath === activeChapterPath ? { ...ch, content: nextMd } : ch))
      );

      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
      if (nextMd !== savedMarkdown) {
        setAutosaveStatus({ type: "unsaved", text: "Unsaved changes" });
        if (autoSaveEnabled) {
          autosaveTimerRef.current = window.setTimeout(() => {
            saveNow(nextMd);
          }, 750);
        }
      } else {
        setAutosaveStatus({ type: "saved", text: "Saved" });
      }
    },
    [activeChapterPath, savedMarkdown, saveNow, autoSaveEnabled]
  );

  const handleToggleAutoSave = useCallback(() => {
    setAutoSaveEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("mbv:autoSaveEnabled", String(next));
      } catch {
        // ignore storage errors
      }
      if (next && markdown !== savedMarkdown) {
        saveNow(markdown);
      } else if (!next && autosaveTimerRef.current) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
      return next;
    });
  }, [markdown, savedMarkdown, saveNow]);

  const handleRefresh = useCallback(async () => {
    if (isRefreshing) return;
    if (markdown !== savedMarkdown && activeChapterPath) {
      const discard = window.confirm("You have unsaved changes. Refreshing from disk will discard them. Continue?");
      if (!discard) return;
    }
    setIsRefreshing(true);
    try {
      const ws = await window.mbvApi.getWorkspace();
      setBooks(ws.books || []);
      if (activeBookId) {
        await refreshBook(activeBookId);
        if (activeChapterPath) {
          const data = await window.mbvApi.readChapter(activeBookId, activeChapterPath);
          setMarkdown(data.content);
          setSavedMarkdown(data.content);
          setAutosaveStatus({ type: "saved", text: "Refreshed" });
          historyRef.current.init(data.content);
          forceHistoryTick((t) => t + 1);
        }
      }
      setDiagramRefreshKey((k) => k + 1);
    } finally {
      setIsRefreshing(false);
    }
  }, [isRefreshing, markdown, savedMarkdown, activeBookId, activeChapterPath, refreshBook]);

  const handleUndo = useCallback(() => {
    const prev = historyRef.current.undo();
    if (prev !== null) {
      setMarkdown(prev);
      forceHistoryTick((t) => t + 1);
      saveNow(prev);
    }
  }, [saveNow]);

  const handleRedo = useCallback(() => {
    const next = historyRef.current.redo();
    if (next !== null) {
      setMarkdown(next);
      forceHistoryTick((t) => t + 1);
      saveNow(next);
    }
  }, [saveNow]);

  const insertSnippetAtCursor = useCallback(
    (snippet: string) => {
      const ta = textareaRef.current;
      const isPreviewActive =
        previewRef.current &&
        (document.activeElement === previewRef.current || previewRef.current.contains(document.activeElement));

      if (isPreviewActive && previewRef.current) {
        const m = snippet.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
        if (m && activeBookId) {
          const url = assetBaseUrl
            ? `${assetBaseUrl}/asset/${encodeURIComponent(activeBookId)}/${m[2]}`
            : `mbv-asset://${encodeURIComponent(activeBookId)}/${m[2]}`;
          document.execCommand("insertHTML", false, `<img src="${url}" alt="${m[1]}" data-rel-src="${m[2]}" />`);
          handleContentChange(domToMarkdown(previewRef.current), true);
          return;
        }
      }

      if (ta) {
        const start = ta.selectionStart;
        const end = ta.selectionEnd;
        const next = markdown.slice(0, start) + snippet + markdown.slice(end);
        handleContentChange(next, true);
        requestAnimationFrame(() => {
          ta.focus();
          ta.selectionStart = ta.selectionEnd = start + snippet.length;
        });
      } else {
        handleContentChange(markdown + "\n" + snippet, true);
      }
    },
    [activeBookId, markdown, handleContentChange]
  );

  const handlePasteOrDropImage = useCallback(
    async (file: File) => {
      if (!activeBookId) return;
      const now = Date.now();
      if (pasteLockRef.current.inFlight || now - pasteLockRef.current.lastAt < 600) {
        return;
      }
      pasteLockRef.current.inFlight = true;
      pasteLockRef.current.lastAt = now;
      try {
        const ext = file.name.includes(".") ? file.name.split(".").pop() : "png";
        const filename = `paste_${now}.${ext}`;
        const bytes = new Uint8Array(await file.arrayBuffer());
        const res = await window.mbvApi.saveAsset(activeBookId, filename, bytes, false);
        insertSnippetAtCursor(`![image](${res.relPath})`);
      } finally {
        pasteLockRef.current.inFlight = false;
      }
    },
    [activeBookId, insertSnippetAtCursor]
  );

  const handleFormat = useCallback(
    (action: FormatAction) => {
      const isPreviewActive =
        previewRef.current &&
        (document.activeElement === previewRef.current || previewRef.current.contains(document.activeElement));

      if (isPreviewActive && previewRef.current) {
        document.execCommand("styleWithCSS", false, "false");
        const cmdMap: Partial<Record<FormatAction, () => void>> = {
          bold: () => document.execCommand("bold"),
          italic: () => document.execCommand("italic"),
          underline: () => document.execCommand("underline"),
          strikethrough: () => document.execCommand("strikeThrough"),
          sup: () => document.execCommand("superscript"),
          sub: () => document.execCommand("subscript"),
          list: () => document.execCommand("insertUnorderedList"),
          numlist: () => document.execCommand("insertOrderedList"),
          quote: () => document.execCommand("formatBlock", false, "<blockquote>"),
          hr: () => document.execCommand("insertHorizontalRule"),
          clear: () => document.execCommand("removeFormat"),
          h1: () => document.execCommand("formatBlock", false, "<h1>"),
          h2: () => document.execCommand("formatBlock", false, "<h2>"),
          h3: () => document.execCommand("formatBlock", false, "<h3>"),
          h4: () => document.execCommand("formatBlock", false, "<h4>"),
        };
        if (cmdMap[action]) {
          cmdMap[action]!();
          handleContentChange(domToMarkdown(previewRef.current), true);
          return;
        }
      }

      const ta = textareaRef.current;
      if (!ta) return;
      if (action === "link") {
        const selStart = ta.selectionStart;
        const selEnd = ta.selectionEnd;
        setPromptReq({
          title: "Insert Link",
          label: "Link URL",
          defaultValue: "https://",
          placeholder: "https://example.com",
          submitLabel: "Insert",
          onConfirm: (entered) => {
            const res = applyTextareaFormat(ta.value, selStart, selEnd, "link", entered);
            if (!res) return;
            handleContentChange(res.value, true);
            requestAnimationFrame(() => {
              ta.focus();
              ta.selectionStart = res.selectionStart;
              ta.selectionEnd = res.selectionEnd;
            });
          },
        });
        return;
      }
      const res = applyTextareaFormat(ta.value, ta.selectionStart, ta.selectionEnd, action);
      if (!res) return;
      handleContentChange(res.value, true);
      requestAnimationFrame(() => {
        ta.focus();
        ta.selectionStart = res.selectionStart;
        ta.selectionEnd = res.selectionEnd;
      });
    },
    [handleContentChange]
  );

  const handleAddSingleFolder = useCallback(async () => {
    const folder = await window.mbvApi.pickFolder();
    if (!folder) return;
    const res = await window.mbvApi.addBook(folder);
    setBooks(res.workspace.books);
    setActiveBookId(res.book.id);
  }, []);

  const handleAddMultipleFolders = useCallback(async () => {
    const folders = await window.mbvApi.pickFolders();
    if (!folders || folders.length === 0) return;
    const ws = await window.mbvApi.addBooks(folders);
    setBooks(ws.books);
    setActiveBookId(ws.activeBookId);
  }, []);

  const handleCreateChapter = useCallback(() => {
    if (!activeBookId) return;
    setPromptReq({
      title: "New Markdown Chapter",
      label: "Chapter filename (e.g. 02_design.md)",
      defaultValue: "",
      placeholder: "02_design.md",
      submitLabel: "Create Chapter",
      onConfirm: async (name) => {
        const created = await window.mbvApi.createChapter(activeBookId, name);
        await refreshBook(activeBookId);
        setActiveChapterPath(created.relPath);
      },
    });
  }, [activeBookId, refreshBook]);

  const handleRenameBookPrompt = useCallback(
    (book: BookEntry) => {
      setPromptReq({
        title: "Rename Book",
        label: "Book name",
        defaultValue: book.name,
        placeholder: "Book name",
        submitLabel: "Rename",
        onConfirm: async (nextName) => {
          if (nextName === book.name) return;
          const ws = await window.mbvApi.renameBook(book.id, nextName);
          setBooks(ws.books);
          if (book.id === activeBookId) refreshBook(book.id);
        },
      });
    },
    [activeBookId, refreshBook]
  );

  const handleRenameChapterPrompt = useCallback(
    (relPath: string) => {
      if (!activeBookId) return;
      setPromptReq({
        title: "Rename Chapter",
        label: "Chapter relative path",
        defaultValue: relPath,
        placeholder: relPath,
        submitLabel: "Rename",
        onConfirm: async (nextName) => {
          if (nextName === relPath) return;
          const renamed = await window.mbvApi.renameChapter(activeBookId, relPath, nextName);
          await refreshBook(activeBookId);
          if (activeChapterPath === relPath) setActiveChapterPath(renamed.relPath);
        },
      });
    },
    [activeBookId, activeChapterPath, refreshBook]
  );

  // Global Keyboard Shortcuts (OCR_Run + Book Studio)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((mod && e.key.toLowerCase() === "y") || (mod && e.shiftKey && e.key.toLowerCase() === "z")) {
        e.preventDefault();
        handleRedo();
      } else if (mod && e.shiftKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (activeBookId) void window.mbvApi.saveChapterAs(activeChapter?.name || "chapter.md", markdown);
      } else if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveNow(markdown);
      } else if (e.key === "F2") {
        if (activeBookId && activeChapterPath) {
          e.preventDefault();
          handleRenameChapterPrompt(activeChapterPath);
        }
      } else if (mod && e.key === "\\") {
        e.preventDefault();
        setSidebarOpen((s) => !s);
      } else if (mod && e.key.toLowerCase() === "n") {
        e.preventDefault();
        handleCreateChapter();
      } else if (mod && e.shiftKey && e.key.toLowerCase() === "o") {
        e.preventDefault();
        handleAddMultipleFolders();
      } else if (mod && e.key.toLowerCase() === "o") {
        e.preventDefault();
        handleAddSingleFolder();
      } else if (mod && e.key.toLowerCase() === "e") {
        e.preventDefault();
        if (bookConfig) setShowExportModal(true);
      } else if (mod && e.key.toLowerCase() === "b") {
        e.preventDefault();
        handleFormat("bold");
      } else if (mod && e.key.toLowerCase() === "i") {
        e.preventDefault();
        handleFormat("italic");
      } else if (mod && e.key.toLowerCase() === "u") {
        e.preventDefault();
        handleFormat("underline");
      } else if (mod && e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        if (activeBookId) setShowFindInAll(true);
      } else if (mod && (e.key.toLowerCase() === "f" || e.key.toLowerCase() === "h")) {
        e.preventDefault();
        setShowFind(true);
      } else if (mod && e.key === "1") {
        e.preventDefault();
        setViewMode("split");
      } else if (mod && e.key === "2") {
        e.preventDefault();
        setViewMode("preview");
      } else if (mod && e.key === "3") {
        e.preventDefault();
        setViewMode("editor");
      } else if (mod && e.key === "4") {
        e.preventDefault();
        setViewMode("book");
      } else if (mod && e.key === "/") {
        e.preventDefault();
        setShowShortcuts((s) => !s);
      } else if (e.key === "F5") {
        e.preventDefault();
        void handleRefresh();
      } else if (e.key === "Escape") {
        if (openMenu) setOpenMenu(null);
        if (showFind) setShowFind(false);
        if (showFindInAll) setShowFindInAll(false);
        if (showShortcuts) setShowShortcuts(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    handleUndo,
    handleRedo,
    saveNow,
    handleRefresh,
    handleRenameChapterPrompt,
    markdown,
    handleFormat,
    handleCreateChapter,
    handleAddSingleFolder,
    handleAddMultipleFolders,
    bookConfig,
    activeBookId,
    activeChapterPath,
    activeChapter,
    openMenu,
    showFind,
    showFindInAll,
    showShortcuts,
  ]);

  useEffect(() => {
    if (!openMenu) return;
    const onDocDown = (e: MouseEvent) => {
      if (menubarRef.current && !menubarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener("mousedown", onDocDown);
    return () => window.removeEventListener("mousedown", onDocDown);
  }, [openMenu]);

  const handleMenuAction = useCallback(
    async (action: string) => {
      setOpenMenu(null);
      switch (action) {
        case "file:newChapter":
          handleCreateChapter();
          break;
        case "file:openFiles": {
          const res = await window.mbvApi.openFiles();
          if (res && res.bookId) {
            setBooks(res.workspace.books);
            setActiveBookId(res.bookId);
            if (res.relPath) setActiveChapterPath(res.relPath);
          }
          break;
        }
        case "file:importFiles": {
          if (!activeBookId) break;
          const added = await window.mbvApi.importFilesToBook(activeBookId);
          if (added.length > 0) {
            await refreshBook(activeBookId);
            setActiveChapterPath(added[0]);
          }
          break;
        }
        case "file:addFolder":
          await handleAddSingleFolder();
          break;
        case "file:addMultipleFolders":
          await handleAddMultipleFolders();
          break;
        case "file:save":
          await saveNow(markdown);
          break;
        case "file:saveAs":
          await window.mbvApi.saveChapterAs(activeChapter?.name || "chapter.md", markdown);
          break;
        case "file:duplicateChapter":
          if (activeBookId && activeChapterPath) {
            const dup = await window.mbvApi.duplicateChapter(activeBookId, activeChapterPath);
            await refreshBook(activeBookId);
            setActiveChapterPath(dup.relPath);
          }
          break;
        case "file:renameChapter":
          if (activeBookId && activeChapterPath) {
            handleRenameChapterPrompt(activeChapterPath);
          }
          break;
        case "file:export":
          if (bookConfig) setShowExportModal(true);
          break;
        case "file:revealActiveBook":
          if (activeBookId) await window.mbvApi.revealPath(activeBookId);
          break;
        case "file:quit":
          await window.mbvApi.windowCommand("quit");
          break;
        case "book:indexDesigner":
          if (bookConfig) setShowIndexModal(true);
          break;
        case "book:headerFooter":
          if (bookConfig) setShowHfModal(true);
          break;
        case "edit:undo":
          handleUndo();
          break;
        case "edit:redo":
          handleRedo();
          break;
        case "edit:cut":
          document.execCommand("cut");
          break;
        case "edit:copy":
          document.execCommand("copy");
          break;
        case "edit:paste":
          document.execCommand("paste");
          break;
        case "edit:selectAll":
          document.execCommand("selectAll");
          break;
        case "edit:find":
          setShowFind(true);
          break;
        case "edit:findInAll":
          if (activeBookId) setShowFindInAll(true);
          break;
        case "view:split":
          setViewMode("split");
          break;
        case "view:preview":
          setViewMode("preview");
          break;
        case "view:editor":
          setViewMode("editor");
          break;
        case "view:book":
          setViewMode("book");
          break;
        case "view:toggleSidebar":
          setSidebarOpen((s) => !s);
          break;
        case "view:toggleTheme": {
          const next = theme === "dark" ? "light" : "dark";
          setTheme(next);
          window.mbvApi.setTheme(next);
          break;
        }
        case "view:toggleLineNumbers":
          if (activeBookId && bookConfig) {
            const updated = await window.mbvApi.saveBookConfig(activeBookId, {
              codeConfig: {
                ...bookConfig.codeConfig,
                showLineNumbers: !bookConfig.codeConfig.showLineNumbers,
              },
            });
            setBookConfig(updated);
          }
          break;
        case "view:zoomIn":
          await window.mbvApi.windowCommand("zoomIn");
          break;
        case "view:zoomOut":
          await window.mbvApi.windowCommand("zoomOut");
          break;
        case "view:resetZoom":
          await window.mbvApi.windowCommand("resetZoom");
          break;
        case "view:toggleDevTools":
          await window.mbvApi.windowCommand("toggleDevTools");
          break;
        case "help:shortcuts":
          setShowShortcuts(true);
          break;
        case "help:updates":
          setShowUpdateModal(true);
          break;
      }
    },
    [
      handleCreateChapter,
      handleAddSingleFolder,
      handleAddMultipleFolders,
      handleRenameChapterPrompt,
      handleUndo,
      handleRedo,
      saveNow,
      markdown,
      bookConfig,
      activeBookId,
      activeChapterPath,
      activeChapter,
      refreshBook,
      theme,
    ]
  );

  // Native Electron Application Menu Actions (if triggered)
  useEffect(() => {
    return window.mbvApi.onMenuAction((action) => {
      void handleMenuAction(action);
    });
  }, [handleMenuAction]);

  const indexEntries: IndexEntry[] = useMemo(() => {
    if (!bookConfig || allChaptersData.length === 0) return [];
    return buildBookIndex(allChaptersData, bookConfig.indexConfig);
  }, [allChaptersData, bookConfig]);

  const wordCount = markdown.trim() ? markdown.trim().split(/\s+/).length : 0;

  return (
    <div className="app-shell">
      {/* Single-Line Top Menu Bar + Studio Actions + Top-Right Brand & Address */}
      <header className="app-header">
        <div className="header-left" ref={menubarRef}>
          <div className="top-menubar">
            {(
              [
                {
                  id: "file" as const,
                  label: "File",
                  items: [
                    { label: "New Chapter...", shortcut: "Ctrl+N", action: "file:newChapter", disabled: !activeBookId },
                    { label: "Open File(s)...", shortcut: "Ctrl+O", action: "file:openFiles" },
                    { label: "Add Existing File(s) to Book...", action: "file:importFiles", disabled: !activeBookId },
                    { divider: true },
                    { label: "Add Book Folder...", shortcut: "Ctrl+Alt+O", action: "file:addFolder" },
                    { label: "Add Multiple Book Folders...", shortcut: "Ctrl+Shift+O", action: "file:addMultipleFolders" },
                    { divider: true },
                    { label: "Save Chapter", shortcut: "Ctrl+S", action: "file:save", disabled: !activeChapter },
                    { label: "Save Chapter As...", shortcut: "Ctrl+Shift+S", action: "file:saveAs", disabled: !activeChapter },
                    { label: "Duplicate Chapter", action: "file:duplicateChapter", disabled: !activeChapter },
                    { label: "Rename Chapter...", shortcut: "F2", action: "file:renameChapter", disabled: !activeChapter },
                    { divider: true },
                    { label: "Export Book / Note...", shortcut: "Ctrl+E", action: "file:export", disabled: !bookConfig },
                    { label: "Reveal Active Folder in Explorer", action: "file:revealActiveBook", disabled: !activeBookId },
                    { divider: true },
                    { label: "Book Index Settings...", action: "book:indexDesigner", disabled: !bookConfig },
                    { label: "Programmable Header & Footer...", action: "book:headerFooter", disabled: !bookConfig },
                    { divider: true },
                    { label: "Exit", action: "file:quit" },
                  ],
                },
                {
                  id: "edit" as const,
                  label: "Edit",
                  items: [
                    { label: "Undo", shortcut: "Ctrl+Z", action: "edit:undo" },
                    { label: "Redo", shortcut: "Ctrl+Y", action: "edit:redo" },
                    { divider: true },
                    { label: "Cut", shortcut: "Ctrl+X", action: "edit:cut" },
                    { label: "Copy", shortcut: "Ctrl+C", action: "edit:copy" },
                    { label: "Paste", shortcut: "Ctrl+V", action: "edit:paste" },
                    { label: "Select All", shortcut: "Ctrl+A", action: "edit:selectAll" },
                    { divider: true },
                    { label: "Find & Replace", shortcut: "Ctrl+F", action: "edit:find" },
                    { label: "Find in All Book Files...", shortcut: "Ctrl+Shift+F", action: "edit:findInAll", disabled: !activeBookId },
                  ],
                },
                {
                  id: "view" as const,
                  label: "View",
                  items: [
                    { label: sidebarOpen ? "Hide Left Sidebar" : "Show Left Sidebar", shortcut: "Ctrl+\\", action: "view:toggleSidebar" },
                    { divider: true },
                    { label: "Split View", shortcut: "Ctrl+1", action: "view:split" },
                    { label: "Preview Only", shortcut: "Ctrl+2", action: "view:preview" },
                    { label: "Source Only", shortcut: "Ctrl+3", action: "view:editor" },
                    { label: "Full Book View", shortcut: "Ctrl+4", action: "view:book" },
                    { divider: true },
                    { label: "Toggle Dark / Light Theme", action: "view:toggleTheme" },
                    { label: "Toggle Code Block Line Numbers", action: "view:toggleLineNumbers", disabled: !bookConfig },
                    { divider: true },
                    { label: "Zoom In", action: "view:zoomIn" },
                    { label: "Zoom Out", action: "view:zoomOut" },
                    { label: "Reset Zoom", action: "view:resetZoom" },
                    { label: "Toggle Developer Tools", action: "view:toggleDevTools" },
                  ],
                },
                {
                  id: "help" as const,
                  label: "Help",
                  items: [
                    { label: "Keyboard Shortcuts", shortcut: "Ctrl+/", action: "help:shortcuts" },
                    { divider: true },
                    { label: "Check / Install App Update...", action: "help:updates" },
                  ],
                },
              ] as Array<{
                id: "file" | "edit" | "view" | "help";
                label: string;
                items: Array<
                  | { divider: true }
                  | { label: string; shortcut?: string; action: string; disabled?: boolean }
                >;
              }>
            ).map((menu) => (
              <div key={menu.id} className="menubar-group">
                <button
                  type="button"
                  className={`menubar-trigger ${openMenu === menu.id ? "open" : ""}`}
                  onClick={() => setOpenMenu((cur) => (cur === menu.id ? null : menu.id))}
                  onMouseEnter={() => {
                    if (openMenu && openMenu !== menu.id) setOpenMenu(menu.id);
                  }}
                >
                  {menu.label}
                </button>
                {openMenu === menu.id && (
                  <div className="menubar-dropdown">
                    {menu.items.map((item, idx) =>
                      "divider" in item ? (
                        <div key={idx} className="menubar-divider" />
                      ) : (
                        <button
                          key={item.action}
                          type="button"
                          className="menubar-item"
                          disabled={item.disabled}
                          onClick={() => void handleMenuAction(item.action)}
                        >
                          <span>{item.label}</span>
                          {item.shortcut && <span className="menubar-shortcut">{item.shortcut}</span>}
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="toolbar-divider" />

          <button
            className="tool-btn"
            disabled={!bookConfig}
            onClick={() => setShowIndexModal(true)}
            title="Design Book Index / TOC Depth"
          >
            📑 Index
          </button>
          <button
            className="tool-btn"
            disabled={!bookConfig}
            onClick={() => setShowPageSetup(true)}
            title="Configure Book Page Size & Margins (A4, Letter, etc.)"
          >
            📄 Page Setup
          </button>
          <button
            className="tool-btn"
            disabled={!bookConfig}
            onClick={() => setShowHfModal(true)}
            title="Configure Programmable Header & Footer"
          >
            🧩 Header/Footer
          </button>
          <button
            className="tool-btn tool-btn-primary"
            disabled={!bookConfig}
            onClick={() => setShowExportModal(true)}
          >
            📤 Export
          </button>
          <button
            className="tool-btn"
            onClick={() => setShowShortcuts(true)}
            title="Keyboard Shortcuts (Ctrl+/)"
          >
            ⌨ Shortcuts
          </button>
          <button
            className="tool-btn"
            onClick={() => setShowAppearance(true)}
            title="Theme (Dark, Light, High Contrast, Sepia) & Font Customization"
          >
            🎨 Theme
          </button>
          {(updateStatus?.updateAvailable || updateStatus?.sameVersionNewerBuild) && (
            <button
              className="tool-btn tool-btn-primary"
              onClick={() => setShowUpdateModal(true)}
              title="A newer Windows installer (.exe) is available — click to install & relaunch"
            >
              🔄 Update{updateStatus.latestVersion ? ` v${updateStatus.latestVersion}` : ""}
            </button>
          )}
        </div>

        <div className="header-right">
          {activeBook && (
            <div className="header-meta-pill" title={activeBook.path}>
              {activeBook.path}
            </div>
          )}
          <div className="app-logo">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
              <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
            </svg>
            <span>Markdown Book Viewer</span>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="workspace-container">
        {sidebarOpen && (
          <BookSidebar
            books={books}
            activeBookId={activeBookId}
            chapters={chaptersMeta}
            activeChapterPath={activeChapterPath}
            indexEntries={indexEntries}
            onAddBooks={handleAddMultipleFolders}
            onSelectBook={(id) => {
              setActiveBookId(id);
              window.mbvApi.setActiveBook(id);
            }}
            onRemoveBook={async (id) => {
              const ws = await window.mbvApi.removeBook(id);
              setBooks(ws.books);
              setActiveBookId(ws.activeBookId);
            }}
            onRenameBook={handleRenameBookPrompt}
            onRevealBook={(id) => window.mbvApi.revealPath(id)}
            onCloseSidebar={() => setSidebarOpen(false)}
            onSelectChapter={(relPath) => {
              if (markdown !== savedMarkdown) saveNow(markdown);
              setActiveChapterPath(relPath);
            }}
            onCreateChapter={handleCreateChapter}
            onRenameChapter={handleRenameChapterPrompt}
            onDuplicateChapter={async (relPath) => {
              if (!activeBookId) return;
              const dup = await window.mbvApi.duplicateChapter(activeBookId, relPath);
              await refreshBook(activeBookId);
              setActiveChapterPath(dup.relPath);
            }}
            onRemoveChapterFromWorkspace={async (relPath) => {
              if (!activeBookId) return;
              await window.mbvApi.removeChapterFromWorkspace(activeBookId, relPath);
              await refreshBook(activeBookId);
            }}
            onDeleteChapter={async (relPath) => {
              if (!activeBookId) return;
              await window.mbvApi.deleteChapter(activeBookId, relPath);
              await refreshBook(activeBookId);
            }}
            onRevealChapter={(relPath) => {
              if (activeBookId) window.mbvApi.revealPath(activeBookId, relPath);
            }}
            onReorderChapters={async (order) => {
              if (!activeBookId) return;
              await window.mbvApi.reorderChapters(activeBookId, order);
              await refreshBook(activeBookId);
            }}
            onJumpToIndexEntry={(entry) => {
              if (entry.chapterRelPath && entry.chapterRelPath !== activeChapterPath) {
                setActiveChapterPath(entry.chapterRelPath);
              }
              if (viewMode === "book" && bookContainerRef.current) {
                const target = bookContainerRef.current.querySelector(`#${CSS.escape(entry.anchor)}`);
                target?.scrollIntoView({ behavior: "smooth", block: "start" });
              }
            }}
            onOpenIndexDesigner={() => setShowIndexModal(true)}
            onOpenHeaderFooter={() => setShowHfModal(true)}
            onOpenFindInAll={() => setShowFindInAll(true)}
          />
        )}

        <main className="main-content">
          {/* Primary Editor Toolbar */}
          <div className="pane-toolbar">
            <div className="toolbar-group">
              {!sidebarOpen && (
                <button
                  className="tool-btn"
                  onClick={() => setSidebarOpen(true)}
                  title="Open Left Sidebar (Ctrl+\)"
                >
                  ☰ Sidebar
                </button>
              )}
              <div className="toolbar-title">
                <span>{activeChapter ? activeChapter.relPath : "No chapter selected"}</span>
                <span className="md-stats-badge">
                  {wordCount} words • {markdown.length} chars
                </span>
              </div>
            </div>

            <div className="toolbar-group">
              <button className={`tool-btn ${viewMode === "split" ? "active" : ""}`} onClick={() => setViewMode("split")}>Split</button>
              <button className={`tool-btn ${viewMode === "preview" ? "active" : ""}`} onClick={() => setViewMode("preview")}>Preview</button>
              <button className={`tool-btn ${viewMode === "editor" ? "active" : ""}`} onClick={() => setViewMode("editor")}>Source</button>
              <button className={`tool-btn ${viewMode === "book" ? "active" : ""}`} onClick={() => setViewMode("book")}>📖 Book View</button>

              <div className="toolbar-divider" />

              <button className="tool-btn" disabled={!historyRef.current.canUndo()} onClick={handleUndo}>↶ Undo</button>
              <button className="tool-btn" disabled={!historyRef.current.canRedo()} onClick={handleRedo}>↷ Redo</button>
              <button className={`tool-btn ${showFind ? "active" : ""}`} onClick={() => setShowFind((s) => !s)}>🔍 Find</button>

              <div className="toolbar-divider" />

              <div className={`autosave-pill ${autosaveStatus.type}`}>
                <span className="autosave-dot" />
                <span>{autosaveStatus.text}</span>
              </div>
              <button
                className={`tool-btn ${autoSaveEnabled ? "active" : ""}`}
                title={autoSaveEnabled ? "Auto Save is ON (saves 750ms after typing)" : "Auto Save is OFF (manual Save / Ctrl+S)"}
                onClick={handleToggleAutoSave}
              >
                {autoSaveEnabled ? "Auto Save: On" : "Auto Save: Off"}
              </button>
              <button className="tool-btn tool-btn-primary" disabled={!activeChapter} onClick={() => saveNow(markdown)}>Save</button>
              <button
                className="tool-btn"
                disabled={isRefreshing}
                title="Refresh folders, chapters, and active file from disk (F5)"
                onClick={() => void handleRefresh()}
              >
                {isRefreshing ? "Refreshing..." : "↻ Refresh"}
              </button>
              <button
                className="tool-btn"
                disabled={!markdown}
                onClick={() => navigator.clipboard.writeText(markdown)}
              >
                Copy
              </button>
            </div>
          </div>

          {viewMode !== "book" && bookConfig && (
            <FormattingRibbon
              showLineNumbers={bookConfig.codeConfig.showLineNumbers}
              onFormat={handleFormat}
              onInsertImage={() => fileInputRef.current?.click()}
              onOpenExcalidraw={() => setExcalidrawTarget({ open: true, editSvg: null })}
              onToggleLineNumbers={async () => {
                if (!activeBookId || !bookConfig) return;
                const updated = await window.mbvApi.saveBookConfig(activeBookId, {
                  codeConfig: {
                    ...bookConfig.codeConfig,
                    showLineNumbers: !bookConfig.codeConfig.showLineNumbers,
                  },
                });
                setBookConfig(updated);
              }}
            />
          )}

          <FindReplaceBar
            isOpen={showFind && viewMode !== "book"}
            text={markdown}
            textareaRef={textareaRef}
            onReplaceText={(next) => handleContentChange(next, true)}
            onClose={() => setShowFind(false)}
          />

          {!activeBookId ? (
            <div className="empty-state">
              <h3>Welcome to Markdown Book Viewer</h3>
              <p>Add one or more folders from the left sidebar (or File → Add Multiple Book Folders) to open your notes &amp; chapters.</p>
              <button className="tool-btn tool-btn-primary" onClick={handleAddMultipleFolders}>
                + Add Book Folders
              </button>
            </div>
          ) : viewMode === "book" && bookConfig ? (
            <BookReader
              bookId={activeBookId}
              config={bookConfig}
              chapters={allChaptersData}
              indexEntries={indexEntries}
              containerRef={bookContainerRef}
            />
          ) : (
            <div className="md-view-wrapper">
              {(viewMode === "split" || viewMode === "editor") && (
                <SourceEditor
                  value={markdown}
                  textareaRef={textareaRef}
                  onChange={handleContentChange}
                  onPasteOrDropImage={handlePasteOrDropImage}
                  onJumpToPreviewLine={(lineText, lineNumber) => {
                    const pEl = previewRef.current;
                    if (!pEl) return;
                    const exactAll = Array.from(pEl.querySelectorAll(`[data-line="${lineNumber}"]`));
                    let match: Element | undefined = exactAll.length > 0 ? exactAll[exactAll.length - 1] : undefined;
                    if (!match) {
                      const ranged = Array.from(pEl.querySelectorAll("[data-line][data-end-line]"));
                      for (const el of ranged) {
                        const startLn = Number(el.getAttribute("data-line") || "0");
                        const endLn = Number(el.getAttribute("data-end-line") || "0");
                        if (startLn <= lineNumber && lineNumber <= endLn) {
                          match = el;
                        }
                      }
                    }
                    if (!match) {
                      const withLines = Array.from(pEl.querySelectorAll("[data-line]"));
                      for (const el of withLines) {
                        const ln = Number(el.getAttribute("data-line") || "0");
                        if (ln <= lineNumber) match = el;
                      }
                      if (!match && withLines.length > 0) match = withLines[0];
                    }
                    if (!match && lineText) {
                      const clean = lineText.replace(/^#{1,6}\s+/, "").replace(/[*_`~]/g, "").trim().slice(0, 60);
                      if (clean) {
                        const candidates = Array.from(pEl.querySelectorAll("h1,h2,h3,h4,h5,h6,p,li,blockquote,pre,.code-line,td"));
                        match = candidates.find((el) => (el.textContent || "").includes(clean));
                      }
                    }
                    if (match) {
                      match.scrollIntoView({ behavior: "smooth", block: "center" });
                      match.classList.remove("sync-flash");
                      void (match as HTMLElement).offsetWidth;
                      match.classList.add("sync-flash");
                    }
                  }}
                />
              )}
              {(viewMode === "split" || viewMode === "preview") && bookConfig && (
                <RichPreview
                  markdown={markdown}
                  bookId={activeBookId}
                  chapterRelPath={activeChapterPath}
                  codeConfig={bookConfig.codeConfig}
                  refreshKey={diagramRefreshKey}
                  assetBaseUrl={assetBaseUrl}
                  previewRef={previewRef}
                  onSyncFromPreview={handleContentChange}
                  onPasteOrDropImage={handlePasteOrDropImage}
                  onEditDiagram={(svgRelPath) => setExcalidrawTarget({ open: true, editSvg: svgRelPath })}
                  onDeleteFigure={(relSrc) => {
                    if (!window.confirm(`Remove "${relSrc}" from this document?`)) return;
                    const escaped = relSrc.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
                    const next = markdown
                      .replace(new RegExp(`!\\[[^\\]]*\\]\\(${escaped}\\)\\s*`, "g"), "")
                      .replace(/\n{3,}/g, "\n\n");
                    handleContentChange(next, true);
                  }}
                  onJumpToSourceSnippet={(snippet, lineNumber, clickedWord) => {
                    const ta = textareaRef.current;
                    if (!ta) return;
                    let pos = -1;
                    let selLen = snippet.length;
                    const lines = markdown.split("\n");
                    if (lineNumber && lineNumber >= 1) {
                      const idx = Math.min(Math.max(0, lineNumber - 1), lines.length - 1);
                      pos = lines.slice(0, idx).reduce((acc, l) => acc + l.length + 1, 0);
                      const lineStr = lines[idx] || "";
                      selLen = lineStr.length;
                      if (clickedWord && clickedWord.length > 0 && clickedWord.length <= lineStr.length) {
                        let wIdx = lineStr.indexOf(clickedWord);
                        if (wIdx < 0) wIdx = lineStr.toLowerCase().indexOf(clickedWord.toLowerCase());
                        if (wIdx >= 0) {
                          pos += wIdx;
                          selLen = clickedWord.length;
                        }
                      }
                    }
                    if (pos < 0 && snippet) {
                      const idx = markdown.indexOf(snippet);
                      if (idx >= 0) {
                        pos = idx;
                      } else {
                        const lowerIdx = markdown.toLowerCase().indexOf(snippet.toLowerCase());
                        if (lowerIdx >= 0) {
                          pos = lowerIdx;
                        } else {
                          const targetSnippet = snippet.toLowerCase().slice(0, 40);
                          const matchedLineIdx = lines.findIndex((l) =>
                            l.replace(/[#*_`~>\[\]()]/g, "").toLowerCase().includes(targetSnippet)
                          );
                          if (matchedLineIdx >= 0) {
                            pos = lines.slice(0, matchedLineIdx).reduce((acc, l) => acc + l.length + 1, 0);
                            selLen = lines[matchedLineIdx].length;
                          }
                        }
                      }
                    }
                    if (pos < 0) return;
                    const style = window.getComputedStyle(ta);
                    const mirror = document.createElement("div");
                    mirror.style.position = "absolute";
                    mirror.style.visibility = "hidden";
                    mirror.style.boxSizing = style.boxSizing;
                    mirror.style.width = `${ta.clientWidth}px`;
                    mirror.style.fontFamily = style.fontFamily;
                    mirror.style.fontSize = style.fontSize;
                    mirror.style.lineHeight = style.lineHeight;
                    mirror.style.letterSpacing = style.letterSpacing;
                    mirror.style.padding = style.padding;
                    mirror.style.whiteSpace = "pre-wrap";
                    mirror.style.overflowWrap = "anywhere";
                    mirror.textContent = markdown.slice(0, pos);
                    const marker = document.createElement("span");
                    marker.textContent = markdown.slice(pos, pos + selLen) || "\u200b";
                    mirror.appendChild(marker);
                    document.body.appendChild(mirror);
                    const top = marker.offsetTop;
                    document.body.removeChild(mirror);
                    ta.focus();
                    ta.setSelectionRange(pos, pos + selLen);
                    ta.scrollTop = Math.max(0, top - ta.clientHeight / 3);
                  }}
                  onOpenImageLightbox={(src) => setLightboxSrc(src)}
                />
              )}
            </div>
          )}
        </main>
      </div>

      {/* Hidden Image File Picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) await handlePasteOrDropImage(f);
          e.target.value = "";
        }}
      />

      {/* Modals */}
      {showIndexModal && bookConfig && activeBookId && (
        <IndexDesigner
          config={bookConfig}
          onSave={async (partial) => {
            const updated = await window.mbvApi.saveBookConfig(activeBookId, partial);
            setBookConfig(updated);
          }}
          onClose={() => setShowIndexModal(false)}
        />
      )}

      {showHfModal && bookConfig && activeBookId && (
        <HeaderFooterModal
          bookTitle={bookConfig.title}
          config={bookConfig.headerFooter}
          onSave={async (headerFooter) => {
            const updated = await window.mbvApi.saveBookConfig(activeBookId, { headerFooter });
            setBookConfig(updated);
          }}
          onClose={() => setShowHfModal(false)}
        />
      )}

      {showPageSetup && bookConfig && activeBookId && (
        <PageSetupModal
          config={bookConfig.pageConfig}
          onSave={async (pageConfig) => {
            const updated = await window.mbvApi.saveBookConfig(activeBookId, { pageConfig });
            setBookConfig(updated);
          }}
          onClose={() => setShowPageSetup(false)}
        />
      )}

      {showAppearance && (
        <AppearanceModal
          theme={theme}
          prefs={uiPrefs}
          onApply={async (nextTheme, nextPrefs) => {
            setTheme(nextTheme);
            setUiPrefs(nextPrefs);
            await window.mbvApi.setTheme(nextTheme);
            await window.mbvApi.setUiPreferences(nextPrefs);
          }}
          onClose={() => setShowAppearance(false)}
        />
      )}

      {excalidrawTarget.open && activeBookId && (
        <ExcalidrawModal
          bookId={activeBookId}
          editSvgRelPath={excalidrawTarget.editSvg}
          theme={theme}
          onSaveDiagram={(svgRelPath, isNew) => {
            if (isNew) {
              insertSnippetAtCursor(`\n![Diagram](${svgRelPath})\n`);
            } else {
              setDiagramRefreshKey((k) => k + 1);
            }
          }}
          onClose={() => setExcalidrawTarget({ open: false, editSvg: null })}
        />
      )}

      {showExportModal && bookConfig && activeBookId && (
        <ExportModal
          bookId={activeBookId}
          config={bookConfig}
          chapters={allChaptersData}
          activeChapter={activeChapter}
          indexEntries={indexEntries}
          onSaveBookConfig={async (partial) => {
            const updated = await window.mbvApi.saveBookConfig(activeBookId, partial);
            setBookConfig(updated);
          }}
          onClose={() => setShowExportModal(false)}
        />
      )}

      {showFindInAll && activeBookId && (
        <FindInAllModal
          chapters={allChaptersData}
          onJumpToMatch={(relPath, offset, length) => {
            if (viewMode === "book" || viewMode === "preview") {
              setViewMode("split");
            }
            if (relPath === activeChapterPath && textareaRef.current) {
              const ta = textareaRef.current;
              ta.focus();
              ta.setSelectionRange(offset, offset + length);
            } else {
              pendingSelectionRef.current = { start: offset, end: offset + length };
              setActiveChapterPath(relPath);
            }
          }}
          onReplaceAllInBook={async (query, replacement, caseSensitive) => {
            const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const re = new RegExp(escaped, caseSensitive ? "g" : "gi");
            let changedCount = 0;
            for (const ch of allChaptersData) {
              if (re.test(ch.content)) {
                const updated = ch.content.replace(re, replacement);
                await window.mbvApi.saveChapter(activeBookId, ch.relPath, updated);
                if (ch.relPath === activeChapterPath) {
                  setMarkdown(updated);
                  setSavedMarkdown(updated);
                  historyRef.current.pushState(updated, true);
                }
                changedCount++;
              }
              re.lastIndex = 0;
            }
            await refreshBook(activeBookId);
            return changedCount;
          }}
          onClose={() => setShowFindInAll(false)}
        />
      )}

      {showShortcuts && <ShortcutsModal onClose={() => setShowShortcuts(false)} />}

      {showUpdateModal && (
        <UpdateModal
          initialStatus={updateStatus}
          onStatusUpdated={(next) => setUpdateStatus(next)}
          onClose={() => setShowUpdateModal(false)}
        />
      )}

      {promptReq && <InputPromptModal request={promptReq} onClose={() => setPromptReq(null)} />}

      <ImageLightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />
    </div>
  );
};
