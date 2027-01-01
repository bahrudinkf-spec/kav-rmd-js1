import { jsPDF } from 'jspdf';
import { ORG_LOGO_URL, TREASURER_SIGNATURE_URL } from '../data/seedData';
import type { OrgSettings, PaymentReceipt } from '../types/kavling';
import {
  buildReceiptPdfFilename,
  formatIndonesianDate,
  formatPeriodShort,
  formatRupiahNumber,
} from './kavlingMath';

interface LoadedImageAsset {
  dataUrl: string;
  format: 'PNG' | 'JPEG';
  aspectRatio: number;
}

const imageCache = new Map<string, LoadedImageAsset>();

function loadImageAsset(
  url: string,
  options?: { cropVerticalBand?: [number, number]; format?: 'PNG' | 'JPEG' },
): Promise<LoadedImageAsset | null> {
  const cacheKey = `${url}_${options?.cropVerticalBand?.join('-') || 'full'}`;
  const cached = imageCache.get(cacheKey);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve) => {
    if (typeof window === 'undefined' || typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const srcW = img.naturalWidth || img.width;
        const srcH = img.naturalHeight || img.height;
        const [topFrac, bottomFrac] = options?.cropVerticalBand ?? [0, 1];
        const cropY = Math.round(srcH * topFrac);
        const cropH = Math.max(1, Math.round(srcH * (bottomFrac - topFrac)));

        const canvas = document.createElement('canvas');
        canvas.width = srcW;
        canvas.height = cropH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        const fmt = options?.format || 'PNG';
        if (fmt === 'JPEG') {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, srcW, cropH);
        }
        ctx.drawImage(img, 0, cropY, srcW, cropH, 0, 0, srcW, cropH);

        const mime = fmt === 'JPEG' ? 'image/jpeg' : 'image/png';
        const dataUrl = canvas.toDataURL(mime, 0.95);
        const asset: LoadedImageAsset = {
          dataUrl,
          format: fmt,
          aspectRatio: srcW / cropH,
        };
        imageCache.set(cacheKey, asset);
        resolve(asset);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function downloadReceiptPdf(
  receipt: PaymentReceipt,
  org: OrgSettings,
): Promise<void> {
  const [logoAsset, sigAsset] = await Promise.all([
    loadImageAsset(ORG_LOGO_URL, { cropVerticalBand: [0.3, 0.7], format: 'PNG' }),
    loadImageAsset(TREASURER_SIGNATURE_URL, { format: 'JPEG' }),
  ]);

  // A5 Landscape (210mm x 148mm) matches classic Indonesian official Kwitansi proportions
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a5',
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210
  const pageHeight = doc.internal.pageSize.getHeight(); // 148
  const margin = 10;
  const innerWidth = pageWidth - margin * 2;

  // Outer institutional double border
  doc.setDrawColor(15, 81, 50); // Deep institutional emerald
  doc.setLineWidth(0.7);
  doc.rect(margin, margin, innerWidth, pageHeight - margin * 2);
  doc.setLineWidth(0.2);
  doc.rect(margin + 1.4, margin + 1.4, innerWidth - 2.8, pageHeight - margin * 2 - 2.8);

  // Header band with official Yayasan logo on left + institutional Kop text on right
  let y = margin + 9;
  if (logoAsset) {
    const logoH = 14.5;
    const logoW = logoH * logoAsset.aspectRatio;
    doc.addImage(logoAsset.dataUrl, logoAsset.format, margin + 6, margin + 4.8, logoW, logoH);

    const textRightX = pageWidth - margin - 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(15, 23, 42);
    doc.text(org.organizationName.toUpperCase(), textRightX, y, { align: 'right' });

    y += 4.8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 81, 50);
    doc.text(org.subOrganizationName, textRightX, y, { align: 'right' });

    y += 4.2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    doc.text(org.organizationAddress, textRightX, y, { align: 'right' });
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(15, 23, 42);
    doc.text(org.organizationName.toUpperCase(), pageWidth / 2, y, { align: 'center' });

    y += 5.2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 81, 50);
    doc.text(org.subOrganizationName, pageWidth / 2, y, { align: 'center' });

    y += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(71, 85, 105);
    doc.text(org.organizationAddress, pageWidth / 2, y, { align: 'center' });
  }

  // Double horizontal header rule
  y += 3.5;
  doc.setDrawColor(15, 81, 50);
  doc.setLineWidth(0.6);
  doc.line(margin + 4, y, pageWidth - margin - 4, y);
  doc.setLineWidth(0.2);
  doc.line(margin + 4, y + 1, pageWidth - margin - 4, y + 1);

  // Receipt Number & Title Row
  y += 7.5;
  doc.setFont('courier', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(15, 23, 42);
  doc.text(receipt.receiptNumber, margin + 6, y);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 81, 50);
  doc.text('KWITANSI', pageWidth - margin - 6, y, { align: 'right' });

  // Body Fields
  const labelX = margin + 6;
  const colonX = margin + 45;
  const valueX = margin + 49;
  const valueMaxWidth = pageWidth - margin - 6 - valueX;

  y += 9.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text('Telah terima dari', labelX, y);
  doc.text(':', colonX, y);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(receipt.ownerName, valueX, y);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.2);
  doc.line(valueX, y + 1.5, pageWidth - margin - 6, y + 1.5);

  // Uang Sejumlah (highlighted subtle strip)
  y += 8.8;
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(51, 65, 85);
  doc.text('Uang sejumlah', labelX, y);
  doc.text(':', colonX, y);

  doc.setFillColor(241, 245, 249);
  doc.roundedRect(valueX - 1.5, y - 4.8, valueMaxWidth + 1.5, 8, 1, 1, 'F');
  doc.setFont('helvetica', 'bolditalic');
  doc.setTextColor(15, 23, 42);
  const terbilangLines = doc.splitTextToSize(receipt.terbilang, valueMaxWidth - 3);
  doc.text(terbilangLines[0] || receipt.terbilang, valueX + 1, y);

  // Untuk Pembayaran
  y += 9.5;
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(51, 65, 85);
  doc.text('Untuk Pembayaran', labelX, y);
  doc.text(':', colonX, y);
  doc.setTextColor(15, 23, 42);
  const descLines = doc.splitTextToSize(receipt.description, valueMaxWidth);
  doc.text(descLines, valueX, y);
  const descHeight = Math.max(1, descLines.length) * 4.6;
  doc.setDrawColor(203, 213, 225);
  doc.line(valueX, y + descHeight - 2.3, pageWidth - margin - 6, y + descHeight - 2.3);

  // Amount Box (Left) & Signature Block (Right)
  const bottomBlockY = Math.max(y + descHeight + 6, 87);

  // Amount box
  doc.setFillColor(240, 253, 244);
  doc.setDrawColor(15, 81, 50);
  doc.setLineWidth(0.45);
  doc.roundedRect(labelX, bottomBlockY + 2, 68, 14, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 81, 50);
  doc.text('Rp', labelX + 5, bottomBlockY + 10.8);

  doc.setFont('courier', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(15, 23, 42);
  doc.text(formatRupiahNumber(receipt.amount), labelX + 63, bottomBlockY + 10.8, { align: 'right' });

  // Signature block on right with Treasurer signature image
  const signCenterX = pageWidth - margin - 38;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(`${receipt.issuePlace}, ${formatIndonesianDate(receipt.date)}`, signCenterX, bottomBlockY + 2, {
    align: 'center',
  });
  doc.text('Penerima', signCenterX, bottomBlockY + 6.5, { align: 'center' });

  if (sigAsset) {
    const sigH = 14.5;
    const sigW = Math.min(36, sigH * sigAsset.aspectRatio);
    doc.addImage(
      sigAsset.dataUrl,
      sigAsset.format,
      signCenterX - sigW / 2,
      bottomBlockY + 8,
      sigW,
      sigH,
    );
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.4);
  doc.text(`( ${receipt.receiverName} )`, signCenterX, bottomBlockY + 26.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.4);
  doc.setTextColor(71, 85, 105);
  doc.text(receipt.receiverTitle, signCenterX, bottomBlockY + 30.8, { align: 'center' });

  // Footer strip
  const footerY = pageHeight - margin - 4;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.2);
  doc.line(margin + 4, footerY - 4.2, pageWidth - margin - 4, footerY - 4.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  doc.text(org.systemCode, margin + 6, footerY);
  doc.text(`Periode: ${formatPeriodShort(receipt.date)}`, pageWidth - margin - 6, footerY, {
    align: 'right',
  });

  doc.save(buildReceiptPdfFilename(receipt));
}
