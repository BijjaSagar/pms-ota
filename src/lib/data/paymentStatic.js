// Static data for the Payment UI (/payment) — UI-only, no backend calls.

export const STATIC_PAYMENT_BOOKING = {
  hotelName: 'The Cult Stay',
  address: 'Plot No. 194, Daman Nagar, Laxmipeth, Solapur, Maharashtra 413001, India',
  thumbnail: '/hotel-placeholder.svg',
  checkInLabel: "Wed, 23 Dec'26",
  checkOutLabel: "Thu, 24 Dec'26",
  checkInTime: '12:00 PM',
  checkOutTime: '10:00 AM',
  roomsLabel: '1 Room',
  guestsLabel: '2 Adults',
  nightsLabel: '1 Night',
  roomType: 'Superior Studio · Room Only',
  cancellationNote: 'Free cancellation till 1:59 PM, 23 Dec 2026',
  primaryGuest: 'Shreya Purud (Primary)',
  contactEmail: 'shreya.purud@example.com',
  contactPhone: '+91-7499751513',
};

export const STATIC_PRICE_BREAKUP = {
  totalDue: 5016,
  items: [
    { id: 'fare', label: 'Hotel Fare', amount: 4513, type: 'charge' },
    { id: 'fees', label: 'Service Fees', amount: 406, type: 'charge' },
    { id: 'taxes', label: 'Taxes', amount: 226, type: 'charge' },
    { id: 'secure', label: 'Trip Secure', amount: 158, type: 'charge' },
    { id: 'deal', label: 'TRIPONXDEAL', amount: 287, type: 'discount' },
  ],
};

export const UPI_APPS = [
  { id: 'gpay', label: 'GPay' },
  { id: 'phonepe', label: 'PhonePe' },
  { id: 'paytm', label: 'Paytm' },
  { id: 'bhim', label: 'BHIM UPI' },
  { id: 'cred', label: 'CRED' },
];

export const EMI_MODES = [
  { id: 'credit', label: 'Credit Card' },
  { id: 'debit', label: 'Debit Card' },
  { id: 'cardless', label: 'Cardless EMI' },
];

export const EMI_BANKS_BY_MODE = {
  credit: [
    { id: 'bajaj-emi', name: 'Bajaj Finserv EMI Network Card', code: 'BF', rate: '0% p.a.', noCost: true },
    { id: 'triponx-icici', name: 'TriponX ICICI Bank Credit Card', code: 'TX', rate: '0% p.a.', noCost: true },
    { id: 'hdfc', name: 'HDFC Bank', code: 'HD', rate: '15% p.a.', noCost: false },
    { id: 'icici', name: 'ICICI Bank', code: 'IC', rate: '15.5% p.a.', noCost: false },
    { id: 'axis', name: 'Axis Bank', code: 'AX', rate: '14% p.a.', noCost: false },
    { id: 'hsbc', name: 'HSBC Bank', code: 'HS', rate: '15% p.a.', noCost: false },
    { id: 'sbi', name: 'SBI Card', code: 'SB', rate: '16% p.a.', noCost: false },
    { id: 'kotak', name: 'Kotak Mahindra Bank', code: 'KM', rate: '15% p.a.', noCost: false },
    { id: 'indusind', name: 'IndusInd Bank', code: 'IN', rate: '14.5% p.a.', noCost: false },
  ],
  debit: [
    { id: 'hdfc-dc', name: 'HDFC Bank Debit Card', code: 'HD', rate: '16% p.a.', noCost: false },
    { id: 'icici-dc', name: 'ICICI Bank Debit Card', code: 'IC', rate: '15.5% p.a.', noCost: false },
    { id: 'axis-dc', name: 'Axis Bank Debit Card', code: 'AX', rate: '15% p.a.', noCost: false },
    { id: 'kotak-dc', name: 'Kotak Mahindra Debit Card', code: 'KM', rate: '16% p.a.', noCost: false },
  ],
  cardless: [
    { id: 'bajaj-cl', name: 'Bajaj Finserv Insta EMI', code: 'BF', rate: '0% p.a.', noCost: true },
    { id: 'zest', name: 'Axio / Zest Cardless EMI', code: 'AX', rate: '0% p.a.', noCost: true },
    { id: 'hdfc-flexi', name: 'HDFC FlexiPay Cardless', code: 'HD', rate: '14% p.a.', noCost: false },
  ],
};

