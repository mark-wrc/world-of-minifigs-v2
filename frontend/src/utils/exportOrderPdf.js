import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "sonner";
import {
  formatCurrency,
  formatDate,
  formatFullName,
  formatPhone,
} from "@/utils/formatting";
import {
  getOrderStatusConfig,
  getDeliveryMethodLabel,
  splitProductItemName,
  getInvoiceNumber,
  getInvoiceUrl,
  getRefundId,
  getPaymentGatewayLabel,
  getShipmentRef,
  getShipmentStatusConfig,
} from "@/constant/orderData";
import { perBagUnit } from "@shared/inventoryData";
import { getBackorderShipments } from "@shared/orderLines";
import { buildCloudinaryUrl } from "@/utils/cloudinary";

// ── Design tokens ─────────────────────────────────────────────────────────────
const M = 12;
const PAGE_W = 210;
const CONTENT_W = PAGE_W - M * 2;
const IMG_CELL_W = 16;
const IMG_SIZE = 13;

const C = {
  brand: [14, 165, 233],
  accent: [22, 101, 52],
  accentLight: [220, 252, 231],
  accentText: [22, 163, 74],
  white: [255, 255, 255],
  gray100: [250, 250, 251],
  gray200: [229, 231, 235],
  gray600: [75, 85, 99],
  gray900: [17, 24, 39],
  red: [239, 68, 68],
  amber: [146, 64, 14],
};

const STATUS_COLORS = {
  on_hold: C.amber,
  paid: C.accentText,
  processing: [37, 99, 235],
  shipped: [59, 130, 246],
  delivered: [22, 163, 74],
  cancelled: C.red,
  refunded: C.amber,
};

// ── Helpers ───────────────────────────────────────────────────────────────────
const safe = (v) => (v == null || v === "" ? "—" : String(v));
const rgb = (doc, color) => doc.setTextColor(...color);
const fill = (doc, color) => doc.setFillColor(...color);

const resetText = (doc) => doc.setTextColor(...C.gray900);

const rect = (doc, x, y, w, h, color, style = "F") => {
  fill(doc, color);
  doc.rect(x, y, w, h, style);
};

// A price drop captured on the order line, normalized into the figures both the
// chip and the struck-through price need. Returns null unless the two prices
// describe a real markdown, so callers can drop it in unguarded.
// Mirrors <DiscountBadge /> in the on-screen views.
const priceDropInfo = (original, paid) => {
  const originalPrice = Number(original) || 0;
  const paidPrice = Number(paid) || 0;
  if (originalPrice <= 0 || paidPrice <= 0 || paidPrice >= originalPrice)
    return null;

  return {
    originalPrice,
    percentOff: Math.round(((originalPrice - paidPrice) / originalPrice) * 100),
  };
};

// Dealer add-on sub-items carry the flash-sale snapshot under its own names.
const flashSaleInfo = (sub) =>
  priceDropInfo(sub?.originalPricePerBag, sub?.pricePerBag);

// The "20% OFF" chip, pinned to the top-right of the row's thumbnail the same
// way the screen views overlay it. Falls back to the middle of the image cell
// when the line has no picture.
const drawDiscountBadge = (doc, cell, label, hasImage) => {
  doc.setFontSize(5);
  doc.setFont("helvetica", "bold");

  const w = doc.getTextWidth(label) + 1.6;
  const h = 3;
  const imgX = cell.x + (cell.width - IMG_SIZE) / 2;
  const imgY = cell.y + (cell.height - IMG_SIZE) / 2;
  const x = hasImage ? imgX + IMG_SIZE - w : cell.x + (cell.width - w) / 2;
  const y = hasImage ? imgY : cell.y + (cell.height - h) / 2;

  rect(doc, x, y, w, h, C.red);
  rgb(doc, C.white);
  doc.text(label, x + w / 2, y + h - 0.9, { align: "center" });
  resetText(doc);
};

// The pre-sale unit price, struck through beneath the price actually charged.
// Drawn by hand rather than as a second text line so the rule can be laid over
// it — jsPDF has no strikethrough of its own.
const drawStruckPrice = (doc, cell, text) => {
  doc.setFontSize(6.5);
  doc.setFont("helvetica", "normal");
  rgb(doc, C.gray600);

  const cx = cell.x + cell.width / 2;
  const baseline = cell.y + cell.height - 2.5;
  doc.text(text, cx, baseline, { align: "center" });

  const halfW = doc.getTextWidth(text) / 2;
  doc.setDrawColor(...C.gray600);
  doc.setLineWidth(0.2);
  doc.line(cx - halfW, baseline - 0.8, cx + halfW, baseline - 0.8);
  resetText(doc);
};

// Picking order for an add-on's items: by bin location, in natural order (so
// "A3-12" comes before "A10-1"), items with no bin last, then by name. Only the
// PDF's order changes — the saved order and its line keys (a<i>s<j>) stay as
// they are. Returns [{ sub, si }] where si is the item's index in the order.
const textOf = (v) => String(v ?? "").trim();
export const subItemsByBin = (subItems = []) =>
  subItems
    .map((sub, si) => ({ sub, si }))
    .sort((a, b) => {
      const binA = textOf(a.sub?.bin);
      const binB = textOf(b.sub?.bin);
      if (!binA !== !binB) return binA ? -1 : 1;
      return (
        binA.localeCompare(binB, undefined, {
          numeric: true,
          sensitivity: "base",
        }) ||
        textOf(a.sub?.name).localeCompare(textOf(b.sub?.name), undefined, {
          numeric: true,
          sensitivity: "base",
        }) ||
        a.si - b.si
      );
    });

