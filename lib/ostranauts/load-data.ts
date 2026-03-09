import fs from "node:fs";
import path from "node:path";
import JSON5 from "json5";

export interface RawDocument {
  filePath: string;
  relativePath: string;
  folder: string;
  content: unknown;
}

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function tryParseFile(raw: string, fullPath: string): unknown {
  const cleaned = stripBom(raw);

  try {
    return JSON.parse(cleaned);
  } catch {
    try {
      return JSON5.parse(cleaned);
    } catch (err) {
      console.warn(`Failed to parse JSON: ${fullPath}`);
      return undefined;
    }
  }
}

export function loadOstranautsData(rootDir: string): RawDocument[] {
  const documents: RawDocument[] = [];

  function walk(currentDir: string) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);

      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }

      if (!entry.isFile() || !entry.name.endsWith(".json")) {
        continue;
      }

      const relativePath = path.relative(rootDir, fullPath);
      const folder = relativePath.split(path.sep)[0] ?? "";

      try {
        const raw = fs.readFileSync(fullPath, "utf8");
        const content = tryParseFile(raw, fullPath);

        if (content === undefined) {
          continue;
        }

        documents.push({
          filePath: fullPath,
          relativePath,
          folder,
          content,
        });
      } catch {
        console.warn(`Failed to read file: ${fullPath}`);
      }
    }
  }

  walk(rootDir);
  return documents;
}
