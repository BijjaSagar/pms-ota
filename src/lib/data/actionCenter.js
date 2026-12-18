// Partner Hub > Action Center. Tasks are worked out live (components/partner/ActionCenter.jsx) from the
// property's content score (GET …/information/content-score) and today's bookings (GET …/bookings);
// only the explanatory copy lives here.
export const ACTION_FAQS = [
  {
    id: 'what-is',
    question: 'What is the Action Center?',
    paragraphs: ['A list of things to fix or do for the property you last opened, worked out from your live TriponX data.'],
    points: [],
  },
  {
    id: 'how-works',
    question: 'How does the Action Center work?',
    paragraphs: [
      'Each time you open it or click Refresh, it reads your property’s content score and today’s bookings and lists:',
    ],
    points: [
      'Listing details that are missing or incomplete (photos, amenities, property details, policies).',
      'Guests due to check in or check out today.',
      'Bookings still waiting for payment.',
    ],
    note: 'Priority follows how much a gap costs your content score: bigger gaps are marked High.',
  },
  {
    id: 'act-on-all',
    question: 'Do I need to act upon all the tasks?',
    paragraphs: [
      'Completing every task keeps your listing complete and your guests looked after. Start with the High priority ones.',
    ],
    points: [],
  },
  {
    id: 'status-refresh',
    question: 'When does a task disappear?',
    paragraphs: ['As soon as the underlying data changes: click Refresh after you fix something and the task is re-checked.'],
    points: [],
  },
];
