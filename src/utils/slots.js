/**
 * Generates 1-hour time slots between openTime (e.g. "06:00") and closeTime (e.g. "23:00").
 */
export function generateHourlySlots(openTime = '06:00', closeTime = '23:00') {
  const startHour = parseInt(openTime.split(':')[0], 10);
  const endHour = parseInt(closeTime.split(':')[0], 10);

  if (Number.isNaN(startHour) || Number.isNaN(endHour) || endHour <= startHour) {
    return [];
  }

  const slots = [];
  for (let hour = startHour; hour < endHour; hour += 1) {
    const from = `${String(hour).padStart(2, '0')}:00`;
    const to = `${String(hour + 1).padStart(2, '0')}:00`;
    slots.push(`${from}-${to}`);
  }
  return slots;
}

/**
 * Checks whether a YYYY-MM-DD date string is today or in the future (UTC date comparison).
 */
export function isValidFutureOrTodayDate(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;

  const [year, month, day] = dateStr.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return false;
  }

  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return parsed >= todayUtc;
}
