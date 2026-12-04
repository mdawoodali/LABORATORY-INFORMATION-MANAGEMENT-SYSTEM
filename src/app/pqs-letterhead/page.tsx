"use client";
/* eslint-disable */
import MobileDocumentViewport from '@/components/MobileDocumentViewport';
import type { CSSProperties } from "react";
import { toast } from "react-hot-toast";

/**
 * PQS Letterhead
 * -----------------------------------------------------------------------
 * A print-ready A4 letterhead for Precision Quality Services.
 * - Built with Tailwind utility classes -> make sure Tailwind CSS is set
 *   up in the app that renders this component.
 * - The header text, date, and body are contentEditable so the document
 *   can be filled in directly in the browser, then printed / saved as a
 *   PDF with Ctrl+P (or Cmd+P). The @media print rules below strip the
 *   page chrome down to just the A4 sheet.
 * - Logo, wordmark, and watermark are embedded as base64 data URIs so
 *   this file has zero external asset dependencies. If you'd rather keep
 *   the bundle lean, move them to /public and swap the `src` values for
 *   plain paths (e.g. "/pqs-logo.png").
 */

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
} from '@/components/letterhead/letterheadAssets';
import { LETTERHEAD_FONTS as FONTS, fontJakarta } from '@/components/letterhead/LetterheadDocumentView';
import { parseReceiptDate } from '@/utils/backupLedger';
import React, { useState, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ZoomIn, ZoomOut, ArrowLeft, Printer, Type, Bold, Italic, Underline, AlignLeft, AlignCenter, AlignRight, Heading1, Heading2, Heading3, Palette, Strikethrough, List, ListOrdered, Highlighter, AlignJustify, Baseline, Trash2 } from 'lucide-react';
import { Rnd } from 'react-rnd';
import UnsavedModal, { UnsavedAction } from '@/components/UnsavedModal';
import SaveStatusBadge, { SaveStatus } from '@/components/SaveStatusBadge';

