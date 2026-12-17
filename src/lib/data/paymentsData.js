// UI filter options and API parameter mappers for Partner Hub > Payments.
// All financial records and summaries are loaded live from /api/v1/partner/payments/*.

export const PAYMENT_TABS = [
  { id: 'earnings', label: 'Net Earnings' },
  { id: 'payouts', label: 'Payouts' },
];

export const PAYMENT_VIEWS = [
  { id: 'new', label: 'New View' },
  { id: 'old', label: 'Old View' },
];

export const DATE_RANGES = [
  'All Time',
  'Month Till Date',
  'Last 7 Days',
  'Last 30 Days',
  'This Week',
];

export const BOOKING_STATUSES = [
  'All',
  'Pending Payment',
  'Confirmed',
  'Checked-in',
  'Completed',
  'Cancelled',
  'No-show',
];
export const BOOKING_TYPES = ['All', 'Direct', 'OTA', 'Corporate'];
export const PAYMENT_STATUSES = [
  'All',
  'Pending',
  'Completed',
  'Cancelled',
  'Failed',
  'Refunded',
];
export const PAYMENT_METHODS = ['All', 'Online', 'Pay at Hotel'];
export const BRANDS = ['All', 'TriponX', 'MakeMyTrip', 'Goibibo', 'Booking.com'];

export const INITIAL_EARNINGS_FILTERS = {
  range: DATE_RANGES[0],
  bookingStatus: 'All',
  bookingType: 'All',
  paymentStatus: 'All',
  paymentMethod: 'All',
  brand: 'All',
};

export const INITIAL_PAYOUT_FILTERS = { range: DATE_RANGES[0] };
export const PAGE_SIZE = 8;

export const EMPTY_EARNINGS_SUMMARY = {
  netBookings: 0,
  payable: 0,
  settled: 0,
  pending: 0,
  transferred: 0,
  adjusted: 0,
};

export const EMPTY_PAYOUTS_SUMMARY = {
  paymentsMade: 0,
  bookingsCount: 0,
  settled: 0,
  transferred: 0,
  adjusted: 0,
};

const RANGE_TO_API = {
  'All Time': 'all_time',
  'Month Till Date': 'month_till_date',
  'Last 7 Days': 'last_7_days',
  'Last 30 Days': 'last_30_days',
  'This Week': 'this_week',
};

const STATUS_TO_API = {
  All: 'all',
  'Pending Payment': 'pending_payment',
  Confirmed: 'confirmed',
  'Checked-in': 'checked_in',
  Completed: 'completed',
  Cancelled: 'cancelled',
  'No-show': 'no_show',
};

const METHOD_TO_API = {
  All: 'all',
  Online: 'online',
  'Pay at Hotel': 'pay_at_hotel',
};

export function toEarningsApiParams(filters, { search = '', page, pageSize, propertyId } = {}) {
  return {
    range: RANGE_TO_API[filters.range] ?? 'all_time',
    bookingStatus: STATUS_TO_API[filters.bookingStatus] ?? 'all',
    bookingType: (filters.bookingType || 'All').toLowerCase(),
    paymentStatus: (filters.paymentStatus || 'All').toLowerCase(),
    paymentMethod: METHOD_TO_API[filters.paymentMethod] ?? 'all',
    brand: filters.brand === 'All' ? 'all' : filters.brand,
    ...(propertyId ? { propertyId } : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(page ? { page } : {}),
    ...(pageSize ? { pageSize } : {}),
  };
}

export function toPayoutsApiParams(filters, { search = '', page, pageSize, propertyId } = {}) {
  return {
    range: RANGE_TO_API[filters.range] ?? 'all_time',
    ...(propertyId ? { propertyId } : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(page ? { page } : {}),
    ...(pageSize ? { pageSize } : {}),
  };
}
