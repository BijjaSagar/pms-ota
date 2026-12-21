// Partner Hub > Reports. Each category is generated on the server (GET /partner/reports/:category,
// see lib/api/reports.js); categories without a data source (offers, PLB, VDI, invoices,
// advance payments) are not offered.
export const REPORT_CATEGORIES = [
  { id: 'inventory', label: 'Inventory', description: 'Rooms to sell, sold and available per night.', filters: ['dates', 'roomType'] },
  { id: 'rates', label: 'Rates', description: 'Nightly rates per room type, rate plan and sales category.', filters: ['dates', 'roomType', 'channel'] },
  { id: 'bookings', label: 'Bookings', description: 'Bookings by check-in or booking date.', filters: ['dates', 'roomType', 'dateType', 'status'] },
  { id: 'earnings', label: 'Net earnings', description: 'Booking-wise payable amounts and settlement status.', filters: ['range'] },
  { id: 'payouts', label: 'Payouts', description: 'Settlements transferred to your bank account.', filters: ['range'] },
];

/** Longest window for a nightly (inventory / rates) report. */
export const MAX_NIGHTLY_REPORT_DAYS = 92;
/** Longest window for a bookings report. */
export const MAX_BOOKING_REPORT_DAYS = 366;

export const ALL_ROOM_TYPES = 'All room types';

export const BOOKING_DATE_TYPES = [
  { id: 'checkIn', label: 'Check-in date' },
  { id: 'bookedOn', label: 'Booking date' },
];

export const BOOKING_REPORT_STATUSES = ['All', 'Confirmed', 'Pending', 'Checked-in', 'Completed', 'No-show', 'Cancelled'];

export const PAYMENT_RANGES = [
  { id: 'month_till_date', label: 'This month till date' },
  { id: 'last_7_days', label: 'Last 7 days' },
  { id: 'last_30_days', label: 'Last 30 days' },
  { id: 'this_week', label: 'This week' },
  { id: 'all_time', label: 'All time' },
];

export const INITIAL_REPORT_FILTERS = {
  startDate: '',
  endDate: '',
  roomTypeId: '',
  channel: 'B2C',
  dateType: 'checkIn',
  status: 'All',
  range: 'month_till_date',
};

export const reportCategoryById = (id) => REPORT_CATEGORIES.find((category) => category.id === id) ?? REPORT_CATEGORIES[0];

const DAY_MS = 24 * 60 * 60 * 1000;
export const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1;

export function validateReportFilters(category, filters) {
  const errors = {};
  if (!category.filters.includes('dates')) return errors;
  if (!filters.startDate) errors.startDate = 'Select a start date.';
  if (!filters.endDate) errors.endDate = 'Select an end date.';
  if (filters.startDate && filters.endDate) {
    if (filters.endDate < filters.startDate) errors.endDate = 'End date must be on or after the start date.';
    else {
      const max = category.id === 'bookings' ? MAX_BOOKING_REPORT_DAYS : MAX_NIGHTLY_REPORT_DAYS;
      if (daysBetween(filters.startDate, filters.endDate) > max) errors.endDate = `Choose at most ${max} days.`;
    }
  }
  return errors;
}
