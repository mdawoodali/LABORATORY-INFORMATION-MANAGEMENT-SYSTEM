import React from 'react';
import { TestRow, ReportFormData, is7ColumnReport } from '@/types';

export default function TestTable({
  tests,
  data,
  isFirstPage = true,
  isLastPage = true,
  cellPaddingY,
  endGapPx = 24,
  forceIs7Col,
}: {
  tests: TestRow[];
  data: ReportFormData;
  isFirstPage?: boolean;
  isLastPage?: boolean;
  cellPaddingY?: number;
  endGapPx?: number;
  forceIs7Col?: boolean;
}) {
  const is7Col = forceIs7Col !== undefined ? forceIs7Col : is7ColumnReport(data, tests);
  const padY = cellPaddingY ?? (is7Col ? 9 : 10);
  const cellPadStyle: React.CSSProperties = {
    paddingTop: `${padY}px`,
    paddingBottom: `${padY}px`,
  };

  return (
    <div data-test-content="true" className="flex flex-col px-10 pt-1 font-sans mb-0" style={{ fontSize: '14px' }}>
      {/* Test Conducted / Sample Details */}
      {isFirstPage && (
        <div className="mb-2">
          {!data.hideTestConducted && (
            <div className="flex" style={{ lineHeight: '1.5' }}>
              <span className="font-bold underline" style={{ width: '130px' }}>Test Conducted</span>
              <span className="font-bold">:</span>
            </div>
          )}
          <div className={data.hideTestConducted ? '' : 'mt-0.5'} style={{ lineHeight: '1.4' }}>
            <span className="font-bold underline">Sample  Details</span>
            <span className="font-bold ml-1">:</span>
          </div>
          {data.sampleDetails?.trim() ? (
            <div className="mt-0.5 whitespace-pre-wrap break-words" style={{ lineHeight: '1.5' }}>
              {data.sampleDetails}
            </div>
          ) : null}
        </div>
      )}

      {/* Footer text above table */}
      {isFirstPage && (
        <div className="border border-black inline-block px-2 py-0.5 mb-0 font-bold" style={{ fontSize: '11px', width: 'fit-content' }}>
          {data.footerText || "Average readings are reported."}
        </div>
      )}

      {/* Main Table */}
      <table
        className={`w-full border-collapse text-center table-fixed leading-snug ${isFirstPage ? 'mt-2' : 'mt-2'}`}
        style={{ fontSize: is7Col ? '13px' : '15px' }}
      >
        <thead>
          {is7Col ? (
            <tr>
              <th className="border border-black px-1.5 font-bold text-center align-middle whitespace-pre-wrap break-words" style={{ width: '22%', ...cellPadStyle }}>{data.tableHeader1 || 'Test'}</th>
              <th className="border border-black px-1.5 font-bold text-center align-middle whitespace-pre-wrap break-words" style={{ width: '18%', ...cellPadStyle }}>{data.tableHeader2 || 'Test Method'}</th>
              <th className="border border-black px-1.5 font-bold text-center align-middle whitespace-pre-wrap break-words" style={{ width: '12%', ...cellPadStyle }}>{data.tableHeader3 || 'Value'}</th>
              <th className="border border-black px-1.5 font-bold text-center align-middle whitespace-pre-wrap break-words" style={{ width: '10%', ...cellPadStyle }}>{data.tableHeader4 || 'Unit'}</th>
              <th className="border border-black px-1.5 font-bold text-center align-middle whitespace-pre-wrap break-words" style={{ width: '14%', ...cellPadStyle }}>{data.tableHeader5 || 'Criteria'}</th>
              <th className="border border-black px-1.5 font-bold text-center align-middle whitespace-pre-wrap break-words" style={{ width: '10%', ...cellPadStyle }}>{data.tableHeader6 || 'Unit'}</th>
              <th className="border border-black px-1.5 font-bold text-center align-middle whitespace-pre-wrap break-words" style={{ width: '14%', ...cellPadStyle }}>{data.tableHeader7 || 'Result'}</th>
            </tr>
          ) : (
            <tr>
              <th className="border border-black px-2 font-bold text-center align-middle whitespace-pre-wrap break-words" style={{ width: '25%', ...cellPadStyle }}>{data.tableHeader1 || 'Test'}</th>
              <th className="border border-black px-2 font-bold text-center align-middle whitespace-pre-wrap break-words" style={{ width: '20%', ...cellPadStyle }}>{data.tableHeader2 || 'Test Method'}</th>
              <th className="border border-black px-2 font-bold text-center align-middle whitespace-pre-wrap break-words" style={{ width: '15%', ...cellPadStyle }}>{data.tableHeader3 || 'Value'}</th>
              <th className="border border-black px-2 font-bold text-center align-middle whitespace-pre-wrap break-words" style={{ width: '15%', ...cellPadStyle }}>{data.tableHeader4 || 'Unit'}</th>
              <th className="border border-black px-2 font-bold text-center align-middle whitespace-pre-wrap break-words" style={{ width: '25%', ...cellPadStyle }}>{data.tableHeader5 || 'Result'}</th>
            </tr>
          )}
        </thead>
        <tbody>
          {tests.map((test, idx) => (
            is7Col ? (
              <tr key={test.id || idx}>
                <td className="border border-black px-1.5 text-center align-middle whitespace-pre-wrap break-words" style={cellPadStyle}>{test.test || '-'}</td>
                <td className="border border-black px-1.5 text-center align-middle whitespace-pre-wrap break-words" style={cellPadStyle}>{test.method || '-'}</td>
                <td className="border border-black px-1.5 text-center align-middle whitespace-pre-wrap break-words" style={cellPadStyle}>{test.value || '-'}</td>
                <td className="border border-black px-1.5 text-center align-middle whitespace-pre-wrap break-words" style={cellPadStyle}>{test.unit || '-'}</td>
                <td className="border border-black px-1.5 text-center align-middle whitespace-pre-wrap break-words" style={cellPadStyle}>{test.criteria || '-'}</td>
                <td className="border border-black px-1.5 text-center align-middle whitespace-pre-wrap break-words" style={cellPadStyle}>{test.criteriaUnit || '-'}</td>
                <td className="border border-black px-1.5 text-center align-middle font-bold whitespace-pre-wrap break-words" style={cellPadStyle}>{test.result || '-'}</td>
              </tr>
            ) : (
              <tr key={test.id || idx}>
                <td className="border border-black px-2 text-center align-middle whitespace-pre-wrap break-words" style={cellPadStyle}>{test.test || '-'}</td>
                <td className="border border-black px-2 text-center align-middle whitespace-pre-wrap break-words" style={cellPadStyle}>{test.method || '-'}</td>
                <td className="border border-black px-2 text-center align-middle whitespace-pre-wrap break-words" style={cellPadStyle}>{test.value || '-'}</td>
                <td className="border border-black px-2 text-center align-middle whitespace-pre-wrap break-words" style={cellPadStyle}>{test.unit || '-'}</td>
                <td className="border border-black px-2 text-center align-middle whitespace-pre-wrap break-words" style={cellPadStyle}>{test.result || '-'}</td>
              </tr>
            )
          ))}
        </tbody>
      </table>

      {/* Remarks */}
      {isLastPage && data.remarks && (
        <div className="mt-3 text-[13px] whitespace-pre-wrap break-words">
          <span className="font-bold mr-2">Remarks:</span>
          <span className="font-bold underline underline-offset-[3px] decoration-solid">{data.remarks}</span>
        </div>
      )}

      {/* End of Report Marker */}
      {isLastPage && (
        <div className="w-full flex items-center justify-center mb-0" style={{ marginTop: `${endGapPx}px` }}>
          <div className="flex-1 border-b-[2px] border-black mr-4"></div>
          <div className="font-bold tracking-widest text-gray-800 whitespace-nowrap text-[16px]">
            END OF REPORT
          </div>
          <div className="flex-1 border-b-[2px] border-black ml-4"></div>
        </div>
      )}
    </div>
  );
}
