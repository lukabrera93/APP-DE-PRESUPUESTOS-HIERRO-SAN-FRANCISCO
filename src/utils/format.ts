import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { BudgetLine, SCHEMA_LIMITS } from '../types';

export function safeNum(value: unknown, fallback = 0): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : fallback;
  }
  const normalized = String(value ?? '').trim().replace(',', '.');
  const n = parseFloat(normalized);
  return Number.isFinite(n) ? n : fallback;
}

export function sanitizeNumericInput(
  raw: string,
  options: { allowDecimal?: boolean; allowNegative?: boolean } = {}
): string {
  const { allowDecimal = false, allowNegative = false } = options;
  let cleaned = raw.replace(/\s+/g, '');
  if (!allowDecimal) {
    return cleaned.replace(/[^0-9]/g, '');
  }
  // Allow digits, one decimal separator (. or ,), and optional leading -
  let result = '';
  let hasSep = false;
  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (ch >= '0' && ch <= '9') {
      result += ch;
    } else if ((ch === '.' || ch === ',') && !hasSep) {
      result += ch;
      hasSep = true;
    } else if (ch === '-' && allowNegative && result.length === 0) {
      result += ch;
    }
  }
  return result;
}

export function formatGs(value: number): string {
  const rounded = Math.round(safeNum(value, 0));
  return 'Gs. ' + rounded.toLocaleString('es-PY', { maximumFractionDigits: 0 });
}

export function formatQty(value: number): string {
  const n = safeNum(value, 0);
  return String(Number(n.toFixed(3)));
}

export function calcUnitPrice(price: number, margin: number): number {
  return Math.round(safeNum(price, 0) * (1 + safeNum(margin, 0) / 100));
}

export function calcLineTotal(line: Pick<BudgetLine, 'qty' | 'price' | 'margin'>): number {
  return Math.round(safeNum(line.qty, 0) * calcUnitPrice(line.price, line.margin));
}

export function calcLinesTotal(lines: Array<Pick<BudgetLine, 'qty' | 'price' | 'margin'>>): number {
  return lines.reduce((sum, l) => sum + calcLineTotal(l), 0);
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatTimestamp(ms: number): string {
  if (!ms) return '—';
  return new Date(ms).toLocaleDateString('es-PY', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function clampString(val: string, maxLen: number): string {
  return val.slice(0, maxLen);
}

export function sanitizeBudgetFileName(client: string): string {
  const clean = (client || 'sin-nombre')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `Presupuesto_${clean || 'sin-nombre'}`;
}

export function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '');
  if (cleaned.length >= 1 && cleaned.length <= 128 && SCHEMA_LIMITS.ID_PATTERN.test(cleaned)) {
    return cleaned;
  }
  return `id_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function generateFirestoreId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadPngBlob(blob: Blob, filenameBase: string): void {
  triggerBlobDownload(blob, `${filenameBase}.png`);
}

export async function renderElementToPngBlob(element: HTMLElement): Promise<Blob> {
  const canvas = await html2canvas(element, {
    scale: 2,
    backgroundColor: '#ffffff',
    useCORS: true,
    logging: false,
    onclone: (_doc, clonedEl) => {
      clonedEl.classList.add('print-paper-export');
    },
  });
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('No se pudo generar la imagen PNG.'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}

export async function exportElementToPng(element: HTMLElement, filenameBase: string): Promise<void> {
  const blob = await renderElementToPngBlob(element);
  downloadPngBlob(blob, filenameBase);
}

export async function copyPngBlobToClipboard(blob: Blob): Promise<boolean> {
  try {
    if (
      typeof navigator === 'undefined' ||
      !navigator.clipboard ||
      typeof navigator.clipboard.write !== 'function' ||
      typeof ClipboardItem === 'undefined'
    ) {
      return false;
    }
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch {
    return false;
  }
}

export function buildBudgetWhatsAppText(
  budget: { client: string; maker: string; date: string; status: string },
  lines: Array<Pick<BudgetLine, 'qty' | 'price' | 'margin'>>
): string {
  const clientName = budget.client.trim() || 'Cliente';
  const total = calcLinesTotal(lines);
  const parts = [
    `Presupuesto para ${clientName}`,
    `Fecha: ${formatShortDate(budget.date)}`,
    `Productos: ${lines.length}`,
    `Total: ${formatGs(total)}`,
  ];
  if (budget.maker.trim()) {
    parts.push(`Elaborado por: ${budget.maker.trim()}`);
  }
  return parts.join(' · ');
}

export function buildWhatsAppShareUrl(phoneInput: string, text: string): string {
  const digits = phoneInput.replace(/\D/g, '');
  const encoded = encodeURIComponent(text);
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}


export async function exportElementToPdf(element: HTMLElement, filenameBase: string): Promise<void> {
  const canvas = await html2canvas(element, {
    scale: 2,
    backgroundColor: '#ffffff',
    useCORS: true,
    logging: false,
    onclone: (_doc, clonedEl) => {
      clonedEl.classList.add('print-paper-export');
    },
  });
  const pdf = new jsPDF('p', 'mm', 'a4');
  const pageW = 190;
  const pageH = 277;
  const sliceH = Math.floor((pageH * canvas.width) / pageW);

  for (let y = 0, pageIndex = 0; y < canvas.height; y += sliceH, pageIndex += 1) {
    const sliceCanvas = document.createElement('canvas');
    sliceCanvas.width = canvas.width;
    sliceCanvas.height = Math.min(sliceH, canvas.height - y);
    const ctx = sliceCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
      ctx.drawImage(
        canvas,
        0,
        y,
        canvas.width,
        sliceCanvas.height,
        0,
        0,
        canvas.width,
        sliceCanvas.height
      );
    }
    if (pageIndex > 0) pdf.addPage();
    const imgHeightMm = (sliceCanvas.height * pageW) / canvas.width;
    pdf.addImage(sliceCanvas.toDataURL('image/jpeg', 0.95), 'JPEG', 10, 10, pageW, imgHeightMm);
  }

  const pdfBlob = pdf.output('blob');
  triggerBlobDownload(pdfBlob, `${filenameBase}.pdf`);
}

export function downloadJsonFile(data: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  triggerBlobDownload(blob, filename);
}
