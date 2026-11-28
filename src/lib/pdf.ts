import { extractText, getDocumentProxy } from "unpdf";

export async function extractPdfText(data: Uint8Array) {
  const pdf = await getDocumentProxy(data);
  if (pdf.numPages > 40) {
    throw new Error("This PDF has more than 40 pages. Split it and upload one statement at a time.");
  }
  const { text } = await extractText(pdf, { mergePages: true });
  return text;
}
