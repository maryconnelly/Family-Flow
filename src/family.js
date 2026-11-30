import { addDays, fromKey, toKey } from './dates.js';
import { occurrenceDates } from './repeat.js';

// Everyone an event on the hub's own calendar can belong to, with their color (white text reads on all of them).
export const FAMILY = [
  { id: 'mom', name: 'Mom', color: '#2e8b57' }, // green
  { id: 'dad', name: 'Dad', color: '#d9661a' }, // orange
  { id: 'kid1', name: 'Kid 1', color: '#2f6fd0' }, // blue
  { id: 'kid2', name: 'Kid 2', color: '#d6457f' }, // pink
];

export const memberOf = (id) => FAMILY.find((m) => m.id === id);

// Events added on the hub are saved as { id, title, date: 'YYYY-MM-DD', time: 'HH:MM' or '' for all day, days, person,
// repeat, exceptions } (see repeat.js). `days` is how many days each occurrence lasts (1 when missing); a timed event
// that lasts more than one day starts at its time and runs to the end of its last day. This lists each one's dates in [from, to) in the same shape as Google Calendar
// events, so the week and month views can show both.
export function hubCalendarEvents(events = [], from, to) {
  return events.flatMap((e) => {
    const member = memberOf(e.person);
    const days = Math.max(1, e.days || 1);
    // Start looking earlier so an event that began before `from` still shows on the days it runs into.
    const lookFrom = days > 1 ? toKey(addDays(fromKey(from), 1 - days)) : from;
    return occurrenceDates(e, lookFrom, to).map((date) => {
      const start = e.time ? new Date(`${date}T${e.time}`) : fromKey(date);
      return {
        id: `hub:${e.id}:${date}`,
        hubId: e.id,
        date,
        repeats: Boolean(e.repeat),
        title: e.title || '(No title)',
        allDay: !e.time,
        start,
        end: e.time && days === 1 ? new Date(start.getTime() + 60 * 60 * 1000) : addDays(fromKey(date), days),
        color: member?.color,
        textColor: '#ffffff',
        calendar: member?.name ?? 'Family',
      };
    });
  });
}
