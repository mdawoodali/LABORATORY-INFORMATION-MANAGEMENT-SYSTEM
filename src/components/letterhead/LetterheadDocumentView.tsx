"use client";
/* eslint-disable @next/next/no-img-element */

import React from 'react';
import {
  Roboto,
  Open_Sans,
  Lato,
  Montserrat,
  Merriweather,
  Playfair_Display,
  Source_Serif_4,
  Plus_Jakarta_Sans,
} from 'next/font/google';
import {
  WATERMARK_SRC,
  LOGO_SRC,
  BANNER_SRC,
  CERT_CE_SRC,
  CERT_EN_SRC,
  CERT_GOTS_SRC,
  CERT_GRS_SRC,
  CERT_ISO9001_SRC,
  CERT_ISO17025_SRC,
  CERT_PPWR_SRC,
  CERT_ZDHC_SRC,
  pageStyle,
  watermarkStyle,
  logoStyle,
  bannerStyle,
} from './letterheadAssets';

export const fontRoboto = Roboto({ weight: ['400', '700'], subsets: ['latin'] });
export const fontOpenSans = Open_Sans({ subsets: ['latin'] });
export const fontLato = Lato({ weight: ['400', '700'], subsets: ['latin'] });
export const fontMontserrat = Montserrat({ subsets: ['latin'] });
export const fontMerriweather = Merriweather({ weight: ['400', '700'], subsets: ['latin'] });
export const fontPlayfair = Playfair_Display({ subsets: ['latin'] });
export const fontSourceSerif = Source_Serif_4({ subsets: ['latin'] });
export const fontJakarta = Plus_Jakarta_Sans({ subsets: ['latin'], style: ['normal', 'italic'] });

export const LETTERHEAD_FONTS = [
  { name: 'Plus Jakarta Sans', class: fontJakarta.className },
  { name: 'Default (System)', class: 'font-sans' },
  { name: 'Arial', class: 'font-arial' },
  { name: 'Calibri', class: 'font-calibri' },
  { name: 'Comic Sans MS', class: 'font-comic' },
  { name: 'Courier New', class: 'font-courier' },
  { name: 'Garamond', class: 'font-garamond' },
  { name: 'Georgia', class: 'font-georgia' },
  { name: 'Impact', class: 'font-impact' },
  { name: 'Tahoma', class: 'font-tahoma' },
  { name: 'Times New Roman', class: 'font-times' },
  { name: 'Trebuchet MS', class: 'font-trebuchet' },
  { name: 'Verdana', class: 'font-verdana' },
  { name: 'Roboto', class: fontRoboto.className },
  { name: 'Open Sans', class: fontOpenSans.className },
  { name: 'Lato', class: fontLato.className },
  { name: 'Montserrat', class: fontMontserrat.className },
  { name: 'Merriweather (Serif)', class: fontMerriweather.className },
  { name: 'Playfair Display (Serif)', class: fontPlayfair.className },
  { name: 'Source Serif (Serif)', class: fontSourceSerif.className },
];

export interface LetterheadPageData {
  id: string;
  subtitle?: string;
  date?: string;
  body?: string;
  f1?: string;
  f2?: string;
  f3?: string;
}

export interface LetterheadDocumentViewProps {
  pages: LetterheadPageData[];
  showStamp?: boolean;
  stampPos?: { x: number; y: number };
  stampSize?: { width: number; height: number };
  blendMode?: string;
  activeFont?: string;
}

