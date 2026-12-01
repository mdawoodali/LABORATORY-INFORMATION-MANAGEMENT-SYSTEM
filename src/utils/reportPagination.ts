import { ReportFormData, TestRow, is7ColumnReport, isIso9001ReportLayout } from '@/types';

export interface PaginatedTestChunk {
  tests: TestRow[];
  cellPaddingY: number;
  endGapPx: number;
}

const MIN_CELL_PAD_Y = 8;
const DEFAULT_END_GAP_PX = 32;
const MIN_END_GAP_PX = 22;

function estimateCellLines(raw: string | undefined, baseCharsPerLine: number): number {
  const text = (raw ?? '').toString();
  if (!text.trim()) return 1;

  const segments = text.split('\n');
  let total = 0;
  for (const seg of segments) {
    const trimmed = seg.trim();
    if (!trimmed) {
      total += 1;
      continue;
    }
    const upperCount = (trimmed.match(/[A-Z]/g) || []).length;
    const isMostlyUpper = upperCount / Math.max(1, trimmed.length) > 0.55;
    const effectiveChars = isMostlyUpper ? baseCharsPerLine / 1.2 : baseCharsPerLine;

    // Simulate word-boundary wrapping so words don't pack unrealistically tightly
    const words = trimmed.split(/\s+/);
    let lineCount = 1;
    let currentLen = 0;
    for (const word of words) {
      if (word.length > effectiveChars) {
        if (currentLen > 0) {
          lineCount += 1;
          currentLen = 0;
        }
        const extraLines = Math.ceil(word.length / effectiveChars);
        lineCount += extraLines - 1;
        currentLen = word.length % effectiveChars || effectiveChars;
      } else if (currentLen === 0) {
        currentLen = word.length;
      } else if (currentLen + 1 + word.length <= effectiveChars) {
        currentLen += 1 + word.length;
      } else {
        lineCount += 1;
        currentLen = word.length;
      }
    }
    total += Math.max(1, lineCount);
  }
  return Math.max(1, total);
}

function estimateHeaderLines(data: ReportFormData, is7Col: boolean): number {
  if (is7Col) {
    return Math.max(
      estimateCellLines(data.tableHeader1 || 'Test', 13),
      estimateCellLines(data.tableHeader2 || 'Test Method', 10),
      estimateCellLines(data.tableHeader3 || 'Value', 6),
      estimateCellLines(data.tableHeader4 || 'Unit', 5),
      estimateCellLines(data.tableHeader5 || 'Criteria', 8),
      estimateCellLines(data.tableHeader6 || 'Unit', 5),
      estimateCellLines(data.tableHeader7 || 'Result', 8)
    );
  }
  return Math.max(
    estimateCellLines(data.tableHeader1 || 'Test', 14),
    estimateCellLines(data.tableHeader2 || 'Test Method', 11),
    estimateCellLines(data.tableHeader3 || 'Value', 7),
    estimateCellLines(data.tableHeader4 || 'Unit', 7),
    estimateCellLines(data.tableHeader5 || 'Result', 14)
  );
}

function estimateRowLines(test: TestRow, is7Col: boolean): number {
  if (is7Col) {
    return Math.max(
      estimateCellLines(test.test, 13),
      estimateCellLines(test.method, 10),
      estimateCellLines(test.value, 6),
      estimateCellLines(test.unit, 5),
      estimateCellLines(test.criteria, 8),
      estimateCellLines(test.criteriaUnit, 5),
      estimateCellLines(test.result, 8)
    );
  }
  return Math.max(
    estimateCellLines(test.test, 14),
    estimateCellLines(test.method, 11),
    estimateCellLines(test.value, 7),
    estimateCellLines(test.unit, 7),
    estimateCellLines(test.result, 14)
  );
}

function estimatePageContentHeight(
  rowLinesList: number[],
  headerLines: number,
  data: ReportFormData,
  is7Col: boolean,
  isFirstPage: boolean,
  isLastPage: boolean,
  padY: number,
  endGapPx: number
): number {
  const lineH = is7Col ? 19.5 : 22.5;

  let height = 0;

  if (isFirstPage) {
    // Test Conducted + Sample Details + footerText box + mt-2
    const sampleDetailsLines = data.sampleDetails?.trim()
      ? estimateCellLines(data.sampleDetails, 72)
      : 0;
    height += 68 + sampleDetailsLines * 28 + 30 + 8;
  } else {
    // Continuation page mt-4
    height += 16;
  }

  // Table header
  height += headerLines * lineH + padY * 2 + 2;

  // Table body rows
  for (const lines of rowLinesList) {
    height += lines * lineH + padY * 2 + 1;
  }

  if (isLastPage) {
    if (data.remarks?.trim()) {
      const remarkLines = estimateCellLines(`Remarks: ${data.remarks}`, 76);
      height += 16 + remarkLines * 20;
    }
    // End of Report marker (top margin + 24px text/line)
    height += endGapPx + 24;
  }

  return height;
}

