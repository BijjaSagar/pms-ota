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
      { id: 'payouts-finance', label: 'Payouts & Finance' },
      { id: 'reviews-moderation', label: 'Reviews Moderation' },
      { id: 'support-tickets', label: 'Support Tickets' },
      { id: 'settings', label: 'Settings' },
    ],
  },
];
