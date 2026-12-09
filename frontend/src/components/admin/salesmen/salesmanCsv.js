// Download rows as a CSV file (for paying commission outside the site).
const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;

export const downloadCsv = (name, head, rows) => {
  const csv = [head, ...rows].map((r) => r.map(cell).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
};
