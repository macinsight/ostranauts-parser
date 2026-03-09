import fs from "node:fs";
import path from "node:path";

export interface RawDocument {
  filePath: string;
  relativePath: string;
  folder: string;
  content: unknown;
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
        const content = JSON.parse(raw);

        documents.push({
          filePath: fullPath,
          relativePath,
          folder,
          content,
        });
      } catch (error) {
        console.warn(`Failed to parse JSON: ${fullPath}`, error);
      }
    }
  }

  walk(rootDir);
  return documents;
}