function LetterheadContent() {
  const router = useRouter();
  const [isClient, setIsClient] = useState(false);
  
    const [filename, setFilename] = useState('');
  const [zoom, setZoom] = useState(1);
  const [isGenerating, setIsGenerating] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');

  const [showStamp, setShowStamp] = useState(false);
  const [stampPos, setStampPos] = useState({ x: 500, y: 700 });
  const [stampSize, setStampSize] = useState({ width: 200, height: 200 });
  const [blendMode, setBlendMode] = useState<string>('normal');

  const [selectedImage, setSelectedImage] = useState<HTMLImageElement | null>(null);
  const [imageRect, setImageRect] = useState<DOMRect | null>(null);
  const [guides, setGuides] = useState<{ v: number | null, h: number | null, pageId: string | null }>({ v: null, h: null, pageId: null });
  
  useEffect(() => {
    if (selectedImage) {
      const updateRect = () => setImageRect(selectedImage.getBoundingClientRect());
      updateRect();
      window.addEventListener('resize', updateRect);
      window.addEventListener('scroll', updateRect, true);
      const observer = new ResizeObserver(updateRect);
      observer.observe(selectedImage);
      return () => {
        window.removeEventListener('resize', updateRect);
        window.removeEventListener('scroll', updateRect, true);
        observer.disconnect();
      };
    } else {
      setImageRect(null);
    }
  }, [selectedImage]);

  // Handle visual resize handle drag
  const startImageDrag = (e: React.MouseEvent) => {
    if (!selectedImage) return;
    e.preventDefault();
    e.stopPropagation(); // prevent triggering click
    
    const page = selectedImage.closest('.pqs-a4-page') as HTMLElement;
    if (!page) return;

    if (selectedImage.style.position !== 'absolute') {
      const rect = selectedImage.getBoundingClientRect();
      const pageRect = page.getBoundingClientRect();
      selectedImage.style.position = 'absolute';
      selectedImage.style.zIndex = '50';
      selectedImage.style.left = `${(rect.left - pageRect.left) / zoom}px`;
      selectedImage.style.top = `${(rect.top - pageRect.top) / zoom}px`;
      selectedImage.style.display = 'block';
      selectedImage.style.margin = '0';
      selectedImage.style.float = 'none';
      selectedImage.style.clear = 'none';
    }
    
    // Find the page ID
    const pageWrapper = page.parentElement;
    const pageIdMatch = pageWrapper ? pageWrapper.getAttribute('data-page-id') : null;
    
    const startX = e.clientX;
    const startY = e.clientY;
    
    const currentLeft = selectedImage.offsetLeft;
    const currentTop = selectedImage.offsetTop;
    
    const imgWidth = selectedImage.offsetWidth;
    const imgHeight = selectedImage.offsetHeight;
    const pageWidth = page.offsetWidth;
    const pageHeight = page.offsetHeight;
    
    const snapThreshold = 10;
    
    const onMouseMove = (moveEvent: MouseEvent) => {
      let deltaX = moveEvent.clientX - startX;
      let deltaY = moveEvent.clientY - startY;
      
      let newLeft = currentLeft + deltaX / zoom;
      let newTop = currentTop + deltaY / zoom;
      
      let vGuide = null;
      let hGuide = null;
      
      const centerX = newLeft + imgWidth / 2;
      const centerY = newTop + imgHeight / 2;
      
      // Snap X
      if (Math.abs(centerX - pageWidth / 2) < snapThreshold) {
        newLeft = pageWidth / 2 - imgWidth / 2;
        vGuide = pageWidth / 2;
      } else if (Math.abs(newLeft) < snapThreshold) {
        newLeft = 0;
        vGuide = 0;
      } else if (Math.abs(newLeft + imgWidth - pageWidth) < snapThreshold) {
        newLeft = pageWidth - imgWidth;
        vGuide = pageWidth;
      }
      
      // Snap Y
      if (Math.abs(centerY - pageHeight / 2) < snapThreshold) {
        newTop = pageHeight / 2 - imgHeight / 2;
        hGuide = pageHeight / 2;
      } else if (Math.abs(newTop) < snapThreshold) {
        newTop = 0;
        hGuide = 0;
      } else if (Math.abs(newTop + imgHeight - pageHeight) < snapThreshold) {
        newTop = pageHeight - imgHeight;
        hGuide = pageHeight;
      }
      
      selectedImage.style.left = `${newLeft}px`;
      selectedImage.style.top = `${newTop}px`;
      
      setImageRect(selectedImage.getBoundingClientRect());
      setGuides({ v: vGuide, h: hGuide, pageId: pageIdMatch });
    };
    
    const onMouseUp = () => {
      setGuides({ v: null, h: null, pageId: null });
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
    
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const startImageResize = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!selectedImage) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const startWidth = selectedImage.offsetWidth;
    const startHeight = selectedImage.offsetHeight;
    const ratio = startWidth / startHeight;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const deltaX = moveEvent.clientX - startX;
      selectedImage.style.width = `${startWidth + deltaX / zoom}px`;
      selectedImage.style.height = `${(startWidth + deltaX / zoom) / ratio}px`;
    };
    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const [activeFont, setActiveFont] = useState(FONTS[0].class);
  const [activeStyles, setActiveStyles] = useState({
    bold: false,
    italic: false,
    underline: false,
    strikeThrough: false,
    justifyLeft: true,
    justifyCenter: false,
    justifyRight: false,
    justifyFull: false,
    insertUnorderedList: false,
    insertOrderedList: false,
  });

  const applyCustomFontSize = (size: string) => {
    if (!size || typeof document === 'undefined') return;
    
    if (lastSelection.current) {
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(lastSelection.current);
    }
    
    // Mark existing size=7 elements so we don't touch them
    const existing = document.querySelectorAll('font[size="7"]');
    existing.forEach((el) => el.setAttribute('data-skip-size', 'true'));
    
    document.execCommand('fontSize', false, '7');
    
    // Only target the newly created ones
    const newFonts = document.querySelectorAll('font[size="7"]:not([data-skip-size="true"])');
    newFonts.forEach((font: any) => {
      font.removeAttribute('size');
      font.style.fontSize = `${size}pt`;
    });
    
    // Cleanup
    existing.forEach((el) => el.removeAttribute('data-skip-size'));
    
    checkFormatting();
  };

  const checkFormatting = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      let node: Node | null = range.commonAncestorContainer;
      while (node && node !== document.body) {
        if ((node as HTMLElement).classList?.contains('pqs-a4-page')) {
          lastSelection.current = range.cloneRange();
          break;
        }
        node = node.parentNode as Node;
      }
    }

    setActiveStyles({
      bold: document.queryCommandState('bold'),
      italic: document.queryCommandState('italic'),
      underline: document.queryCommandState('underline'),
      strikeThrough: document.queryCommandState('strikeThrough'),
      justifyLeft: document.queryCommandState('justifyLeft'),
      justifyCenter: document.queryCommandState('justifyCenter'),
      justifyRight: document.queryCommandState('justifyRight'),
      justifyFull: document.queryCommandState('justifyFull'),
      insertUnorderedList: document.queryCommandState('insertUnorderedList'),
      insertOrderedList: document.queryCommandState('insertOrderedList'),
    });
  };

  // Run format text and immediately check state
  const handleFormat = (command: string, value?: string) => {
    formatText(command, value);
    setTimeout(checkFormatting, 50);
  };
  const searchParams = useSearchParams();
  const reportId = searchParams.get('id');
  const [pages, setPages] = useState([{ id: 'page-1' }]);
  
  const readLetterheadPagesFromDOM = () => {
    return pages.map((p) => {
      const el = document.getElementById(p.id) || (document.querySelector(`[data-page-id="${p.id}"] .pqs-a4-page`) as HTMLElement | null);
      if (!el) return { id: p.id };
      const fields = el.querySelectorAll('[contentEditable="true"], [contenteditable]');
      const getFieldHtml = (name: string, fallbackIdx: number) => {
        const named = el.querySelector(`[data-lh-field="${name}"]`);
        return (named ?? fields[fallbackIdx])?.innerHTML || '';
      };
      return {
        id: p.id,
        subtitle: getFieldHtml('subtitle', 0),
        date: getFieldHtml('date', 1),
        body: getFieldHtml('body', 2),
        f1: getFieldHtml('f1', 3),
        f2: getFieldHtml('f2', 4),
        f3: getFieldHtml('f3', 5),
      };
    });
  };

  const buildLetterheadPayload = () => ({
    type: 'letterhead',
    formData: { applicant: 'Letterhead' },
    pages: readLetterheadPagesFromDOM(),
    showStamp,
    stampPos,
    stampSize,
    blendMode,
    activeFont,
  });

  // Handle Load
  useEffect(() => {
    if (reportId) {
      setFilename(reportId);
      const loadLetterhead = async () => {
        let lData: any = null;
        try {
          const { supabase } = await import('@/lib/supabase');
          const { data, error } = await supabase.from('receipts').select('data').eq('id', reportId).single();
          if (!error && data?.data) lData = data.data;
        } catch {}

        if (!lData) {
          const { getOfflineReceiptById } = await import('@/utils/offlineCache');
          const offline = await getOfflineReceiptById(reportId);
          if (offline?.data) lData = offline.data;
        }

        if (lData && lData.type === 'letterhead') {
          if (lData.showStamp !== undefined) setShowStamp(Boolean(lData.showStamp));
          if (lData.stampPos) setStampPos(lData.stampPos);
          if (lData.stampSize) setStampSize(lData.stampSize);
          if (lData.blendMode) setBlendMode(lData.blendMode);
          if (lData.activeFont) setActiveFont(lData.activeFont);

          if (Array.isArray(lData.pages) && lData.pages.length > 0) {
            setPages(lData.pages.map((p: any) => ({ id: p.id })));
            setTimeout(() => {
              lData.pages.forEach((p: any) => {
                const el = document.getElementById(p.id) || (document.querySelector(`[data-page-id="${p.id}"] .pqs-a4-page`) as HTMLElement | null);
                if (el) {
                  const fields = el.querySelectorAll('[contentEditable="true"], [contenteditable]');
                  const setFieldHtml = (name: string, fallbackIdx: number, val?: string) => {
                    if (val === undefined) return;
                    const target = el.querySelector(`[data-lh-field="${name}"]`) ?? fields[fallbackIdx];
                    if (target) target.innerHTML = val;
                  };
                  setFieldHtml('subtitle', 0, p.subtitle);
                  setFieldHtml('date', 1, p.date);
                  setFieldHtml('body', 2, p.body);
                  setFieldHtml('f1', 3, p.f1);
                  setFieldHtml('f2', 4, p.f2);
                  setFieldHtml('f3', 5, p.f3);
                }
              });
              initialStateRef.current = JSON.stringify({
                filename: reportId,
                pages: readLetterheadPagesFromDOM(),
                showStamp: Boolean(lData.showStamp),
                stampPos: lData.stampPos || stampPos,
                stampSize: lData.stampSize || stampSize,
                blendMode: lData.blendMode || blendMode,
                activeFont: lData.activeFont || activeFont,
              });
            }, 150);
          }
        }
      };
      loadLetterhead();
    }
  }, [reportId]);
  
  const lastAutoBackupRef = useRef<string>('');

  // Handle Auto-Backup
  useEffect(() => {
    const interval = setInterval(() => {
      if (filename && filename.trim()) {
        const payload = buildLetterheadPayload();
        const serialized = JSON.stringify(payload);
        if (serialized === lastAutoBackupRef.current) return;
        lastAutoBackupRef.current = serialized;

        import('@/utils/offlineCache').then(({ upsertReceiptCache }) => {
          upsertReceiptCache({ id: filename.trim(), password: '', data: payload }).catch(() => {});
        });
        import('@/lib/supabase').then(({ supabase }) => {
          supabase.from('receipts').upsert({
            id: filename.trim(),
            password: '',
            data: payload
          }).then(({error}: any) => { if (error) console.error(error); });
        });
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [filename, pages, showStamp, stampPos, stampSize, blendMode, activeFont]);
  const lastSelection = useRef<Range | null>(null);
  const [fileName, setFileName] = useState("");
  const [customFonts, setCustomFonts] = useState<{name: string, class: string}[]>([]);

  const [unsavedModalOpen, setUnsavedModalOpen] = useState(false);
    const [fontDropdownOpen, setFontDropdownOpen] = useState(false);
  const [unsavedAction, setUnsavedAction] = useState<UnsavedAction>(null);
  const initialStateRef = useRef<string>('');
  const allowNavigationRef = useRef(false);

  const getLetterheadSnapshot = () => {
    return JSON.stringify({
      filename,
      pages: readLetterheadPagesFromDOM(),
      showStamp,
      stampPos,
      stampSize,
      blendMode,
      activeFont,
    });
  };

  const isDirty = () => {
    if (allowNavigationRef.current) return false;
    if (initialStateRef.current) {
      const current = getLetterheadSnapshot();
      if (current === initialStateRef.current) return false;
      return true;
    }
    const pgs = document.querySelectorAll('.pqs-a4-page');
    let hasBody = false;
    pgs.forEach(p => {
      const body = p.querySelector('[data-lh-field="body"]') || p.querySelector('[data-placeholder]');
      if (body && body.textContent?.trim()) hasBody = true;
    });
    return hasBody;
  };

  const isPageEmpty = () => !isDirty();

  useEffect(() => {
    const t = setTimeout(() => {
      if (!initialStateRef.current) {
        initialStateRef.current = getLetterheadSnapshot();
      }
    }, 500);
    return () => clearTimeout(t);
  }, [pages, filename]);

  useEffect(() => {
    let unlisten: () => void;
    if (typeof window !== 'undefined' && (window as any).__TAURI__) {
      import('@tauri-apps/api/window').then((module) => {
        const appWindow = module.getCurrentWindow ? module.getCurrentWindow() : (module as any).appWindow;
        if (appWindow && appWindow.onCloseRequested) {
            appWindow.onCloseRequested((event: any) => {
              if (allowNavigationRef.current) return;
              if (isDirty()) {
                event.preventDefault();
                setUnsavedAction('CLOSE');
                setUnsavedModalOpen(true);
              }
            }).then((unl: any) => { unlisten = unl; });
        }
      });
    }

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (allowNavigationRef.current) return;
      if (isDirty()) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (unlisten) unlisten();
    };
  }, [pages, filename]);

  useEffect(() => {
    document.title = filename ? `Letterhead #${filename} | PQS LIMS` : "Letterhead Generator | PQS LIMS";
  }, [filename]);

  const handleSilentSave = async (fallbackName: string) => {
    setIsGenerating(true);
    setSaveStatus('saving');
    const targetId = (filename && filename.trim()) || fallbackName || 'Untitled-Letterhead';
    const payload = buildLetterheadPayload();

    if (filename && filename.trim()) {
      await import('@/utils/offlineCache').then(({ upsertReceiptCache }) =>
        upsertReceiptCache({ id: targetId, password: '', data: payload }).catch(() => {})
      );
      try {
        const { supabase } = await import('@/lib/supabase');
        const { error } = await supabase.from('receipts').upsert({
          id: targetId,
          password: '',
          data: payload,
          created_at: new Date().toISOString()
        });
        setSaveStatus(error ? 'offline' : 'saved');
      } catch (err) {
        console.error(err);
        setSaveStatus('offline');
      }
    }

    try {
      setGuides({ v: null, h: null, pageId: null });
      await new Promise(r => setTimeout(r, 250));
      const pageElements = document.querySelectorAll('.pqs-a4-page');
      const { createDocumentPdf } = await import('@/utils/pdfGenerator');
      const { pdf, blob: pdfBlob } = await createDocumentPdf({
        pages: pageElements,
        filename: targetId,
        type: 'letterhead'
      });

      if (typeof window !== 'undefined' && (window as any).__TAURI__) {
         const { saveSilentBackup } = await import('@/utils/exportManager');
         const rawDate = payload.pages?.[0]?.date?.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
         const targetDate = rawDate ? parseReceiptDate(rawDate) : undefined;
         await saveSilentBackup(targetId, pdfBlob, true, 'letterhead', targetDate, {
           id: targetId,
           password: '',
           data: payload
         });
      } else {
         pdf.save(targetId + ".pdf");
      }
      
      toast.success("Progress saved successfully!");
      allowNavigationRef.current = true;
      setUnsavedModalOpen(false);
      
      if (unsavedAction === 'BACK' || !unsavedAction) {
        router.push('/');
      } else if (unsavedAction === 'CLOSE') {
        if ((window as any).__TAURI__) {
          import('@tauri-apps/api/window').then((m) => {
            const w = m.getCurrentWindow ? m.getCurrentWindow() : (m as any).appWindow;
            if (w && w.destroy) w.destroy();
            else import('@tauri-apps/plugin-process').then(p => p.exit(0)).catch(() => {});
          }).catch(() => {
            import('@tauri-apps/plugin-process').then(p => p.exit(0)).catch(() => {});
          });
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleUnsavedDontSave = async () => {
      allowNavigationRef.current = true;
      setUnsavedModalOpen(false);
      if (unsavedAction === 'BACK') {
        router.push('/');
      } else if (unsavedAction === 'CLOSE') {
        if (typeof window !== 'undefined' && (window as any).__TAURI__) {
          import('@tauri-apps/api/window').then((m) => {
            const w = m.getCurrentWindow ? m.getCurrentWindow() : (m as any).appWindow;
            if (w && w.destroy) w.destroy();
            else import('@tauri-apps/plugin-process').then(p => p.exit(0)).catch(() => {});
          }).catch(() => {
            import('@tauri-apps/plugin-process').then(p => p.exit(0)).catch(() => {});
          });
        }
      }
  };

  const handleImportFont = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.ttf,.woff,.woff2,.otf';
    input.onchange = (e: any) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (readerEvent) => {
          const content = readerEvent.target?.result as string;
          const fontName = `CustomFont_${Date.now()}`;
          const newStyle = document.createElement('style');
          newStyle.innerHTML = `
            @font-face {
              font-family: '${fontName}';
              src: url('${content}');
            }
            .font-${fontName} {
              font-family: '${fontName}' !important;
            }
          `;
          document.head.appendChild(newStyle);
          const newFontClass = `font-${fontName}`;
          
          setCustomFonts(prev => [...prev, { name: file.name.split('.')[0], class: fontName }]);
          handleFontChange(fontName);
        };
        reader.readAsDataURL(file);
      }
    };
    input.click();
  };

  const handleFontChange = (fontValue: string) => {
    if (lastSelection.current) {
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(lastSelection.current);
    }
    document.execCommand('fontName', false, fontValue);
    setActiveFont(fontValue);
    checkFormatting();
  };

  const handleAddPage = () => {
    setPages(prev => [...prev, { id: `page-${Date.now()}` }]);
  };

  const handleDeletePage = (id: string) => {
    setPages(prev => prev.filter(p => p.id !== id));
  };

  const setWrapStyle = (wrapType: string) => {
    if (!selectedImage) return;
    
    // Reset all wrap related styles first
    selectedImage.style.float = 'none';
    selectedImage.style.display = 'inline';
    selectedImage.style.margin = '0';
    selectedImage.style.position = 'static';
    selectedImage.style.zIndex = 'auto';
    selectedImage.style.clear = 'none';

    switch (wrapType) {
      case 'In Line with Text':
        break;
      case 'Square':
      case 'Tight':
      case 'Through':
        selectedImage.style.display = 'block';
        selectedImage.style.float = 'left';
        selectedImage.style.margin = '10px';
        break;
      case 'Top and Bottom':
        selectedImage.style.display = 'block';
        selectedImage.style.clear = 'both';
        selectedImage.style.margin = '10px auto';
        break;
      case 'Behind Text':
        selectedImage.style.position = 'absolute';
        selectedImage.style.zIndex = '-1';
        break;
      case 'In Front of Text':
        selectedImage.style.position = 'absolute';
        selectedImage.style.zIndex = '50';
        break;
    }
  };

  const deleteSelectedImage = () => {
    if (selectedImage) {
      selectedImage.remove();
      setSelectedImage(null);
    }
  };
  
  const handleEditorClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'IMG' && target.closest('[contentEditable="true"]')) {
      setSelectedImage(target as HTMLImageElement);
    } else {
      setSelectedImage(null);
    }

    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      let node: Node | null = range.commonAncestorContainer;
      while (node && node !== document.body) {
        if ((node as HTMLElement).classList?.contains('pqs-a4-page')) {
          lastSelection.current = range.cloneRange();
          break;
        }
        node = node.parentNode as Node;
      }
    }

    checkFormatting();
  };

  const handleAddImage = () => {
    // save selection before input opens and steals focus
    const selection = window.getSelection();
    let savedRange: Range | null = null;
    if (selection && selection.rangeCount > 0) {
      savedRange = selection.getRangeAt(0).cloneRange();
    }

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = (e: any) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (readerEvent) => {
          const content = readerEvent.target?.result as string;
          
          if (savedRange) {
            const sel = window.getSelection();
            sel?.removeAllRanges();
            sel?.addRange(savedRange);
          }

          const inserted = document.execCommand('insertImage', false, content);
          
          if (!inserted) {
            const targetDiv = document.querySelector('.pqs-a4-page div[data-placeholder]') as HTMLElement;
            if (targetDiv) {
              const img = document.createElement('img');
              img.src = content;
              img.style.maxWidth = '100%';
              img.style.cursor = 'pointer';
              targetDiv.appendChild(img);
            }
          } else {
            setTimeout(() => {
              const imgs = document.querySelectorAll('.pqs-a4-page img');
              imgs.forEach((img: any) => {
                if (!img.style.maxWidth) {
                  img.style.maxWidth = '100%';
                  img.style.cursor = 'pointer';
                }
              });
            }, 100);
          }
        };
        reader.readAsDataURL(file);
      }
    };
    input.click();
  };

  useEffect(() => {
    setIsClient(true);
  }, []);

  const handlePrint = async () => {
    setIsGenerating(true);
    setSaveStatus('saving');
    const targetId = (filename && filename.trim()) || 'Untitled-Letterhead';
    const payload = buildLetterheadPayload();
    
    // Save to dashboard recent files
    if (filename && filename.trim()) {
      await import('@/utils/offlineCache').then(({ upsertReceiptCache }) =>
        upsertReceiptCache({ id: targetId, password: '', data: payload }).catch(() => {})
      );
      try {
        const { supabase } = await import('@/lib/supabase');
        const { error } = await supabase.from('receipts').upsert({
          id: targetId,
          password: '',
          data: payload,
          created_at: new Date().toISOString()
        });
        setSaveStatus(error ? 'offline' : 'saved');
      } catch (err) {
        console.error('Failed to save to dashboard:', err);
        setSaveStatus('offline');
      }
    }

    try {
      setGuides({ v: null, h: null, pageId: null });
      await new Promise(r => setTimeout(r, 250));
      const pageElements = document.querySelectorAll('.pqs-a4-page');
      const { createDocumentPdf } = await import('@/utils/pdfGenerator');
      const { pdf, blob: pdfBlob } = await createDocumentPdf({
        pages: pageElements,
        filename: targetId,
        type: 'letterhead'
      });

      if (typeof window !== 'undefined' && (window as any).__TAURI__) {
        const { saveSilentBackup } = await import('@/utils/exportManager');
        const rawDate = payload.pages?.[0]?.date?.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
        const targetDate = rawDate ? parseReceiptDate(rawDate) : undefined;
        await saveSilentBackup(targetId, pdfBlob, false, 'letterhead', targetDate, {
          id: targetId,
          password: '',
          data: payload
        });
      } else {
        pdf.save(targetId + ".pdf");
      }
      initialStateRef.current = getLetterheadSnapshot();
    } catch (e) {
      console.error('Letterhead PDF export error:', e);
      window.print();
    } finally {
      setIsGenerating(false);
    }
  };

  const formatText = (command: string, value: string = '') => {
    document.execCommand(command, false, value);
  };

  if (!isClient) return null;

  return (
    <div className={`flex flex-col md:flex-row h-screen w-full bg-slate-50 overflow-hidden font-sans`}>
      <style dangerouslySetInnerHTML={{__html: `
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500;1,600;1,700&display=swap');
        @page { size: A4; margin: 0; }
        @media print {
          * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          body, html { margin: 0 !important; padding: 0 !important; background: white !important; height: auto !important; }
          .no-print { display: none !important; }
          .zoom-wrapper { transform: none !important; margin-bottom: 0 !important; }
          .pqs-a4-page { box-shadow: none !important; border: none !important; margin: 0 !important; width: 210mm !important; height: 297mm !important; min-height: 297mm !important; page-break-after: always; }
        }
      `}} />

      <UnsavedModal 
        isOpen={unsavedModalOpen}
        action={unsavedAction}
        defaultFilename="Untitled Letterhead"
        onCancel={() => setUnsavedModalOpen(false)}
        onDontSave={handleUnsavedDontSave}
        onSave={handleSilentSave}
      />
      {/* Sidebar */}
      <div className="w-full md:w-[400px] h-auto md:h-full bg-white border-r border-slate-200 flex flex-col z-20 shadow-xl md:shadow-none no-print overflow-hidden shrink-0">
        <div className="flex-none p-4 md:p-5 border-b border-slate-200 bg-slate-50 flex flex-col gap-2.5">
          <div className="flex justify-between items-center gap-2">
          <button onClick={() => {
            if (isDirty()) {
              setUnsavedAction('BACK');
              setUnsavedModalOpen(true);
            } else {
              allowNavigationRef.current = true;
              router.push('/');
            }
          }} className="p-2 -ml-2 text-slate-500 hover:text-slate-800 hover:bg-slate-200 rounded-xl transition-all" title="Back to Home">
            <ArrowLeft size={20} />
          </button>
          <SaveStatusBadge status={saveStatus} />
          <button onClick={handlePrint} className="flex items-center gap-2 bg-[#002f6c] text-white px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold hover:bg-[#001f4d] transition-all shadow-md hover:shadow-lg active:scale-95">
            <Printer size={15} />
            <span>Print / PDF</span>
          </button>
          </div>
          <input 
            type="text" 
            placeholder="File # (letth-1234)"
            value={filename}
            onChange={(e) => {
              setFilename(e.target.value);
              setSaveStatus('unsaved');
            }}
            className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#002f6c]"
          />
        </div>

        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
          

          <div className="space-y-4 pt-4 border-t border-slate-200">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold text-slate-700">Add Stamp</label>
              <button onClick={() => setShowStamp(!showStamp)} className={`w-12 h-6 rounded-full p-1 transition-colors ${showStamp ? 'bg-[#002f6c]' : 'bg-slate-300'}`}>
                <div className={`w-4 h-4 rounded-full bg-white shadow-md transform transition-transform ${showStamp ? 'translate-x-6' : 'translate-x-0'}`} />
              </button>
            </div>
            {showStamp && (
              <div className="space-y-3 p-3 bg-slate-100 rounded-xl border border-slate-200">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Stamp Blend Mode</label>
                <select value={blendMode} onChange={(e) => setBlendMode(e.target.value)} className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#002f6c]/20">
                  <option value="normal">Normal</option>
                  <option value="multiply">Multiply</option>
                  <option value="darken">Darken</option>
                </select>
              </div>
            )}
          </div>

          <div className="space-y-4 pt-4 border-t border-slate-200">
            <label className="text-sm font-semibold text-slate-700 flex items-center gap-2">
              <Type size={16} /> Text Formatting
            </label>
            <div className="space-y-3 p-3 bg-slate-100 rounded-xl border border-slate-200">
              <div>
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Font & Size</label>
                <div className="flex gap-2 mb-2">
                  
                  <div className="relative flex-1">
                    <button 
                      onClick={() => setFontDropdownOpen(!fontDropdownOpen)}
                      className="w-full text-left px-2 py-1.5 bg-white border border-slate-200 rounded text-sm focus:outline-none focus:ring-1 focus:ring-[#002f6c]/50 flex justify-between items-center"
                    >
                      <span className="truncate">{FONTS.find(f => f.class === activeFont)?.name || customFonts.find(f => f.class === activeFont)?.name || activeFont || 'Default (System)'}</span>
                      <span className="text-slate-400 text-[10px]">▼</span>
                    </button>
                    
                    {fontDropdownOpen && (
                      <div className="absolute top-full left-0 mt-1 w-48 bg-white border border-slate-200 shadow-xl rounded-lg z-50 flex flex-col max-h-64">
                        <button 
                          onClick={() => { setFontDropdownOpen(false); handleImportFont(); }}
                          className="sticky top-0 z-10 w-full text-left px-3 py-2 text-sm font-bold text-[#002f6c] bg-slate-50 hover:bg-slate-100 border-b border-slate-200"
                        >
                          + Import Font...
                        </button>
                        
                        <div className="overflow-y-auto overflow-x-hidden flex-1">
                          {customFonts.length > 0 && (
                            <div className="py-1">
                              <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-slate-50">Custom Fonts</div>
                              {customFonts.map(f => (
                                <button 
                                  key={f.name}
                                  onClick={() => { setFontDropdownOpen(false); handleFontChange(f.class); }}
                                  className={`w-full text-left px-3 py-1.5 text-sm hover:bg-slate-100 truncate ${f.class}`}
                                >
                                  {f.name}
                                </button>
                              ))}
                            </div>
                          )}
                          
                          <div className="py-1">
                            <div className="px-3 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-slate-50">System Fonts</div>
                            {FONTS.map(f => (
                              <button 
                                key={f.name}
                                onClick={() => { setFontDropdownOpen(false); handleFontChange(f.class); }}
                                className={`w-full text-left px-3 py-1.5 text-sm hover:bg-slate-100 truncate ${f.class}`}
                              >
                                {f.name}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <input
                    type="number"
                    step="0.5"
                    list="font-sizes"
                    defaultValue="12"
                    onChange={(e) => applyCustomFontSize(e.target.value)}
                    className="w-20 px-2 py-1.5 bg-white border border-slate-200 rounded text-sm focus:outline-none focus:ring-1 focus:ring-[#002f6c]/50"
                  />
                  <datalist id="font-sizes">
                    <option value="8" />
                    <option value="10" />
                    <option value="12" />
                    <option value="14" />
                    <option value="18" />
                    <option value="24" />
                    <option value="36" />
                  </datalist>
                </div>

                <div className="flex flex-wrap gap-1 mb-2">
                  <button onClick={() => handleFormat('bold')} className={`p-1.5 border rounded hover:bg-slate-100 ${activeStyles.bold ? 'bg-slate-200 border-slate-400 shadow-inner' : 'bg-white border-slate-200'}`} title="Bold"><Bold size={14}/></button>
                  <button onClick={() => handleFormat('italic')} className={`p-1.5 border rounded hover:bg-slate-100 ${activeStyles.italic ? 'bg-slate-200 border-slate-400 shadow-inner' : 'bg-white border-slate-200'}`} title="Italic"><Italic size={14}/></button>
                  <button onClick={() => handleFormat('underline')} className={`p-1.5 border rounded hover:bg-slate-100 ${activeStyles.underline ? 'bg-slate-200 border-slate-400 shadow-inner' : 'bg-white border-slate-200'}`} title="Underline"><Underline size={14}/></button>
                  <button onClick={() => handleFormat('strikeThrough')} className={`p-1.5 border rounded hover:bg-slate-100 ${activeStyles.strikeThrough ? 'bg-slate-200 border-slate-400 shadow-inner' : 'bg-white border-slate-200'}`} title="Strikethrough"><Strikethrough size={14}/></button>
                  
                  <div className="w-px h-6 bg-slate-300 mx-1 self-center"></div>
                  
                  <div className="relative flex items-center justify-center p-1.5 bg-white border border-slate-200 rounded hover:bg-slate-50" title="Text Color">
                    <Baseline size={14} className="text-slate-700" />
                    <input type="color" onChange={(e) => handleFormat('foreColor', e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer w-full h-full" />
                  </div>
                  <div className="relative flex items-center justify-center p-1.5 bg-white border border-slate-200 rounded hover:bg-slate-50" title="Highlight Color">
                    <Highlighter size={14} className="text-slate-700" />
                    <input type="color" onChange={(e) => handleFormat('backColor', e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer w-full h-full" />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1 mb-2">
                  <button onClick={() => handleFormat('justifyLeft')} className={`p-1.5 border rounded hover:bg-slate-100 ${activeStyles.justifyLeft ? 'bg-slate-200 border-slate-400 shadow-inner' : 'bg-white border-slate-200'}`} title="Align Left"><AlignLeft size={14}/></button>
                  <button onClick={() => handleFormat('justifyCenter')} className={`p-1.5 border rounded hover:bg-slate-100 ${activeStyles.justifyCenter ? 'bg-slate-200 border-slate-400 shadow-inner' : 'bg-white border-slate-200'}`} title="Center"><AlignCenter size={14}/></button>
                  <button onClick={() => handleFormat('justifyRight')} className={`p-1.5 border rounded hover:bg-slate-100 ${activeStyles.justifyRight ? 'bg-slate-200 border-slate-400 shadow-inner' : 'bg-white border-slate-200'}`} title="Align Right"><AlignRight size={14}/></button>
                  <button onClick={() => handleFormat('justifyFull')} className={`p-1.5 border rounded hover:bg-slate-100 ${activeStyles.justifyFull ? 'bg-slate-200 border-slate-400 shadow-inner' : 'bg-white border-slate-200'}`} title="Justify"><AlignJustify size={14}/></button>
                  
                  <div className="w-px h-6 bg-slate-300 mx-1 self-center"></div>
                  
                  <button onClick={() => handleFormat('insertUnorderedList')} className={`p-1.5 border rounded hover:bg-slate-100 ${activeStyles.insertUnorderedList ? 'bg-slate-200 border-slate-400 shadow-inner' : 'bg-white border-slate-200'}`} title="Bullet List"><List size={14}/></button>
                  <button onClick={() => handleFormat('insertOrderedList')} className={`p-1.5 border rounded hover:bg-slate-100 ${activeStyles.insertOrderedList ? 'bg-slate-200 border-slate-400 shadow-inner' : 'bg-white border-slate-200'}`} title="Numbered List"><ListOrdered size={14}/></button>
                </div>
              </div>
              
              {selectedImage && (
              <div className="pt-2 border-t border-slate-100 mb-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Wrap Text</label>
                <div className="flex flex-col gap-2 relative">
                  <select 
                    onChange={(e) => setWrapStyle(e.target.value)}
                    className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs focus:outline-none focus:border-blue-500 shadow-sm"
                  >
                    <option value="In Line with Text">In Line with Text</option>
                    <option value="Square">Square</option>
                    <option value="Tight">Tight</option>
                    <option value="Through">Through</option>
                    <option value="Top and Bottom">Top and Bottom</option>
                    <option value="Behind Text">Behind Text</option>
                    <option value="In Front of Text">In Front of Text</option>
                  </select>
                  <button onClick={deleteSelectedImage} className="w-full py-1.5 px-3 bg-white text-red-600 rounded border border-red-200 text-xs font-bold hover:bg-red-50 shadow-sm">Delete Image</button>
                </div>
              </div>
            )}
            
            <div className="pt-2 border-t border-slate-100">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block">Insert</label>
                <div className="flex flex-wrap gap-2">
                  <button onClick={handleAddImage} className="flex-1 py-2 px-3 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 font-bold text-xs text-slate-700 transition-colors shadow-sm">Add Image</button>
                  <button onClick={handleAddPage} className="flex-1 py-2 px-3 bg-[#002f6c] text-white rounded-lg hover:bg-[#001f4c] font-bold text-xs transition-colors shadow-sm">Add Page</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {selectedImage && imageRect && (
        <div 
          className="fixed z-[9999] border-2 border-blue-500 cursor-move pointer-events-auto"
          onMouseDown={startImageDrag}
          style={{
            top: imageRect.top,
            left: imageRect.left,
            width: imageRect.width,
            height: imageRect.height,
          }}
        >
          {/* Resize Handle */}
          <div 
            className="absolute -bottom-1.5 -right-1.5 w-3 h-3 bg-white border-2 border-blue-500 rounded-full cursor-nwse-resize pointer-events-auto"
            onMouseDown={startImageResize}
          />
        </div>
      )}
      <div className={`flex-1 overflow-y-auto p-4 md:p-8 flex flex-col gap-4 md:gap-8 print:p-0 print:gap-0 print:overflow-visible items-center bg-gray-100 relative ${isGenerating ? 'is-generating-pdf' : ''}`}>
        <div className="hidden md:flex fixed top-4 right-4 z-50 flex-col gap-2 bg-white/90 backdrop-blur-md p-2 rounded-xl shadow-lg border border-slate-200 no-print items-center">
          <button onClick={() => setZoom(z => Math.min(2, z + 0.1))} className="p-2 rounded-lg hover:bg-slate-100"><ZoomIn size={18} /></button>
          <span className="text-[10px] font-bold font-mono text-slate-500 leading-none">{Math.round(zoom * 100)}%</span>
          <button onClick={() => setZoom(z => Math.max(0.4, z - 0.1))} className="p-2 rounded-lg hover:bg-slate-100"><ZoomOut size={18} /></button>
        </div>
        <MobileDocumentViewport pageCount={pages.length} onScaleChange={setZoom}>
          <div className="relative flex flex-col gap-8 pb-8 print:gap-0 print:pb-0">
            {pages.map((page, index) => (
              <div
        key={page.id} className="flex flex-col mx-auto w-fit group" data-page-id={page.id}>
                {pages.length > 1 && (
                  <div className="w-full flex justify-end mb-2 no-print opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() => handleDeletePage(page.id)}
                      className="px-3 py-1.5 bg-red-50 text-red-600 hover:bg-red-100 border border-red-200 rounded-lg text-xs font-bold shadow-sm transition-colors flex items-center gap-1"
                    >
                      <Trash2 size={14} /> Delete Page {index + 1}
                    </button>
                  </div>
                )}
                <div
                  id={page.id}
                  className="pqs-a4-page relative overflow-hidden flex flex-col bg-white shadow-xl shrink-0 border border-gray-300 mx-auto"
        style={pageStyle}
      >
        {/* Guides */}
        {guides.pageId === page.id && guides.v !== null && (
          <div className="absolute top-0 bottom-0 w-[1px] bg-[#ff00ff] z-[9999] pointer-events-none shadow-[0_0_4px_#ff00ff]" style={{ left: guides.v }} />
        )}
        {guides.pageId === page.id && guides.h !== null && (
          <div className="absolute left-0 right-0 h-[1px] bg-[#ff00ff] z-[9999] pointer-events-none shadow-[0_0_4px_#ff00ff]" style={{ top: guides.h }} />
        )}
        {index === 0 && showStamp && (
              <Rnd
                size={{ width: stampSize.width, height: stampSize.height }}
                position={{ x: stampPos.x, y: stampPos.y }}
                onDrag={(e, d) => {
                  const snapThreshold = 10;
                  const pageWidth = 794; // A4 px width
                  const pageHeight = 1123; // A4 px height
                  let vGuide = null;
                  let hGuide = null;
                  
                  const centerX = d.x + stampSize.width / 2;
                  const centerY = d.y + stampSize.height / 2;
                  
                  if (Math.abs(centerX - pageWidth / 2) < snapThreshold) { vGuide = pageWidth / 2; }
                  else if (Math.abs(d.x) < snapThreshold) { vGuide = 0; }
                  else if (Math.abs(d.x + stampSize.width - pageWidth) < snapThreshold) { vGuide = pageWidth; }
                  
                  if (Math.abs(centerY - pageHeight / 2) < snapThreshold) { hGuide = pageHeight / 2; }
                  else if (Math.abs(d.y) < snapThreshold) { hGuide = 0; }
                  else if (Math.abs(d.y + stampSize.height - pageHeight) < snapThreshold) { hGuide = pageHeight; }
                  
                  setGuides({ v: vGuide, h: hGuide, pageId: page.id });
                }}
                onDragStop={(e, d) => {
                  setGuides({ v: null, h: null, pageId: null });
                  setStampPos({ x: d.x, y: d.y });
                }}
                onResizeStop={(e, direction, ref, delta, position) => {
                  setStampSize({ width: parseInt(ref.style.width, 10), height: parseInt(ref.style.height, 10) });
                  setStampPos(position);
                }}
                bounds="parent"
                scale={zoom}
                className={`z-50 ${isGenerating ? '' : 'hover:outline hover:outline-2 hover:outline-blue-500/50'}`}
                style={{ mixBlendMode: blendMode as any }}
                enableResizing={!isGenerating}
                disableDragging={isGenerating}
              >
                <img src={'/stamp.png'} alt="Stamp" style={{ width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' }} />
              </Rnd>
            )}

        {/* Watermark */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0">
          <img src={WATERMARK_SRC} alt="Watermark" style={watermarkStyle} />
        </div>

        {/* Header */}
        <div className="relative w-full grid grid-cols-[1fr_auto_1fr] items-end mb-6 border-b-2 border-gray-800 pb-2 px-10 pt-4 z-10">
          {/* Empty left column */}
          <div></div>

          {/* Centered logo stack */}
          <div className="flex flex-col items-center gap-1">
            <img src={LOGO_SRC} alt="PQS Logo" style={logoStyle} />
            <img src={BANNER_SRC} alt="Precision Quality Services" style={bannerStyle} />
            <div
              className={`text-xs text-gray-500 whitespace-nowrap italic ${fontJakarta.className}`}
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif", fontStyle: "italic", letterSpacing: "0.02em" }}
              data-lh-field="subtitle"
              contentEditable
              suppressContentEditableWarning
            >
              Making Compliance Real
            </div>
          </div>

          {/* Date field, right column */}
          <div className="flex justify-end items-center gap-1.5 text-xs pb-1">
            <span className="font-bold whitespace-nowrap">Date:</span>
            <span
              className="w-28 text-left border-b border-gray-400 outline-none block"
              data-lh-field="date"
              contentEditable
              suppressContentEditableWarning
            >
              &nbsp;
            </span>
          </div>
        </div>

        {/* Body text */}
        <div
          className={`flex-1 px-10 outline-none relative z-10 mt-4 empty:before:content-[attr(data-placeholder)] empty:before:text-gray-400 empty:before:cursor-text ${activeFont}`}
          data-placeholder="Type your letter or report content here..."
          data-lh-field="body"
          contentEditable
          suppressContentEditableWarning
          onKeyUp={checkFormatting}
          onMouseUp={handleEditorClick}
        >
          
        </div>

        {/* Footer */}
        <div className="w-full flex flex-col items-center mt-auto relative z-10">
          {/* Uses w-full + px-10 rather than an arbitrary width like w-[95%]: arbitrary
              values only exist if this file is covered by the Tailwind `content` config,
              and when that class goes missing the row collapses to fit its text and
              justify-between has no space left to distribute. */}
          {/* Certification Logos Row */}
          <div className="w-full px-10 pb-3 flex justify-between items-center gap-2">
            <img src={CERT_CE_SRC} alt="CE Marking" style={{ height: "34px", maxWidth: "68px", objectFit: "contain" }} />
            <img src={CERT_EN_SRC} alt="EN 15343" style={{ height: "32px", maxWidth: "70px", objectFit: "contain" }} />
            <img src={CERT_GOTS_SRC} alt="GOTS" style={{ height: "42px", maxWidth: "56px", objectFit: "contain" }} />
            <img src={CERT_GRS_SRC} alt="Global Recycled Standard" style={{ height: "34px", maxWidth: "72px", objectFit: "contain" }} />
            <img src={CERT_ISO9001_SRC} alt="ISO 9001:2015" style={{ height: "42px", maxWidth: "64px", objectFit: "contain" }} />
            <img src={CERT_ISO17025_SRC} alt="ISO 17025 Certified" style={{ height: "32px", maxWidth: "76px", objectFit: "contain" }} />
            <img src={CERT_PPWR_SRC} alt="PPWR" style={{ height: "38px", maxWidth: "82px", objectFit: "contain" }} />
            <img src={CERT_ZDHC_SRC} alt="ZDHC" style={{ height: "28px", maxWidth: "88px", objectFit: "contain" }} />
          </div>

          <div className="w-full px-10 flex justify-between items-center gap-8 border-t border-gray-400 py-6 text-xs text-gray-500">
            <span className="whitespace-nowrap" data-lh-field="f1" contentEditable suppressContentEditableWarning>
              R-332/9, Dastagir, F.B Area, Karachi, 75950.
            </span>
            <span className="whitespace-nowrap" data-lh-field="f2" contentEditable suppressContentEditableWarning>
              03322673373
            </span>
            <span className="whitespace-nowrap" data-lh-field="f3" contentEditable suppressContentEditableWarning>
              precisionqualityserviceslabs@gmail.com
            </span>
          </div>
          {pages.length > 1 && (
            <div className="absolute bottom-2 left-1/2 -translate-x-1/2 text-[9px] text-gray-400 font-sans tracking-widest uppercase">
              PAGE {index + 1} OF {pages.length}
            </div>
          )}
        </div>
      </div>
              </div>
            ))}
          </div>
        </MobileDocumentViewport>
      </div>
    </div>
  );
}


export default function PQSLetterheadPage() {
  return (
    <React.Suspense fallback={<div className="flex h-screen items-center justify-center text-gray-500">Loading...</div>}>
      <LetterheadContent />
    </React.Suspense>
  );
}
