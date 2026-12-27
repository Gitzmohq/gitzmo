export type ImportKind = "import" | "require" | "reexport" | "dynamic";

export type ImportRef = {
  specifier: string;
  line?: number;
  typeOnly?: boolean;
  kind: ImportKind;
};

export type FileAnalysis = {
  language: string;
  imports: ImportRef[];
  exports: string[];
  loc: number;
  functionCount: number;
  cyclomaticComplexity: number;
};