const ensureSpace = (doc, y, needed = 35) => {
  if (y + needed > 282) {
    doc.addPage();
    return M;
  }
  return y;
};

// Cache decoded images across exports so repeated images / re-exports are instant.
const imageCache = new Map();
const IMG_TIMEOUT_MS = 8000;

// Decode one URL into a downscaled PNG data URL. Resolves null on any failure.
const loadImageOnce = (src, maxPx) =>
  new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };

    // Don't let a slow/hanging image block the whole export.
    const timer = setTimeout(() => finish(null), IMG_TIMEOUT_MS);

    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const scale = Math.min(1, maxPx / Math.max(img.width, img.height, 1));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        finish(canvas.toDataURL("image/png"));
      } catch {
        finish(null);
      }
    };
    img.onerror = () => finish(null);
    img.src = src;
  });

// Fetch + decode an image for embedding in the PDF.
//
// Requests a small PNG-encoded Cloudinary derivative (jsPDF can't embed WebP)
// so each download is a few KB instead of the multi-MB original, and retries
// once on failure. Combined with the concurrency limit in the prefetch pool,
// this is what stops images silently dropping out of large orders.
const fetchImageAsBase64 = (url, maxPx = 150) => {
  if (!url) return Promise.resolve(null);

  const src = buildCloudinaryUrl(url, {
    width: maxPx,
    height: maxPx,
    format: "png",
  });

  const cacheKey = `${src}@${maxPx}`;
  if (imageCache.has(cacheKey)) return imageCache.get(cacheKey);

  const promise = (async () => {
    const result = await loadImageOnce(src, maxPx);
    return result ?? (await loadImageOnce(src, maxPx)); // one retry
  })();

  // Cache successes; drop failures so a later export can retry them.
  promise.then((result) => {
    if (result == null) imageCache.delete(cacheKey);
  });
  imageCache.set(cacheKey, promise);
  return promise;
};

// Run async `fn` over `items` with at most `limit` in flight at once, so a
// 50+ item order doesn't saturate the browser's connection pool (which is what
// caused later images to time out and vanish from the PDF).
const mapWithConcurrency = async (items, limit, fn) => {
  let cursor = 0;
  const runNext = async () => {
    while (cursor < items.length) {
      const index = cursor++;
      await fn(items[index], index);
    }
  };
  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    runNext,
  );
  await Promise.all(workers);
};

// ── Layout primitives ─────────────────────────────────────────────────────────

const sectionHeader = (doc, y, title) => {
  rect(doc, M, y, 1, 6, C.brand);
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  rgb(doc, C.gray600);
  doc.text(title.toUpperCase(), M + 3, y + 4.5);
  resetText(doc);
  return y + 10;
};

// ── Key-value table ───────────────────────────────────────────────────────────
const kvTable = (doc, y, rows, onParseCell, onDrawCell) => {
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    tableWidth: CONTENT_W,
    theme: "plain",
    styles: {
      fontSize: 10,
      cellPadding: { top: 3, bottom: 3, left: 4, right: 4 },
      overflow: "linebreak",
      lineColor: C.gray200,
      lineWidth: 0.2,
      valign: "middle",
    },
    alternateRowStyles: { fillColor: C.gray100 },
    columnStyles: {
      0: {
        fontStyle: "bold",
        textColor: C.gray600,
        cellWidth: 48,
        fontSize: 9,
      },
      1: { textColor: C.gray900, halign: "left" },
    },
    body: rows,
    didParseCell: onParseCell,
    didDrawCell: onDrawCell,
  });
  return doc.lastAutoTable.finalY + 6;
};

// ── Plain items table (no images) ─────────────────────────────────────────────
const itemsTable = (doc, y, head, body, colStyles = {}, onParseCell) => {
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    tableWidth: CONTENT_W,
    theme: "plain",
    rowPageBreak: "avoid",
    headStyles: {
      fillColor: C.brand,
      textColor: C.white,
      fontSize: 9,
      fontStyle: "bold",
      halign: "center",
      valign: "middle",
      cellPadding: { top: 4, bottom: 4, left: 3, right: 3 },
    },
    bodyStyles: {
      fontSize: 9.5,
      cellPadding: { top: 3.5, bottom: 3, left: 3, right: 3 },
      overflow: "linebreak",
      textColor: C.gray900,
      lineColor: C.gray200,
      lineWidth: 0.2,
      valign: "middle",
    },
    alternateRowStyles: { fillColor: C.gray100 },
    columnStyles: colStyles,
    head: [head],
    body,
    didParseCell: (data) => {
      if (data.section === "head" && colStyles[data.column.index]?.halign) {
        data.cell.styles.halign = colStyles[data.column.index].halign;
      }
      onParseCell?.(data);
    },
  });
  return doc.lastAutoTable.finalY + 6;
};

