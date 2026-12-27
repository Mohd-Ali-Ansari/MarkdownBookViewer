export type {
  BookConfig,
  BookEntry,
  ChapterData,
  ChapterMeta,
  CodeConfig,
  ExportRequest,
  HeaderFooterConfig,
  HeaderFooterSlots,
  IndexConfig,
  MermaidCompressionBucket,
  MermaidExportConfig,
  NumberingStyle,
  PageConfig,
  PageSizeName,
  SaveAssetResult,
  ThemeName,
  UiPreferences,
  UpdateCheckResult,
  WorkspaceConfig,
} from "../../electron/types";

export interface IndexEntry {
  kind: "chapter" | "heading";
  level: number;
  depth: number;
  label: string;
  text: string;
  chapterRelPath: string;
  anchor: string;
  line?: number;
  pageNumber?: number;
}
