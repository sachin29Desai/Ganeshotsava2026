import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import { getStoredEvents } from './eventUtils';
import { fmt, fmtDate, numWords, today } from './helpers';
import { downloadBlobAsFile } from './pdfGenerator';

/**
 * Permanent El Dorado Kannadigara Balaga identity details.
 * These remain locked and consistent across every event receipt forever.
 */
export const BALAGA_PERMANENT_DETAILS = {
  logoUrl: '/assets/aistudio/BalagaLogo_5fda6a43.jpeg',
  defaultPosterUrl: '/bhuvaneshwari_kannada_flag.jpg',
  nameKn: 'ಎಲ್ ಡೊರಾಡೊ ಕನ್ನಡಿಗರ ಬಳಗ',
  nameEn: 'EL DORADO KANNADIGARA BALAGA',
  mottoKn: 'ಸಿರಿಗನ್ನಡಂ ಗೆಲ್ಗೆ, ಸಿರಿಗನ್ನಡಂ ಬಾಳ್ಗೆ!',
  mottoEn: 'Sirigannadam Gelge, Sirigannadam Baalge',
  establishedKn: 'ಸ್ಥಾಪನೆ 2026',
  establishedEn: 'Est. 2026',
  subtitle: 'Independent Resident Cultural & Community Association',
  address: 'Brigade El Dorado, Aerospace Park, Hunasamaranahalli, Bengaluru, Karnataka – 562149',
  email: 'eldoradokannadigarabalaga@gmail.com',
  contacts: [
    { name: 'Yuvaraj', phone: '9741660828' },
    { name: 'Mahesh', phone: '9945511992' },
    { name: 'Santhosh', phone: '8050579923' },
    { name: 'Rakesh', phone: '9900153813' },
    { name: 'Adithya', phone: '9482859947' }
  ],
  declaration:
    'El Dorado Kannadigara Balaga is a voluntary, non-profit resident association. Every sponsorship contribution goes transparently toward community cultural celebrations, live performances, initiatives on social work and civic volunteering.',
  getWebsiteUrl: (): string => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin;
    }
    return 'https://eldoradokannadigarabalaga.org';
  }
} as const;

/**
 * Configurable Event Template for Sponsor Receipts.
 * Users can customize every event field per celebration while keeping Balaga details permanent.
 */
export interface SponsorEventConfig {
  id: string;
  eventNameEn: string;
  eventNameKn: string;
  tagline: string;
  eventDates: string;
  venue: string;
  receiptPrefix: string;
  posterImage: string;
  showWatermark: boolean;
  watermarkOpacity: number;
  appreciationNote: string;
  signatoryRole: string;
  signatoryName: string;
  signatoryTitle: string;
  signatorySubtitle: string;
  documentLabel: string;
  showTransactionDetails: boolean;
  transactionDetailsLabel: string;
}

export interface SponsorReceiptEntry {
  id: string;
  eventId: string;
  receiptNo: string;
  receiptDate: string;
  sponsorName: string;
  sponsorshipTier?: string;
  amount: number;
  paymentMode: string;
  transactionDetails?: string;
  createdAt: string;
}

export const SPONSORSHIP_TIERS = [
  'Title Sponsor',
  'Platinum Sponsor',
  'Gold Sponsor',
  'Silver Sponsor',
  'Associate Sponsor',
  'Event Partner',
  'Community Supporter',
  'In-Kind Sponsor'
];

export const SIGNATORY_ROLES = [
  'Treasurer',
  'Secretary',
  'President',
  'Vice President',
  'Joint Secretary',
  'Authorized Signatory'
];

export const PAYMENT_MODES = [
  'UPI',
  'NEFT / IMPS / Bank Transfer',
  'Cheque',
  'Cash',
  'In-Kind / Material Support'
];

const EVENT_CONFIGS_STORAGE_KEY = 'ekb_sponsor_receipt_event_configs_v1';
const SPONSOR_RECEIPTS_STORAGE_KEY = 'ekb_sponsor_receipt_entries_v1';