// ── Items table WITH image column (index 0) ───────────────────────────────────
// `badges` maps a row index to a chip drawn over its thumbnail (flash-sale
// discounts); `onDrawCell` lets the caller decorate any other cell.
const itemsTableWithImages = (
  doc,
  y,
  head,
  body,
  imgs,
  colStyles = {},
  onParseCell,
  badges = {},
  onDrawCell,
) => {
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    tableWidth: CONTENT_W,
    theme: "plain",
    rowPageBreak: "avoid",
    headStyles: {
      fillColor: C.brand,
      textColor: C.white,
      fontSize: 9,
      fontStyle: "bold",
      halign: "center",
      valign: "middle",
      cellPadding: { top: 4, bottom: 4, left: 3, right: 3 },
    },
    bodyStyles: {
      fontSize: 9.5,
      cellPadding: { top: 2, bottom: 2, left: 3, right: 3 },
      overflow: "linebreak",
      minCellHeight: IMG_CELL_W,
      valign: "middle",
      textColor: C.gray900,
      lineColor: C.gray200,
      lineWidth: 0.2,
    },
    alternateRowStyles: { fillColor: C.gray100 },
    columnStyles: {
      0: { cellWidth: IMG_CELL_W, cellPadding: 1, halign: "center" },
      ...colStyles,
    },
    head: [["", ...head]],
    body: body.map((row) => ["", ...row]),
    didParseCell: (data) => {
      // Mirror column halign onto head cells (skip image col 0)
      if (
        data.section === "head" &&
        data.column.index > 0 &&
        colStyles[data.column.index]?.halign
      ) {
        data.cell.styles.halign = colStyles[data.column.index].halign;
      }
      onParseCell?.(data);
    },
    didDrawCell: (data) => {
      if (data.section !== "body") return;

      if (data.column.index === 0) {
        const img = imgs[data.row.index];
        if (img) {
          const cx = data.cell.x + (data.cell.width - IMG_SIZE) / 2;
          const cy = data.cell.y + (data.cell.height - IMG_SIZE) / 2;
          try {
            doc.addImage(img, "PNG", cx, cy, IMG_SIZE, IMG_SIZE);
          } catch {
            /* skip */
          }
        }
        const badge = badges[data.row.index];
        if (badge) drawDiscountBadge(doc, data.cell, badge, Boolean(img));
      }

      onDrawCell?.(data);
    },
  });
  return doc.lastAutoTable.finalY + 6;
};

// Page header: title on the left; reference, export time and a status pill
// on the right.
const drawPdfHeader = (doc, { title, refText, statusLabel, statusColor }) => {
  // Right column: reference → Exported on → Status pill  (spans y≈10–29)
  doc.setFontSize(8.5);
  doc.setFont("helvetica", "normal");
  rgb(doc, C.gray600);
  doc.text(refText, PAGE_W - M, 13, { align: "right" });
  doc.text(
    `Exported on ${new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}`,
    PAGE_W - M,
    19,
    { align: "right" },
  );

  const statusLabelUpper = statusLabel.toUpperCase();
  doc.setFontSize(7.5);
  doc.setFont("helvetica", "bold");
  const textW = doc.getTextWidth(statusLabelUpper);
  const pillW = Math.max(26, textW + 6);
  const pillH = 7;
  const pillX = PAGE_W - M - pillW;
  const pillY = 22;

  rect(doc, pillX, pillY, pillW, pillH, statusColor);
  rgb(doc, C.white);
  // Visually centered: baseline = pillY + (pillH + capHeight) / 2  (capHeight ≈ 2mm at 7.5pt)
  doc.text(statusLabelUpper, pillX + pillW / 2, pillY + (pillH + 2) / 2, {
    align: "center",
  });

  // Title baseline centered on the right column (center ≈ y=19.5)
  doc.setFontSize(22);
  doc.setFont("helvetica", "bold");
  rgb(doc, C.gray900);
  doc.text(title, M, 23);

  resetText(doc);
};

// ── Main export ───────────────────────────────────────────────────────────────
export const exportOrderToPdf = async (order) => {
  if (!order) return;

  const toastId = toast.loading("Preparing PDF…");
  try {
    await buildOrderPdf(order);
    toast.success("PDF ready", { id: toastId });
  } catch (error) {
    console.error("Failed to export order PDF:", error);
    toast.error("Failed to export PDF", { id: toastId });
  }
};

// ── Shipment export ───────────────────────────────────────────────────────────
// One PDF for a consolidated shipment. Page 1 is the shipment's own invoice —
// shipment information, customer, ship to, tracking and what the shipment
// charged. Each order then gets its own page: its items (with images) and its
// own payment summary. The parcel can be packed and filed from this document.
export const exportShipmentToPdf = async (shipment, orders = []) => {
  if (!shipment) return;

  const toastId = toast.loading("Preparing shipment PDF…");
  try {
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    // Page 1: the shipment's own invoice. Then one page per order.
    const y = drawShipmentInfo(doc, shipment, orders);
    drawShipmentPaymentSummary(doc, y, shipment);
    for (const [index, order] of orders.entries()) {
      doc.addPage();
      await buildOrderPdf(order, {
        doc,
        startY: M,
        position: `${index + 1} of ${orders.length}`,
      });
    }
    doc.save(`shipment-${getShipmentRef(shipment)}.pdf`);
    toast.success("PDF ready", { id: toastId });
  } catch (error) {
    console.error("Failed to export shipment PDF:", error);
    toast.error("Failed to export PDF", { id: toastId });
  }
};

