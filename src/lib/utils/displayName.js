// Partner Hub names are often typed in capitals ("DELUXE ROOM", "ROYAL"). Guest screens show them
// title-cased ("Deluxe Room"); mixed-case names ("iStay Suites") are left exactly as typed.
// Short all-caps words that are real abbreviations (AC, TV, 2BHK) keep their capitals.
const KEEP_UPPER = new Set(['AC', 'TV', 'BHK', '1BHK', '2BHK', '3BHK', '4BHK', 'RK', 'NH', 'MG', 'OYO', 'USA', 'UK', 'II', 'III', 'IV']);

export function displayName(name) {
  const text = String(name ?? '').trim();
  if (!text || text !== text.toUpperCase() || !/[A-Z]{3}/.test(text)) return text;
  return text.toLowerCase().replace(/[a-z0-9]+/g, (word, offset) => {
    const upper = word.toUpperCase();
    if (KEEP_UPPER.has(upper)) return upper;
    const prev = offset > 0 ? text[offset - 1] : ' ';
    return /[\s(/&-]/.test(prev) || offset === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : word;
  });
}
