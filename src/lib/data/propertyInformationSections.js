export const PROPERTY_INFO_NAV_SECTIONS = [
  {
    id: 'basic-information',
    label: 'Basic Information',
    description: 'Name, contact details and location',
  },
  {
    id: 'rooms-rateplans',
    label: 'Rooms & Rateplans',
    description: 'Manage room categories, availability, amenities and the plans guests can book',
  },
  {
    id: 'amenities-restaurants',
    label: 'Amenities & Restaurants',
    description: 'Facilities, services and dining',
  },
  {
    id: 'inclusions-packages',
    label: 'Inclusions & Packages',
    description: 'What guests get with each rate plan, and packages with their own price',
  },
  {
    id: 'photos-videos',
    label: 'Photos & Videos',
    description: 'Cover image, gallery and videos',
  },
  {
    id: 'rules-policies',
    label: 'Rules & Policies',
    description: 'Cancellation terms, stay rules, notices and guest policies, in one place',
  },
  {
    id: 'content-score',
    label: 'Content Score',
    description: 'Listing completeness and next steps',
  },
  {
    id: 'financial-bank-details',
    label: 'Financial & Bank Details',
    description: 'Complete the numbered phases to prepare payouts, tax reporting and compliance records',
  },
  {
    id: 'settings',
    label: 'Settings',
    description: 'Manage channel manager access, property status, alerts and VCC password protection',
  },
];

export const propertyInfoSectionById = (id) => PROPERTY_INFO_NAV_SECTIONS.find((section) => section.id === id) ?? PROPERTY_INFO_NAV_SECTIONS[0];
