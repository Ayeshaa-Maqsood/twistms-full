/** US states (plus DC): two-letter code -> name. */
export const US_STATES = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California',
  CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia',
  FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois',
  IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana',
  ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota',
  MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada',
  NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York',
  NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon',
  PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota',
  TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia',
  WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
};

const NAME_TO_CODE = Object.fromEntries(
  Object.entries(US_STATES).map(([code, name]) => [name.toLowerCase(), code])
);

/** "TX", "tx" or "Texas" -> "TX"; unknown values -> null */
export function toStateCode(value) {
  const v = String(value || '').trim();
  if (!v) return null;
  if (US_STATES[v.toUpperCase()]) return v.toUpperCase();
  return NAME_TO_CODE[v.toLowerCase()] || null;
}

/** "TX, Colorado, xx" -> { codes: ['TX','CO'], invalid: ['xx'] } */
export function parseStateList(text) {
  const codes = [];
  const invalid = [];
  String(text || '')
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .forEach((part) => {
      const code = toStateCode(part);
      if (!code) invalid.push(part);
      else if (!codes.includes(code)) codes.push(code);
    });
  return { codes, invalid };
}