// Header, shipment information, ship to and tracking; ends with the "Orders
// in this Shipment" heading the orders follow. Returns the next y.
const drawShipmentInfo = (doc, shipment, orders) => {
  const ref = getShipmentRef(shipment);
  const payment = shipment.payment || {};
  const shipping = shipment.shipping || {};
  const address = shipping.address || {};

  drawPdfHeader(doc, {
    title: "Shipment Summary",
    refText: `Shipment #${ref}`,
    statusLabel: getShipmentStatusConfig(shipment).label,
    statusColor: STATUS_COLORS[shipment.status] ?? C.gray600,
  });

  let y = 38;

  // Shipment
  y = sectionHeader(doc, y, "Shipment Information");
  const shipmentRows = [
    // Status is the header pill — no row for it, so page 1 fits.
    ["Shipping Invoice", ref],
    ["Orders", String(orders.length)],
    ["Paid At", payment.paidAt ? formatDate(payment.paidAt) : "—"],
    ["Paid With", getPaymentGatewayLabel(shipment)],
  ];
  if (shipment.reviewNote)
    shipmentRows.push(["Check Address", shipment.reviewNote]);
  y = kvTable(doc, y, shipmentRows, (data) => {
    if (
      data.section === "body" &&
      data.column.index === 1 &&
      shipmentRows[data.row.index]?.[0] === "Check Address"
    ) {
      data.cell.styles.textColor = C.red;
      data.cell.styles.fontStyle = "bold";
    }
  });

  // Customer — once for the parcel (every order is theirs), with where it
  // ships. The recipient only gets a row when it isn't the customer.
  y = ensureSpace(doc, y);
  y = sectionHeader(doc, y, "Customer");
  const customerName = formatFullName(orders[0]?.userId) || "—";
  const fullAddress = [
    address.line1,
    address.line2,
    address.city,
    address.state,
    address.postalCode,
    address.country,
  ]
    .filter(Boolean)
    .join(", ");
  const customerRows = [
    ["Customer", customerName],
    ["Email", safe(shipment.email || orders[0]?.email)],
  ];
  if (address.name && address.name.trim() !== customerName.trim()) {
    customerRows.push(["Recipient", address.name]);
  }
  if (fullAddress) customerRows.push(["Address", fullAddress]);
  if (address.phone) {
    customerRows.push(["Contact No.", formatPhone(address.phone)]);
  }
  y = kvTable(doc, y, customerRows);

  // Tracking — once shipped
  if (shipping.trackingNumber) {
    y = ensureSpace(doc, y);
    y = sectionHeader(doc, y, "Shipping & Tracking");
    y = kvTable(doc, y, [
      ["Carrier", safe(shipping.carrier)],
      ["Tracking No.", safe(shipping.trackingNumber)],
      ["Tracking Link", safe(shipping.trackingLink)],
      ["Shipped At", shipping.shippedAt ? formatDate(shipping.shippedAt) : "—"],
    ]);
  }

  return y;
};

// Banner that opens each order inside a shipment export.
// `meta` (type · paid at · paid with) sits on the right of the bar.
const drawOrderBanner = (doc, y, title, meta) => {
  rect(doc, M, y, CONTENT_W, 9, C.brand);
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  rgb(doc, C.white);
  doc.text(title, M + 4, y + 6);
  if (meta) {
    doc.setFontSize(8.5);
    doc.setFont("helvetica", "normal");
    doc.text(meta, PAGE_W - M - 4, y + 6, { align: "right" });
  }
  resetText(doc);
  return y + 14;
};

// What the shipment itself charged — matches the shipment view.
const drawShipmentPaymentSummary = (doc, y, shipment) => {
  const payment = shipment.payment || {};
  // Heading plus the rows (~11mm each, the total ~14mm) stay together.
  y = ensureSpace(doc, y + 4, 50);
  y = sectionHeader(doc, y, "Payment Summary");
  const rows = [["Shipping Fee", formatCurrency(payment.shippingFee)]];
  if (payment.shippingInsurance > 0) {
    rows.push([
      "Shipping Insurance (0.5%)",
      formatCurrency(payment.shippingInsurance),
    ]);
  }
  if (payment.taxAmount > 0) {
    rows.push(["Sales Tax (shipping)", formatCurrency(payment.taxAmount)]);
  }
  rows.push(["TOTAL", formatCurrency(payment.totalAmount)]);
  const totalRowIndex = rows.length - 1;

  // Same look as an order's Payment Summary: right-aligned amounts and a
  // large total.
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    tableWidth: CONTENT_W,
    theme: "plain",
    // Keep the summary on one page — never strand the total on the next.
    pageBreak: "avoid",
    styles: {
      fontSize: 10,
      cellPadding: { top: 3.5, bottom: 3.5, left: 5, right: 5 },
      overflow: "linebreak",
      lineColor: C.gray200,
      lineWidth: 0.2,
      valign: "middle",
    },
    alternateRowStyles: { fillColor: C.gray100 },
    columnStyles: {
      0: {
        fontStyle: "bold",
        textColor: C.gray600,
        cellWidth: 64,
        fontSize: 9,
        halign: "left",
      },
      1: { textColor: C.gray900, halign: "right" },
    },
    body: rows,
    didParseCell: (data) => {
      if (data.section !== "body" || data.row.index !== totalRowIndex) return;
      data.cell.styles.fontStyle = "bold";
      data.cell.styles.fontSize = 14;
      data.cell.styles.textColor =
        data.column.index === 1 ? C.accentText : C.gray900;
    },
  });
  return doc.lastAutoTable.finalY + 6;
};

