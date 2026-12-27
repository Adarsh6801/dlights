export const countDays = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
export const countDaysLabel = (from, to) => { const n = countDays(from, to); return `${n} ${n === 1 ? 'day' : 'days'}`; };
