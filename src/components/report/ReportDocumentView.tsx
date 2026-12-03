"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ReportFormData, TestRow, ExtraPage, SampleImageItem, is7ColumnReport, isIso9001ReportLayout } from '@/types';
import PASHeader from './PASHeader';
import PASFooter from './PASFooter';
import PageOneData from './PageOneData';
import TestTable from './TestTable';
import CanvaImage from './CanvaImage';
import { PaginatedTestChunk, paginateReportTests } from '@/utils/reportPagination';

export interface ImageRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ReportDocumentViewProps {
  formData: ReportFormData;
  tests: TestRow[];
  sampleImage?: string | null;
  sampleImages?: SampleImageItem[];
  extraPages?: ExtraPage[];
  seal?: string;
  password?: string;
  onReportingDateChange?: (date: string) => void;
  onPageCountChange?: (totalPages: number) => void;
  onSampleImageRectChange?: (id: string, rect: ImageRect) => void;
  onExtraPageRectChange?: (id: string, rect: ImageRect) => void;
  isReadOnly?: boolean;
}

const MIN_FOOTER_CLEARANCE_PX = 20;
const MIN_RUNTIME_CELL_PAD_Y = 4;

function ReportDocumentView({
  formData,
  tests,
  sampleImage,
  sampleImages,
  extraPages = [],
  seal,
  onReportingDateChange,
  onPageCountChange,
  onSampleImageRectChange,
  onExtraPageRectChange,
  isReadOnly = false,
}: ReportDocumentViewProps) {
  // Support both array sampleImages and legacy single sampleImage
  const images = sampleImages && sampleImages.length > 0
    ? sampleImages
    : sampleImage
      ? [{ id: '1', src: sampleImage }]
      : [];

  const testList = useMemo(() => tests || [], [tests]);
  const is7Col = is7ColumnReport(formData, testList);
  const isIso9001 = isIso9001ReportLayout(formData);

  const layoutKey = useMemo(
    () =>
      JSON.stringify({
        tests: testList,
        sampleDetails: formData.sampleDetails || '',
        hideTestConducted: Boolean(formData.hideTestConducted),
        remarks: formData.remarks || '',
        footerText: formData.footerText || '',
        tableLayout: formData.tableLayout || '',
        reportLayout: formData.reportLayout || '',
        h1: formData.tableHeader1 || '',
        h2: formData.tableHeader2 || '',
        h3: formData.tableHeader3 || '',
        h4: formData.tableHeader4 || '',
        h5: formData.tableHeader5 || '',
        h6: formData.tableHeader6 || '',
        h7: formData.tableHeader7 || '',
      }),
    [
      testList,
      formData.sampleDetails,
      formData.hideTestConducted,
      formData.remarks,
      formData.footerText,
      formData.tableLayout,
      formData.reportLayout,
      formData.tableHeader1,
      formData.tableHeader2,
      formData.tableHeader3,
      formData.tableHeader4,
      formData.tableHeader5,
      formData.tableHeader6,
      formData.tableHeader7,
    ]
  );

  const initialChunks = useMemo(
    () => paginateReportTests(testList, formData),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layoutKey]
  );

  const [refinedLayout, setRefinedLayout] = useState<{
    key: string;
    chunks: PaginatedTestChunk[];
  } | null>(null);

  const activeChunks =
    refinedLayout && refinedLayout.key === layoutKey
      ? refinedLayout.chunks
      : initialChunks;

  const containerRef = useRef<HTMLDivElement>(null);
  const adjustMetaRef = useRef<{ key: string; iterations: number }>({
    key: layoutKey,
    iterations: 0,
  });

  // Real DOM guard: guarantees table, remarks, and END OF REPORT never touch or overlap PASFooter
  useLayoutEffect(() => {
    if (adjustMetaRef.current.key !== layoutKey) {
      adjustMetaRef.current = { key: layoutKey, iterations: 0 };
    }
    if (adjustMetaRef.current.iterations >= 25) return;

    const rootEl = containerRef.current;
    if (!rootEl) return;

    const pageEls = rootEl.querySelectorAll<HTMLElement>('[data-test-page-index]');
    for (let i = 0; i < pageEls.length; i++) {
      const pageEl = pageEls[i];
      const contentEl = pageEl.querySelector<HTMLElement>('[data-test-content]');
      const footerEl = pageEl.querySelector<HTMLElement>('[data-report-footer]');
      if (!contentEl || !footerEl) continue;

      const pageRect = pageEl.getBoundingClientRect();
      const offsetHeight = pageEl.offsetHeight || 1123;
      const scale = pageRect.height > 0 ? pageRect.height / offsetHeight : 1;

      const lastChild = (contentEl.lastElementChild as HTMLElement | null) || contentEl;
      const contentBottom = (lastChild.getBoundingClientRect().bottom - pageRect.top) / scale;
      const footerTop = (footerEl.getBoundingClientRect().top - pageRect.top) / scale;
      const clearance = footerTop - contentBottom;

      if (clearance < MIN_FOOTER_CLEARANCE_PX) {
        const chunk = activeChunks[i];
        if (!chunk) continue;

        const nextChunks = activeChunks.map((c) => ({ ...c, tests: [...c.tests] }));
        const targetChunk = nextChunks[i];

        if (targetChunk.cellPaddingY > MIN_RUNTIME_CELL_PAD_Y) {
          const deficit = MIN_FOOTER_CLEARANCE_PX - clearance;
          const rowUnits = Math.max(1, (targetChunk.tests.length + 1) * 2);
          const step = Math.max(1, Math.ceil(deficit / rowUnits));
          targetChunk.cellPaddingY = Math.max(
            MIN_RUNTIME_CELL_PAD_Y,
            targetChunk.cellPaddingY - step
          );
          adjustMetaRef.current.iterations += 1;
          setRefinedLayout({ key: layoutKey, chunks: nextChunks });
          return;
        }

        const isLastTestPage = i === nextChunks.length - 1;
        if (isLastTestPage && targetChunk.endGapPx > 16) {
          targetChunk.endGapPx = Math.max(16, targetChunk.endGapPx - 4);
          adjustMetaRef.current.iterations += 1;
          setRefinedLayout({ key: layoutKey, chunks: nextChunks });
          return;
        }

        if (targetChunk.tests.length > 1) {
          const movedRow = targetChunk.tests.pop()!;
          if (i + 1 < nextChunks.length) {
            nextChunks[i + 1].tests.unshift(movedRow);
          } else {
            nextChunks.push({
              tests: [movedRow],
              cellPaddingY: is7Col ? 9 : 10,
              endGapPx: 24,
            });
          }
          adjustMetaRef.current.iterations += 1;
          setRefinedLayout({ key: layoutKey, chunks: nextChunks });
          return;
        }
      }
    }
  }, [activeChunks, layoutKey, is7Col]);

  const testPagesCount = Math.max(1, activeChunks.length);
  const hasImages = images.length > 0;
  const sampleImagesCount = hasImages ? 1 : 0;
  const extraPagesCount = extraPages.length;
  const extraImagesCount = extraPages.filter((p) => Boolean(p.image)).length;
  const totalPictureCount = images.length + extraImagesCount;
  const totalPages = 1 + testPagesCount + sampleImagesCount + extraPagesCount;

  useEffect(() => {
    onPageCountChange?.(totalPages);
  }, [totalPages, onPageCountChange]);

  return (
    <div ref={containerRef} className="contents">
      {/* PAGE 1 */}
      <div
        className="report-a4-page relative overflow-hidden flex flex-col bg-white shadow-xl print:shadow-none shrink-0 border border-gray-300"
        style={{ width: '794px', height: '1123px' }}
      >
        <PASHeader
          reportNo={formData.reportNo}
          reportingDate={formData.reportDate || ''}
          onReportingDateChange={onReportingDateChange}
          seal={seal}
          isIso9001={isIso9001}
        />
        <div className="flex-1">
          <PageOneData data={formData} />
        </div>
        <PASFooter pageNum={1} totalPages={totalPages} isIso9001={isIso9001} />
      </div>

      {/* TEST PAGES (Dynamically sized & paginated with guaranteed footer clearance) */}
      {activeChunks.map((chunk, index) => (
        <div
          key={`test-page-${index}`}
          data-test-page-index={index}
          className="report-a4-page relative overflow-hidden flex flex-col bg-white shadow-xl print:shadow-none shrink-0 border border-gray-300 mt-8"
          style={{ width: '794px', height: '1123px' }}
        >
          <PASHeader
            reportNo={formData.reportNo}
            reportingDate={formData.reportDate || ''}
            onReportingDateChange={onReportingDateChange}
            seal={seal}
            isIso9001={isIso9001}
          />
          <div className="flex-1">
            <TestTable
              tests={chunk.tests}
              data={formData}
              isFirstPage={index === 0}
              isLastPage={index === activeChunks.length - 1}
              cellPaddingY={chunk.cellPaddingY}
              endGapPx={chunk.endGapPx}
              forceIs7Col={is7Col}
            />
          </div>
          <PASFooter pageNum={2 + index} totalPages={totalPages} isIso9001={isIso9001} />
        </div>
      ))}

      {/* Sample Images Page */}
      {hasImages && (
        <div
          className="report-a4-page relative overflow-hidden flex flex-col bg-white shadow-xl print:shadow-none shrink-0 border border-gray-300 mt-8"
          style={{ width: '794px', height: '1123px' }}
        >
          <PASHeader
            reportNo={formData.reportNo}
            reportingDate={formData.reportDate || ''}
            onReportingDateChange={onReportingDateChange}
            seal={seal}
            isIso9001={isIso9001}
          />
          <div className="flex-1 flex flex-col px-10 pb-24">
            <div className="flex-1 w-full relative">
              {images.map((img, imgIdx) => {
                const isMulti = images.length >= 2;
                const col = imgIdx % 2;
                const row = Math.floor(imgIdx / 2);
                const defWidth = img.width ?? (isMulti ? 285 : 400);
                const defHeight = img.height ?? (isMulti ? 310 : 400);
                const defX = img.x ?? (isMulti ? (col === 0 ? 5 : 310) : 100);
                const defY = img.y ?? (isMulti ? row * 330 + 10 : 16);
                const imgId = img.id || String(imgIdx);
                return (
                  <CanvaImage
                    key={imgId}
                    src={img.src}
                    caption={totalPictureCount > 1 ? `Product Picture #${imgIdx + 1}` : 'Product Picture'}
                    defaultWidth={defWidth}
                    defaultHeight={defHeight}
                    defaultX={defX}
                    defaultY={defY}
                    onPositionSizeChange={
                      !isReadOnly && onSampleImageRectChange && img.id
                        ? (rect) => onSampleImageRectChange(img.id, rect)
                        : undefined
                    }
                    className="border border-gray-200 shadow-sm bg-white p-2 absolute"
                    isReadOnly={isReadOnly}
                  />
                );
              })}
            </div>
          </div>
          <PASFooter pageNum={1 + testPagesCount + 1} totalPages={totalPages} isIso9001={isIso9001} />
        </div>
      )}

      {/* Extra Pages */}
      {extraPages.map((page, index) => {
        const pageNum = 1 + testPagesCount + sampleImagesCount + 1 + index;
        const picOrdinal = images.length + extraPages.slice(0, index + 1).filter(p => Boolean(p.image)).length;
        const pagePicCaption = page.image
          ? (totalPictureCount > 1 ? `Product Picture #${picOrdinal}` : 'Product Picture')
          : undefined;
        return (
          <div
            key={page.id || index}
            className="report-a4-page relative overflow-hidden flex flex-col bg-white shadow-xl print:shadow-none shrink-0 border border-gray-300 mt-8"
            style={{ width: '794px', height: '1123px' }}
          >
            <PASHeader
              reportNo={formData.reportNo}
              reportingDate={formData.reportDate || ''}
              onReportingDateChange={onReportingDateChange}
              seal={seal}
              isIso9001={isIso9001}
            />
            <div className="flex-1 flex flex-col px-10 pb-24 relative">
              {page.image && (
                <div className="flex-1 w-full relative mb-4">
                  <CanvaImage
                    src={page.image}
                    caption={pagePicCaption}
                    defaultWidth={page.width ?? 400}
                    defaultHeight={page.height ?? 400}
                    defaultX={page.x ?? 100}
                    defaultY={page.y ?? 16}
                    onPositionSizeChange={
                      !isReadOnly && onExtraPageRectChange && page.id
                        ? (rect) => onExtraPageRectChange(page.id, rect)
                        : undefined
                    }
                    className="border border-gray-200 shadow-sm bg-white p-2 absolute"
                    isReadOnly={isReadOnly}
                  />
                </div>
              )}
              {page.text && (
                <div className="whitespace-pre-wrap font-sans text-sm pb-10">
                  {page.text}
                </div>
              )}
            </div>
            <PASFooter pageNum={pageNum} totalPages={totalPages} isIso9001={isIso9001} />
          </div>
        );
      })}
    </div>
  );
}

export default React.memo(ReportDocumentView);
