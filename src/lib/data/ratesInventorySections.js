// Sections of Partner Hub > Rates & Inventory (flyout in PartnerModuleNav, panels in PropertyRatesInventory).
// `soon`: no backend support yet; the panel says "Coming soon" instead of showing made-up data.
export const RATES_INVENTORY_SECTIONS = [
  {
    id: 'manage',
    label: 'Manage rates and inventory',
    description: 'Set category-wise prices and room availability.',
    detail: 'Rates per sales category and rate plan, rooms to sell, sold rooms and stop-sell for each night.',
    badge: 'Calendar',
  },
  {
    id: 'extras',
    label: 'Paid early check-in / late check-out',
    description: 'Enable paid extra hours, inventory controls and blackout dates.',
    detail: 'Configure early check-in, late check-out, room controls and blackout dates.',
    badge: '4 controls',
  },
  {
    id: 'default',
    label: 'Default Rates & Inventory',
    description: 'Define the fallback plan when no calendar rate applies.',
    detail: 'Room-wise weekday and weekend rates, 1-guest rate, rooms to sell and minimum nights.',
    badge: 'Room-wise',
  },
  {
    id: 'hourly',
    label: 'Hourly stays',
    description: 'Short-stay slots with prices and inventory.',
    detail: 'Hourly stays are not available on TriponX yet.',
    badge: 'Coming soon',
    soon: true,
  },
];