const LEGACY_RAJYOTSAVA_APPRECIATION_NOTE =
  'We sincerely thank you for your generous sponsorship and partnership in celebrating Kannada language, folk heritage, and community unity at Brigade El Dorado.';

const UPDATED_RAJYOTSAVA_APPRECIATION_NOTE =
  'We are truly grateful for your generous sponsorship and continued partnership in championing Kannada language, folk heritage, and community unity at Brigade El Dorado.';

export const DEFAULT_RAJYOTSAVA_CONFIG: SponsorEventConfig = {
  id: 'rajyotsava-2026',
  eventNameEn: 'Karnataka Rajyotsava 2026',
  eventNameKn: 'ಕನ್ನಡ ರಾಜ್ಯೋತ್ಸವ ೨೦೨೬',
  tagline: 'ಸಿರಿಗನ್ನಡಂ ಗೆಲ್ಗೆ, ಸಿರಿಗನ್ನಡಂ ಬಾಳ್ಗೆ — Kannada Siri Sampada & Cultural Pride',
  eventDates: '21st & 22nd November 2026',
  venue: 'Grand Amphitheatre & Plaza, Brigade El Dorado',
  receiptPrefix: 'EKB-KR26-SP-',
  posterImage: BALAGA_PERMANENT_DETAILS.defaultPosterUrl,
  showWatermark: true,
  watermarkOpacity: 0.08,
  appreciationNote: UPDATED_RAJYOTSAVA_APPRECIATION_NOTE,
  signatoryRole: 'Treasurer',
  signatoryName: '',
  signatoryTitle: 'Treasurer',
  signatorySubtitle: 'El Dorado Kannadigara Balaga',
  documentLabel: 'OFFICIAL SPONSORSHIP RECEIPT',
  showTransactionDetails: true,
  transactionDetailsLabel: 'Transaction Details / ID'
};

function buildEventPrefix(title: string, year?: number): string {
  const words = title
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const initials = words
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
  const yr = String(year || new Date().getFullYear()).slice(-2);
  return `EKB-${initials || 'EV'}${yr}-SP-`;
}

export function getStoredSponsorEventConfigs(): SponsorEventConfig[] {
  try {
    const raw = localStorage.getItem(EVENT_CONFIGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((item: any) => ({
          ...DEFAULT_RAJYOTSAVA_CONFIG,
          ...item,
          appreciationNote:
            item.appreciationNote === LEGACY_RAJYOTSAVA_APPRECIATION_NOTE
              ? UPDATED_RAJYOTSAVA_APPRECIATION_NOTE
              : item.appreciationNote ?? UPDATED_RAJYOTSAVA_APPRECIATION_NOTE,
          signatoryRole: item.signatoryRole || item.signatoryTitle || 'Treasurer',
          signatoryName: typeof item.signatoryName === 'string' ? item.signatoryName : '',
          showTransactionDetails:
            typeof item.showTransactionDetails === 'boolean' ? item.showTransactionDetails : true,
          transactionDetailsLabel:
            typeof item.transactionDetailsLabel === 'string' && item.transactionDetailsLabel.trim()
              ? item.transactionDetailsLabel
              : 'Transaction Details / ID'
        }));
      }
    }
  } catch (err) {
    console.warn('Failed to parse sponsor receipt event configs:', err);
  }

  // Seed initial configurable templates from Kannada Rajyotsava + website stored events
  const configs: SponsorEventConfig[] = [DEFAULT_RAJYOTSAVA_CONFIG];
  const seenIds = new Set<string>([DEFAULT_RAJYOTSAVA_CONFIG.id]);

  try {
    const siteEvents = getStoredEvents();
    siteEvents.forEach((ev) => {
      if (!ev?.id || seenIds.has(ev.id)) return;
      seenIds.add(ev.id);
      configs.push({
        id: ev.id,
        eventNameEn: ev.title || 'Community Event',
        eventNameKn: ev.kannadaTitle || '',
        tagline: ev.theme || BALAGA_PERMANENT_DETAILS.mottoKn,
        eventDates: ev.dateDisplay || `${ev.startDate} – ${ev.endDate}`,
        venue: ev.venue || 'Brigade El Dorado',
        receiptPrefix: buildEventPrefix(ev.title || 'EV', ev.year),
        posterImage: ev.posterImage || BALAGA_PERMANENT_DETAILS.defaultPosterUrl,
        showWatermark: true,
        watermarkOpacity: 0.08,
        appreciationNote:
          'We sincerely thank you for your generous sponsorship and partnership in supporting El Dorado Kannadigara Balaga community celebrations.',
        signatoryRole: 'Treasurer',
        signatoryName: '',
        signatoryTitle: 'Treasurer',
        signatorySubtitle: 'El Dorado Kannadigara Balaga',
        documentLabel: 'OFFICIAL SPONSORSHIP RECEIPT',
        showTransactionDetails: true,
        transactionDetailsLabel: 'Transaction Details / ID'
      });
    });
  } catch {
    // fallback to default only
  }

  return configs;
}

