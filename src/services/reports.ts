import {jsPDF} from 'jspdf';
import type {CategoryRecord, DocumentRecord, TransactionRecord} from '../types/models';
import {evaluateDocumentStatus} from './reminders';
import {formatCurrency, formatDateShort, formatMonthLabel, toLocalDateISO} from '../utils/format';

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvEscape(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportMonthlyReportCSV(
  yearMonth: string,
  transactions: TransactionRecord[],
  categories: CategoryRecord[],
  documents: DocumentRecord[]
): void {
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const monthTx = transactions.filter((t) => t.date.startsWith(yearMonth));

  const lines: string[] = [];
  lines.push(`LAPORAN KEUANGAN & DOKUMEN MYPERSONAL - ${formatMonthLabel(yearMonth)}`);
  lines.push('');
  lines.push('=== TRANSAKSI BULANAN ===');
  lines.push(['Tanggal', 'Nama Transaksi', 'Jenis', 'Kategori', 'Nominal (IDR)', 'Keterangan'].join(','));

  for (const tx of monthTx) {
    lines.push(
      [
        csvEscape(tx.date),
        csvEscape(tx.title),
        csvEscape(tx.type === 'income' ? 'Pemasukan' : 'Pengeluaran'),
        csvEscape(catMap.get(tx.categoryId) || 'Lainnya'),
        csvEscape(tx.type === 'income' ? tx.amount : -tx.amount),
        csvEscape(tx.notes || ''),
      ].join(',')
    );
  }

  lines.push('');
  lines.push('=== STATUS DOKUMEN PRIBADI ===');
  lines.push(
    ['Nama Dokumen', 'Kategori', 'Nomor', 'Instansi Penerbit', 'Tanggal Kedaluwarsa', 'Status', 'Sisa Masa Berlaku'].join(
      ','
    )
  );

  for (const doc of documents) {
    const status = evaluateDocumentStatus(doc.expiryDate);
    lines.push(
      [
        csvEscape(doc.name),
        csvEscape(doc.category),
        csvEscape(doc.documentNumber || '-'),
        csvEscape(doc.issuer || '-'),
        csvEscape(doc.expiryDate || '-'),
        csvEscape(status.label),
        csvEscape(status.remainingText),
      ].join(',')
    );
  }

  const bom = '\uFEFF';
  const blob = new Blob([bom + lines.join('\r\n')], {type: 'text/csv;charset=utf-8;'});
  triggerDownload(blob, `Laporan-MyPersonal-${yearMonth}.csv`);
}

export function exportMonthlyReportPDF(
  yearMonth: string,
  ownerName: string,
  transactions: TransactionRecord[],
  categories: CategoryRecord[],
  documents: DocumentRecord[]
): void {
  const docPdf = new jsPDF({unit: 'pt', format: 'a4'});
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const monthTx = transactions.filter((t) => t.date.startsWith(yearMonth));

  const income = monthTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const expense = monthTx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const net = income - expense;

  const pageWidth = docPdf.internal.pageSize.getWidth();
  let y = 44;

  const ensureSpace = (needed: number) => {
    if (y + needed > 790) {
      docPdf.addPage();
      y = 44;
    }
  };

  // Header Banner
  docPdf.setFillColor(13, 148, 136);
  docPdf.roundedRect(36, y, pageWidth - 72, 68, 10, 10, 'F');
  docPdf.setTextColor(255, 255, 255);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(18);
  docPdf.text('MyPersonal — Laporan Offline', 52, y + 28);
  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(10);
  docPdf.text(
    `Periode: ${formatMonthLabel(yearMonth)}  |  Pemilik: ${ownerName}  |  Dicetak: ${formatDateShort(toLocalDateISO())}`,
    52,
    y + 48
  );

  y += 90;

  // Ringkasan Keuangan
  docPdf.setTextColor(16, 42, 40);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(12);
  docPdf.text('1. Ringkasan Keuangan Bulanan', 36, y);
  y += 18;

  const cards = [
    {label: 'Pemasukan Bulanan', val: formatCurrency(income)},
    {label: 'Pengeluaran Bulanan', val: formatCurrency(expense)},
    {label: 'Saldo Bulanan', val: formatCurrency(net)},
  ];
  const cardW = (pageWidth - 72 - 20) / 3;
  cards.forEach((c, idx) => {
    const x = 36 + idx * (cardW + 10);
    docPdf.setFillColor(241, 247, 246);
    docPdf.roundedRect(x, y, cardW, 50, 8, 8, 'F');
    docPdf.setFont('helvetica', 'normal');
    docPdf.setFontSize(9);
    docPdf.setTextColor(74, 102, 99);
    docPdf.text(c.label, x + 10, y + 18);
    docPdf.setFont('helvetica', 'bold');
    docPdf.setFontSize(11);
    docPdf.setTextColor(16, 42, 40);
    docPdf.text(c.val, x + 10, y + 36);
  });

  y += 72;

  // Rekap Kategori Pengeluaran
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(12);
  docPdf.setTextColor(16, 42, 40);
  docPdf.text('2. Rekap Kategori Pengeluaran', 36, y);
  y += 16;

  const expByCat = new Map<string, number>();
  for (const t of monthTx.filter((item) => item.type === 'expense')) {
    const name = catMap.get(t.categoryId) || 'Lainnya';
    expByCat.set(name, (expByCat.get(name) || 0) + t.amount);
  }
  const sortedExpCats = [...expByCat.entries()].sort((a, b) => b[1] - a[1]);

  if (sortedExpCats.length === 0) {
    docPdf.setFont('helvetica', 'normal');
    docPdf.setFontSize(10);
    docPdf.setTextColor(100, 116, 139);
    docPdf.text('Belum ada pengeluaran pada bulan ini.', 36, y);
    y += 22;
  } else {
    docPdf.setFont('helvetica', 'normal');
    docPdf.setFontSize(10);
    for (const [catName, total] of sortedExpCats) {
      ensureSpace(20);
      const pct = expense > 0 ? Math.round((total / expense) * 100) : 0;
      docPdf.setTextColor(16, 42, 40);
      docPdf.text(`${catName}`, 40, y);
      docPdf.text(`${formatCurrency(total)} (${pct}%)`, pageWidth - 40, y, {align: 'right'});
      y += 16;
    }
    y += 10;
  }

  // Daftar Transaksi
  ensureSpace(60);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(12);
  docPdf.setTextColor(16, 42, 40);
  docPdf.text(`3. Daftar Transaksi (${monthTx.length})`, 36, y);
  y += 16;

  if (monthTx.length === 0) {
    docPdf.setFont('helvetica', 'normal');
    docPdf.setFontSize(10);
    docPdf.setTextColor(100, 116, 139);
    docPdf.text('Tidak ada transaksi pada periode ini.', 36, y);
    y += 22;
  } else {
    docPdf.setFontSize(9);
    for (const tx of monthTx.slice(0, 60)) {
      ensureSpace(18);
      const sign = tx.type === 'income' ? '+' : '-';
      const catName = catMap.get(tx.categoryId) || 'Lainnya';
      docPdf.setFont('helvetica', 'normal');
      docPdf.setTextColor(74, 102, 99);
      docPdf.text(formatDateShort(tx.date), 40, y);
      docPdf.setTextColor(16, 42, 40);
      docPdf.text(`${tx.title.slice(0, 34)} (${catName})`, 110, y);
      docPdf.setFont('helvetica', 'bold');
      docPdf.text(`${sign} ${formatCurrency(tx.amount)}`, pageWidth - 40, y, {align: 'right'});
      y += 15;
    }
    y += 12;
  }

  // Status Dokumen Pribadi
  ensureSpace(60);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(12);
  docPdf.setTextColor(16, 42, 40);
  docPdf.text(`4. Ringkasan Dokumen Pribadi (${documents.length})`, 36, y);
  y += 16;

  if (documents.length === 0) {
    docPdf.setFont('helvetica', 'normal');
    docPdf.setFontSize(10);
    docPdf.setTextColor(100, 116, 139);
    docPdf.text('Belum ada dokumen tersimpan.', 36, y);
  } else {
    docPdf.setFontSize(9);
    for (const d of documents) {
      ensureSpace(18);
      const st = evaluateDocumentStatus(d.expiryDate);
      docPdf.setFont('helvetica', 'bold');
      docPdf.setTextColor(16, 42, 40);
      docPdf.text(`${d.name.slice(0, 30)} (${d.category})`, 40, y);
      docPdf.setFont('helvetica', 'normal');
      docPdf.setTextColor(74, 102, 99);
      docPdf.text(d.expiryDate ? formatDateShort(d.expiryDate) : 'Seumur hidup', 290, y);
      docPdf.text(`${st.label} · ${st.remainingText}`, pageWidth - 40, y, {align: 'right'});
      y += 15;
    }
  }

  docPdf.save(`Laporan-MyPersonal-${yearMonth}.pdf`);
}
