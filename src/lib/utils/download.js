import { trackDownload } from '../analytics/monitoringTracker.js';

// A cell starting with = + - @ (or a tab / CR) is run as a formula by Excel / Sheets: prefix a single quote so
// it stays plain text (CSV formula injection).
const neutralise = (text) => (/^[=+\-@\t\r]/.test(text) ? `'${text}` : text);
const escapeCell = (value) => `"${neutralise(String(value ?? '')).replace(/"/g, '""')}"`;

/**
 * @param {object} [track] optional telemetry context: { moduleName, fileKind, recordType, recordId }.
 *   Only the file type/kind and record id are logged — never the CSV contents.
 */
export function downloadCsv(filename, headers, rows, track = {}) {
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
  trackDownload({ fileType: 'csv', fileKind: track.fileKind || 'CSV export', moduleName: track.moduleName, recordType: track.recordType, recordId: track.recordId });
}
