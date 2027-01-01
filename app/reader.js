import { dayNumber, todayUK } from './reminders.mjs';
import { statementDay } from '../public/payoff.mjs';
import { comparisonDetails, statementHash } from '../public/card-comparison.mjs';
import { hasStatementFigures, pageLines, parseStatement } from '../public/parser.mjs';
async function readPageItems(page) {
  // Safari may support stream readers without supporting async iteration of streams.
  const reader = page.streamTextContent().getReader();
  const items = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return items;
      items.push(...value.items);
    }
  } finally {
    reader.releaseLock();
  }
}

// Keep the existing PDF.js builds and worker on this origin. Load them only after selection.
export async function readPDF(file, progress, existing = [], onHeader) {
  if (file.size > 15 * 1024 * 1024 || !(file.type === 'application/pdf' || /\.pdf$/i.test(file.name)))
    throw Error('Choose a PDF of 15 MB or less.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const fileHash = await statementHash(bytes);
  const duplicate = 'This file is already included. Choose a statement for another card.';
  if (existing.some((item) => item.comparison.fileHash === fileHash)) throw Error(duplicate);
  const pdfjs = await import(/* webpackIgnore: true */ '/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
  async function extract(compat) {
    const task = pdfjs.getDocument({
      data: bytes.slice(),
      isEvalSupported: false,
      useWorkerFetch: false,
      ...(compat
        ? { isOffscreenCanvasSupported: false, isImageDecoderSupported: false, useWasm: false }
        : {}),
    });
    try {
      const pdf = await task.promise;
      if (pdf.numPages > 30) throw Error('Choose a statement with 30 pages or fewer.');
      const pages = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        progress('Reading page ' + i + ' of ' + pdf.numPages + '…');
        const p = await pdf.getPage(i);
        const items = pdf.isPureXfa ? (await p.getTextContent()).items : await readPageItems(p);
        pages.push(pageLines(items));
      }
      return pages;
    } finally {
      await task.destroy().catch(() => {});
    }
  }
  let pages;
  try {
    pages = await extract(false);
  } catch (e) {
    if (e.name === 'PasswordException') throw Error('This file needs a password. Choose an unlocked PDF.');
    if (e.name === 'InvalidPDFException')
      throw Error('This file is not a readable PDF. Choose the original PDF from your card provider.');
    if (e.message.startsWith('Choose')) throw e;
    progress('Trying the PDF reader in compatibility mode…');
    await import(/* webpackIgnore: true */ '/pdf.worker.min.mjs');
    pages = await extract(true);
  }
  if (!pages.some((page) => page.length))
    throw Error('We couldn’t find readable text. Choose the original PDF from your card provider.');
  onHeader?.(pages[0]);
  const report = parseStatement(pages);
  const issued = statementDay(report.metrics.statementDate?.value);
  if (issued && dayNumber(issued) > todayUK())
    throw Error('Choose a statement dated today or earlier. This statement is dated in the future.');
  if (!hasStatementFigures(report))
    throw Error('No statement figures found. This PDF layout may not be supported yet.');
  const details = await comparisonDetails(pages);
  if (existing.some((item) => item.comparison.textHash === details.textHash)) throw Error(duplicate);
  return { ...report, comparison: { ...details, fileHash } };
}
