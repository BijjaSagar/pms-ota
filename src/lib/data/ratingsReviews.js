// Filter options and copy for Partner Hub > Ratings & Reviews. Reviews themselves come from
// GET /partner/properties/:id/reviews (lib/api/reviews.js).
export const ratingTone = (value) => {
  if (value >= 4.5) return 'excellent';
  if (value >= 3.5) return 'very-good';
  if (value >= 2.5) return 'average';
  if (value >= 2) return 'poor';
  return 'bad';
};

export const RATING_OPTIONS = [
  { value: 'all', label: 'All ratings' },
  { value: '5', label: '5 stars' },
  { value: '4', label: '4 stars' },
  { value: '3', label: '3 stars' },
  { value: '2', label: '2 stars' },
  { value: '1', label: '1 star' },
];

export const REPLY_OPTIONS = [
  { value: 'all', label: 'All replies' },
  { value: 'replied', label: 'Replied' },
  { value: 'unreplied', label: 'Unreplied' },
];

export const GUEST_TYPE_OPTIONS = ['All guest types', 'Couple', 'Group', 'Family', 'Solo', 'Business'];

export const INITIAL_REVIEW_FILTERS = {
  postedOn: 'all',
  rating: 'all',
  brand: 'all',
  reply: 'all',
  guestType: 'All guest types',
  roomName: 'All rooms',
};

export const REVIEW_INFO_POINTS = [
  'Ratings come from guests who completed a stay booked on TriponX.',
  'The overall score is the average of those guest ratings.',
  'Rating distribution groups scores into Excellent, Very Good, Average, Poor and Bad bands.',
  'Your reply is shown with the guest’s review on your TriponX hotel page.',
];