export function saveStoredSponsorEventConfigs(configs: SponsorEventConfig[]): void {
  try {
    localStorage.setItem(EVENT_CONFIGS_STORAGE_KEY, JSON.stringify(configs));
  } catch (err) {
    console.warn('Failed to save sponsor event configs:', err);
  }
}

export function getStoredSponsorReceipts(): SponsorReceiptEntry[] {
  try {
    const raw = localStorage.getItem(SPONSOR_RECEIPTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn('Failed to parse sponsor receipts:', err);
  }
  return [];
}

export function saveStoredSponsorReceipts(entries: SponsorReceiptEntry[]): void {
  try {
    localStorage.setItem(SPONSOR_RECEIPTS_STORAGE_KEY, JSON.stringify(entries));
  } catch (err) {
    console.warn('Failed to save sponsor receipts:', err);
  }
}

export function getNextReceiptNumber(eventConfig: SponsorEventConfig, existingEntries: SponsorReceiptEntry[]): string {
  const prefix = eventConfig.receiptPrefix || 'EKB-SP-';
  let maxSeq = 0;
  existingEntries
    .filter((e) => e.eventId === eventConfig.id)
    .forEach((entry) => {
      const match = entry.receiptNo.match(/(\d+)$/);
      if (match) {
        const n = parseInt(match[1], 10);
        if (n > maxSeq) maxSeq = n;
      }
    });
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

export function buildSponsorPdfFilename(eventName: string, sponsorName: string, receiptNo: string): string {
  const sanitize = (s: string) =>
    s
      .replace(/[/\\?%*:|"<>]/g, '')
      .replace(/\s+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 42);

  const parts = [
    'EKB',
    sanitize(eventName || 'Event'),
    'Sponsor_Receipt',
    sanitize(sponsorName || 'Sponsor'),
    sanitize(receiptNo || today())
  ].filter(Boolean);

  return `${parts.join('_')}.pdf`;
}

/**
 * Generates a crisp, print-grade A4 Portrait PDF from the Sponsor Receipt DOM element.
 */
export async function generateSponsorReceiptPdf(
  element: HTMLElement,
  filename: string
): Promise<Blob> {
  if ('fonts' in document) {
    try {
      await Promise.all([
        document.fonts.ready,
        document.fonts.load('500 12px "Noto Sans Kannada"'),
        document.fonts.load('600 12px "Noto Sans Kannada"'),
        document.fonts.load('700 14px "Noto Sans Kannada"'),
        document.fonts.load('700 16px "Noto Sans Kannada"')
      ]);
    } catch {
      // ignore
    }
  }

  const images = Array.from(element.querySelectorAll('img'));
  await Promise.all(
    images.map((img) => {
      if (img.complete && img.naturalWidth !== 0) return Promise.resolve();
      return new Promise<void>((resolve) => {
        img.onload = () => resolve();
        img.onerror = () => resolve();
        setTimeout(resolve, 1200);
      });
    })
  );

  // Pre-render Kannada text nodes with native browser Canvas 2D HarfBuzz shaping
  // so html2canvas never splits Kannada conjuncts (ottaksharas) or vowel signs (matras).
  interface PreRenderedKannada {
    dataUrl: string;
    cssWidth: number;
    cssHeight: number;
  }
  const kannadaSnapshots = new Map<number, PreRenderedKannada>();
  const liveKannadaEls = Array.from(
    element.querySelectorAll<HTMLElement>('[data-kannada-text="true"]')
  );

  liveKannadaEls.forEach((el, idx) => {
    const rawText = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!rawText) return;

    const cs = window.getComputedStyle(el);
    const fontSize = parseFloat(cs.fontSize) || 12;
    const fontWeight = cs.fontWeight || '600';
    const color = cs.color || '#1C1917';
    const fontSpec = `${fontWeight} ${fontSize}px "Noto Sans Kannada", "Nirmala UI", "Tunga", sans-serif`;

    const measureCanvas = document.createElement('canvas');
    const mCtx = measureCanvas.getContext('2d');
    if (!mCtx) return;

    mCtx.font = fontSpec;
    const metrics = mCtx.measureText(rawText);
    const leftBleed = metrics.actualBoundingBoxLeft > 0 ? metrics.actualBoundingBoxLeft : 0;
    const rightExtent = metrics.actualBoundingBoxRight > 0 ? metrics.actualBoundingBoxRight : metrics.width;
    const textWidth = Math.max(metrics.width, leftBleed + rightExtent);

    // Only swap single-line strings that fit comfortably inside the 760px PDF frame
    if (textWidth > 660) return;

    const ascent = metrics.actualBoundingBoxAscent || fontSize * 0.85;
    const descent = metrics.actualBoundingBoxDescent || fontSize * 0.45;
    const padX = 2;
    const padTop = Math.ceil(fontSize * 0.18);
    const padBottom = Math.ceil(fontSize * 0.25);

    const cssWidth = Math.ceil(textWidth + padX * 2);
    const cssHeight = Math.ceil(ascent + descent + padTop + padBottom);
    const dpr = 3;

    const renderCanvas = document.createElement('canvas');
    renderCanvas.width = cssWidth * dpr;
    renderCanvas.height = cssHeight * dpr;
    const rCtx = renderCanvas.getContext('2d');
    if (!rCtx) return;

    rCtx.scale(dpr, dpr);
    rCtx.font = fontSpec;
    rCtx.fillStyle = color;
    rCtx.textBaseline = 'alphabetic';
    rCtx.fillText(rawText, padX + leftBleed, padTop + ascent);

    kannadaSnapshots.set(idx, {
      dataUrl: renderCanvas.toDataURL('image/png'),
      cssWidth,
      cssHeight
    });
  });

  const setupClone = (clonedDoc: Document, clonedEl?: HTMLElement) => {
    const target = clonedEl || clonedDoc.getElementById('sponsor-receipt-print-target');
    if (target) {
      let parent = target.parentElement;
      while (parent && parent !== clonedDoc.body) {
        parent.style.position = 'static';
        parent.style.transform = 'none';
        parent.style.overflow = 'visible';
        parent = parent.parentElement;
      }
      target.style.width = '760px';
      target.style.maxWidth = '760px';
      target.style.minWidth = '760px';
      target.style.margin = '0 auto';
      target.style.backgroundColor = '#ffffff';
      target.style.boxShadow = 'none';
      target.style.borderRadius = '0px';

      const clonedKannadaEls = Array.from(
        target.querySelectorAll<HTMLElement>('[data-kannada-text="true"]')
      );
      clonedKannadaEls.forEach((el, idx) => {
        el.style.letterSpacing = '0px';
        el.style.wordSpacing = 'normal';
        el.style.fontFamily = '"Noto Sans Kannada", "Nirmala UI", "Tunga", sans-serif';

        const snap = kannadaSnapshots.get(idx);
        if (snap) {
          el.textContent = '';
          const img = clonedDoc.createElement('img');
          img.src = snap.dataUrl;
          img.alt = '';
          img.style.display = 'inline-block';
          img.style.width = `${snap.cssWidth}px`;
          img.style.height = `${snap.cssHeight}px`;
          img.style.maxWidth = '100%';
          img.style.verticalAlign = 'middle';
          el.appendChild(img);
        }
      });
    }
  };

  let canvas: HTMLCanvasElement;
  try {
    canvas = await html2canvas(element, {
      scale: 2.4,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#ffffff',
      logging: false,
      imageTimeout: 10000,
      windowWidth: 900,
      onclone: setupClone
    });
  } catch (err) {
    console.warn('High-DPI capture fallback triggered:', err);
    canvas = await html2canvas(element, {
      scale: 1.8,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#ffffff',
      logging: false,
      windowWidth: 900,
      onclone: setupClone
    });
  }

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 11;
  const marginY = 10;
  const maxWidth = pageWidth - marginX * 2; // 188mm
  const maxHeight = pageHeight - marginY * 2; // 277mm

  const aspectRatio = canvas.width / canvas.height;
  let renderWidth = maxWidth;
  let renderHeight = renderWidth / aspectRatio;

  if (renderHeight > maxHeight) {
    renderHeight = maxHeight;
    renderWidth = renderHeight * aspectRatio;
  }

  const posX = (pageWidth - renderWidth) / 2;
  const posY = Math.max(marginY, (pageHeight - renderHeight) / 2);

  let imgData: string;
  try {
    imgData = canvas.toDataURL('image/png');
    pdf.addImage(imgData, 'PNG', posX, posY, renderWidth, renderHeight, undefined, 'FAST');
  } catch {
    imgData = canvas.toDataURL('image/jpeg', 0.96);
    pdf.addImage(imgData, 'JPEG', posX, posY, renderWidth, renderHeight, undefined, 'FAST');
  }

  const blob = pdf.output('blob');
  downloadBlobAsFile(blob, filename);
  return blob;
}

/**
 * Generates an A4 Event Sponsor Summary Report PDF covering all issued sponsor receipts for an event.
 */
export function generateSponsorSummaryReportPdf(
  eventConfig: SponsorEventConfig,
  entries: SponsorReceiptEntry[]
): void {
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const pageWidth = 210;
  const margin = 14;
  let y = 16;

  // Top Karnataka accent bar
  pdf.setFillColor(185, 28, 28);
  pdf.rect(0, 0, pageWidth, 4, 'F');
  pdf.setFillColor(234, 179, 8);
  pdf.rect(0, 4, pageWidth, 2, 'F');

  // Header
  pdf.setFont('times', 'bold');
  pdf.setFontSize(17);
  pdf.setTextColor(153, 27, 27);
  pdf.text(BALAGA_PERMANENT_DETAILS.nameEn, pageWidth / 2, y, { align: 'center' });
  y += 6;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(87, 83, 78);
  pdf.text(BALAGA_PERMANENT_DETAILS.address, pageWidth / 2, y, { align: 'center' });
  y += 4.5;
  pdf.text(
    `Email: ${BALAGA_PERMANENT_DETAILS.email}  |  Website: ${BALAGA_PERMANENT_DETAILS.getWebsiteUrl()}`,
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 6;

  // Divider
  pdf.setDrawColor(185, 28, 28);
  pdf.setLineWidth(0.5);
  pdf.line(margin, y, pageWidth - margin, y);
  y += 7;

  // Event Report Heading
  pdf.setFont('times', 'bold');
  pdf.setFontSize(13.5);
  pdf.setTextColor(28, 25, 23);
  pdf.text(`${eventConfig.eventNameEn} — Sponsorship Receipts Report`, margin, y);
  y += 5.5;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(87, 83, 78);
  pdf.text(`Dates: ${eventConfig.eventDates}   |   Venue: ${eventConfig.venue}`, margin, y);
  y += 4.5;
  pdf.text(`Generated On: ${fmtDate(today())}   |   Total Receipts: ${entries.length}`, margin, y);
  y += 8;

  // Summary metrics
  const totalAmount = entries.reduce((sum, r) => sum + Number(r.amount || 0), 0);
  pdf.setFillColor(250, 247, 242);
  pdf.setDrawColor(214, 211, 209);
  pdf.rect(margin, y, pageWidth - margin * 2, 14, 'FD');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.setTextColor(153, 27, 27);
  pdf.text(`Total Sponsorship Accounted: INR ${fmt(totalAmount)}`, margin + 4, y + 6);
  pdf.setFont('helvetica', 'italic');
  pdf.setFontSize(8.5);
  pdf.setTextColor(87, 83, 78);
  pdf.text(numWords(totalAmount), margin + 4, y + 11.2);
  y += 20;

  // Table Header
  const colX = [margin, margin + 28, margin + 74, margin + 106, margin + 148, pageWidth - margin];
  const drawTableHeader = (startY: number) => {
    pdf.setFillColor(153, 27, 27);
    pdf.rect(margin, startY, pageWidth - margin * 2, 8, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.5);
    pdf.setTextColor(255, 255, 255);
    pdf.text('Receipt No', colX[0] + 1.5, startY + 5.3);
    pdf.text('Sponsor Name', colX[1] + 1.5, startY + 5.3);
    pdf.text('Sponsor Type', colX[2] + 1.5, startY + 5.3);
    pdf.text('Mode / Txn Ref', colX[3] + 1.5, startY + 5.3);
    pdf.text('Date', colX[4] + 1.5, startY + 5.3);
    pdf.text('Amount', colX[5] - 1.5, startY + 5.3, { align: 'right' });
    return startY + 8;
  };

  y = drawTableHeader(y);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.5);

  entries.forEach((row, index) => {
    if (y > 268) {
      pdf.addPage('a4', 'p');
      y = 18;
      y = drawTableHeader(y);
    }

    if (index % 2 === 1) {
      pdf.setFillColor(250, 250, 249);
      pdf.rect(margin, y, pageWidth - margin * 2, 9, 'F');
    }

    const modeAndTxn = row.transactionDetails?.trim()
      ? `${row.paymentMode || 'UPI'} (${row.transactionDetails.trim()})`
      : row.paymentMode || 'UPI';

    pdf.setTextColor(28, 25, 23);
    pdf.text(row.receiptNo.slice(0, 16), colX[0] + 1.5, y + 5.8);
    pdf.text((row.sponsorName || '—').slice(0, 24), colX[1] + 1.5, y + 5.8);
    pdf.text((row.sponsorshipTier || 'Sponsor').slice(0, 18), colX[2] + 1.5, y + 5.8);
    pdf.text(modeAndTxn.slice(0, 24), colX[3] + 1.5, y + 5.8);
    pdf.text(fmtDate(row.receiptDate), colX[4] + 1.5, y + 5.8);
    pdf.setFont('helvetica', 'bold');
    pdf.text(fmt(row.amount), colX[5] - 1.5, y + 5.8, { align: 'right' });
    pdf.setFont('helvetica', 'normal');

    pdf.setDrawColor(231, 229, 228);
    pdf.setLineWidth(0.2);
    pdf.line(margin, y + 9, pageWidth - margin, y + 9);
    y += 9;
  });

  // Footer note
  const footerY = 282;
  pdf.setDrawColor(214, 211, 209);
  pdf.line(margin, footerY - 4, pageWidth - margin, footerY - 4);
  pdf.setFont('helvetica', 'italic');
  pdf.setFontSize(7.5);
  pdf.setTextColor(120, 113, 108);
  pdf.text(
    `Note: Computer-generated report — ${BALAGA_PERMANENT_DETAILS.nameEn} (${BALAGA_PERMANENT_DETAILS.email})`,
    pageWidth / 2,
    footerY,
    { align: 'center' }
  );

  const cleanEvent = eventConfig.eventNameEn.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  pdf.save(`EKB_${cleanEvent}_Sponsor_Receipts_Report_${today()}.pdf`);
}
