export interface BookEntry {
  id: string;
  name: string;
  path: string;
  exists?: boolean;
}

export type ThemeName = "dark" | "light" | "high-contrast" | "high-contrast-light" | "sepia";

export interface UiPreferences {
  editorFontSize: number;
  previewFontSize: number;
  lineHeight: number;
  fontFamily: "system" | "serif" | "mono";
}

export interface WorkspaceConfig {
  books: BookEntry[];
  activeBookId: string | null;
  theme: ThemeName;
  uiPreferences: UiPreferences;
  updateReleaseDir?: string;
  sourceProjectDir?: string;
}

export interface UpdateCheckResult {
  currentVersion: string;
  releaseDir: string;
  sourceProjectDir: string;
  latestVersion: string | null;
  latestInstallerPath: string | null;
  latestInstallerModified: number | null;
  updateAvailable: boolean;
  sameVersionNewerBuild: boolean;
  installers: Array<{
    name: string;
    path: string;
    version: string | null;
    sizeBytes: number;
    modifiedMs: number;
  }>;
}

export type NumberingStyle = "none" | "decimal" | "roman" | "bullet";

export interface IndexConfig {
  enabled: boolean;
  title: string;
  minLevel: number;
  maxLevel: number;
  includeChapters: boolean;
  numberingStyle: NumberingStyle;
}

export interface CodeConfig {
  showLineNumbers: boolean;
  startLine: number;
  alwaysWrap: boolean;
}

export interface HeaderFooterSlots {
  left: string;
  center: string;
  right: string;
}

export interface HeaderFooterConfig {
  enabled: boolean;
  headerEnabled?: boolean;
  footerEnabled?: boolean;
  hideOnFirstPage: boolean;
  differentOddEven: boolean;
  showDivider: boolean;
  header: HeaderFooterSlots;
  footer: HeaderFooterSlots;
  customScript: string;
}

export type PageSizeName = "A4" | "Letter" | "Legal" | "A5" | "B5";

export interface PageConfig {
  pageSize: PageSizeName;
  orientation: "portrait" | "landscape";
  marginTop: number;
  marginBottom: number;
  marginLeft: number;
  marginRight: number;
  fontSize?: number;
  lineHeight?: number;
}

export interface MermaidCompressionBucket {
  maxNodes: number | null;
  maxCompressionPercent: number;
}

export interface MermaidExportConfig {
  minHeightPx: number;
  buckets: MermaidCompressionBucket[];
}

export interface BookConfig {
  title: string;
  author: string;
  subtitle: string;
  chapterOrder: string[];
  excludedChapters?: string[];
  includeSubfolders: boolean;
  indexConfig: IndexConfig;
  codeConfig: CodeConfig;
  headerFooter: HeaderFooterConfig;
  pageConfig: PageConfig;
  mermaidConfig?: MermaidExportConfig;
}

export interface ChapterMeta {
  relPath: string;
  name: string;
  stem: string;
  title: string;
  orderIndex: number;
  words: number;
  sizeBytes: number;
  lastModified: number;
}

export interface ChapterData extends ChapterMeta {
  content: string;
}

export interface SaveAssetResult {
  relPath: string;
  filename: string;
  url: string;
}

export interface ExportRequest {
  bookId: string;
  format: "html" | "pdf" | "docx" | "markdown";
  renderedHtml: string;
  chapters: ChapterData[];
  config: BookConfig;
  indexEntries: Array<{
    kind: "chapter" | "heading";
    level: number;
    depth: number;
    label: string;
    text: string;
    chapterRelPath: string;
    anchor: string;
    pageNumber?: number;
  }>;
  defaultFilename: string;
}

export interface IndividualChapterExportItem {
  filename: string;
  renderedHtml: string;
  chapter: ChapterData;
}

export interface ExportIndividualRequest {
  bookId: string;
  format: "html" | "pdf" | "docx" | "markdown";
  config: BookConfig;
  items: IndividualChapterExportItem[];
}
