import { Check, Copy, Download, Printer, QrCode, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { generateQrDataUrl } from '../lib/civicTools';

interface QrCodeModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  value: string;
}

export function QrCodeModal({
  open,
  onClose,
  title,
  subtitle,
  value,
}: QrCodeModalProps) {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !value) return;
    let active = true;
    generateQrDataUrl(value, 280)
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [open, value]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handlePrint = () => {
    if (!dataUrl) return;
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) return;
    doc.open();
    doc.write(`<!doctype html><html><head><title>${title}</title>
      <style>body{font-family:sans-serif;text-align:center;padding:40px;color:#1b1734;}img{width:260px;height:260px;margin:16px auto;display:block;}</style></head>
      <body><h2>CIVIX</h2><h3>${title.replace(/</g, '&lt;')}</h3><p>${(subtitle || '').replace(/</g, '&lt;')}</p><img src="${dataUrl}" /><p style="font-size:11px;word-break:break-all;color:#5e5878">${value.replace(/</g, '&lt;')}</p></body></html>`);
    doc.close();
    window.setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      window.setTimeout(() => iframe.remove(), 1200);
    }, 200);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#1b1734]/50 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="civix-card rounded-xl w-full max-w-[380px] p-5 space-y-4 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2 text-left">
          <div>
            <h3 className="font-display text-[16px] font-semibold text-[#1b1734] dark:text-[#f2effa] flex items-center gap-1.5">
              <QrCode className="w-4 h-4 text-[#5b32b8] dark:text-[#c4b5fd]" strokeWidth={1.75} />
              <span>{title}</span>
            </h3>
            {subtitle && (
              <p className="text-[12px] text-[#645d7d] dark:text-[#a8a0c2] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR modal"
            className="p-1.5 rounded-lg text-[#5e5878] dark:text-[#b4acd0] hover:bg-[#f2eef9] dark:hover:bg-[#2a2444] cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="rounded-xl bg-white border border-[#e6e1f1] p-4 inline-flex items-center justify-center mx-auto">
          {dataUrl ? (
            <img src={dataUrl} alt={title} className="w-[210px] h-[210px]" />
          ) : (
            <div className="w-[210px] h-[210px] flex items-center justify-center text-[12px] text-[#645d7d]">
              Generating QR...
            </div>
          )}
        </div>

        <p className="text-[11px] text-[#6d6687] dark:text-[#a8a0c2] break-all bg-[#f7f5fc] dark:bg-[#221e38] border border-[#e9e3f4] dark:border-[#342e52] rounded-lg px-2.5 py-2">
          {value}
        </p>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-[#f4f1fa] dark:bg-[#2b2548] hover:bg-[#eae4f6] text-[12px] font-medium text-[#463087] dark:text-[#d6c9ff] cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <a
            href={dataUrl || '#'}
            download="civix-qr.png"
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-[#f4f1fa] dark:bg-[#2b2548] hover:bg-[#eae4f6] text-[12px] font-medium text-[#463087] dark:text-[#d6c9ff]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Save</span>
          </a>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-[#5b32b8] hover:bg-[#4c27a1] text-[12px] font-medium text-white cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>
    </div>
  );
}
