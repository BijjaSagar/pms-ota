// A cell starting with = + - @ (or a tab / CR) is run as a formula by Excel / Sheets: prefix a single quote so
// it stays plain text (CSV formula injection).
const neutralise = (text) => (/^[=+\-@\t\r]/.test(text) ? `'${text}` : text);
const escapeCell = (value) => `"${neutralise(String(value ?? '')).replace(/"/g, '""')}"`;

export function downloadCsv(filename, headers, rows) {
  const lines = [headers, ...rows].map((row) => row.map(escapeCell).join(','));
  const blob = new Blob([`﻿${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // Revoking straight away can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