function fitPaddingForPage(
  rowLinesList: number[],
  headerLines: number,
  data: ReportFormData,
  is7Col: boolean,
  isFirstPage: boolean,
  isLastPage: boolean,
  budget: number
): { fits: boolean; cellPaddingY: number; endGapPx: number } {
  const preferredPad = is7Col ? 14 : 18;

  // First try fitting with default END OF REPORT spacing by stepping cell padding
  for (let padY = preferredPad; padY >= MIN_CELL_PAD_Y; padY--) {
    const h = estimatePageContentHeight(
      rowLinesList,
      headerLines,
      data,
      is7Col,
      isFirstPage,
      isLastPage,
      padY,
      DEFAULT_END_GAP_PX
    );
    if (h <= budget) {
      return { fits: true, cellPaddingY: padY, endGapPx: DEFAULT_END_GAP_PX };
    }
  }

  // On the last page, allow END OF REPORT top margin to tighten slightly (down to 22px) before forcing another page
  if (isLastPage) {
    for (let endGap = DEFAULT_END_GAP_PX - 2; endGap >= MIN_END_GAP_PX; endGap -= 2) {
      const h = estimatePageContentHeight(
        rowLinesList,
        headerLines,
        data,
        is7Col,
        isFirstPage,
        true,
        MIN_CELL_PAD_Y,
        endGap
      );
      if (h <= budget) {
        return { fits: true, cellPaddingY: MIN_CELL_PAD_Y, endGapPx: endGap };
      }
    }
  }

  return { fits: false, cellPaddingY: MIN_CELL_PAD_Y, endGapPx: DEFAULT_END_GAP_PX };
}

/**
 * Splits test rows into A4 pages and selects per-page vertical cell padding
 * so content never overlaps the footer and only spills to a new page when needed.
 */
export function paginateReportTests(
  tests: TestRow[],
  data: ReportFormData
): PaginatedTestChunk[] {
  const safeTests = tests || [];
  const is7Col = is7ColumnReport(data, safeTests);
  const isIso9001 = isIso9001ReportLayout(data);
  const budget = isIso9001 ? 710 : 725;
  const headerLines = estimateHeaderLines(data, is7Col);

  if (safeTests.length === 0) {
    return [{ tests: [], cellPaddingY: is7Col ? 14 : 18, endGapPx: DEFAULT_END_GAP_PX }];
  }

  const allRowLines = safeTests.map((t) => estimateRowLines(t, is7Col));
  const chunks: PaginatedTestChunk[] = [];
  let idx = 0;

  while (idx < safeTests.length) {
    const isFirstPage = chunks.length === 0;
    const remainingLines = allRowLines.slice(idx);

    // Check if all remaining rows + Remarks + END OF REPORT fit on this page
    const fullFit = fitPaddingForPage(
      remainingLines,
      headerLines,
      data,
      is7Col,
      isFirstPage,
      true,
      budget
    );

    if (fullFit.fits) {
      chunks.push({
        tests: safeTests.slice(idx),
        cellPaddingY: fullFit.cellPaddingY,
        endGapPx: fullFit.endGapPx,
      });
      break;
    }

    // Otherwise find max rows that fit cleanly on this non-last page
    let take = 1;
    let chosenPad = MIN_CELL_PAD_Y;

    for (let count = safeTests.length - idx; count >= 1; count--) {
      const sliceLines = allRowLines.slice(idx, idx + count);
      const fit = fitPaddingForPage(
        sliceLines,
        headerLines,
        data,
        is7Col,
        isFirstPage,
        false,
        budget
      );
      if (fit.fits) {
        take = count;
        chosenPad = fit.cellPaddingY;
        break;
      }
    }

    // Avoid leaving Remarks + END OF REPORT orphaned on an empty final page
    if (idx + take >= safeTests.length && take > 1) {
      take -= 1;
      const adjustedFit = fitPaddingForPage(
        allRowLines.slice(idx, idx + take),
        headerLines,
        data,
        is7Col,
        isFirstPage,
        false,
        budget
      );
      chosenPad = adjustedFit.cellPaddingY;
    }

    chunks.push({
      tests: safeTests.slice(idx, idx + take),
      cellPaddingY: chosenPad,
      endGapPx: DEFAULT_END_GAP_PX,
    });
    idx += take;
  }

  return chunks;
}
