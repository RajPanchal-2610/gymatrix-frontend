import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { loadPdfLogoDataUrl } from "./pdfImage";

export interface ReceiptTransactionItem {
  paid_at?: string | null;
  payment_mode?: string | null;
  transaction_reference?: string | null;
  amount?: number | string | null;
}

export interface PaymentReceiptPdfParams {
  invoiceId: number;
  createdAt?: string | null;
  billingDate?: string | null;
  planTitle: string;
  validity?: string | null;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  paymentStatus?: string | null;
  memberName?: string | null;
  memberPhone?: string | null;
  gymName?: string | null;
  gymLogo?: string | null;
  gymAddress?: string | null;
  gymPhone?: string | null;
  transactions?: ReceiptTransactionItem[];
}

/**
 * Generates and downloads a formatted PDF payment receipt for a gym membership invoice.
 */
export async function downloadPaymentReceiptPdf(params: PaymentReceiptPdfParams): Promise<string> {
  const invoiceNo = `INV-${String(params.invoiceId).padStart(5, "0")}`;
  const totalAmt = Number(params.totalAmount || 0);
  const paidAmt = Number(params.paidAmount || 0);
  const dueAmt = Number(params.dueAmount || 0);
  const rawStatus = (params.paymentStatus || (dueAmt <= 0 ? "paid" : "unpaid")).toLowerCase();
  const statusLabel = rawStatus.toUpperCase();
  const invDate = params.createdAt
    ? new Date(params.createdAt).toLocaleDateString()
    : new Date().toLocaleDateString();
  const dueDateStr = params.billingDate
    ? new Date(params.billingDate).toLocaleDateString()
    : null;

  const gymName = params.gymName || "Gymatrix Gym";
  const logoDataUrl = await loadPdfLogoDataUrl(params.gymLogo);
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  // Header: Left (Gym logo + info) & Right (Receipt meta)
  const textStartX = logoDataUrl ? margin + 20 : margin;
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, "PNG", margin, 12, 16, 16);
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(17, 24, 39);
  doc.text(gymName, textStartX, 20);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(107, 114, 128);
  let leftY = 26;
  if (params.gymAddress?.trim()) {
    const addrLines = doc.splitTextToSize(params.gymAddress.trim(), logoDataUrl ? 75 : 95);
    doc.text(addrLines, textStartX, leftY);
    leftY += addrLines.length * 4.5;
  }
  if (params.gymPhone) {
    doc.text(`Tel: ${params.gymPhone}`, textStartX, leftY);
    leftY += 5;
  }
  if (logoDataUrl) {
    leftY = Math.max(leftY, 31);
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(37, 99, 235);
  doc.text("PAYMENT RECEIPT", pageWidth - margin, 18, { align: "right" });

  doc.setFontSize(11);
  doc.setTextColor(17, 24, 39);
  doc.text(invoiceNo, pageWidth - margin, 25, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(107, 114, 128);
  doc.text(`Invoice Date: ${invDate}`, pageWidth - margin, 31, { align: "right" });
  let rightY = 36;
  if (dueDateStr) {
    doc.text(`Due Date: ${dueDateStr}`, pageWidth - margin, rightY, { align: "right" });
    rightY += 5;
  }

  const headerBottomY = Math.max(leftY, rightY) + 3;
  doc.setDrawColor(229, 231, 235);
  doc.line(margin, headerBottomY, pageWidth - margin, headerBottomY);

  // Billed To & Payment Status Box
  const boxY = headerBottomY + 6;
  const boxH = 24;
  doc.setFillColor(249, 250, 251);
  doc.setDrawColor(229, 231, 235);
  doc.roundedRect(margin, boxY, contentWidth, boxH, 2.5, 2.5, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(107, 114, 128);
  doc.text("BILLED TO", margin + 5, boxY + 6.5);
  doc.text("PAYMENT STATUS", pageWidth - margin - 5, boxY + 6.5, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(17, 24, 39);
  doc.text(params.memberName || "Member", margin + 5, boxY + 13);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(107, 114, 128);
  if (params.memberPhone) {
    doc.text(params.memberPhone, margin + 5, boxY + 19);
  }

  // Status Pill
  const pillFill: [number, number, number] =
    rawStatus === "paid" || dueAmt <= 0
      ? [209, 250, 229]
      : rawStatus === "partial"
        ? [254, 243, 199]
        : [254, 226, 226];
  const pillText: [number, number, number] =
    rawStatus === "paid" || dueAmt <= 0
      ? [6, 95, 70]
      : rawStatus === "partial"
        ? [146, 64, 14]
        : [153, 27, 27];

  const pillW = Math.max(24, doc.getTextWidth(statusLabel) + 10);
  const pillX = pageWidth - margin - 5 - pillW;
  const pillY = boxY + 10;
  doc.setFillColor(...pillFill);
  doc.roundedRect(pillX, pillY, pillW, 7, 2, 2, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...pillText);
  doc.text(statusLabel, pillX + pillW / 2, pillY + 4.8, { align: "center" });

  // Line Items Table
  const descText = params.validity
    ? `${params.planTitle}\nValidity: ${params.validity}`
    : params.planTitle;

  autoTable(doc, {
    startY: boxY + boxH + 8,
    margin: { left: margin, right: margin },
    head: [["Description", "Amount"]],
    body: [[descText, `Rs. ${totalAmt.toLocaleString()}`]],
    theme: "grid",
    styles: { fontSize: 9.5, cellPadding: 4.5, textColor: [17, 24, 39], lineColor: [229, 231, 235] },
    headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: "bold", fontSize: 9 },
    columnStyles: {
      0: { cellWidth: contentWidth - 42 },
      1: { cellWidth: 42, halign: "right", fontStyle: "bold" },
    },
  });

  // Totals Summary Box (right-aligned)
  const afterTableY = (doc as any).lastAutoTable?.finalY || boxY + boxH + 34;
  const summaryW = 84;
  const summaryX = pageWidth - margin - summaryW;
  let y = afterTableY + 8;

  doc.setFillColor(249, 250, 251);
  doc.setDrawColor(229, 231, 235);
  doc.roundedRect(summaryX, y - 3, summaryW, 27, 2, 2, "FD");

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(75, 85, 99);
  doc.text("Total Billed", summaryX + 4, y + 3);
  doc.text(`Rs. ${totalAmt.toLocaleString()}`, pageWidth - margin - 4, y + 3, { align: "right" });

  y += 7;
  doc.setFont("helvetica", "bold");
  doc.setTextColor(5, 150, 105);
  doc.text("Amount Received", summaryX + 4, y + 3);
  doc.text(`- Rs. ${paidAmt.toLocaleString()}`, pageWidth - margin - 4, y + 3, { align: "right" });

  y += 5.5;
  doc.setDrawColor(209, 213, 219);
  doc.line(summaryX + 4, y, pageWidth - margin - 4, y);

  y += 5.5;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(17, 24, 39);
  doc.text("Balance Due", summaryX + 4, y + 1);
  doc.setTextColor(dueAmt > 0 ? 180 : 17, dueAmt > 0 ? 83 : 24, dueAmt > 0 ? 9 : 39);
  doc.text(`Rs. ${dueAmt.toLocaleString()}`, pageWidth - margin - 4, y + 1, { align: "right" });

  // Recorded Transactions Table
  const txns = params.transactions || [];
  if (txns.length > 0) {
    const txnStartY = y + 12;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(107, 114, 128);
    doc.text("RECORDED TRANSACTIONS", margin, txnStartY);

    autoTable(doc, {
      startY: txnStartY + 3,
      margin: { left: margin, right: margin },
      head: [["Date", "Mode", "Reference / UTR", "Amount"]],
      body: txns.map((t) => [
        t.paid_at ? new Date(t.paid_at).toLocaleDateString() : "-",
        t.payment_mode === "Online" ? "UPI" : t.payment_mode || "Direct",
        t.transaction_reference || "-",
        `Rs. ${Number(t.amount || 0).toLocaleString()}`,
      ]),
      theme: "striped",
      styles: { fontSize: 8.5, cellPadding: 3.5, textColor: [31, 41, 55] },
      headStyles: { fillColor: [55, 65, 81], textColor: 255, fontStyle: "bold", fontSize: 8.5 },
      columnStyles: { 3: { halign: "right", fontStyle: "bold" } },
    });
  }

  // Footer
  doc.setDrawColor(229, 231, 235);
  doc.line(margin, pageHeight - 18, pageWidth - margin, pageHeight - 18);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(156, 163, 175);
  doc.text(
    `Thank you for training with ${gymName}! This is a computer-generated receipt.`,
    pageWidth / 2,
    pageHeight - 12,
    { align: "center" }
  );

  const fileName = `Receipt_${invoiceNo}.pdf`;
  doc.save(fileName);
  return fileName;
}
