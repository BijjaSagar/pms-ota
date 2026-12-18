// Ported from pms-ota/src/data/profile.ts (types removed, logic unchanged).
const genderOptions = ["Male", "Female", "Non-binary", "Prefer not to say"];
const maritalStatusOptions = [
  "Single",
  "Married",
  "Divorced",
  "Widowed",
  "Prefer not to say"
];
const nationalityOptions = [
  "Indian",
  "American",
  "British",
  "Canadian",
  "Australian",
  "French",
  "German",
  "Italian",
  "Spanish",
  "Dutch",
  "Japanese",
  "Singaporean",
  "Emirati",
  "Brazilian",
  "South African",
  "Other"
];
const relationshipOptions = [
  "Spouse",
  "Partner",
  "Parent",
  "Child",
  "Sibling",
  "Friend",
  "Colleague",
  "Other"
];
const mealPreferenceOptions = [
  "No preference",
  "Vegetarian",
  "Vegan",
  "Non-vegetarian",
  "Gluten-free",
  "Halal",
  "Kosher"
];
const documentTypeOptions = [
  "Passport",
  "National ID",
  "Aadhaar",
  "Driver's licence"
];
const countryOptions = [
  { name: "India", code: "+91" },
  { name: "United States", code: "+1" },
  { name: "United Kingdom", code: "+44" },
  { name: "United Arab Emirates", code: "+971" },
  { name: "Singapore", code: "+65" },
  { name: "Australia", code: "+61" },
  { name: "Canada", code: "+1" },
  { name: "France", code: "+33" },
  { name: "Germany", code: "+49" },
  { name: "Italy", code: "+39" },
  { name: "Spain", code: "+34" },
  { name: "Netherlands", code: "+31" },
  { name: "Japan", code: "+81" },
  { name: "Brazil", code: "+55" },
  { name: "South Africa", code: "+27" }
];
export {
  countryOptions,
  documentTypeOptions,
  genderOptions,
  maritalStatusOptions,
  mealPreferenceOptions,
  nationalityOptions,
  relationshipOptions
};
