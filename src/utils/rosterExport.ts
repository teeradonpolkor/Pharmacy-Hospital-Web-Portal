import { RosterAdminMonth, RosterConfig, RosterPublicMonth } from '../types/portal';
import {
  THAI_MONTHS,
  THAI_DAYS_SHORT,
  getDaysInMonth,
  getDayOfWeek,
  formatThaiMonthYear,
} from '../data/rosterData';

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

/**
 * Export full confidential shift roster + pay rates + totals + signatories to a genuine .xlsx Excel workbook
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
  const totalCols = 3 + daysCount + 2; // ชื่อ-สกุล, ตำแหน่ง, เวรละ, 1..N, จำนวน, จำนวนเงิน
  const thaiMonthLabel = formatThaiMonthYear(roster.yearAD, roster.month);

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
        top: 0.35,
        bottom: 0.35,
        header: 0.15,
        footer: 0.15,
      },
    },
  });

  const thinBorder = {
    top: { style: 'thin' as const, color: { argb: 'FF000000' } },
    left: { style: 'thin' as const, color: { argb: 'FF000000' } },
    bottom: { style: 'thin' as const, color: { argb: 'FF000000' } },
    right: { style: 'thin' as const, color: { argb: 'FF000000' } },
  };

  const holidayFill = {
    type: 'pattern' as const,
    pattern: 'solid' as const,
    fgColor: { argb: 'FFE7EFE0' },
  };

  const headerFill = {
    type: 'pattern' as const,
    pattern: 'solid' as const,
    fgColor: { argb: 'FFF7F7EC' },
  };

  const baseFont = { name: 'TH SarabunPSK', size: 13, color: { argb: 'FF000000' } };

  // Set Column Widths
  sheet.getColumn(1).width = 23; // ชื่อ-สกุล
  sheet.getColumn(2).width = 18; // ตำแหน่ง
  sheet.getColumn(3).width = 11; // เวรละ
  for (let d = 1; d <= daysCount; d++) {
    sheet.getColumn(3 + d).width = 3.4;
  }
  sheet.getColumn(3 + daysCount + 1).width = 9.5; // จำนวน
  sheet.getColumn(3 + daysCount + 2).width = 11.5; // จำนวนเงิน

  // Row 1: Title
  sheet.mergeCells(1, 1, 1, totalCols);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = `${roster.title} ประจำเดือน ${thaiMonthLabel}`;
  titleCell.font = { ...baseFont, size: 15, bold: true };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(1).height = 24;

  // Row 2: Spacer
  sheet.getRow(2).height = 8;

  // Row 3: Table Headers
  const headerRowIndex = 3;
  const headerRow = sheet.getRow(headerRowIndex);
  headerRow.height = 24;

  const headers: string[] = [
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
    cell.border = thinBorder;

    if (col >= 4 && col <= 3 + daysCount) {
      const dayNum = col - 3;
      cell.fill = roster.holidays.includes(dayNum) ? holidayFill : headerFill;
    } else {
      cell.fill = headerFill;
    }
  });

  // Staff Rows (2 rows per staff)
  let currentRow = headerRowIndex + 1;
  const sortedRows = [...roster.rows].sort((a, b) => a.order - b.order);
  let grandTotal = 0;

  for (const row of sortedRows) {
    const mCount = row.morningDays.length;
    const aCount = row.afternoonDays.length;
    const rowAmount = mCount * row.morningRate + aCount * row.afternoonRate;
    grandTotal += rowAmount;

    const topRowIdx = currentRow;
    const bottomRowIdx = currentRow + 1;
    sheet.getRow(topRowIdx).height = 20;
    sheet.getRow(bottomRowIdx).height = 20;

    // Merge ชื่อ-สกุล, ตำแหน่ง, จำนวน, จำนวนเงิน vertically
    sheet.mergeCells(topRowIdx, 1, bottomRowIdx, 1);
    sheet.mergeCells(topRowIdx, 2, bottomRowIdx, 2);
    sheet.mergeCells(topRowIdx, totalCols - 1, bottomRowIdx, totalCols - 1);
    sheet.mergeCells(topRowIdx, totalCols, bottomRowIdx, totalCols);

    const nameCell = sheet.getCell(topRowIdx, 1);
    nameCell.value = row.name;
    nameCell.font = baseFont;
    nameCell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

    const posCell = sheet.getCell(topRowIdx, 2);
    posCell.value = row.position;
    posCell.font = baseFont;
    posCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };

    const morningRateCell = sheet.getCell(topRowIdx, 3);
    morningRateCell.value = `${row.morningRate} (ช):`;
    morningRateCell.font = baseFont;
    morningRateCell.alignment = { horizontal: 'right', vertical: 'middle' };

    const afternoonRateCell = sheet.getCell(bottomRowIdx, 3);
    afternoonRateCell.value = `${row.afternoonRate} (บ):`;
    afternoonRateCell.font = baseFont;
    afternoonRateCell.alignment = { horizontal: 'right', vertical: 'middle' };

    for (let d = 1; d <= daysCount; d++) {
      const col = 3 + d;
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
    amountCell.value = rowAmount;
    amountCell.numFmt = '#,##0';
    amountCell.font = { ...baseFont, bold: true };
    amountCell.alignment = { horizontal: 'right', vertical: 'middle' };

    // Apply borders to all cells in both rows
    for (let r = topRowIdx; r <= bottomRowIdx; r++) {
      for (let c = 1; c <= totalCols; c++) {
        sheet.getCell(r, c).border = thinBorder;
      }
    }

    currentRow += 2;
  }

  // Grand Total Row
  const totalRowIdx = currentRow;
  sheet.getRow(totalRowIdx).height = 22;
  sheet.mergeCells(totalRowIdx, 1, totalRowIdx, totalCols - 1);

  const totalLabelCell = sheet.getCell(totalRowIdx, 1);
  totalLabelCell.value = 'รวมทั้งสิ้น';
  totalLabelCell.font = { ...baseFont, bold: true };
  totalLabelCell.alignment = { horizontal: 'center', vertical: 'middle' };

  const totalValCell = sheet.getCell(totalRowIdx, totalCols);
  totalValCell.value = grandTotal;
  totalValCell.numFmt = '#,##0';
  totalValCell.font = { ...baseFont, bold: true };
  totalValCell.alignment = { horizontal: 'right', vertical: 'middle' };

  for (let c = 1; c <= totalCols; c++) {
    sheet.getCell(totalRowIdx, c).border = thinBorder;
  }

  // Legend Section
  const legendStart = totalRowIdx + 2;
  sheet.getCell(legendStart, 1).value = 'หมายเหตุ:';
  sheet.getCell(legendStart, 1).font = { ...baseFont, bold: true };
  sheet.getCell(legendStart, 3).value = config.morningLabel;
  sheet.getCell(legendStart, 3).font = baseFont;
  sheet.getCell(legendStart + 1, 3).value = config.afternoonLabel;
  sheet.getCell(legendStart + 1, 3).font = baseFont;

  // Signatories Section
  const sigStart = legendStart + 4;
  const leftEndCol = Math.floor(totalCols / 2);
  const rightStartCol = leftEndCol + 1;

  const sigLines: Array<[string, string, boolean]> = [
    ['........................................................', '........................................................', false],
    [config.leftSignatoryName || '', config.rightSignatoryName || '', true],
    [config.leftSignatoryPosition || '', config.rightSignatoryPosition || '', false],
    [config.leftSignatoryRole || '', config.rightSignatoryRole || '', false],
  ];

  sigLines.forEach(([leftText, rightText, isBold], offset) => {
    const r = sigStart + offset;
    sheet.mergeCells(r, 1, r, leftEndCol);
    sheet.mergeCells(r, rightStartCol, r, totalCols);

    const lCell = sheet.getCell(r, 1);
    lCell.value = leftText;
    lCell.font = { ...baseFont, bold: isBold };
    lCell.alignment = { horizontal: 'center', vertical: 'middle' };

    const rCell = sheet.getCell(r, rightStartCol);
    rCell.value = rightText;
    rCell.font = { ...baseFont, bold: isBold };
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

  // Geometry matching official A4 table proportions (11.5%, 8.5%, 6%, 62% days, 6%, 6%)
  const colNameW = Math.round(contentW * 0.115);
  const colPosW = Math.round(contentW * 0.085);
  const colRateW = Math.round(contentW * 0.06);
  const colCountW = Math.round(contentW * 0.06);
  const colAmountW = Math.round(contentW * 0.06);
  const daysTotalW = contentW - (colNameW + colPosW + colRateW + colCountW + colAmountW);
  const colDayW = daysTotalW / daysCount;

  const colXName = marginX;
  const colXPos = colXName + colNameW;
  const colXRate = colXPos + colPosW;
  const colXDays = colXRate + colRateW;
  const colXCount = colXDays + daysTotalW;
  const colXAmount = colXCount + colCountW;
  const colXEnd = marginX + contentW;

  const tableTopY = marginTop + 56;
  const theadH = 54;
  const shiftRowH = Math.min(44, Math.max(30, Math.floor((H - 470 - tableTopY - theadH - 48) / Math.max(sortedRows.length * 2, 1))));
  const staffBlockH = shiftRowH * 2;
  const totalRowH = 48;

  // Header fill
  ctx.fillStyle = '#F7F7EC';
  ctx.fillRect(marginX, tableTopY, contentW, theadH);
  for (let d = 1; d <= daysCount; d++) {
    if (roster.holidays.includes(d)) {
      ctx.fillStyle = '#E7EFE0';
      ctx.fillRect(colXDays + (d - 1) * colDayW, tableTopY, colDayW, theadH);
    }
  }

  // Header labels
  ctx.fillStyle = '#000000';
  ctx.font = `700 25px ${fontFamily}`;
  ctx.textAlign = 'center';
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

  sortedRows.forEach((row) => {
    const topY = yCursor;
    const botY = topY + shiftRowH;
    const mCount = row.morningDays.length;
    const aCount = row.afternoonDays.length;
    const rowAmount = mCount * row.morningRate + aCount * row.afternoonRate;
    grandTotalPay += rowAmount;

    // Holiday shading
    for (let d = 1; d <= daysCount; d++) {
      if (roster.holidays.includes(d)) {
        ctx.fillStyle = '#E7EFE0';
        ctx.fillRect(colXDays + (d - 1) * colDayW, topY, colDayW, staffBlockH);
      }
    }

    ctx.fillStyle = '#000000';
    ctx.font = `400 24px ${fontFamily}`;
    ctx.textAlign = 'left';
    ctx.fillText(row.name, colXName + 10, topY + staffBlockH / 2, colNameW - 20);

    ctx.textAlign = 'center';
    ctx.fillText(row.position, colXPos + colPosW / 2, topY + staffBlockH / 2, colPosW - 14);

    ctx.textAlign = 'right';
    ctx.fillText(`${row.morningRate} (ช):`, colXDays - 8, topY + shiftRowH / 2, colRateW - 14);
    ctx.fillText(`${row.afternoonRate} (บ):`, colXDays - 8, botY + shiftRowH / 2, colRateW - 14);

    ctx.textAlign = 'center';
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

    ctx.font = `700 25px ${fontFamily}`;
    ctx.textAlign = 'right';
    ctx.fillText(rowAmount.toLocaleString('th-TH'), colXEnd - 10, topY + staffBlockH / 2);

    // Row horizontal lines
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(colXRate, botY);
    ctx.lineTo(colXCount, botY);
    ctx.moveTo(marginX, topY + staffBlockH);
    ctx.lineTo(colXEnd, topY + staffBlockH);
    ctx.stroke();

    yCursor += staffBlockH;
  });

  // Grand total row
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(marginX, yCursor, contentW, totalRowH);
  ctx.fillStyle = '#000000';
  ctx.font = `700 26px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.fillText('รวมทั้งสิ้น', marginX + (colXAmount - marginX) / 2, yCursor + totalRowH / 2);
  ctx.textAlign = 'right';
  ctx.fillText(grandTotalPay.toLocaleString('th-TH'), colXEnd - 10, yCursor + totalRowH / 2);

  const tableBottomY = yCursor + totalRowH;

  // Borders
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(marginX, tableTopY);
  ctx.lineTo(colXEnd, tableTopY);
  ctx.moveTo(marginX, tableTopY + theadH);
  ctx.lineTo(colXEnd, tableTopY + theadH);
  ctx.moveTo(marginX, tableBottomY);
  ctx.lineTo(colXEnd, tableBottomY);
  ctx.stroke();

  // Vertical lines
  const staticV = [colXName, colXPos, colXRate, colXDays, colXCount, colXAmount, colXEnd];
  ctx.beginPath();
  staticV.forEach((vx) => {
    const endY = vx === colXName || vx === colXAmount || vx === colXEnd ? tableBottomY : yCursor;
    ctx.moveTo(vx, tableTopY);
    ctx.lineTo(vx, endY);
  });
  for (let d = 1; d < daysCount; d++) {
    const vx = colXDays + d * colDayW;
    ctx.moveTo(vx, tableTopY);
    ctx.lineTo(vx, yCursor);
  }
  ctx.stroke();

  // Legend
  const legendY = tableBottomY + 44;
  ctx.fillStyle = '#000000';
  ctx.font = `700 25px ${fontFamily}`;
  ctx.textAlign = 'left';
  ctx.fillText('หมายเหตุ:', marginX, legendY);
  ctx.font = `400 25px ${fontFamily}`;
  ctx.fillText(config.morningLabel, marginX + 160, legendY);
  ctx.fillText(config.afternoonLabel, marginX + 160, legendY + 36);

  // Two Official Signatories
  const sigY = legendY + 145;
  const leftSigX = marginX + contentW * 0.25;
  const rightSigX = marginX + contentW * 0.75;

  ctx.textAlign = 'center';
  ctx.font = `400 26px ${fontFamily}`;
  ctx.fillText('........................................................', leftSigX, sigY);
  ctx.fillText('........................................................', rightSigX, sigY);

  ctx.font = `700 26px ${fontFamily}`;
  ctx.fillText(config.leftSignatoryName || '', leftSigX, sigY + 40);
  ctx.fillText(config.rightSignatoryName || '', rightSigX, sigY + 40);

  ctx.font = `400 25px ${fontFamily}`;
  ctx.fillText(config.leftSignatoryPosition || '', leftSigX, sigY + 76);
  ctx.fillText(config.rightSignatoryPosition || '', rightSigX, sigY + 76);

  ctx.fillText(config.leftSignatoryRole || '', leftSigX, sigY + 112);
  ctx.fillText(config.rightSignatoryRole || '', rightSigX, sigY + 112);

  const imgData = canvas.toDataURL('image/png');
  pdf.addImage(imgData, 'PNG', 0, 0, 297, 210, undefined, 'FAST');

  const filename = `ตารางเวรราชการ_กลุ่มงานเภสัชกรรม_${THAI_MONTHS[roster.month - 1]}_${roster.yearAD + 543}.pdf`;
  pdf.save(filename);
}

