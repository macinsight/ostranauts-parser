import { NextResponse } from "next/server";
import { loadOstranautsData } from "@/lib/ostranauts/load-data";
import { normalizeDocuments } from "@/lib/ostranauts/normalize";

export async function GET() {
  const rootDir = process.env.OSTRANAUTS_DATA_DIR;

  if (!rootDir) {
    return NextResponse.json(
      { error: "OSTRANAUTS_DATA_DIR is not set." },
      { status: 500 }
    );
  }

  const files = loadOstranautsData(rootDir);
  const dataset = normalizeDocuments(files, rootDir);

  return NextResponse.json(dataset);
}