export const EMI_TENURES = [
  { id: 't-3', months: 3, monthly: 1672, interest: '0% p.a.', total: 5016, noCost: true },
  { id: 't-6', months: 6, monthly: 836, interest: '0% p.a.', total: 5016, noCost: true },
  { id: 't-9', months: 9, monthly: 589, interest: '14% p.a.', total: 5301, noCost: false },
  { id: 't-12', months: 12, monthly: 453, interest: '15% p.a.', total: 5436, noCost: false },
];

export const POPULAR_BANKS = [
  { id: 'hdfc', name: 'HDFC Bank', code: 'HD' },
  { id: 'icici', name: 'ICICI Bank', code: 'IC' },
  { id: 'sbi', name: 'State Bank of India', code: 'SB' },
  { id: 'axis', name: 'Axis Bank', code: 'AX' },
  { id: 'kotak', name: 'Kotak Mahindra Bank', code: 'KM' },
  { id: 'yes', name: 'Yes Bank', code: 'YB' },
];

export const ALL_NETBANKING_BANKS = [
  { id: 'axis', name: 'Axis Bank', code: 'AX' },
  { id: 'bob', name: 'Bank of Baroda', code: 'BB' },
  { id: 'canara', name: 'Canara Bank', code: 'CB' },
  { id: 'dhanlaxmi', name: 'Dhanlaxmi Bank', code: 'DL' },
  { id: 'dbs', name: 'digibank by DBS', code: 'DB' },
  { id: 'equitas', name: 'Equitas Small Finance Bank', code: 'EQ' },
  { id: 'federal', name: 'Federal Bank FedNet', code: 'FB' },
  { id: 'hdfc', name: 'HDFC Bank', code: 'HD' },
  { id: 'hsbc', name: 'HSBC Bank', code: 'HS' },
  { id: 'icici', name: 'ICICI Bank', code: 'IC' },
  { id: 'idfc', name: 'IDFC FIRST Bank', code: 'ID' },
  { id: 'indusind', name: 'IndusInd Bank', code: 'IN' },
  { id: 'kotak', name: 'Kotak Mahindra Bank', code: 'KM' },
  { id: 'pnb', name: 'Punjab National Bank', code: 'PN' },
  { id: 'scb', name: 'Standard Chartered Bank', code: 'SC' },
  { id: 'sbi', name: 'State Bank of India', code: 'SB' },
  { id: 'union', name: 'Union Bank of India', code: 'UB' },
  { id: 'yes', name: 'Yes Bank', code: 'YB' },
];

export const PAY_LATER_PROVIDERS = [
  { id: 'lazypay', name: 'LazyPay', note: 'Pay in 15 days · 0% interest' },
  { id: 'amazon', name: 'Amazon Pay Later', note: 'Instant credit · Auto-repay' },
  { id: 'simpl', name: 'Simpl', note: 'One-tap checkout · Pay later' },
];

export const WALLET_PROVIDERS = [
  { id: 'triponx-gc', name: 'TriponX Gift Card', note: 'Redeem e-Gift Card balance' },
  { id: 'amazon-pay', name: 'Amazon Pay Balance', note: 'Instant cashback eligible' },
  { id: 'mobikwik', name: 'MobiKwik Wallet', note: 'Fast wallet checkout' },
];

export const SECURITY_BADGES = [
  'PCI-DSS',
  '256-bit SSL',
  'Verified by VISA',
  'MasterCard SecureCode',
  'SafeKey',
];
