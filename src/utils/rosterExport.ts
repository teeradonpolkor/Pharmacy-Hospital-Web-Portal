import { RosterAdminMonth, RosterConfig, RosterPublicMonth } from '../types/portal';
import {
  THAI_MONTHS,
  THAI_DAYS_SHORT,
  getDaysInMonth,
  getDayOfWeek,
  formatThaiMonthYear,
} from '../data/rosterData';

import { INITIAL_ROSTER_CONFIG } from '../data/rosterData';

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function colIndexToLetter(colIndex: number): string {
  let n = colIndex;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function formatParenthesizedName(name?: string): string {
  const trimmed = (name || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('(') && trimmed.endsWith(')')) return trimmed;
  return `(${trimmed})`;
}

export function numberToThaiBahtText(amount: number): string {
  if (!Number.isFinite(amount)) return 'ศูนย์บาทถ้วน';
  const isNegative = amount < 0;
  const fixed = Math.abs(amount).toFixed(2);
  const [intPartStr, decPartStr] = fixed.split('.');

  const digits = ['', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'];
  const positions = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน'];

  const readIntGroup = (numStr: string): string => {
    const cleaned = numStr.replace(/^0+/, '');
    if (!cleaned) return '';
    if (cleaned.length > 6) {
      const high = cleaned.slice(0, cleaned.length - 6);
      const low = cleaned.slice(cleaned.length - 6);
      return `${readIntGroup(high)}ล้าน${readIntGroup(low)}`;
    }
    let out = '';
    const len = cleaned.length;
    for (let i = 0; i < len; i++) {
      const d = Number(cleaned[i]);
      const pos = len - 1 - i;
      if (d === 0) continue;
      if (pos === 1 && d === 1) {
        out += 'สิบ';
      } else if (pos === 1 && d === 2) {
        out += 'ยี่สิบ';
      } else if (pos === 0 && d === 1 && len > 1) {
        out += 'เอ็ด';
      } else {
        out += digits[d] + positions[pos];
      }
    }
    return out;
  };

  const intWords = intPartStr === '0' ? 'ศูนย์' : readIntGroup(intPartStr) || 'ศูนย์';
  const decWords = decPartStr === '00' ? '' : readIntGroup(decPartStr);
  const prefix = isNegative ? 'ลบ' : '';

  if (!decWords) {
    return `${prefix}${intWords}บาทถ้วน`;
  }
  return `${prefix}${intWords}บาท${decWords}สตางค์`;
}

function getEffectiveConfigDetails(config: RosterConfig) {
  return {
    note1: config.morningLabel || INITIAL_ROSTER_CONFIG.morningLabel,
    note2: config.afternoonLabel || INITIAL_ROSTER_CONFIG.afternoonLabel,
    note3:
      config.note3Label !== undefined
        ? config.note3Label
        : INITIAL_ROSTER_CONFIG.note3Label || '',
    note4:
      config.note4Label !== undefined
        ? config.note4Label
        : INITIAL_ROSTER_CONFIG.note4Label || '',
    preparerName:
      config.preparerSignatoryName !== undefined
        ? config.preparerSignatoryName
        : INITIAL_ROSTER_CONFIG.preparerSignatoryName || '',
    preparerPos:
      config.preparerSignatoryPosition !== undefined
        ? config.preparerSignatoryPosition
        : INITIAL_ROSTER_CONFIG.preparerSignatoryPosition || '',
    preparerRole:
      config.preparerSignatoryRole !== undefined
        ? config.preparerSignatoryRole
        : INITIAL_ROSTER_CONFIG.preparerSignatoryRole || '',
    checkerName: config.leftSignatoryName || '',
    checkerPos: config.leftSignatoryPosition || '',
    checkerRole: config.leftSignatoryRole || '',
    approverName: config.rightSignatoryName || '',
    approverPos: config.rightSignatoryPosition || '',
    approverRole: config.rightSignatoryRole || '',
    disbursementOffice:
      config.disbursementOfficeName !== undefined
        ? config.disbursementOfficeName
        : INITIAL_ROSTER_CONFIG.disbursementOfficeName || '',
    payerName:
      config.payerSignatoryName !== undefined
        ? config.payerSignatoryName
        : INITIAL_ROSTER_CONFIG.payerSignatoryName || '',
    payerPos:
      config.payerSignatoryPosition !== undefined
        ? config.payerSignatoryPosition
        : INITIAL_ROSTER_CONFIG.payerSignatoryPosition || '',
  };
}

/**
 * Export full confidential shift roster + pay rates + totals + 3 signatories to a genuine .xlsx Excel workbook
 * (Admin Backend ONLY)
 */
export async function exportAdminRosterToExcel(
  roster: RosterAdminMonth,
  config: RosterConfig
): Promise<void> {
  const ExcelJSModule = await import('exceljs');
  const ExcelJS = (ExcelJSModule.default || ExcelJSModule) as typeof import('exceljs');

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'กลุ่มงานเภสัชกรรมและคุ้มครองผู้บริโภค';
  workbook.created = new Date();

  const daysCount = getDaysInMonth(roster.yearAD, roster.month);
  const totalCols = 4 + daysCount + 2; // ลำดับ, ชื่อ-สกุล, ตำแหน่ง, เวรละ, 1..N, จำนวน, จำนวนเงิน
  const thaiMonthLabel = formatThaiMonthYear(roster.yearAD, roster.month);
  const details = getEffectiveConfigDetails(config);

  const sheet = workbook.addWorksheet(`ตารางเวร ${THAI_MONTHS[roster.month - 1]}`, {
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      margins: {
        left: 0.25,
        right: 0.25,
        top: 0.3,
        bottom: 0.3,
        header: 0.1,
        footer: 0.1,
      },
    },
  });

  const thinEdge = { style: 'thin' as const, color: { argb: 'FF000000' } };
  const mediumEdge = { style: 'medium' as const, color: { argb: 'FF000000' } };
  const baseFont = { name: 'TH SarabunPSK', size: 13, color: { argb: 'FF000000' } };
  const holidayFill = {
    type: 'pattern' as const,
    pattern: 'solid' as const,
    fgColor: { argb: 'FFE2EFDA' },
  };

  // Set Column Widths (matching revised official landscape A4 form)
  sheet.getColumn(1).width = 5.5; // ลำดับ
  sheet.getColumn(2).width = 21; // ชื่อ-สกุล
  sheet.getColumn(3).width = 20; // ตำแหน่ง
  sheet.getColumn(4).width = 10.5; // เวรละ
  for (let d = 1; d <= daysCount; d++) {
    sheet.getColumn(4 + d).width = 3.1;
  }
  sheet.getColumn(4 + daysCount + 1).width = 8.5; // จำนวน
  sheet.getColumn(4 + daysCount + 2).width = 11; // จำนวนเงิน

  // Row 1: Title
  sheet.mergeCells(1, 1, 1, totalCols);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = `${roster.title} ประจำเดือน ${thaiMonthLabel}`;
  titleCell.font = { ...baseFont, size: 15, bold: true };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(1).height = 24;

  // Row 2: Spacer
  sheet.getRow(2).height = 6;

  // Row 3: Table Headers
  const headerRowIndex = 3;
  const headerRow = sheet.getRow(headerRowIndex);
  headerRow.height = 22;

  const headers: string[] = [
    'ลำดับ',
    'ชื่อ-สกุล',
    'ตำแหน่ง',
    'เวรละ',
    ...Array.from({ length: daysCount }, (_, i) => String(i + 1)),
    'จำนวน',
    'จำนวนเงิน',
  ];

  headers.forEach((label, idx) => {
    const col = idx + 1;
    const cell = sheet.getCell(headerRowIndex, col);
    cell.value = label;
    cell.font = { ...baseFont, bold: true };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    const dayNum = col >= 5 && col <= 4 + daysCount ? col - 4 : null;
    if (col === 1 || (dayNum !== null && roster.holidays.includes(dayNum))) {
      cell.fill = holidayFill;
    }
    cell.border = {
      top: mediumEdge,
      bottom: mediumEdge,
      left: col === 1 ? mediumEdge : thinEdge,
      right: col === totalCols ? mediumEdge : thinEdge,
    };
  });

  // Staff Rows (2 rows per staff)
  let currentRow = headerRowIndex + 1;
  const sortedRows = [...roster.rows].sort((a, b) => a.order - b.order);
  let grandTotal = 0;

  const firstDayColLetter = colIndexToLetter(5);
  const lastDayColLetter = colIndexToLetter(4 + daysCount);
  const amountColLetter = colIndexToLetter(totalCols);

  sortedRows.forEach((row, rowIdx) => {
    const mCount = row.morningDays.length;
    const aCount = row.afternoonDays.length;
    const rowAmount = mCount * row.morningRate + aCount * row.afternoonRate;
    grandTotal += rowAmount;

    const topRowIdx = currentRow;
    const bottomRowIdx = currentRow + 1;
    const needsTallerRows = row.position.length > 26 || row.position.includes('\n');
    sheet.getRow(topRowIdx).height = needsTallerRows ? 21 : 19;
    sheet.getRow(bottomRowIdx).height = needsTallerRows ? 21 : 19;

    // Merge ลำดับ, ชื่อ-สกุล, ตำแหน่ง, จำนวน, จำนวนเงิน vertically
    sheet.mergeCells(topRowIdx, 1, bottomRowIdx, 1);
    sheet.mergeCells(topRowIdx, 2, bottomRowIdx, 2);
    sheet.mergeCells(topRowIdx, 3, bottomRowIdx, 3);
    sheet.mergeCells(topRowIdx, totalCols - 1, bottomRowIdx, totalCols - 1);
    sheet.mergeCells(topRowIdx, totalCols, bottomRowIdx, totalCols);

    const orderCell = sheet.getCell(topRowIdx, 1);
    orderCell.value = rowIdx + 1;
    orderCell.font = baseFont;
    orderCell.alignment = { horizontal: 'center', vertical: 'middle' };

    const nameCell = sheet.getCell(topRowIdx, 2);
    nameCell.value = row.name;
    nameCell.font = baseFont;
    nameCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

    const posCell = sheet.getCell(topRowIdx, 3);
    posCell.value = row.position;
    posCell.font = baseFont;
    posCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

    const morningRateCell = sheet.getCell(topRowIdx, 4);
    morningRateCell.value = `${row.morningRate} (ช)`;
    morningRateCell.font = baseFont;
    morningRateCell.alignment = { horizontal: 'center', vertical: 'middle' };

    const afternoonRateCell = sheet.getCell(bottomRowIdx, 4);
    afternoonRateCell.value = `${row.afternoonRate} (บ)`;
    afternoonRateCell.font = baseFont;
    afternoonRateCell.alignment = { horizontal: 'center', vertical: 'middle' };

    for (let d = 1; d <= daysCount; d++) {
      const col = 4 + d;
      const isHol = roster.holidays.includes(d);

      const mCell = sheet.getCell(topRowIdx, col);
      mCell.value = row.morningDays.includes(d) ? 'ช' : '';
      mCell.font = baseFont;
      mCell.alignment = { horizontal: 'center', vertical: 'middle' };
      if (isHol) mCell.fill = holidayFill;

      const aCell = sheet.getCell(bottomRowIdx, col);
      aCell.value = row.afternoonDays.includes(d) ? 'บ' : '';
      aCell.font = baseFont;
      aCell.alignment = { horizontal: 'center', vertical: 'middle' };
      if (isHol) aCell.fill = holidayFill;
    }

    const countCell = sheet.getCell(topRowIdx, totalCols - 1);
    countCell.value = `ช : ${mCount}\nบ : ${aCount}`;
    countCell.font = baseFont;
    countCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

    const amountCell = sheet.getCell(topRowIdx, totalCols);
    amountCell.value = {
      formula: `COUNTIF(${firstDayColLetter}${topRowIdx}:${lastDayColLetter}${topRowIdx},"ช")*${row.morningRate}+COUNTIF(${firstDayColLetter}${bottomRowIdx}:${lastDayColLetter}${bottomRowIdx},"บ")*${row.afternoonRate}`,
      result: rowAmount,
    };
    amountCell.numFmt = '#,##0';
    amountCell.font = { ...baseFont, bold: true };
    amountCell.alignment = { horizontal: 'right', vertical: 'middle' };

    // Apply crisp borders (medium outer & between staff blocks, thin inner cells)
    for (let c = 1; c <= totalCols; c++) {
      const isMergedTwoRows = c <= 3 || c >= totalCols - 1;
      sheet.getCell(topRowIdx, c).border = {
        top: rowIdx === 0 ? mediumEdge : thinEdge,
        bottom: isMergedTwoRows ? mediumEdge : thinEdge,
        left: c === 1 ? mediumEdge : thinEdge,
        right: c === totalCols ? mediumEdge : thinEdge,
      };
      sheet.getCell(bottomRowIdx, c).border = {
        top: isMergedTwoRows ? undefined : thinEdge,
        bottom: mediumEdge,
        left: c === 1 ? mediumEdge : thinEdge,
        right: c === totalCols ? mediumEdge : thinEdge,
      };
    }

    currentRow += 2;
  });

  // Grand Total Row with Thai Baht Text
  const totalRowIdx = currentRow;
  sheet.getRow(totalRowIdx).height = 22;
  sheet.mergeCells(totalRowIdx, 1, totalRowIdx, totalCols - 1);

  const totalLabelCell = sheet.getCell(totalRowIdx, 1);
  totalLabelCell.value = `รวมทั้งสิ้น =${numberToThaiBahtText(grandTotal)}=`;
  totalLabelCell.font = { ...baseFont, bold: true };
  totalLabelCell.alignment = { horizontal: 'right', vertical: 'middle' };

  const totalValCell = sheet.getCell(totalRowIdx, totalCols);
  totalValCell.value =
    sortedRows.length > 0
      ? {
          formula: `SUM(${amountColLetter}${headerRowIndex + 1}:${amountColLetter}${totalRowIdx - 1})`,
          result: grandTotal,
        }
      : 0;
  totalValCell.numFmt = '#,##0';
  totalValCell.font = { ...baseFont, bold: true };
  totalValCell.alignment = { horizontal: 'right', vertical: 'middle' };

  for (let c = 1; c <= totalCols; c++) {
    sheet.getCell(totalRowIdx, c).border = {
      top: mediumEdge,
      bottom: mediumEdge,
      left: c === 1 ? mediumEdge : thinEdge,
      right: c === totalCols ? mediumEdge : thinEdge,
    };
  }

  // Legend Section (หมายเหตุ 4 ข้อ)
  const legendStart = totalRowIdx + 2;
  sheet.getRow(totalRowIdx + 1).height = 10;

  const noteLines = [details.note1, details.note2, details.note3, details.note4].filter((t) =>
    t.trim()
  );

  const labelCell = sheet.getCell(legendStart, 2);
  labelCell.value = 'หมายเหตุ:';
  labelCell.font = { ...baseFont, bold: true };
  labelCell.alignment = { horizontal: 'left', vertical: 'middle' };

  noteLines.forEach((line, idx) => {
    const r = legendStart + idx;
    sheet.getRow(r).height = line.length > 130 ? 30 : 21;
    sheet.mergeCells(r, 3, r, totalCols);
    const noteCell = sheet.getCell(r, 3);
    noteCell.value = line;
    noteCell.font = baseFont;
    noteCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
  });

  // Three Official Signatories Section (ผู้จัด / ผู้ตรวจ / ผู้อนุมัติ)
  const sigStart = legendStart + Math.max(noteLines.length, 2) + 2;
  const band1End = Math.floor(totalCols / 3);
  const band2End = Math.floor((totalCols * 2) / 3);

  const sigLines: Array<[string, string, string]> = [
    [
      'ลงชื่อ............................................... ผู้จัด',
      'ลงชื่อ......................................................... ผู้ตรวจ',
      'ลงชื่อ................................................... ผู้อนุมัติ',
    ],
    [
      formatParenthesizedName(details.preparerName),
      formatParenthesizedName(details.checkerName),
      formatParenthesizedName(details.approverName),
    ],
    [details.preparerPos, details.checkerPos, details.approverPos],
    [details.preparerRole, details.checkerRole, details.approverRole],
  ];

  sigLines.forEach(([leftText, midText, rightText], offset) => {
    const r = sigStart + offset;
    sheet.getRow(r).height = 19;
    sheet.mergeCells(r, 1, r, band1End);
    sheet.mergeCells(r, band1End + 1, r, band2End);
    sheet.mergeCells(r, band2End + 1, r, totalCols);

    const lCell = sheet.getCell(r, 1);
    lCell.value = leftText;
    lCell.font = baseFont;
    lCell.alignment = { horizontal: 'center', vertical: 'middle' };

    const mCell = sheet.getCell(r, band1End + 1);
    mCell.value = midText;
    mCell.font = baseFont;
    mCell.alignment = { horizontal: 'center', vertical: 'middle' };

    const rCell = sheet.getCell(r, band2End + 1);
    rCell.value = rightText;
    rCell.font = baseFont;
    rCell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const filename = `ตารางเวร_กลุ่มงานเภสัชกรรม_${THAI_MONTHS[roster.month - 1]}_${roster.yearAD + 543}.xlsx`;
  triggerBlobDownload(blob, filename);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Render high-resolution PNG image of the public monthly shift roster
 * (Strictly NO pay rates, NO money, NO signatories)
 */
export async function exportPublicRosterToPng(roster: RosterPublicMonth): Promise<void> {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const daysCount = getDaysInMonth(roster.yearAD, roster.month);
  const sortedRows = [...roster.rows].sort((a, b) => a.order - b.order);

  const canvasWidth = 2400;
  const outerPad = 56;
  const cardX = outerPad;
  const cardY = outerPad;
  const cardW = canvasWidth - outerPad * 2;
  const headerH = 128;
  const tableHeaderH = 74;
  const shiftRowH = 44;
  const staffBlockH = shiftRowH * 2;
  const footerH = roster.note ? 132 : 104;
  const cardH = headerH + tableHeaderH + sortedRows.length * staffBlockH + footerH;
  const canvasHeight = cardH + outerPad * 2;

  const canvas = document.createElement('canvas');
  canvas.width = canvasWidth;
  canvas.height = canvasHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ไม่สามารถสร้างรูปภาพได้บนเบราว์เซอร์นี้');
  }

  const fontFamily = "'Prompt', 'Plus Jakarta Sans', 'Sarabun', sans-serif";

  // 1. Warm Sand Background (#E6D5B7)
  ctx.fillStyle = '#E6D5B7';
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  // 2. Main White Card
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(30, 34, 61, 0.14)';
  ctx.stroke();

  // 3. Card Top Header (#F9F5EE)
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.clip();

  ctx.fillStyle = '#F9F5EE';
  ctx.fillRect(cardX, cardY, cardW, headerH);

  // Header bottom border
  ctx.strokeStyle = 'rgba(30, 34, 61, 0.12)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cardX, cardY + headerH);
  ctx.lineTo(cardX + cardW, cardY + headerH);
  ctx.stroke();

  // Title & Subtitle
  const thaiMonthYear = formatThaiMonthYear(roster.yearAD, roster.month);
  ctx.fillStyle = '#1E223D';
  ctx.font = `700 32px ${fontFamily}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${roster.title} ประจำเดือน ${thaiMonthYear}`, cardX + 36, cardY + 48);

  ctx.fillStyle = '#4B5277';
  ctx.font = `500 20px ${fontFamily}`;
  ctx.fillText(
    'ตารางปฏิบัติงานสำหรับบุคลากร (ฉบับเผยแพร่ทั่วไป · ไม่แสดงข้อมูลค่าตอบแทน)',
    cardX + 36,
    cardY + 90
  );

  // Holiday Legend on top right
  const legendBoxX = cardX + cardW - 310;
  const legendBoxY = cardY + 48;
  drawRoundedRect(ctx, legendBoxX, legendBoxY, 26, 26, 6);
  ctx.fillStyle = '#EAF2E3';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#6EE7B7';
  ctx.stroke();

  ctx.fillStyle = '#4B5277';
  ctx.font = `500 20px ${fontFamily}`;
  ctx.textAlign = 'left';
  ctx.fillText('วันหยุดราชการ / ส.-อา.', legendBoxX + 38, legendBoxY + 14);

  // 4. Table Geometry (Fits 100% of cardW cleanly)
  const colNameW = 290;
  const colPosW = 215;
  const colShiftW = 58;
  const colCountW = 125;
  const daysTotalW = cardW - (colNameW + colPosW + colShiftW + colCountW);
  const colDayW = daysTotalW / daysCount;

  const colXName = cardX;
  const colXPos = colXName + colNameW;
  const colXShift = colXPos + colPosW;
  const colXDaysStart = colXShift + colShiftW;
  const colXCount = colXDaysStart + daysTotalW;

  const tableTopY = cardY + headerH;

  // Table Header Background
  ctx.fillStyle = '#F4EFE6';
  ctx.fillRect(cardX, tableTopY, cardW, tableHeaderH);

  // Header Labels
  ctx.fillStyle = '#1E223D';
  ctx.font = `700 20px ${fontFamily}`;
  ctx.textAlign = 'left';
  ctx.fillText('ชื่อ-สกุล', colXName + 18, tableTopY + tableHeaderH / 2);
  ctx.fillText('ตำแหน่ง', colXPos + 14, tableTopY + tableHeaderH / 2);
  ctx.textAlign = 'center';
  ctx.fillText('เวร', colXShift + colShiftW / 2, tableTopY + tableHeaderH / 2);
  ctx.fillText('จำนวน', colXCount + colCountW / 2, tableTopY + tableHeaderH / 2);

  // Day Headers 1..N
  for (let d = 1; d <= daysCount; d++) {
    const dx = colXDaysStart + (d - 1) * colDayW;
    const isHol = roster.holidays.includes(d);
    const dowLabel = THAI_DAYS_SHORT[getDayOfWeek(roster.yearAD, roster.month, d)];

    if (isHol) {
      ctx.fillStyle = '#EAF2E3';
      ctx.fillRect(dx, tableTopY, colDayW, tableHeaderH);
    }

    ctx.fillStyle = isHol ? '#065F46' : '#1E223D';
    ctx.font = `700 19px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(d), dx + colDayW / 2, tableTopY + 25);

    ctx.fillStyle = isHol ? '#047857' : '#4B5277';
    ctx.font = `500 14px ${fontFamily}`;
    ctx.fillText(dowLabel, dx + colDayW / 2, tableTopY + 52);
  }

  // Table Header Bottom Border
  ctx.strokeStyle = 'rgba(30, 34, 61, 0.2)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cardX, tableTopY + tableHeaderH);
  ctx.lineTo(cardX + cardW, tableTopY + tableHeaderH);
  ctx.stroke();

  // 5. Staff Rows
  let yCursor = tableTopY + tableHeaderH;
  for (const row of sortedRows) {
    const topY = yCursor;
    const botY = yCursor + shiftRowH;

    // Subtle shift label column backgrounds
    ctx.fillStyle = 'rgba(254, 243, 199, 0.65)';
    ctx.fillRect(colXShift, topY, colShiftW, shiftRowH);
    ctx.fillStyle = 'rgba(245, 79, 27, 0.08)';
    ctx.fillRect(colXShift, botY, colShiftW, shiftRowH);

    // Count column background
    ctx.fillStyle = 'rgba(249, 245, 238, 0.7)';
    ctx.fillRect(colXCount, topY, colCountW, staffBlockH);

    // Holiday column shading across both rows
    for (let d = 1; d <= daysCount; d++) {
      if (roster.holidays.includes(d)) {
        const dx = colXDaysStart + (d - 1) * colDayW;
        ctx.fillStyle = 'rgba(234, 242, 227, 0.75)';
        ctx.fillRect(dx, topY, colDayW, staffBlockH);
      }
    }

    // Name & Position (centered vertically across 2 rows)
    ctx.fillStyle = '#1E223D';
    ctx.font = `600 20px ${fontFamily}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(row.name, colXName + 16, topY + staffBlockH / 2, colNameW - 26);

    ctx.fillStyle = '#4B5277';
    ctx.font = `500 18px ${fontFamily}`;
    ctx.fillText(row.position, colXPos + 14, topY + staffBlockH / 2, colPosW - 22);

    // Shift labels ช / บ
    ctx.textAlign = 'center';
    ctx.fillStyle = '#92400E';
    ctx.font = `700 18px ${fontFamily}`;
    ctx.fillText('ช', colXShift + colShiftW / 2, topY + shiftRowH / 2);

    ctx.fillStyle = '#F54F1B';
    ctx.fillText('บ', colXShift + colShiftW / 2, botY + shiftRowH / 2);

    // Shift badges on day grid
    const badgeSize = 28;
    for (let d = 1; d <= daysCount; d++) {
      const dx = colXDaysStart + (d - 1) * colDayW;
      const centerX = dx + colDayW / 2;

      if (row.morningDays.includes(d)) {
        drawRoundedRect(
          ctx,
          centerX - badgeSize / 2,
          topY + (shiftRowH - badgeSize) / 2,
          badgeSize,
          badgeSize,
          7
        );
        ctx.fillStyle = '#FEF3C7';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#FCD34D';
        ctx.stroke();

        ctx.fillStyle = '#78350F';
        ctx.font = `700 17px ${fontFamily}`;
        ctx.fillText('ช', centerX, topY + shiftRowH / 2 + 1);
      }

      if (row.afternoonDays.includes(d)) {
        drawRoundedRect(
          ctx,
          centerX - badgeSize / 2,
          botY + (shiftRowH - badgeSize) / 2,
          badgeSize,
          badgeSize,
          7
        );
        ctx.fillStyle = 'rgba(245, 79, 27, 0.16)';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(245, 79, 27, 0.45)';
        ctx.stroke();

        ctx.fillStyle = '#C83A0E';
        ctx.font = `700 17px ${fontFamily}`;
        ctx.fillText('บ', centerX, botY + shiftRowH / 2 + 1);
      }
    }

    // Shift Counts (ช : x / บ : y)
    ctx.font = `700 18px ${fontFamily}`;
    ctx.fillStyle = '#92400E';
    ctx.fillText(`ช : ${row.morningDays.length}`, colXCount + colCountW / 2, topY + shiftRowH / 2);
    ctx.fillStyle = '#F54F1B';
    ctx.fillText(`บ : ${row.afternoonDays.length}`, colXCount + colCountW / 2, botY + shiftRowH / 2);

    // Horizontal inner line between ช and บ (from Shift col across days)
    ctx.strokeStyle = 'rgba(30, 34, 61, 0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(colXShift, botY);
    ctx.lineTo(colXCount, botY);
    ctx.stroke();

    // Horizontal bottom line after staff block
    ctx.strokeStyle = 'rgba(30, 34, 61, 0.18)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cardX, topY + staffBlockH);
    ctx.lineTo(cardX + cardW, topY + staffBlockH);
    ctx.stroke();

    yCursor += staffBlockH;
  }

  // 6. Vertical Table Grid Lines
  const tableBottomY = yCursor;
  const verticalCols = [
    colXPos,
    colXShift,
    ...Array.from({ length: daysCount }, (_, i) => colXDaysStart + i * colDayW),
    colXCount,
  ];

  verticalCols.forEach((vx, idx) => {
    ctx.strokeStyle =
      idx <= 1 || idx === verticalCols.length - 1
        ? 'rgba(30, 34, 61, 0.16)'
        : 'rgba(30, 34, 61, 0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(vx, tableTopY);
    ctx.lineTo(vx, tableBottomY);
    ctx.stroke();
  });

  // 7. Footer (Legend + Note + Updated Timestamp)
  ctx.fillStyle = '#F9F5EE';
  ctx.fillRect(cardX, tableBottomY, cardW, footerH);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#1E223D';
  ctx.font = `700 19px ${fontFamily}`;
  ctx.fillText('หมายเหตุ:', cardX + 36, tableBottomY + 34);

  ctx.fillStyle = '#4B5277';
  ctx.font = `500 19px ${fontFamily}`;
  ctx.fillText('1 ช หมายถึง เวลาปฏิบัติงานในช่วงเวลา 8.00 – 16.00 น.', cardX + 135, tableBottomY + 34);
  ctx.fillText('2 บ หมายถึง เวลาปฏิบัติงานในช่วงเวลา 16.01 – 20.00 น.', cardX + 135, tableBottomY + 66);

  if (roster.note) {
    ctx.fillStyle = '#1E223D';
    ctx.font = `500 18px ${fontFamily}`;
    ctx.fillText(`บันทึกเพิ่มเติม: ${roster.note}`, cardX + 135, tableBottomY + 98);
  }

  const updatedLabel = new Date(roster.updatedAt).toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  ctx.textAlign = 'right';
  ctx.fillStyle = '#4B5277';
  ctx.font = `500 18px ${fontFamily}`;
  ctx.fillText(`อัปเดตล่าสุด: ${updatedLabel}`, cardX + cardW - 36, tableBottomY + 50);

  ctx.restore();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );
  if (!blob) {
    throw new Error('ไม่สามารถบันทึกไฟล์รูปภาพได้');
  }
  const filename = `ตารางเวร_กลุ่มงานเภสัชกรรม_${THAI_MONTHS[roster.month - 1]}_${roster.yearAD + 543}.png`;
  triggerBlobDownload(blob, filename);
}

/**
 * Draw crisp wrapped centered text inside a rectangle on Canvas
 */
function drawCenteredLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  centerX: number,
  centerY: number,
  lineHeight: number
) {
  const totalH = (lines.length - 1) * lineHeight;
  const startY = centerY - totalH / 2;
  lines.forEach((line, idx) => {
    ctx.fillText(line, centerX, startY + idx * lineHeight);
  });
}

