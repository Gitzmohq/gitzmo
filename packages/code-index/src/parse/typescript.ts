import ts from "typescript";
import type { FileAnalysis, ImportKind, ImportRef } from "./types";

function scriptKindForLanguage(language: string): ts.ScriptKind {
  switch (language) {
    case "tsx":
      return ts.ScriptKind.TSX;
    case "jsx":
      return ts.ScriptKind.JSX;
    case "js":
      return ts.ScriptKind.JS;
    default:
      return ts.ScriptKind.TS;
  }
}

function isTypeOnlyImportOrExport(node: ts.Node): boolean {
  if (ts.isImportDeclaration(node)) {
    return Boolean(node.importClause?.isTypeOnly);
  }
  if (ts.isExportDeclaration(node)) {
    return Boolean(node.isTypeOnly);
  }
  return false;
}

function lineOfNode(sourceFile: ts.SourceFile, node: ts.Node): number {
  const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
  return line + 1;
}

function collectImportsExports(
  sourceFile: ts.SourceFile,
  imports: ImportRef[],
  exports: string[],
): void {
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && node.moduleSpecifier) {
      const specifier = (node.moduleSpecifier as ts.StringLiteral).text;
      const typeOnly = isTypeOnlyImportOrExport(node);
      imports.push({
        specifier,
        line: lineOfNode(sourceFile, node),
        typeOnly,
        kind: "import",
      });
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      const specifier = (node.moduleSpecifier as ts.StringLiteral).text;
      imports.push({
        specifier,
        line: lineOfNode(sourceFile, node),
        typeOnly: isTypeOnlyImportOrExport(node),
        kind: "reexport",
      });
    } else if (ts.isExportDeclaration(node) && !node.moduleSpecifier && node.exportClause) {
      if (ts.isNamedExports(node.exportClause)) {
        for (const el of node.exportClause.elements) {
          const name = el.name.text;
          exports.push(name);
        }
      }
    } else if (ts.isExportAssignment(node)) {
      exports.push("default");
    } else if (
      ts.isVariableStatement(node) &&
      node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
    ) {
      for (const decl of node.declarationList.declarations) {
        if (ts.isIdentifier(decl.name)) exports.push(decl.name.text);
      }
    } else if (
      ts.isFunctionDeclaration(node) &&
      node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
    ) {
      exports.push(node.name?.text ?? "default");
    } else if (
      ts.isClassDeclaration(node) &&
      node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
    ) {
      exports.push(node.name?.text ?? "default");
    } else if (ts.isCallExpression(node)) {
      const expr = node.expression;
      const arg = node.arguments[0];
      if (ts.isIdentifier(expr) && expr.text === "require" && arg && ts.isStringLiteral(arg)) {
        imports.push({
          specifier: arg.text,
          line: lineOfNode(sourceFile, node),
          typeOnly: false,
          kind: "require",
        });
      } else if (expr.kind === ts.SyntaxKind.ImportKeyword && arg && ts.isStringLiteral(arg)) {
        imports.push({
          specifier: arg.text,
          line: lineOfNode(sourceFile, node),
          typeOnly: false,
          kind: "dynamic",
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
}

function countLoc(content: string): number {
  let count = 0;
  for (const line of content.split(/\r?\n/)) {
    if (line.trim().length > 0) count += 1;
  }
  return count;
}

function countFunctionsAndComplexity(sourceFile: ts.SourceFile): {
  functionCount: number;
  cyclomaticComplexity: number;
} {
  let functionCount = 0;
  let decisionPoints = 0;

  const visit = (node: ts.Node) => {
    if (
      ts.isFunctionDeclaration(node) ||
      ts.isMethodDeclaration(node) ||
      ts.isArrowFunction(node) ||
      ts.isFunctionExpression(node)
    ) {
      functionCount += 1;
    }
    if (
      ts.isIfStatement(node) ||
      ts.isForStatement(node) ||
      ts.isForOfStatement(node) ||
      ts.isForInStatement(node) ||
      ts.isWhileStatement(node) ||
      ts.isDoStatement(node) ||
      ts.isCaseClause(node) ||
      ts.isCatchClause(node) ||
      ts.isConditionalExpression(node)
    ) {
      decisionPoints += 1;
    }
    if (ts.isBinaryExpression(node)) {
      const op = node.operatorToken.kind;
      if (
        op === ts.SyntaxKind.AmpersandAmpersandToken ||
        op === ts.SyntaxKind.BarBarToken ||
        op === ts.SyntaxKind.QuestionQuestionToken
      ) {
        decisionPoints += 1;
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);

  return {
    functionCount,
    cyclomaticComplexity: 1 + decisionPoints,
  };
}

export function parseTypeScriptLike(
  content: string,
  language: "ts" | "tsx" | "js" | "jsx",
  filePath: string,
): FileAnalysis {
  const kind = scriptKindForLanguage(language);
  const sourceFile = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true, kind);
  const imports: ImportRef[] = [];
  const exports: string[] = [];
  collectImportsExports(sourceFile, imports, exports);
  const { functionCount, cyclomaticComplexity } = countFunctionsAndComplexity(sourceFile);

  return {
    language,
    imports,
    exports,
    loc: countLoc(content),
    functionCount,
    cyclomaticComplexity,
  };
}
