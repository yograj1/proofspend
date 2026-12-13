import React, { useState } from 'react';
import { Receipt } from '../types.ts';

interface ReceiptPreviewProps {
  receipt: Receipt;
  heightClass?: string;
}

export const ReceiptPreview: React.FC<ReceiptPreviewProps> = ({
  receipt,
  heightClass = 'h-56',
}) => {
  const [zoom, setZoom] = useState(1);
  const [imgError, setImgError] = useState(false);

  React.useEffect(() => {
    setImgError(false);
    setZoom(1);
  }, [receipt.id, receipt.imageUrl]);

  const isPdf = receipt.mimeType === 'application/pdf' && Boolean(receipt.imageUrl);
  const isImage = !isPdf && Boolean(receipt.imageUrl) && !imgError;

  return (
    <div className="flex flex-col gap-gutter-sm">
      <div className="flex items-center justify-between">
        <span className="font-label text-label-md text-light-on-surface-variant">
          Original receipt · <span className="font-mono text-mono-sm">{receipt.fileSizeLabel}</span>
        </span>
        <div className="flex items-center gap-gutter-xs">
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
            disabled={zoom <= 1}
            className="inline-flex items-center justify-center w-7 h-7 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:text-light-on-surface disabled:opacity-40"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              zoom_out
            </span>
          </button>
          <span className="font-mono text-mono-sm text-light-on-surface-variant min-w-[40px] text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
            disabled={zoom >= 2.5}
            className="inline-flex items-center justify-center w-7 h-7 rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:text-light-on-surface disabled:opacity-40"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              zoom_in
            </span>
          </button>
        </div>
      </div>

      <div
        className={`w-full ${heightClass} rounded border border-light-outline-variant overflow-auto bg-light-surface-container flex items-center justify-center`}
      >
        {isImage ? (
          <img
            src={receipt.imageUrl}
            alt={`Receipt image for ${receipt.merchant || receipt.fileName}`}
            onError={() => setImgError(true)}
            className="w-full h-full object-cover object-center transition-transform duration-state-change origin-top-left"
            style={{ transform: `scale(${zoom})` }}
          />
        ) : isPdf ? (
          <object
            data={receipt.imageUrl}
            type="application/pdf"
            className="w-full h-full"
            aria-label={`PDF receipt ${receipt.fileName}`}
          >
            <div className="p-gutter-lg text-center flex flex-col items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-headline-lg text-light-primary">
                picture_as_pdf
              </span>
              <span className="font-mono text-mono-md text-light-on-surface">{receipt.fileName}</span>
              <span className="text-body-sm text-light-on-surface-variant">
                PDF preview unavailable in this browser; extracted lines verified by Gemini.
              </span>
            </div>
          </object>
        ) : (
          <div
            className="w-full h-full p-gutter-lg bg-light-surface-container-lowest overflow-auto font-mono text-mono-sm text-light-on-surface leading-relaxed origin-top-left transition-transform duration-state-change"
            style={{ transform: `scale(${zoom})` }}
          >
            <div className="border-b border-dashed border-light-outline-variant pb-gutter-sm mb-gutter-sm flex items-center justify-between text-light-on-surface-variant">
              <span>{receipt.fileName}</span>
              <span className="uppercase">{receipt.mimeType.split('/')[1] || 'DOC'}</span>
            </div>
            {receipt.previewLines && receipt.previewLines.length > 0 ? (
              <div className="flex flex-col gap-1">
                {receipt.previewLines.map((line, i) => (
                  <div key={i} className={i === 0 ? 'font-semibold text-light-on-surface' : ''}>
                    {line}
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-light-on-surface-variant">
                Source document stored locally in session ({receipt.fileSizeLabel}).
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