export default function LetterheadDocumentView({
  pages,
  showStamp = false,
  stampPos = { x: 500, y: 700 },
  stampSize = { width: 200, height: 200 },
  blendMode = 'normal',
  activeFont = LETTERHEAD_FONTS[0].class,
}: LetterheadDocumentViewProps) {
  const safePages: LetterheadPageData[] =
    pages && pages.length > 0 ? pages : [{ id: 'page-1' }];

  return (
    <div className="relative flex flex-col gap-8 pb-8 print:gap-0 print:pb-0">
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500;1,600;1,700&display=swap');
          `,
        }}
      />
      {safePages.map((page, index) => (
        <div
          key={page.id || index}
          className="pqs-a4-page relative overflow-hidden flex flex-col bg-white shadow-xl shrink-0 border border-gray-300 mx-auto"
          style={pageStyle}
        >
          {/* Stamp on first page */}
          {index === 0 && showStamp && (
            <div
              className="z-50 absolute"
              style={{
                left: `${stampPos.x}px`,
                top: `${stampPos.y}px`,
                width: `${stampSize.width}px`,
                height: `${stampSize.height}px`,
                mixBlendMode: blendMode as React.CSSProperties['mixBlendMode'],
              }}
            >
              <img
                src="/stamp.png"
                alt="Stamp"
                style={{ width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' }}
              />
            </div>
          )}

          {/* Watermark */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0">
            <img src={WATERMARK_SRC} alt="Watermark" style={watermarkStyle} />
          </div>

          {/* Header */}
          <div className="relative w-full grid grid-cols-[1fr_auto_1fr] items-end mb-6 border-b-2 border-gray-800 pb-2 px-10 pt-4 z-10">
            <div />
            <div className="flex flex-col items-center gap-1">
              <img src={LOGO_SRC} alt="PQS Logo" style={logoStyle} />
              <img src={BANNER_SRC} alt="Precision Quality Services" style={bannerStyle} />
              <div
                className={`text-xs text-gray-500 whitespace-nowrap italic ${fontJakarta.className}`}
                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontStyle: 'italic', letterSpacing: '0.02em' }}
                dangerouslySetInnerHTML={{
                  __html: page.subtitle !== undefined ? page.subtitle : 'Making Compliance Real',
                }}
              />
            </div>
            <div className="flex justify-end items-center gap-1.5 text-xs pb-1">
              <span className="font-bold whitespace-nowrap">Date:</span>
              <span
                className="w-28 text-left border-b border-gray-400 outline-none block"
                dangerouslySetInnerHTML={{
                  __html: page.date !== undefined ? page.date : '&nbsp;',
                }}
              />
            </div>
          </div>

          {/* Body text */}
          <div
            className={`flex-1 px-10 outline-none relative z-10 mt-4 ${activeFont}`}
            dangerouslySetInnerHTML={{ __html: page.body || '' }}
          />

          {/* Footer */}
          <div className="w-full flex flex-col items-center mt-auto relative z-10">
            <div className="w-full px-10 pb-3 flex justify-between items-center gap-2">
              <img src={CERT_CE_SRC} alt="CE Marking" style={{ height: '34px', maxWidth: '68px', objectFit: 'contain' }} />
              <img src={CERT_EN_SRC} alt="EN 15343" style={{ height: '32px', maxWidth: '70px', objectFit: 'contain' }} />
              <img src={CERT_GOTS_SRC} alt="GOTS" style={{ height: '42px', maxWidth: '56px', objectFit: 'contain' }} />
              <img src={CERT_GRS_SRC} alt="Global Recycled Standard" style={{ height: '34px', maxWidth: '72px', objectFit: 'contain' }} />
              <img src={CERT_ISO9001_SRC} alt="ISO 9001:2015" style={{ height: '42px', maxWidth: '64px', objectFit: 'contain' }} />
              <img src={CERT_ISO17025_SRC} alt="ISO 17025 Certified" style={{ height: '32px', maxWidth: '76px', objectFit: 'contain' }} />
              <img src={CERT_PPWR_SRC} alt="PPWR" style={{ height: '38px', maxWidth: '82px', objectFit: 'contain' }} />
              <img src={CERT_ZDHC_SRC} alt="ZDHC" style={{ height: '28px', maxWidth: '88px', objectFit: 'contain' }} />
            </div>

            <div className="w-full px-10 flex justify-between items-center gap-8 border-t border-gray-400 py-6 text-xs text-gray-500">
              <span
                className="whitespace-nowrap"
                dangerouslySetInnerHTML={{
                  __html: page.f1 !== undefined ? page.f1 : 'R-332/9, Dastagir, F.B Area, Karachi, 75950.',
                }}
              />
              <span
                className="whitespace-nowrap"
                dangerouslySetInnerHTML={{
                  __html: page.f2 !== undefined ? page.f2 : '03322673373',
                }}
              />
              <span
                className="whitespace-nowrap"
                dangerouslySetInnerHTML={{
                  __html: page.f3 !== undefined ? page.f3 : 'precisionqualityserviceslabs@gmail.com',
                }}
              />
            </div>

            {safePages.length > 1 && (
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 text-[9px] text-gray-400 font-sans tracking-widest uppercase">
                PAGE {index + 1} OF {safePages.length}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
