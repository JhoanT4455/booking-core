// Times are minutes after midnight in the local time of the business.
export const toMinutes = (text) => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(text);
  if (!match) throw new Error(`Not a time: ${text}`);
  return Number(match[1]) * 60 + Number(match[2]);
};
export const toText = (minutes) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

const weekday = (date) => {
  const day = new Date(`${date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== date) {
    throw new Error(`Not a date: ${date}`);
  }
  return day.getUTCDay();
};

// Two bookings may touch (10:00-11:00 and 11:00-12:00) but never overlap.
const overlap = (a, b) => a.start < b.end && b.start < a.end;

export function createCalendar({ resources, hours, closed = [], minutes = 60, holdMinutes = 10 }) {
  const bookings = [];
  let nextId = 1;

  const active = (now) =>
    bookings.filter((b) => b.status === 'confirmed' || (b.status === 'held' && b.expires > now));

  function check(resource, date, start, now) {
    if (!resources.includes(resource)) return 'unknown-resource';
    const open = hours[weekday(date)];
    if (!open || closed.includes(date)) return 'closed';
    const wanted = { start, end: start + minutes };
    if (wanted.start < toMinutes(open[0]) || wanted.end > toMinutes(open[1])) return 'outside-hours';
    if ((start - toMinutes(open[0])) % minutes) return 'not-a-slot';
    const taken = active(now).some((b) => b.resource === resource && b.date === date && overlap(b, wanted));
    return taken ? 'taken' : null;
  }

  return {
    free(resource, date, now) {
      const open = hours[weekday(date)];
      if (!open) return [];
      const slots = [];
      for (let start = toMinutes(open[0]); start + minutes <= toMinutes(open[1]); start += minutes) {
        if (!check(resource, date, start, now)) slots.push(toText(start));
      }
      return slots;
    },

    // The agent can only hold a slot. It becomes a booking when the customer says yes.
    hold({ resource, date, time, customer, now }) {
      const start = toMinutes(time);
      const reason = check(resource, date, start, now);
      if (reason) return { ok: false, reason };
      const booking = {
        id: nextId++, resource, date, start, end: start + minutes, customer,
        status: 'held', expires: now + holdMinutes * 60_000,
      };
      bookings.push(booking);
      return { ok: true, id: booking.id };
    },

    confirm(id, customer, now) {
      const booking = bookings.find((b) => b.id === id && b.customer === customer);
      if (!booking) return { ok: false, reason: 'not-found' };
      if (booking.status === 'confirmed') return { ok: true, id }; // the same yes can arrive twice
      if (booking.status !== 'held' || booking.expires <= now) return { ok: false, reason: 'expired' };
      booking.status = 'confirmed';
      return { ok: true, id };
    },

    cancel(id, customer) {
      const booking = bookings.find((b) => b.id === id && b.customer === customer);
      if (!booking) return { ok: false, reason: 'not-found' };
      booking.status = 'cancelled';
      return { ok: true, id };
    },

    // One reminder per booking, also when the job runs twice.
    reminders(date) {
      const due = bookings.filter((b) => b.status === 'confirmed' && b.date === date && !b.reminded);
      for (const booking of due) booking.reminded = true;
      return due.map(({ id, customer, resource, start }) => ({ id, customer, resource, time: toText(start) }));
    },
  };
}