// Draws one order and saves it as its own file. Inside a shipment export, pass
// `doc` and `startY`: the order flows into that document under an invoice
// banner instead (no page header, no save), and the next y is returned.
const buildOrderPdf = async (
  order,
  { doc: sharedDoc, startY, position } = {},
) => {
  const isDealer =
    order.orderType === "dealer" || order.orderType === "wholesale";

  // Pre-fetch images. Collect every image as a flat task first, then decode
  // them through a bounded pool so a large order can't overload the network and
  // drop images. Each task writes its decoded result back into the right slot.
  const productImgs = {};
  const addonImgs = {};
  const imageTasks = [];

  if (!isDealer) {
    order.productItems?.forEach((item, i) => {
      if (item.imageUrl) {
        imageTasks.push({
          url: item.imageUrl,
          assign: (img) => {
            productImgs[i] = img;
          },
        });
      }
    });
  } else {
    order.dealerItems?.addons?.forEach((addon, ai) => {
      addonImgs[ai] = {};
      addon.subItems?.forEach((sub, si) => {
        if (sub.imageUrl) {
          imageTasks.push({
            url: sub.imageUrl,
            assign: (img) => {
              addonImgs[ai][si] = img;
            },
          });
        }
      });
    });
  }

  await mapWithConcurrency(imageTasks, 6, async (task) => {
    task.assign(await fetchImageAsBase64(task.url));
  });

  // Build PDF
  const doc = sharedDoc ?? new jsPDF({ unit: "mm", format: "a4" });

  const invoice = getInvoiceNumber(order) || order._id?.substring(0, 7) || "—";
  const statusLabel = getOrderStatusConfig(order).label;
  const statusColor = STATUS_COLORS[order.status] ?? C.gray600;

  // ════════════════════════════════════════════════════════════════
  // HEADER
  // ════════════════════════════════════════════════════════════════
  // Inside a shipment export each order shows only its own details — the
  // customer, address, tracking and shipping fee are on the shipment once.
  const inShipment = Boolean(sharedDoc);

  let y;
  if (inShipment) {
    // Just the order date on the banner — e.g. "October 13, 2026".
    const orderDate = order.payment?.paidAt || order.createdAt;
    const meta = orderDate
      ? new Date(orderDate).toLocaleDateString("en-US", { dateStyle: "long" })
      : "";
    y = drawOrderBanner(
      doc,
      startY,
      position ? `Invoice #${invoice}  (${position})` : `Invoice #${invoice}`,
      meta,
    );
  } else {
    drawPdfHeader(doc, {
      title: "Order Summary",
      refText: `Invoice #${invoice}`,
      statusLabel,
      statusColor,
    });
    y = 38;
  }

  if (!inShipment) {
    // ════════════════════════════════════════════════════════════════
    // ORDER INFORMATION
    // ════════════════════════════════════════════════════════════════
    y = sectionHeader(doc, y, "Order Information");
    const invoiceUrl = getInvoiceUrl(order);
    const invoiceNumber =
      getInvoiceNumber(order) || order._id?.substring(0, 7) || "—";
    const hasInvoiceLink = !!(invoiceUrl && getInvoiceNumber(order));
    const orderRows = [
      ["Invoice No.", invoiceNumber],
      ["Status", statusLabel],
      [
        "Order Type",
        order.orderType
          ? order.orderType.charAt(0).toUpperCase() + order.orderType.slice(1)
          : "—",
      ],
      [
        "Paid At",
        order.payment?.paidAt ? formatDate(order.payment.paidAt) : "—",
      ],
      ["Paid With", getPaymentGatewayLabel(order)],
    ];
    const mismatch = order.payment?.shippingCountryMismatch;
    if (mismatch) {
      orderRows.push([
        "Shipping Check",
        `Shipping paid for ${mismatch.expected}, address is in ${mismatch.actual}`,
      ]);
    }

    y = kvTable(
      doc,
      y,
      orderRows,
      (data) => {
        if (data.section !== "body" || data.column.index !== 1) return;

        // Invoice Number (Row 0)
        if (data.row.index === 0 && hasInvoiceLink) {
          data.cell.styles.textColor = C.brand;
          data.cell.styles.fontStyle = "bold";
        }

        // Status (Row 1)
        if (data.row.index === 1) {
          data.cell.styles.textColor = statusColor;
          data.cell.styles.fontStyle = "bold";
        }
      },
      hasInvoiceLink
        ? (data) => {
            if (
              data.section !== "body" ||
              data.row.index !== 0 ||
              data.column.index !== 1
            )
              return;
            doc.link(
              data.cell.x,
              data.cell.y,
              data.cell.width,
              data.cell.height,
              { url: invoiceUrl },
            );
          }
        : undefined,
    );

    // ════════════════════════════════════════════════════════════════
    // CUSTOMER
    // ════════════════════════════════════════════════════════════════
    y = ensureSpace(doc, y);
    y = sectionHeader(doc, y, "Customer");
    const customerRows = [
      ["Name", formatFullName(order.userId)],
      ["Email", safe(order.email)],
    ];
    if (order.shipping?.address?.phone) {
      customerRows.push([
        "Contact No.",
        formatPhone(order.shipping.address.phone),
      ]);
    }
    y = kvTable(doc, y, customerRows);

    // ════════════════════════════════════════════════════════════════
    // SHIPPING ADDRESS
    // ════════════════════════════════════════════════════════════════
    if (order.shipping?.address) {
      y = ensureSpace(doc, y);
      y = sectionHeader(doc, y, "Shipping Address");
      const addr = order.shipping.address;
      const fullAddress =
        [
          addr.line1,
          addr.line2,
          addr.city,
          addr.state,
          addr.postalCode,
          addr.country,
        ]
          .filter(Boolean)
          .join(", ") || "—";
      const addrRows = [
        ["Recipient", safe(addr.name)],
        ["Address", fullAddress],
      ];
      if (addr.phone) addrRows.push(["Contact No.", formatPhone(addr.phone)]);
      y = kvTable(doc, y, addrRows);
    }
  }

  // ════════════════════════════════════════════════════════════════
  // BILLING DETAILS
  // ════════════════════════════════════════════════════════════════
  if (
    !inShipment &&
    (order.billing?.cardHolderName || order.billing?.country)
  ) {
    y = ensureSpace(doc, y);
    y = sectionHeader(doc, y, "Billing Details");
    y = kvTable(doc, y, [
      ["Cardholder", safe(order.billing?.cardHolderName)],
      ["Country", safe(order.billing?.country)],
    ]);
  }

  if (!inShipment) {
    // ════════════════════════════════════════════════════════════════
    // SHIPPING & TRACKING
    // ════════════════════════════════════════════════════════════════
    if (order.shipping?.carrier) {
      y = ensureSpace(doc, y);
      y = sectionHeader(doc, y, "Tracking Information");
      const tr = order.shipping || {};
      const trackingRows = [
        ["Carrier", safe(tr.carrier)],
        ["Tracking No.", safe(tr.trackingNumber)],
      ];
      const trackingLink = tr.trackingLink;
      const linkRowIndex = trackingRows.length;
      trackingRows.push(["Tracking Link", safe(trackingLink)]);

      y = kvTable(
        doc,
        y,
        trackingRows,
        trackingLink
          ? (data) => {
              if (
                data.section !== "body" ||
                data.row.index !== linkRowIndex ||
                data.column.index !== 1
              )
                return;
              data.cell.styles.textColor = C.brand;
            }
          : undefined,
        trackingLink
          ? (data) => {
              if (
                data.section !== "body" ||
                data.row.index !== 2 ||
                data.column.index !== 1
              )
                return;
              doc.link(
                data.cell.x,
                data.cell.y,
                data.cell.width,
                data.cell.height,
                { url: trackingLink },
              );
            }
          : undefined,
      );
    }

    // ════════════════════════════════════════════════════════════════
    // DELIVERY DETAILS (hand delivery / in-store pick-up)
    // ════════════════════════════════════════════════════════════════
    if (order.status === "delivered") {
      y = ensureSpace(doc, y);
      y = sectionHeader(doc, y, "Delivery Details");
      const dl = order.delivery || {};
      const deliveryRows = [
        ["Method", getDeliveryMethodLabel(dl.method)],
        ["Delivered On", formatDate(dl.deliveredAt || order.updatedAt)],
      ];
      if (dl.receivedBy)
        deliveryRows.push(["Received By", safe(dl.receivedBy)]);
      if (dl.notes) deliveryRows.push(["Notes", safe(dl.notes)]);

      y = kvTable(doc, y, deliveryRows);
    }
  }

  // ════════════════════════════════════════════════════════════════
  // ORDER ITEMS
  // ════════════════════════════════════════════════════════════════
  if (isDealer && !inShipment) {
    doc.addPage();
    y = M;
  } else y = ensureSpace(doc, y, 45);
  y = sectionHeader(doc, y, isDealer ? "Order Details" : "Items");

  if (isDealer && order.dealerItems) {
    const di = order.dealerItems;

    // Bundle(s) + torso bags — one table per ordered bundle.
    const bundleList = di.bundles?.length
      ? di.bundles
      : di.bundle?.name
        ? [{ ...di.bundle, torsoBags: di.torsoBags ?? [] }]
        : [];

    for (const bundle of bundleList) {
      const torsoBags = bundle.torsoBags ?? [];

      // Row 0 = bundle, rows 1+ = torso bag entries
      const bundleBody = [
        [safe(bundle.name), formatCurrency(bundle.price)],
        ...torsoBags.map((tb) => [`${safe(tb.name)}`, `x${safe(tb.quantity)}`]),
      ];

      y = ensureSpace(doc, y, 22);
      y = itemsTable(
        doc,
        y,
        ["Bundle / Torso Bag", "Price / Qty"],
        bundleBody,
        {
          0: { halign: "left" },
          1: { halign: "right", cellWidth: 36 },
        },
        (data) => {
          if (data.section !== "body" || data.row.index === 0) return;
          // Torso bag sub-rows — muted + slightly smaller
          data.cell.styles.textColor = C.gray600;
          data.cell.styles.fontSize = 8.5;
          data.cell.styles.fontStyle = "normal";
        },
      );
    }

    // Add-ons (with images on sub-items)
    if (di.addons?.length > 0) {
      for (let ai = 0; ai < di.addons.length; ai++) {
        const addon = di.addons[ai];
        y += 2;
        y = ensureSpace(doc, y, 25);

        rect(doc, M, y, CONTENT_W, 8, C.accentLight);
        doc.setFontSize(9.5);
        doc.setFont("helvetica", "bold");
        rgb(doc, C.accent);
        const addonLabel =
          addon.quantity > 1 ? `${addon.name} x${addon.quantity}` : addon.name;
        doc.text(`${addonLabel}`, M + 4, y + 5.5);
        doc.setFont("helvetica", "normal");
        rgb(doc, C.gray600);
        const priceLabel =
          addon.totalPrice > 0 ? formatCurrency(addon.totalPrice) : "Free";
        doc.text(priceLabel, PAGE_W - M - 4, y + 5.5, { align: "right" });
        resetText(doc);
        y += 10;

        if (addon.subItems?.length > 0) {
          // Rows in picking order (by bin). Images and flash-sale chips are
          // looked up by row, so they follow their item.
          const rows = subItemsByBin(addon.subItems);
          const rowImgs = {};
          rows.forEach(({ si }, ri) => {
            const img = addonImgs[ai]?.[si];
            if (img) rowImgs[ri] = img;
          });

          // Flash-sale lines, keyed by row: a chip over the thumbnail plus the
          // struck pre-sale figure under the unit price actually charged.
          const sales = {};
          rows.forEach(({ sub: s }, ri) => {
            const info = flashSaleInfo(s);
            if (info) sales[ri] = info;
          });

          y = itemsTableWithImages(
            doc,
            y,
            ["Item", "Color", "Bin", "Per Bag", "Bags", "Unit Price", "Total"],
            rows.map(({ sub: s }) => [
              safe(s.name),
              safe(s.colorName),
              safe(s.bin),
              s.piecesPerBag != null
                ? `${s.piecesPerBag} ${perBagUnit(s.category, s.piecesPerBag).replace("/bag", "")}`
                : "—",
              safe(s.qty),
              s.pricePerBag > 0 ? formatCurrency(s.pricePerBag) : "Free",
              s.totalPrice > 0 ? formatCurrency(s.totalPrice) : "Free",
            ]),
            rowImgs,
            {
              1: { halign: "left", cellWidth: 38 },
              2: { halign: "left", cellWidth: 28 },
              3: { halign: "left", cellWidth: 26 },
              4: { halign: "center", cellWidth: 22 },
              5: { halign: "center", cellWidth: 14 },
              6: { halign: "center", cellWidth: 22 },
              7: { halign: "center", cellWidth: 20 },
            },
            // Reduce padding on numeric columns (4-7) in both head and body
            (data) => {
              if (data.column.index < 4) return;
              data.cell.styles.cellPadding = {
                top: 3,
                bottom: 3,
                left: 2,
                right: 2,
              };
            },
            Object.fromEntries(
              Object.entries(sales).map(([si, info]) => [
                si,
                `${info.percentOff}% OFF`,
              ]),
            ),
            // Column 6 is Unit Price (column 0 is the image).
            (data) => {
              if (data.column.index !== 6) return;
              const info = sales[data.row.index];
              if (info) {
                drawStruckPrice(
                  doc,
                  data.cell,
                  formatCurrency(info.originalPrice),
                );
              }
            },
          );
        }
      }
    }

    // Extra bags
    if (di.extraBags?.length > 0) {
      y += 2;
      y = ensureSpace(doc, y, 22);
      y = itemsTable(
        doc,
        y,
        ["Extra Bag", "Qty", "Unit Price", "Total"],
        di.extraBags.map((eb) => [
          safe(eb.name),
          safe(eb.quantity),
          formatCurrency(eb.price),
          formatCurrency(eb.totalPrice ?? eb.price * eb.quantity),
        ]),
        {
          0: { halign: "left" },
          1: { halign: "center", cellWidth: 22 },
          2: { halign: "center", cellWidth: 34 },
          3: { halign: "center", cellWidth: 34 },
        },
      );
    }
  } else if (order.productItems?.length > 0) {
    // Discounted lines, keyed by row: a chip over the thumbnail plus the struck
    // pre-discount figure under the unit price actually charged — the same
    // treatment the dealer add-on table gives a flash sale.
    const drops = {};
    order.productItems.forEach((item, i) => {
      const info = priceDropInfo(item.basePrice, item.unitPrice);
      if (info) drops[i] = info;
    });

    y = itemsTableWithImages(
      doc,
      y,
      ["Product", "Color", "Qty", "Unit Price", "Total"],
      order.productItems.map((item) => {
        const { name, colorName } = splitProductItemName(item);
        return [
          safe(name),
          safe(colorName),
          safe(item.quantity),
          formatCurrency(item.unitPrice),
          formatCurrency(item.totalPrice),
        ];
      }),
      productImgs,
      {
        1: { halign: "left" },
        2: { halign: "left", cellWidth: 34 },
        3: { halign: "center", cellWidth: 18 },
        // Centred like the dealer table so the struck pre-discount price sits
        // directly under the amount charged.
        4: { halign: "center", cellWidth: 26 },
        5: { halign: "center", cellWidth: 26 },
      },
      undefined,
      Object.fromEntries(
        Object.entries(drops).map(([i, info]) => [
          i,
          `${info.percentOff}% OFF`,
        ]),
      ),
      // Column 4 is Unit Price (column 0 is the image).
      (data) => {
        if (data.column.index !== 4) return;
        const info = drops[data.row.index];
        if (info) {
          drawStruckPrice(doc, data.cell, formatCurrency(info.originalPrice));
        }
      },
    );
  }

  // ════════════════════════════════════════════════════════════════
  // BACKORDERED — items listed above that ship in a later package
  // ════════════════════════════════════════════════════════════════
  const laterShipments =
    order.status === "cancelled" ? [] : getBackorderShipments(order);
  if (laterShipments.length) {
    y += 4;
    y = ensureSpace(doc, y, 40);
    y = sectionHeader(doc, y, "Shipping Separately (Backordered)");
    y = itemsTable(
      doc,
      y,
      ["Shipment", "Item", "Qty", "Status"],
      laterShipments.flatMap((s) =>
        s.lines.map((line) => [
          String(s.generation),
          line.name,
          String(line.quantity),
          s.status === "awaiting"
            ? "Awaiting shipment (not in Shipment 1)"
            : `Shipped ${formatDate(s.shipping?.shippedAt)} · ${s.shipping?.carrier || ""} ${s.shipping?.trackingNumber || ""}`.trim(),
        ]),
      ),
      {
        0: { halign: "center", cellWidth: 22 },
        2: { halign: "center", cellWidth: 16 },
        3: { cellWidth: 62 },
      },
    );
  }

  // ════════════════════════════════════════════════════════════════
  // REFUND DETAILS (If Cancelled)
  // ════════════════════════════════════════════════════════════════
  if (order.status === "cancelled") {
    y += 4;
    y = ensureSpace(doc, y, 45);
    y = sectionHeader(doc, y, "Refund Details");

    const refundRows = [];
    if (getRefundId(order)) {
      refundRows.push(["Refund ID", safe(getRefundId(order))]);
    }
    if (order.refund?.status === "completed" && order.refund?.arn) {
      refundRows.push(["ARN", safe(order.refund.arn)]);
    }
    refundRows.push(
      [
        "Cancelled On",
        formatDate(order.cancellation?.cancelledAt || order.updatedAt),
      ],
      [
        "Cancelled By",
        order.cancellation?.cancelledById
          ? formatFullName(order.cancellation.cancelledById)
          : order.cancellation?.cancelledByRole === "admin"
            ? "Admin"
            : "Customer",
      ],
      ["Reason", safe(order.cancellation?.reason)],
    );
    if (order.cancellation?.notes) {
      refundRows.push(["Notes", safe(order.cancellation.notes)]);
    }

    y = kvTable(doc, y, refundRows);
  }

  // Inside a shipment each order ends at its items (and refund, if
  // cancelled) — payment is summarised once, for the shipment.
  if (inShipment) return y;

  // ════════════════════════════════════════════════════════════════
  // PAYMENT SUMMARY
  // ════════════════════════════════════════════════════════════════
  y += 4;
  // Room for the heading and up to six ~11mm rows, so the heading never sits
  // alone at the bottom of a page.
  y = ensureSpace(doc, y, 80);
  y = sectionHeader(doc, y, "Payment Summary");

  const totalLabel = order.status === "cancelled" ? "REFUND AMOUNT" : "TOTAL";
  const summaryRows = [["Subtotal", formatCurrency(order.payment?.subtotal)]];
  {
    summaryRows.push([
      "Shipping Fee",
      // Shipped in a consolidated parcel — its fee was paid once, on the
      // shipment.
      typeof order.shipmentId === "object" &&
      order.shipmentId &&
      !order.payment?.shippingFee
        ? `In Shipment #${getShipmentRef(order.shipmentId)}`
        : formatCurrency(order.payment?.shippingFee),
    ]);
  }
  if (order.payment?.shippingInsurance > 0) {
    summaryRows.push([
      "Shipping Insurance (0.5%)",
      formatCurrency(order.payment.shippingInsurance),
    ]);
  }
  summaryRows.push(["Sales Tax", formatCurrency(order.payment?.taxAmount)]);
  let discountRowIndex = -1;
  let discountCodeText = "";
  if (order.payment?.discount?.amount > 0) {
    const d = order.payment.discount;
    let label = d.couponName || "Discount";
    if (d.percentOff) label += ` (${d.percentOff}% off)`;
    else if (d.amountOff) label += ` (${formatCurrency(d.amountOff)} off)`;
    if (d.promotionCode) discountCodeText = `Code: ${d.promotionCode}`;
    discountRowIndex = summaryRows.length;
    summaryRows.push([label, `-${formatCurrency(d.amount)}`]);
  }
  summaryRows.push([
    totalLabel,
    formatCurrency(order.refund?.amount || order.payment?.totalAmount),
  ]);

  const totalRowIndex = summaryRows.length - 1;

  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    tableWidth: CONTENT_W,
    theme: "plain",
    // Keep the summary on one page — never strand the total on the next.
    pageBreak: "avoid",
    styles: {
      fontSize: 10,
      cellPadding: { top: 3.5, bottom: 3.5, left: 5, right: 5 },
      overflow: "linebreak",
      lineColor: C.gray200,
      lineWidth: 0.2,
      valign: "middle",
    },
    alternateRowStyles: { fillColor: C.gray100 },
    columnStyles: {
      0: {
        fontStyle: "bold",
        textColor: C.gray600,
        cellWidth: 64,
        fontSize: 9,
        halign: "left",
      },
      1: { textColor: C.gray900, halign: "right" },
    },
    body: summaryRows,
    didParseCell: (data) => {
      if (data.section !== "body") return;

      // Discount row: reserve extra height and top-align so the code line fits below
      if (data.row.index === discountRowIndex && discountCodeText) {
        data.cell.styles.minCellHeight = 14;
        data.cell.styles.valign = "top";
      }

      // Style Total at the bottom
      if (data.row.index === totalRowIndex) {
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.fontSize = 14;
        if (data.column.index === 1) {
          data.cell.styles.textColor =
            order.status === "cancelled" ? C.red : C.accentText;
        } else {
          data.cell.styles.textColor = C.gray900;
        }
      }
    },
    didDrawCell: (data) => {
      if (
        data.section !== "body" ||
        data.row.index !== discountRowIndex ||
        data.column.index !== 0 ||
        !discountCodeText
      )
        return;
      doc.setFontSize(7.5);
      doc.setFont("helvetica", "normal");
      rgb(doc, C.gray600);
      doc.text(
        discountCodeText,
        data.cell.x + 5,
        data.cell.y + data.cell.height - 3,
      );
      resetText(doc);
    },
  });
  y = doc.lastAutoTable.finalY + 6;

  if (!sharedDoc) doc.save(`order-${invoice}.pdf`);
  return y;
};
