// Super Admin side menu used by the Dashboard page (SuperAdminDashboardPage.jsx).
// Partner Approvals and Change Requests use SuperAdminShell.jsx, whose badges
// come from the API; no fake counts here.

export const SUPER_ADMIN_NAV_GROUPS = [
  {
    id: 'workspace',
    label: 'WORKSPACE',
    items: [
      { id: 'dashboard', label: 'Dashboard' },
      { id: 'partner-approvals', label: 'Partner Approvals' },
      { id: 'second-approvals', label: 'Second-person Approvals' },
      { id: 'change-requests', label: 'Change Requests' },
      { id: 'rms', label: 'Relationship Managers' },
      { id: 'partners', label: 'Partners' },
      { id: 'properties', label: 'Properties' },
    ],
  },
  {
    id: 'operations',
    label: 'OPERATIONS',
    items: [
      { id: 'bookings', label: 'Bookings' },
      { id: 'commission', label: 'Commission' },
      { id: 'promotions', label: 'Coupons & Campaigns' },
      { id: 'loyalty', label: 'Points & Gift Cards' },
      { id: 'events', label: 'Regional Free Cancellation' },
      { id: 'reviews-moderation', label: 'Reviews Moderation' },
    ],
  },
  {
    id: 'platform',
    label: 'PLATFORM & CONTENT',
    items: [
      { id: 'masters', label: 'Masters' },
      { id: 'content', label: 'Site Content' },
      { id: 'settings', label: 'Settings, Fees & Tax' },
    ],
  },
];
