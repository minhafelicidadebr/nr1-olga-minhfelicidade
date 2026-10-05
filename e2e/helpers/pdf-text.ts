import { PDFDocument, PDFRawStream } from "pdf-lib";
import { inflateSync, unzlibSync } from "fflate";

function inflateStream(raw: Uint8Array): Uint8Array {
  try {
    return unzlibSync(raw);
  } catch {
    // Some PDF content streams are raw deflate or already uncompressed.
  }
  try {
    return inflateSync(raw);
  } catch {
    return raw;
  }
}

/** Extract text from every generated page stream, including later PDF pages. */
export async function extractPdfText(bytes: Uint8Array): Promise<string> {
  const doc = await PDFDocument.load(bytes);
  let out = "";
  for (const page of doc.getPages()) {
    const contents = page.node.Contents();
    if (!contents) continue;
    const refs =
      "asArray" in contents && typeof contents.asArray === "function"
        ? contents.asArray()
        : [contents];
    for (const ref of refs) {
      const stream = page.doc.context.lookup(ref);
      if (!(stream instanceof PDFRawStream)) continue;
      const text = Buffer.from(inflateStream(stream.contents)).toString("latin1");
      for (const match of text.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)) {
        out += Buffer.from(match[1], "hex").toString("latin1");
      }
    }
  }
  return out;
}