/**
 * Export Official Sign-In Certificate (ใบรับรองเวร) directly to A4 Portrait PDF
 * Zero host overlays ("Powered by Netlify"), exact 14pt Sarabun Thai shaping, Head signatory on EVERY page.
 */
export async function exportSignInSheetToPdf(
  roster: RosterAdminMonth,
  pages: Array<Array<{ dateStr: string; timeRange: string; staffName: string }>>
): Promise<void> {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const W = 1654; // A4 portrait at 200 DPI (210mm)
  const H = 2339; // (297mm)
  const marginX = 88;
  const marginTop = 82;
  const contentW = W - marginX * 2; // 1478

  const buddhistYear = roster.yearAD + 543;
  const monthName = THAI_MONTHS[roster.month - 1];
  const fontFamily = "'TH SarabunPSK', 'THSarabunPSK', 'Sarabun', sans-serif";

  // 5 columns matching IMG_3147_e95ed65f.jpeg proportions (13%, 16%, 21%, 21%, 29%)
  const colWidths = [
    Math.round(contentW * 0.13),
    Math.round(contentW * 0.16),
    Math.round(contentW * 0.21),
    Math.round(contentW * 0.21),
    contentW -
      (Math.round(contentW * 0.13) +
        Math.round(contentW * 0.16) +
        Math.round(contentW * 0.21) +
        Math.round(contentW * 0.21)),
  ];

  const colX: number[] = [marginX];
  for (let i = 0; i < colWidths.length; i++) {
    colX.push(colX[i] + colWidths[i]);
  }

  const safePages = pages.length > 0 ? pages : [[]];

  safePages.forEach((pageRows, pageIdx) => {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('ไม่สามารถสร้างไฟล์ PDF ได้บนเบราว์เซอร์นี้');
    }

    // Pure white A4 sheet
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);

    // Header title
    ctx.fillStyle = '#000000';
    ctx.font = `700 39px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      'แบบลงเวลาปฏิบัติงานนอกเวลาราชการกลุ่มงานเภสัชกรรมและคุ้มครองผู้บริโภค',
      W / 2,
      marginTop + 20
    );
    ctx.fillText(`ประจำเดือน ${monthName} พ.ศ. ${buddhistYear}`, W / 2, marginTop + 70);

    // Table geometry
    const tableTopY = marginTop + 108;
    const theadH = 100;
    const signatoryAreaH = 235;
    const bottomMargin = 65;
    const maxBodyH = H - bottomMargin - signatoryAreaH - (tableTopY + theadH);
    const rowCount = Math.max(pageRows.length, 1);
    const rowH = Math.min(58, Math.floor(maxBodyH / rowCount));

    // Table Header background
    ctx.fillStyle = '#EFEFEF';
    ctx.fillRect(marginX, tableTopY, contentW, theadH);

    // Header texts
    ctx.fillStyle = '#000000';
    ctx.font = `700 35px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const headerLines: string[][] = [
      ['วัน/เดือน/ปี'],
      ['เวลาที่ปฏิบัติงาน'],
      ['ชื่อ-นามสกุล', 'ผู้ปฏิบัติงาน'],
      ['ลงนามลายมือ', 'ผู้ปฏิบัติงาน'],
      ['ลงนามผู้ควบคุม/รับรองการทำงาน', '(พยาบาล ER)'],
    ];
    headerLines.forEach((lines, idx) => {
      drawCenteredLines(ctx, lines, colX[idx] + colWidths[idx] / 2, tableTopY + theadH / 2, 38);
    });

    // Data rows
    const rowFontPx = Math.min(35, Math.max(28, Math.floor(rowH * 0.64)));
    ctx.font = `400 ${rowFontPx}px ${fontFamily}`;
    pageRows.forEach((item, rIdx) => {
      const ry = tableTopY + theadH + rIdx * rowH;
      const centerY = ry + rowH / 2 + 1;

      ctx.fillStyle = '#000000';
      ctx.textAlign = 'center';
      ctx.fillText(item.dateStr, colX[0] + colWidths[0] / 2, centerY, colWidths[0] - 12);
      ctx.fillText(item.timeRange, colX[1] + colWidths[1] / 2, centerY, colWidths[1] - 12);

      ctx.textAlign = 'left';
      ctx.fillText(item.staffName, colX[2] + 12, centerY, colWidths[2] - 24);
    });

    // Draw crisp outer & inner table borders
    const tableBottomY = tableTopY + theadH + pageRows.length * rowH;
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;

    // Horizontal lines
    ctx.beginPath();
    ctx.moveTo(marginX, tableTopY);
    ctx.lineTo(marginX + contentW, tableTopY);
    ctx.moveTo(marginX, tableTopY + theadH);
    ctx.lineTo(marginX + contentW, tableTopY + theadH);
    for (let r = 1; r <= pageRows.length; r++) {
      const y = tableTopY + theadH + r * rowH;
      ctx.moveTo(marginX, y);
      ctx.lineTo(marginX + contentW, y);
    }
    ctx.stroke();

    // Vertical lines
    ctx.beginPath();
    colX.forEach((vx) => {
      ctx.moveTo(vx, tableTopY);
      ctx.lineTo(vx, tableBottomY);
    });
    ctx.stroke();

    // Bottom-Right Official Signatory Block on EVERY page
    const sigCenterX = marginX + contentW - 250;
    const sigStartY = tableBottomY + 52;
    ctx.fillStyle = '#000000';
    ctx.font = `400 37px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ลงชื่อ ………………………………..', sigCenterX, sigStartY);
    ctx.fillText('(นายศักดิ์ชาย ขัติยา)', sigCenterX, sigStartY + 46);
    ctx.fillText('เภสัชกรชำนาญการพิเศษ', sigCenterX, sigStartY + 92);
    ctx.fillText('หัวหน้ากลุ่มงานเภสัชกรรมและคุ้มครองผู้บริโภค', sigCenterX, sigStartY + 138);

    if (pageIdx > 0) {
      pdf.addPage('a4', 'portrait');
    }
    const imgData = canvas.toDataURL('image/png');
    pdf.addImage(imgData, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
  });

  const filename = `ใบรับรองเวร_กลุ่มงานเภสัชกรรม_${monthName}_${buddhistYear}.pdf`;
  pdf.save(filename);
}

/**
 * Export Official Confidential Shift Roster (with rates, totals & signatories) directly to A4 Landscape PDF
 * Zero host overlays ("Powered by Netlify").
 */
export async function exportOfficialRosterToPdf(
  roster: RosterAdminMonth,
  config: RosterConfig
): Promise<void> {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const W = 2480; // A4 landscape ~212 DPI (297mm)
  const H = 1754; // (210mm)
  const marginX = 72;
  const marginTop = 64;
  const contentW = W - marginX * 2; // 2336

  const daysCount = getDaysInMonth(roster.yearAD, roster.month);
  const sortedRows = [...roster.rows].sort((a, b) => a.order - b.order);
  const thaiMonthLabel = formatThaiMonthYear(roster.yearAD, roster.month);
  const fontFamily = "'TH SarabunPSK', 'THSarabunPSK', 'Sarabun', sans-serif";
  const details = getEffectiveConfigDetails(config);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ไม่สามารถสร้างไฟล์ PDF ได้บนเบราว์เซอร์นี้');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Title
  ctx.fillStyle = '#000000';
  ctx.font = `700 36px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${roster.title} ประจำเดือน ${thaiMonthLabel}`, W / 2, marginTop + 18);

  // Geometry matching revised official A4 table proportions (ลำดับ, ชื่อ-สกุล, ตำแหน่ง, เวรละ, 1..N, จำนวน, จำนวนเงิน)
  const colOrderW = Math.round(contentW * 0.035);
  const colNameW = Math.round(contentW * 0.11);
  const colPosW = Math.round(contentW * 0.095);
  const colRateW = Math.round(contentW * 0.055);
  const colCountW = Math.round(contentW * 0.055);
  const colAmountW = Math.round(contentW * 0.06);
  const daysTotalW =
    contentW - (colOrderW + colNameW + colPosW + colRateW + colCountW + colAmountW);
  const colDayW = daysTotalW / daysCount;

  const colXOrder = marginX;
  const colXName = colXOrder + colOrderW;
  const colXPos = colXName + colNameW;
  const colXRate = colXPos + colPosW;
  const colXDays = colXRate + colRateW;
  const colXCount = colXDays + daysTotalW;
  const colXAmount = colXCount + colCountW;
  const colXEnd = marginX + contentW;

  const tableTopY = marginTop + 56;
  const theadH = 52;
  const shiftRowH = Math.min(
    42,
    Math.max(28, Math.floor((H - 520 - tableTopY - theadH - 48) / Math.max(sortedRows.length * 2, 1)))
  );
  const staffBlockH = shiftRowH * 2;
  const totalRowH = 46;

  // Holiday & ลำดับ header shading (#E2EFDA) matching official Excel form
  ctx.fillStyle = '#E2EFDA';
  ctx.fillRect(colXOrder, tableTopY, colOrderW, theadH);
  for (let d = 1; d <= daysCount; d++) {
    if (roster.holidays.includes(d)) {
      ctx.fillRect(colXDays + (d - 1) * colDayW, tableTopY, colDayW, theadH);
    }
  }

  // Header labels
  ctx.fillStyle = '#000000';
  ctx.font = `700 24px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.fillText('ลำดับ', colXOrder + colOrderW / 2, tableTopY + theadH / 2);
  ctx.fillText('ชื่อ-สกุล', colXName + colNameW / 2, tableTopY + theadH / 2);
  ctx.fillText('ตำแหน่ง', colXPos + colPosW / 2, tableTopY + theadH / 2);
  ctx.fillText('เวรละ', colXRate + colRateW / 2, tableTopY + theadH / 2);
  for (let d = 1; d <= daysCount; d++) {
    ctx.fillText(String(d), colXDays + (d - 0.5) * colDayW, tableTopY + theadH / 2);
  }
  ctx.fillText('จำนวน', colXCount + colCountW / 2, tableTopY + theadH / 2);
  ctx.fillText('จำนวนเงิน', colXAmount + colAmountW / 2, tableTopY + theadH / 2);

  // Staff Rows
  let yCursor = tableTopY + theadH;
  let grandTotalPay = 0;

  sortedRows.forEach((row, idx) => {
    const topY = yCursor;
    const botY = topY + shiftRowH;
    const mCount = row.morningDays.length;
    const aCount = row.afternoonDays.length;
    const rowAmount = mCount * row.morningRate + aCount * row.afternoonRate;
    grandTotalPay += rowAmount;

    // Holiday column shading across both rows of this staff member
    ctx.fillStyle = '#E2EFDA';
    for (let d = 1; d <= daysCount; d++) {
      if (roster.holidays.includes(d)) {
        ctx.fillRect(colXDays + (d - 1) * colDayW, topY, colDayW, staffBlockH);
      }
    }

    ctx.fillStyle = '#000000';
    ctx.font = `400 23px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(idx + 1), colXOrder + colOrderW / 2, topY + staffBlockH / 2);

    ctx.textAlign = 'left';
    ctx.fillText(row.name, colXName + 10, topY + staffBlockH / 2, colNameW - 20);
    ctx.fillText(row.position, colXPos + 10, topY + staffBlockH / 2, colPosW - 20);

    ctx.textAlign = 'center';
    ctx.fillText(`${row.morningRate} (ช)`, colXRate + colRateW / 2, topY + shiftRowH / 2, colRateW - 10);
    ctx.fillText(`${row.afternoonRate} (บ)`, colXRate + colRateW / 2, botY + shiftRowH / 2, colRateW - 10);

    for (let d = 1; d <= daysCount; d++) {
      const cx = colXDays + (d - 0.5) * colDayW;
      if (row.morningDays.includes(d)) {
        ctx.fillText('ช', cx, topY + shiftRowH / 2);
      }
      if (row.afternoonDays.includes(d)) {
        ctx.fillText('บ', cx, botY + shiftRowH / 2);
      }
    }

    ctx.fillText(`ช : ${mCount}`, colXCount + colCountW / 2, topY + staffBlockH * 0.32);
    ctx.fillText(`บ : ${aCount}`, colXCount + colCountW / 2, topY + staffBlockH * 0.7);

    ctx.font = `700 24px ${fontFamily}`;
    ctx.textAlign = 'right';
    ctx.fillText(rowAmount.toLocaleString('th-TH'), colXEnd - 10, topY + staffBlockH / 2);

    // Row horizontal lines (thin inside split, thicker between staff)
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(colXRate, botY);
    ctx.lineTo(colXCount, botY);
    ctx.stroke();

    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(marginX, topY + staffBlockH);
    ctx.lineTo(colXEnd, topY + staffBlockH);
    ctx.stroke();

    yCursor += staffBlockH;
  });

  // Grand total row with Thai Baht text
  ctx.fillStyle = '#000000';
  ctx.font = `700 25px ${fontFamily}`;
  ctx.textAlign = 'right';
  ctx.fillText(
    `รวมทั้งสิ้น =${numberToThaiBahtText(grandTotalPay)}=`,
    colXAmount - 14,
    yCursor + totalRowH / 2
  );
  ctx.fillText(grandTotalPay.toLocaleString('th-TH'), colXEnd - 10, yCursor + totalRowH / 2);

  const tableBottomY = yCursor + totalRowH;

  // Outer & header horizontal borders
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(marginX, tableTopY);
  ctx.lineTo(colXEnd, tableTopY);
  ctx.moveTo(marginX, tableTopY + theadH);
  ctx.lineTo(colXEnd, tableTopY + theadH);
  ctx.moveTo(marginX, tableBottomY);
  ctx.lineTo(colXEnd, tableBottomY);
  ctx.moveTo(marginX, tableTopY);
  ctx.lineTo(marginX, tableBottomY);
  ctx.moveTo(colXEnd, tableTopY);
  ctx.lineTo(colXEnd, tableBottomY);
  ctx.stroke();

  // Inner vertical lines
  const staticV = [colXName, colXPos, colXRate, colXDays, colXCount, colXAmount];
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  staticV.forEach((vx) => {
    const endY = vx === colXAmount ? tableBottomY : yCursor;
    ctx.moveTo(vx, tableTopY);
    ctx.lineTo(vx, endY);
  });
  for (let d = 1; d < daysCount; d++) {
    const vx = colXDays + d * colDayW;
    ctx.moveTo(vx, tableTopY);
    ctx.lineTo(vx, yCursor);
  }
  ctx.stroke();

  // Legend (4 items)
  const noteLines = [details.note1, details.note2, details.note3, details.note4].filter((t) =>
    t.trim()
  );
  const legendY = tableBottomY + 42;
  ctx.fillStyle = '#000000';
  ctx.font = `700 24px ${fontFamily}`;
  ctx.textAlign = 'left';
  ctx.fillText('หมายเหตุ:', marginX + 120, legendY);
  ctx.font = `400 24px ${fontFamily}`;
  noteLines.forEach((line, idx) => {
    ctx.fillText(line, marginX + 260, legendY + idx * 34);
  });

  // Three Official Signatories (ผู้จัด / ผู้ตรวจ / ผู้อนุมัติ)
  const sigY = legendY + Math.max(noteLines.length, 2) * 34 + 62;
  const sigLeftX = marginX + contentW * 0.17;
  const sigMidX = marginX + contentW * 0.5;
  const sigRightX = marginX + contentW * 0.83;

  ctx.textAlign = 'center';
  ctx.font = `400 24px ${fontFamily}`;
  ctx.fillText('ลงชื่อ............................................... ผู้จัด', sigLeftX, sigY);
  ctx.fillText('ลงชื่อ......................................................... ผู้ตรวจ', sigMidX, sigY);
  ctx.fillText('ลงชื่อ................................................... ผู้อนุมัติ', sigRightX, sigY);

  ctx.fillText(formatParenthesizedName(details.preparerName), sigLeftX, sigY + 38);
  ctx.fillText(formatParenthesizedName(details.checkerName), sigMidX, sigY + 38);
  ctx.fillText(formatParenthesizedName(details.approverName), sigRightX, sigY + 38);

  ctx.fillText(details.preparerPos, sigLeftX, sigY + 74);
  ctx.fillText(details.checkerPos, sigMidX, sigY + 74);
  ctx.fillText(details.approverPos, sigRightX, sigY + 74);

  ctx.fillText(details.preparerRole, sigLeftX, sigY + 110);
  ctx.fillText(details.checkerRole, sigMidX, sigY + 110);
  ctx.fillText(details.approverRole, sigRightX, sigY + 110);

  const imgData = canvas.toDataURL('image/png');
  pdf.addImage(imgData, 'PNG', 0, 0, 297, 210, undefined, 'FAST');

  const filename = `ตารางเวรราชการ_กลุ่มงานเภสัชกรรม_${THAI_MONTHS[roster.month - 1]}_${roster.yearAD + 543}.pdf`;
  pdf.save(filename);
}

/**
 * Export Finance Disbursement Evidence Form (หลักฐานการเบิกจ่าย - ส่งการเงิน) to genuine .xlsx Excel workbook
 * Matches the official Ministry disbursement ledger form with live SUM / rate*OT formulas and Baht text.
 */
export async function exportDisbursementToExcel(
  roster: RosterAdminMonth,
  config: RosterConfig
): Promise<void> {
  const ExcelJSModule = await import('exceljs');
  const ExcelJS = (ExcelJSModule.default || ExcelJSModule) as typeof import('exceljs');

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'กลุ่มงานเภสัชกรรมและคุ้มครองผู้บริโภค';
  workbook.created = new Date();

  const daysCount = getDaysInMonth(roster.yearAD, roster.month);
  const otColIdx = 4 + daysCount + 1;
  const amtColIdx = 4 + daysCount + 2;
  const sigColIdx = 4 + daysCount + 3;
  const dateColIdx = 4 + daysCount + 4;
  const totalCols = dateColIdx;

  const thaiMonthName = THAI_MONTHS[roster.month - 1];
  const buddhistYear = roster.yearAD + 543;
  const details = getEffectiveConfigDetails(config);

  const sheet = workbook.addWorksheet(`เบิกจ่าย ${thaiMonthName}`, {
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      margins: {
        left: 0.25,
        right: 0.25,
        top: 0.3,
        bottom: 0.3,
        header: 0.1,
        footer: 0.1,
      },
    },
  });

  const thinEdge = { style: 'thin' as const, color: { argb: 'FF000000' } };
  const mediumEdge = { style: 'medium' as const, color: { argb: 'FF000000' } };
  const doubleEdge = { style: 'double' as const, color: { argb: 'FF000000' } };
  const baseFont = { name: 'TH SarabunPSK', size: 13, color: { argb: 'FF000000' } };
  const sageFill = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFE2EAD3' } };

  // Column Widths
  sheet.getColumn(1).width = 5.5; // ลำดับ
  sheet.getColumn(2).width = 21; // ชื่อ - สกุล
  sheet.getColumn(3).width = 19; // ตำแหน่ง
  sheet.getColumn(4).width = 9.5; // อัตราค่าตอบแทน
  for (let d = 1; d <= daysCount; d++) {
    sheet.getColumn(4 + d).width = 3.0;
  }
  sheet.getColumn(otColIdx).width = 7.5; // รวมเวร OT
  sheet.getColumn(amtColIdx).width = 11.5; // จำนวนเงิน
  sheet.getColumn(sigColIdx).width = 10.5; // ลายมือชื่อผู้รับ
  sheet.getColumn(dateColIdx).width = 8.5; // ว/ด/ป

  // Row 1 & Row 2: Titles
  sheet.mergeCells(1, 1, 1, totalCols);
  const row1Cell = sheet.getCell(1, 1);
  row1Cell.value = 'หลักฐานการจ่ายเงินค่าตอบแทนการปฏิบัติงานนอกเวลาราชการ(กลุ่มงานเภสัชกรรมและคุ้มครองผู้บริโภค)';
  row1Cell.font = { ...baseFont, size: 15, bold: true };
  row1Cell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(1).height = 22;

  sheet.mergeCells(2, 1, 2, totalCols);
  const row2Cell = sheet.getCell(2, 1);
  row2Cell.value = `ชื่อส่วนราชการ  ${details.disbursementOffice}  ประจำเดือน  ${thaiMonthName} พ.ศ.  ${buddhistYear}`;
  row2Cell.font = { ...baseFont, size: 14, bold: false };
  row2Cell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(2).height = 20;

  // Header Rows 3..5
  sheet.getRow(3).height = 17;
  sheet.getRow(4).height = 17;
  sheet.getRow(5).height = 19;

  sheet.mergeCells(3, 1, 4, 1);
  sheet.mergeCells(3, 2, 4, 2);
  sheet.mergeCells(3, 3, 4, 3);
  sheet.mergeCells(3, 4, 4, 4);
  sheet.mergeCells(3, 5, 4, 4 + daysCount);
  sheet.mergeCells(3, otColIdx, 4, otColIdx);
  sheet.mergeCells(3, amtColIdx, 5, amtColIdx);
  sheet.mergeCells(3, sigColIdx, 5, sigColIdx);
  sheet.mergeCells(3, dateColIdx, 5, dateColIdx);

  const setHeaderCell = (row: number, col: number, value: string | number, wrapText = false) => {
    const cell = sheet.getCell(row, col);
    cell.value = value;
    cell.font = { ...baseFont, bold: true };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText };
  };

  setHeaderCell(3, 1, 'ลำดับ');
  setHeaderCell(3, 2, 'ชื่อ - สกุล');
  setHeaderCell(3, 3, 'ตำแหน่ง');
  setHeaderCell(3, 4, 'อัตราค่า\nตอบแทน', true);
  setHeaderCell(3, 5, 'วันที่ปฏิบัติงาน');
  setHeaderCell(3, otColIdx, 'รวมเวร');
  setHeaderCell(3, amtColIdx, 'จำนวนเงิน');
  setHeaderCell(3, sigColIdx, 'ลายมือ\nชื่อผู้รับ', true);
  setHeaderCell(3, dateColIdx, 'ว/ด/ป');

  // Row 5 sub-headers & fills
  for (let c = 1; c <= 3; c++) {
    sheet.getCell(5, c).fill = sageFill;
  }
  for (let d = 1; d <= daysCount; d++) {
    const col = 4 + d;
    const cell = sheet.getCell(5, col);
    cell.value = d;
    cell.font = { ...baseFont, bold: true };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    if (roster.holidays.includes(d)) {
      cell.fill = sageFill;
    }
  }
  const otSubCell = sheet.getCell(5, otColIdx);
  otSubCell.value = 'OT';
  otSubCell.font = { ...baseFont, bold: true };
  otSubCell.alignment = { horizontal: 'center', vertical: 'middle' };

  // Header Borders (rows 3..5)
  for (let r = 3; r <= 5; r++) {
    for (let c = 1; c <= totalCols; c++) {
      sheet.getCell(r, c).border = {
        top: r === 3 ? mediumEdge : thinEdge,
        bottom: r === 5 ? mediumEdge : thinEdge,
        left: c === 1 ? mediumEdge : thinEdge,
        right: c === totalCols ? mediumEdge : thinEdge,
      };
    }
  }

  // Staff Rows (2 rows per staff: top = morning, bottom = afternoon)
  let currentRow = 6;
  const sortedRows = [...roster.rows].sort((a, b) => a.order - b.order);
  const firstDayColLetter = colIndexToLetter(5);
  const lastDayColLetter = colIndexToLetter(4 + daysCount);
  const rateColLetter = colIndexToLetter(4);
  const otColLetter = colIndexToLetter(otColIdx);
  const amtColLetter = colIndexToLetter(amtColIdx);

  let totalShiftsAll = 0;
  let grandTotalPay = 0;

  sortedRows.forEach((row, rowIdx) => {
    const mCount = row.morningDays.length;
    const aCount = row.afternoonDays.length;
    const mAmount = mCount * row.morningRate;
    const aAmount = aCount * row.afternoonRate;
    totalShiftsAll += mCount + aCount;
    grandTotalPay += mAmount + aAmount;

    const topRowIdx = currentRow;
    const bottomRowIdx = currentRow + 1;
    sheet.getRow(topRowIdx).height = 20;
    sheet.getRow(bottomRowIdx).height = 20;

    // Top Row (Morning shift)
    const orderCell = sheet.getCell(topRowIdx, 1);
    orderCell.value = rowIdx + 1;
    orderCell.font = baseFont;
    orderCell.alignment = { horizontal: 'center', vertical: 'middle' };

    const nameCell = sheet.getCell(topRowIdx, 2);
    nameCell.value = row.name;
    nameCell.font = baseFont;
    nameCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

    const posCell = sheet.getCell(topRowIdx, 3);
    posCell.value = row.position;
    posCell.font = baseFont;
    posCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

    const mRateCell = sheet.getCell(topRowIdx, 4);
    mRateCell.value = row.morningRate;
    mRateCell.numFmt = '#,##0';
    mRateCell.font = baseFont;
    mRateCell.alignment = { horizontal: 'center', vertical: 'middle' };

    // Bottom Row cols 1..3 shaded sage green as in the official ledger form
    for (let c = 1; c <= 3; c++) {
      sheet.getCell(bottomRowIdx, c).fill = sageFill;
    }

    const aRateCell = sheet.getCell(bottomRowIdx, 4);
    aRateCell.value = row.afternoonRate;
    aRateCell.numFmt = '#,##0';
    aRateCell.font = baseFont;
    aRateCell.alignment = { horizontal: 'center', vertical: 'middle' };

    // Day columns 1..N with numeric '1' for shifts and sage shading on holidays
    for (let d = 1; d <= daysCount; d++) {
      const col = 4 + d;
      const isHol = roster.holidays.includes(d);

      const mDayCell = sheet.getCell(topRowIdx, col);
      mDayCell.value = row.morningDays.includes(d) ? 1 : null;
      mDayCell.font = baseFont;
      mDayCell.alignment = { horizontal: 'center', vertical: 'middle' };
      if (isHol) mDayCell.fill = sageFill;

      const aDayCell = sheet.getCell(bottomRowIdx, col);
      aDayCell.value = row.afternoonDays.includes(d) ? 1 : null;
      aDayCell.font = baseFont;
      aDayCell.alignment = { horizontal: 'center', vertical: 'middle' };
      if (isHol) aDayCell.fill = sageFill;
    }

    // รวมเวร OT formulas
    const mOtCell = sheet.getCell(topRowIdx, otColIdx);
    mOtCell.value = {
      formula: `SUM(${firstDayColLetter}${topRowIdx}:${lastDayColLetter}${topRowIdx})`,
      result: mCount,
    };
    mOtCell.numFmt = '#,##0';
    mOtCell.font = baseFont;
    mOtCell.alignment = { horizontal: 'center', vertical: 'middle' };

    const aOtCell = sheet.getCell(bottomRowIdx, otColIdx);
    aOtCell.value = {
      formula: `SUM(${firstDayColLetter}${bottomRowIdx}:${lastDayColLetter}${bottomRowIdx})`,
      result: aCount,
    };
    aOtCell.numFmt = '#,##0';
    aOtCell.font = baseFont;
    aOtCell.alignment = { horizontal: 'center', vertical: 'middle' };

    // จำนวนเงิน formulas (#,##0.00)
    const mAmtCell = sheet.getCell(topRowIdx, amtColIdx);
    mAmtCell.value = {
      formula: `${rateColLetter}${topRowIdx}*${otColLetter}${topRowIdx}`,
      result: mAmount,
    };
    mAmtCell.numFmt = '#,##0.00';
    mAmtCell.font = baseFont;
    mAmtCell.alignment = { horizontal: 'right', vertical: 'middle' };

    const aAmtCell = sheet.getCell(bottomRowIdx, amtColIdx);
    aAmtCell.value = {
      formula: `${rateColLetter}${bottomRowIdx}*${otColLetter}${bottomRowIdx}`,
      result: aAmount,
    };
    aAmtCell.numFmt = '#,##0.00';
    aAmtCell.font = baseFont;
    aAmtCell.alignment = { horizontal: 'right', vertical: 'middle' };

    // Merge recipient signature & date boxes across the staff member's 2 rows
    sheet.mergeCells(topRowIdx, sigColIdx, bottomRowIdx, sigColIdx);
    sheet.mergeCells(topRowIdx, dateColIdx, bottomRowIdx, dateColIdx);

    // Borders for top & bottom rows
    for (let c = 1; c <= totalCols; c++) {
      const isLastCol = c === totalCols;
      const isFirstCol = c === 1;
      const isRightMerged = c >= sigColIdx;
      sheet.getCell(topRowIdx, c).border = {
        top: rowIdx === 0 ? mediumEdge : thinEdge,
        bottom: isRightMerged ? mediumEdge : thinEdge,
        left: isFirstCol ? mediumEdge : thinEdge,
        right: isLastCol ? mediumEdge : thinEdge,
      };
      sheet.getCell(bottomRowIdx, c).border = {
        top: isRightMerged ? undefined : thinEdge,
        bottom: mediumEdge,
        left: isFirstCol ? mediumEdge : thinEdge,
        right: isLastCol ? mediumEdge : thinEdge,
      };
    }

    currentRow += 2;
  });

  // Summary Total Row
  const totalRowIdx = currentRow;
  sheet.getRow(totalRowIdx).height = 22;
  sheet.mergeCells(totalRowIdx, 1, totalRowIdx, 4 + daysCount);

  const sumLabelCell = sheet.getCell(totalRowIdx, 1);
  sumLabelCell.value = 'รวม';
  sumLabelCell.font = { ...baseFont, bold: true };
  sumLabelCell.alignment = { horizontal: 'center', vertical: 'middle' };

  const sumOtCell = sheet.getCell(totalRowIdx, otColIdx);
  sumOtCell.value =
    sortedRows.length > 0
      ? {
          formula: `SUM(${otColLetter}6:${otColLetter}${totalRowIdx - 1})`,
          result: totalShiftsAll,
        }
      : 0;
  sumOtCell.numFmt = '#,##0';
  sumOtCell.font = { ...baseFont, bold: true, underline: true };
  sumOtCell.alignment = { horizontal: 'center', vertical: 'middle' };

  const sumAmtCell = sheet.getCell(totalRowIdx, amtColIdx);
  sumAmtCell.value =
    sortedRows.length > 0
      ? {
          formula: `SUM(${amtColLetter}6:${amtColLetter}${totalRowIdx - 1})`,
          result: grandTotalPay,
        }
      : 0;
  sumAmtCell.numFmt = '#,##0.00';
  sumAmtCell.font = { ...baseFont, bold: true };
  sumAmtCell.alignment = { horizontal: 'right', vertical: 'middle' };

  for (let c = 1; c <= totalCols; c++) {
    const isTotalNumCol = c === otColIdx || c === amtColIdx;
    sheet.getCell(totalRowIdx, c).border = {
      top: mediumEdge,
      bottom: isTotalNumCol ? doubleEdge : mediumEdge,
      left: c === 1 ? mediumEdge : thinEdge,
      right: c === totalCols ? mediumEdge : thinEdge,
    };
  }

  // Footer Certification & Baht Text
  sheet.getRow(totalRowIdx + 1).height = 10;
  const bahtRowIdx = totalRowIdx + 2;
  sheet.getRow(bahtRowIdx).height = 21;
  sheet.mergeCells(bahtRowIdx, 1, bahtRowIdx, 3);
  const bahtLabelCell = sheet.getCell(bahtRowIdx, 1);
  bahtLabelCell.value = 'รวมจ่ายเงินทั้งสิ้น (ตัวอักษร)';
  bahtLabelCell.font = { ...baseFont, bold: true };
  bahtLabelCell.alignment = { horizontal: 'left', vertical: 'middle' };

  sheet.mergeCells(bahtRowIdx, 4, bahtRowIdx, totalCols);
  const bahtTextCell = sheet.getCell(bahtRowIdx, 4);
  bahtTextCell.value = `    ${numberToThaiBahtText(grandTotalPay)}`;
  bahtTextCell.font = { ...baseFont, bold: true };
  bahtTextCell.alignment = { horizontal: 'left', vertical: 'middle' };

  const certRowIdx = totalRowIdx + 3;
  sheet.getRow(certRowIdx).height = 20;
  sheet.mergeCells(certRowIdx, 1, certRowIdx, totalCols);
  const certCell = sheet.getCell(certRowIdx, 1);
  certCell.value = 'หัวหน้าผู้ควบคุม  ขอรับรองว่าผู้ที่รับค่าตอบแทนการปฏิบัติงานนอกเวลาราชการได้ปฏิบัติงานจริง';
  certCell.font = baseFont;
  certCell.alignment = { horizontal: 'left', vertical: 'middle' };

  // 3 Signatories (ผู้จ่ายเงิน / ผู้ตรวจสอบ / ผู้อนุมัติ)
  sheet.getRow(totalRowIdx + 4).height = 12;
  const sigStart = totalRowIdx + 5;
  const band1End = Math.floor(totalCols / 3);
  const band2End = Math.floor((totalCols * 2) / 3);

  const sigLines: Array<[string, string, string]> = [
    [
      '(ลงชื่อ)...........................ผู้จ่ายเงิน',
      '(ลงชื่อ).............................ผู้ตรวจสอบ',
      '(ลงชื่อ) .............................ผู้อนุมัติ',
    ],
    [
      formatParenthesizedName(details.payerName),
      formatParenthesizedName(details.checkerName),
      formatParenthesizedName(details.approverName),
    ],
    [details.payerPos, details.checkerPos, details.approverPos],
    ['', details.checkerRole, details.approverRole],
  ];

  sigLines.forEach(([leftText, midText, rightText], offset) => {
    const r = sigStart + offset;
    sheet.getRow(r).height = 19;
    sheet.mergeCells(r, 1, r, band1End);
    sheet.mergeCells(r, band1End + 1, r, band2End);
    sheet.mergeCells(r, band2End + 1, r, totalCols);

    const lCell = sheet.getCell(r, 1);
    lCell.value = leftText;
    lCell.font = baseFont;
    lCell.alignment = { horizontal: 'center', vertical: 'middle' };

    const mCell = sheet.getCell(r, band1End + 1);
    mCell.value = midText;
    mCell.font = baseFont;
    mCell.alignment = { horizontal: 'center', vertical: 'middle' };

    const rCell = sheet.getCell(r, band2End + 1);
    rCell.value = rightText;
    rCell.font = baseFont;
    rCell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const filename = `หลักฐานการเบิกจ่าย_ส่งการเงิน_${thaiMonthName}_${buddhistYear}.xlsx`;
  triggerBlobDownload(blob, filename);
}

/**
 * Export Finance Disbursement Evidence Form (หลักฐานการเบิกจ่าย - ส่งการเงิน) directly to A4 Landscape PDF
 */
export async function exportDisbursementToPdf(
  roster: RosterAdminMonth,
  config: RosterConfig
): Promise<void> {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const W = 2480;
  const H = 1754;
  const marginX = 64;
  const marginTop = 54;
  const contentW = W - marginX * 2; // 2352

  const daysCount = getDaysInMonth(roster.yearAD, roster.month);
  const sortedRows = [...roster.rows].sort((a, b) => a.order - b.order);
  const thaiMonthName = THAI_MONTHS[roster.month - 1];
  const buddhistYear = roster.yearAD + 543;
  const fontFamily = "'TH SarabunPSK', 'THSarabunPSK', 'Sarabun', sans-serif";
  const details = getEffectiveConfigDetails(config);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ไม่สามารถสร้างไฟล์ PDF ได้บนเบราว์เซอร์นี้');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Header Lines
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 34px ${fontFamily}`;
  ctx.fillText(
    'หลักฐานการจ่ายเงินค่าตอบแทนการปฏิบัติงานนอกเวลาราชการ(กลุ่มงานเภสัชกรรมและคุ้มครองผู้บริโภค)',
    W / 2,
    marginTop + 16
  );
  ctx.font = `400 31px ${fontFamily}`;
  ctx.fillText(
    `ชื่อส่วนราชการ  ${details.disbursementOffice}  ประจำเดือน  ${thaiMonthName} พ.ศ.  ${buddhistYear}`,
    W / 2,
    marginTop + 56
  );

  // Column Proportions
  const colOrderW = Math.round(contentW * 0.032);
  const colNameW = Math.round(contentW * 0.105);
  const colPosW = Math.round(contentW * 0.092);
  const colRateW = Math.round(contentW * 0.048);
  const colOtW = Math.round(contentW * 0.038);
  const colAmtW = Math.round(contentW * 0.062);
  const colSigW = Math.round(contentW * 0.056);
  const colDateW = Math.round(contentW * 0.045);
  const daysTotalW =
    contentW - (colOrderW + colNameW + colPosW + colRateW + colOtW + colAmtW + colSigW + colDateW);
  const colDayW = daysTotalW / daysCount;

  const colXOrder = marginX;
  const colXName = colXOrder + colOrderW;
  const colXPos = colXName + colNameW;
  const colXRate = colXPos + colPosW;
  const colXDays = colXRate + colRateW;
  const colXOt = colXDays + daysTotalW;
  const colXAmt = colXOt + colOtW;
  const colXSig = colXAmt + colAmtW;
  const colXDate = colXSig + colSigW;
  const colXEnd = marginX + contentW;

  const tableTopY = marginTop + 88;
  const headerUpperH = 68;
  const headerLowerH = 38;
  const theadH = headerUpperH + headerLowerH;
  const shiftRowH = Math.min(
    42,
    Math.max(28, Math.floor((H - 470 - tableTopY - theadH - 48) / Math.max(sortedRows.length * 2, 1)))
  );
  const staffBlockH = shiftRowH * 2;
  const totalRowH = 44;

  // Sub-header row 5 sage fills
  ctx.fillStyle = '#E2EAD3';
  ctx.fillRect(colXOrder, tableTopY + headerUpperH, colOrderW + colNameW + colPosW, headerLowerH);
  for (let d = 1; d <= daysCount; d++) {
    if (roster.holidays.includes(d)) {
      ctx.fillRect(colXDays + (d - 1) * colDayW, tableTopY + headerUpperH, colDayW, headerLowerH);
    }
  }

  // Header Texts
  ctx.fillStyle = '#000000';
  ctx.font = `700 24px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.fillText('ลำดับ', colXOrder + colOrderW / 2, tableTopY + headerUpperH / 2);
  ctx.fillText('ชื่อ - สกุล', colXName + colNameW / 2, tableTopY + headerUpperH / 2);
  ctx.fillText('ตำแหน่ง', colXPos + colPosW / 2, tableTopY + headerUpperH / 2);
  drawCenteredLines(
    ctx,
    ['อัตราค่า', 'ตอบแทน'],
    colXRate + colRateW / 2,
    tableTopY + headerUpperH / 2,
    26
  );
  ctx.fillText('วันที่ปฏิบัติงาน', colXDays + daysTotalW / 2, tableTopY + headerUpperH / 2);
  ctx.fillText('รวมเวร', colXOt + colOtW / 2, tableTopY + headerUpperH / 2);
  ctx.fillText('OT', colXOt + colOtW / 2, tableTopY + headerUpperH + headerLowerH / 2);

  ctx.fillText('จำนวนเงิน', colXAmt + colAmtW / 2, tableTopY + theadH / 2);
  drawCenteredLines(ctx, ['ลายมือ', 'ชื่อผู้รับ'], colXSig + colSigW / 2, tableTopY + theadH / 2, 26);
  ctx.fillText('ว/ด/ป', colXDate + colDateW / 2, tableTopY + theadH / 2);

  ctx.font = `700 22px ${fontFamily}`;
  for (let d = 1; d <= daysCount; d++) {
    ctx.fillText(
      String(d),
      colXDays + (d - 0.5) * colDayW,
      tableTopY + headerUpperH + headerLowerH / 2
    );
  }

  // Staff Rows
  let yCursor = tableTopY + theadH;
  let totalShiftsAll = 0;
  let grandTotalPay = 0;

  sortedRows.forEach((row, idx) => {
    const topY = yCursor;
    const botY = topY + shiftRowH;
    const mCount = row.morningDays.length;
    const aCount = row.afternoonDays.length;
    const mAmount = mCount * row.morningRate;
    const aAmount = aCount * row.afternoonRate;
    totalShiftsAll += mCount + aCount;
    grandTotalPay += mAmount + aAmount;

    // Sage fills for bottom row cols 1..3 and holiday columns
    ctx.fillStyle = '#E2EAD3';
    ctx.fillRect(colXOrder, botY, colOrderW + colNameW + colPosW, shiftRowH);
    for (let d = 1; d <= daysCount; d++) {
      if (roster.holidays.includes(d)) {
        ctx.fillRect(colXDays + (d - 1) * colDayW, topY, colDayW, staffBlockH);
      }
    }

    // Text
    ctx.fillStyle = '#000000';
    ctx.font = `400 23px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(idx + 1), colXOrder + colOrderW / 2, topY + shiftRowH / 2);

    ctx.textAlign = 'left';
    ctx.fillText(row.name, colXName + 10, topY + shiftRowH / 2, colNameW - 20);
    ctx.fillText(row.position, colXPos + 10, topY + shiftRowH / 2, colPosW - 20);

    ctx.textAlign = 'center';
    ctx.fillText(row.morningRate.toLocaleString('th-TH'), colXRate + colRateW / 2, topY + shiftRowH / 2);
    ctx.fillText(
      row.afternoonRate.toLocaleString('th-TH'),
      colXRate + colRateW / 2,
      botY + shiftRowH / 2
    );

    for (let d = 1; d <= daysCount; d++) {
      const cx = colXDays + (d - 0.5) * colDayW;
      if (row.morningDays.includes(d)) {
        ctx.fillText('1', cx, topY + shiftRowH / 2);
      }
      if (row.afternoonDays.includes(d)) {
        ctx.fillText('1', cx, botY + shiftRowH / 2);
      }
    }

    ctx.fillText(String(mCount), colXOt + colOtW / 2, topY + shiftRowH / 2);
    ctx.fillText(String(aCount), colXOt + colOtW / 2, botY + shiftRowH / 2);

    ctx.textAlign = 'right';
    ctx.fillText(
      mAmount.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      colXSig - 10,
      topY + shiftRowH / 2
    );
    ctx.fillText(
      aAmount.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      colXSig - 10,
      botY + shiftRowH / 2
    );

    // Thin inner horizontal line up to signature column
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(colXOrder, botY);
    ctx.lineTo(colXSig, botY);
    ctx.stroke();

    // Thicker bottom separator per staff block
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(marginX, topY + staffBlockH);
    ctx.lineTo(colXEnd, topY + staffBlockH);
    ctx.stroke();

    yCursor += staffBlockH;
  });

  // Summary Total Row
  ctx.fillStyle = '#000000';
  ctx.font = `700 24px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.fillText('รวม', colXOrder + (colXOt - colXOrder) / 2, yCursor + totalRowH / 2);
  ctx.fillText(String(totalShiftsAll), colXOt + colOtW / 2, yCursor + totalRowH / 2);
  ctx.textAlign = 'right';
  ctx.fillText(
    grandTotalPay.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    colXSig - 10,
    yCursor + totalRowH / 2
  );

  const tableBottomY = yCursor + totalRowH;

  // Table Borders
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(marginX, tableTopY);
  ctx.lineTo(colXEnd, tableTopY);
  ctx.moveTo(marginX, tableTopY + theadH);
  ctx.lineTo(colXEnd, tableTopY + theadH);
  ctx.moveTo(marginX, tableBottomY);
  ctx.lineTo(colXEnd, tableBottomY);
  ctx.moveTo(marginX, tableTopY);
  ctx.lineTo(marginX, tableBottomY);
  ctx.moveTo(colXEnd, tableTopY);
  ctx.lineTo(colXEnd, tableBottomY);
  ctx.stroke();

  // Horizontal line between headerUpper and headerLower (cols 1..OT only)
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(colXOrder, tableTopY + headerUpperH);
  ctx.lineTo(colXAmt, tableTopY + headerUpperH);
  ctx.stroke();

  // Vertical Lines
  ctx.beginPath();
  [colXName, colXPos, colXRate, colXDays].forEach((vx) => {
    ctx.moveTo(vx, tableTopY);
    ctx.lineTo(vx, yCursor);
  });
  [colXOt, colXAmt, colXSig, colXDate].forEach((vx) => {
    ctx.moveTo(vx, tableTopY);
    ctx.lineTo(vx, tableBottomY);
  });
  for (let d = 1; d < daysCount; d++) {
    const vx = colXDays + d * colDayW;
    ctx.moveTo(vx, tableTopY + headerUpperH);
    ctx.lineTo(vx, yCursor);
  }
  ctx.stroke();

  // Footer Baht Text & Certification
  const bahtY = tableBottomY + 46;
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'left';
  ctx.font = `700 25px ${fontFamily}`;
  ctx.fillText('รวมจ่ายเงินทั้งสิ้น (ตัวอักษร)', marginX + 44, bahtY);
  ctx.fillText(numberToThaiBahtText(grandTotalPay), marginX + 460, bahtY);

  ctx.font = `400 24px ${fontFamily}`;
  ctx.fillText(
    'หัวหน้าผู้ควบคุม  ขอรับรองว่าผู้ที่รับค่าตอบแทนการปฏิบัติงานนอกเวลาราชการได้ปฏิบัติงานจริง',
    marginX + 44,
    bahtY + 42
  );

  // 3 Official Signatories (ผู้จ่ายเงิน / ผู้ตรวจสอบ / ผู้อนุมัติ)
  const sigY = bahtY + 120;
  const sigLeftX = marginX + contentW * 0.17;
  const sigMidX = marginX + contentW * 0.5;
  const sigRightX = marginX + contentW * 0.83;

  ctx.textAlign = 'center';
  ctx.font = `400 24px ${fontFamily}`;
  ctx.fillText('(ลงชื่อ)...........................ผู้จ่ายเงิน', sigLeftX, sigY);
  ctx.fillText('(ลงชื่อ).............................ผู้ตรวจสอบ', sigMidX, sigY);
  ctx.fillText('(ลงชื่อ) .............................ผู้อนุมัติ', sigRightX, sigY);

  ctx.fillText(formatParenthesizedName(details.payerName), sigLeftX, sigY + 38);
  ctx.fillText(formatParenthesizedName(details.checkerName), sigMidX, sigY + 38);
  ctx.fillText(formatParenthesizedName(details.approverName), sigRightX, sigY + 38);

  ctx.fillText(details.payerPos, sigLeftX, sigY + 74);
  ctx.fillText(details.checkerPos, sigMidX, sigY + 74);
  ctx.fillText(details.approverPos, sigRightX, sigY + 74);

  ctx.fillText('', sigLeftX, sigY + 110);
  ctx.fillText(details.checkerRole, sigMidX, sigY + 110);
  ctx.fillText(details.approverRole, sigRightX, sigY + 110);

  const imgData = canvas.toDataURL('image/png');
  pdf.addImage(imgData, 'PNG', 0, 0, 297, 210, undefined, 'FAST');

  const filename = `หลักฐานการเบิกจ่าย_ส่งการเงิน_${thaiMonthName}_${buddhistYear}.pdf`;
  pdf.save(filename);
}

