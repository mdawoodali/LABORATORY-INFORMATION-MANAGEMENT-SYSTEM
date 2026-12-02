import React, { useState } from 'react';
import { Rnd } from 'react-rnd';
import { Trash2, Upload, Settings } from 'lucide-react';

interface CanvaImageProps {
  src: string;
  defaultWidth?: number;
  defaultHeight?: number;
  defaultX?: number;
  defaultY?: number;
  onRemove?: () => void;
  onReplace?: (newSrc: string) => void;
  onPositionSizeChange?: (rect: { x: number; y: number; width: number; height: number }) => void;
  className?: string;
  caption?: string;
  isReadOnly?: boolean;
}

const ResizeHandleDot = () => (
  <div
    data-html2canvas-ignore="true"
    className="no-print w-3 h-3 bg-white border-2 border-blue-500 rounded-full shadow-sm"
  />
);

export default function CanvaImage({
  src,
  defaultWidth = 400,
  defaultHeight = 400,
  defaultX = 0,
  defaultY = 0,
  onRemove,
  onReplace,
  onPositionSizeChange,
  className = '',
  caption,
  isReadOnly = false,
}: CanvaImageProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [blendMode, setBlendMode] = useState<'normal' | 'multiply' | 'screen' | 'darken'>('multiply');
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [size, setSize] = useState({ width: defaultWidth, height: defaultHeight });

  const handleStyle: React.CSSProperties = {
    width: '12px',
    height: '12px',
    display: isReadOnly ? 'none' : 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && onReplace) {
      const reader = new FileReader();
      reader.onloadend = () => onReplace(reader.result as string);
      reader.readAsDataURL(file);
    }
    setIsMenuOpen(false);
  };

  // Scale caption size smoothly with photo width so it stays legible at any resize scale
  const captionFontSize = Math.max(11, Math.min(24, Math.round(size.width * 0.042)));
  const captionMarginTop = Math.max(4, Math.round(size.width * 0.02));

  return (
    <div
      className="absolute inset-0 pointer-events-none canva-wrapper"
      onMouseEnter={() => !isReadOnly && setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        setIsMenuOpen(false);
      }}
    >
      <Rnd
        default={{
          x: defaultX,
          y: defaultY,
          width: defaultWidth,
          height: defaultHeight,
        }}
        minWidth={110}
        minHeight={110}
        bounds="parent"
        className={`group ${isReadOnly ? 'pointer-events-none' : 'pointer-events-auto'} ${isHovered && !isReadOnly ? 'z-50' : 'z-10'}`}
        disableDragging={isReadOnly}
        onDragStop={(_e, d) => {
          onPositionSizeChange?.({
            x: Math.round(d.x),
            y: Math.round(d.y),
            width: Math.round(size.width),
            height: Math.round(size.height),
          });
        }}
        onResize={(_e, _direction, ref) => {
          setSize({
            width: ref.offsetWidth || defaultWidth,
            height: ref.offsetHeight || defaultHeight,
          });
        }}
        onResizeStop={(_e, _direction, ref, _delta, position) => {
          const nextWidth = ref.offsetWidth || defaultWidth;
          const nextHeight = ref.offsetHeight || defaultHeight;
          setSize({
            width: nextWidth,
            height: nextHeight,
          });
          onPositionSizeChange?.({
            x: Math.round(position.x),
            y: Math.round(position.y),
            width: Math.round(nextWidth),
            height: Math.round(nextHeight),
          });
        }}
        resizeHandleComponent={
          isReadOnly
            ? undefined
            : {
                bottomRight: <ResizeHandleDot />,
                bottomLeft: <ResizeHandleDot />,
                topRight: <ResizeHandleDot />,
                topLeft: <ResizeHandleDot />,
              }
        }
        resizeHandleStyles={{
          bottomRight: { ...handleStyle, right: '-6px', bottom: '-6px' },
          bottomLeft: { ...handleStyle, left: '-6px', bottom: '-6px' },
          topRight: { ...handleStyle, right: '-6px', top: '-6px' },
          topLeft: { ...handleStyle, left: '-6px', top: '-6px' },
        }}
        enableResizing={
          isReadOnly
            ? false
            : {
                bottom: false,
                bottomLeft: true,
                bottomRight: true,
                left: false,
                right: false,
                top: false,
                topLeft: true,
                topRight: true,
              }
        }
      >
        <div className={`w-full h-full relative flex flex-col transition-all ${isReadOnly ? '' : 'cursor-move'} ${isHovered && !isReadOnly ? 'ring-2 ring-blue-500' : ''}`}>
          {/* Floating Toolbar */}
          {isHovered && !isReadOnly && (
            <div data-html2canvas-ignore="true" className="absolute -top-10 left-1/2 -translate-x-1/2 bg-white rounded-lg shadow-xl border border-slate-200 flex items-center p-1 gap-1 toolbar-hide no-print z-50">
              <div className="relative">
                <button
                  onClick={() => setIsMenuOpen(!isMenuOpen)}
                  className="p-1.5 hover:bg-slate-100 rounded text-slate-600 transition-colors"
                  title="Blend Mode"
                >
                  <Settings size={14} />
                </button>
                {isMenuOpen && (
                  <div className="absolute top-full left-0 mt-1 bg-white border border-slate-200 shadow-lg rounded text-xs py-1 w-24 flex flex-col z-[60]">
                    <button onClick={() => { setBlendMode('multiply'); setIsMenuOpen(false); }} className="px-3 py-1 hover:bg-blue-50 text-left">Multiply</button>
                    <button onClick={() => { setBlendMode('normal'); setIsMenuOpen(false); }} className="px-3 py-1 hover:bg-blue-50 text-left">Normal</button>
                    <button onClick={() => { setBlendMode('darken'); setIsMenuOpen(false); }} className="px-3 py-1 hover:bg-blue-50 text-left">Darken</button>
                    <button onClick={() => { setBlendMode('screen'); setIsMenuOpen(false); }} className="px-3 py-1 hover:bg-blue-50 text-left">Screen</button>
                  </div>
                )}
              </div>

              <div className="w-px h-4 bg-slate-200 mx-0.5"></div>

              {onReplace && (
                <label className="p-1.5 hover:bg-slate-100 rounded text-blue-600 cursor-pointer transition-colors" title="Replace Image">
                  <Upload size={14} />
                  <input type="file" accept="image/*" className="hidden" onChange={handleFileUpload} />
                </label>
              )}

              {onRemove && (
                <button onClick={onRemove} className="p-1.5 hover:bg-red-50 rounded text-red-500 transition-colors" title="Remove">
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          )}

          <div className={`w-full flex-1 flex flex-col min-h-0 ${className.replace('absolute', '').trim()}`}>
            <img
              src={src}
              alt={caption || 'Product Picture'}
              className="w-full flex-1 min-h-0 object-contain pointer-events-none"
              style={{ mixBlendMode: blendMode }}
            />
            {caption && (
              <div
                className="w-full text-center pointer-events-none font-bold text-slate-800 leading-tight flex-shrink-0"
                style={{
                  fontFamily: 'sans-serif',
                  fontSize: `${captionFontSize}px`,
                  marginTop: `${captionMarginTop}px`,
                }}
              >
                {caption}
              </div>
            )}
          </div>

          <style jsx global>{`
            .is-generating-pdf .react-draggable {
              border: none !important;
              outline: none !important;
            }
            .is-generating-pdf .react-draggable:hover, .is-generating-pdf .group:hover {
              box-shadow: none !important;
              ring: none !important;
            }
            .is-generating-pdf [class*="react-resizable-handle"] {
              display: none !important;
            }
            .is-generating-pdf .toolbar-hide {
              display: none !important;
            }
            .is-generating-pdf .canva-wrapper > div > div {
              box-shadow: none !important;
              border: none !important;
            }
          `}</style>
        </div>
      </Rnd>
    </div>
  );
}
