"use client";

import React from 'react';
import { Building2, Phone, AtSign } from 'lucide-react';

export interface PASFooterProps {
  pageNum: number;
  totalPages: number;
  seal?: string;
  isIso9001?: boolean;
}

export default function PASFooter({ pageNum, totalPages, seal, isIso9001 = false }: PASFooterProps) {
  if (isIso9001) {
    return (
      <div className="absolute bottom-6 left-0 w-full flex flex-col items-center">
        <div className="w-[85%] flex justify-between items-center border-t border-gray-400 pt-2.5 text-xs text-gray-500">
          <div className="flex items-center gap-3">
            <img
              src="/certification-logos/ISO 9001 2015.png"
              alt="ISO 9001(2015)"
              className="h-9 w-auto object-contain shrink-0"
            />
            <div className="flex flex-col text-left">
              <span className="italic tracking-wide">This is a computer generated document and doesn&apos;t need a signature.</span>
              <span className="text-[9px] text-gray-400 font-mono mt-0.5">
                {seal ? `Digital Integrity Seal: ${seal} • ` : ''}ISO 9001(2015) Certified Electronic Audit Trail
              </span>
            </div>
          </div>
          <span className="font-bold text-gray-700 whitespace-nowrap ml-4">Page {pageNum}/{totalPages}</span>
        </div>

        <div className="w-[85%] flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-gray-200 mt-2 pt-1.5 text-[10.5px] text-gray-600">
          <span className="inline-flex items-center gap-1.5">
            <Building2 size={12} className="text-[#002f6c] shrink-0" />
            <span>R-332/9, Dastagir, F.B Area, Karachi, 75950.</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Phone size={12} className="text-[#002f6c] shrink-0" />
            <span>03322673373</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <AtSign size={12} className="text-[#002f6c] shrink-0" />
            <span>precisionqualityserviceslabs@gmail.com</span>
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="absolute bottom-10 left-0 w-full flex flex-col items-center">
      <div className="w-[85%] flex justify-between items-center border-t border-gray-400 pt-3 text-xs text-gray-500">
        <div className="flex flex-col text-left">
          <span className="italic tracking-wide">This is a computer generated document and doesn&apos;t need a signature.</span>
          {seal && (
            <span className="text-[9px] text-gray-400 font-mono mt-0.5">
              Digital Integrity Seal: {seal} • ISO/IEC 17025 Compliant Electronic Audit Trail
            </span>
          )}
        </div>
        <span className="font-bold text-gray-700">Page {pageNum}/{totalPages}</span>
      </div>
    </div>
  );
}
