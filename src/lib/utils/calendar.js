// Ported from pms-ota/src/utils/calendar.ts (types removed).
import { formatPolicyTime } from "./date.js";
import { trackDownload } from "../analytics/monitoringTracker.js";
// RFC 5545 TEXT: escape backslash, semicolon and comma; every kind of line break becomes a literal \n.
function escapeIcs(value) {
  return String(value ?? "").replace(/([\\;,])/g, "\\$1").replace(/\r\n|\r|\n/g, "\\n");
}
function buildCalendarFile(booking) {
  const start = String(booking?.search?.checkIn ?? "").replace(/-/g, "");
  const end = String(booking?.search?.checkOut ?? "").replace(/-/g, "");
  const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const reference = booking?.reference ?? "";
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//TriponX//Hotel Booking//EN",
    "BEGIN:VEVENT",
    `UID:${escapeIcs(reference)}@triponx.travel`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${start}`,
    `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${escapeIcs(`${booking?.hotel?.name ?? ""} — ${booking?.room?.name ?? ""}`)}`,
    `LOCATION:${escapeIcs(booking?.hotel?.address)}`,
    `DESCRIPTION:${escapeIcs(
      `Booking reference ${reference}. Check-in ${formatPolicyTime(booking?.hotel?.policies?.checkIn)}.`
    )}`,
    "END:VEVENT",
    "END:VCALENDAR"
  ].join("\r\n");
}
function downloadCalendarFile(booking) {
  const content = buildCalendarFile(booking);
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `triponx-${String(booking?.reference ?? "booking").replace(/[^A-Za-z0-9-]/g, "")}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // Revoking straight away can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  trackDownload({ fileType: "ics", fileKind: "calendar invite", moduleName: "TRIPS", recordType: "BOOKING", recordId: booking?.reference });
}
export {
  buildCalendarFile,
  downloadCalendarFile
};
