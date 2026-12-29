# booking-core

[![test](https://github.com/JhoanT4455/booking-core/actions/workflows/test.yml/badge.svg)](https://github.com/JhoanT4455/booking-core/actions/workflows/test.yml)

The calendar rules behind a booking agent. The agent talks. This code decides if a slot is free. JavaScript, no dependencies.

| Problem | Rule |
|---|---|
| Two customers want the same slot | The first hold wins. The second gets `taken` |
| The customer stops answering | The hold ends after 10 minutes and the slot opens again |
| "Yes" arrives twice | One booking |
| The agent invents a time | The slot is refused, with the reason |
| A customer asks about another booking | `not-found` |
| The reminder job runs twice | One reminder |

## Use

```js
import { createCalendar } from './src/booking.js';

const calendar = createCalendar({
  resources: ['Court 1', 'Court 2'],
  hours: { 1: ['08:00', '22:00'] }, // 1 is Monday
  closed: ['2027-01-18'],
});

calendar.free('Court 1', '2027-01-11', Date.now());
const held = calendar.hold({ resource: 'Court 1', date: '2027-01-11', time: '09:00', customer: 'ana', now: Date.now() });
calendar.confirm(held.id, 'ana', Date.now());
```

## Decisions

- **Hold first, confirm later.** A chat takes minutes. Without a hold, the slot can go to another person while the customer answers.
- **The time comes from outside.** `now` is a parameter, so a test does not wait 10 minutes.
- **Reasons are codes.** The agent turns `taken` into a sentence in the language of the customer.

## Limits

- Bookings live in memory. With a database, the overlap rule must also be a constraint there, because two servers can ask at the same time.
- Every booking has the same length.
- A booking cannot pass midnight.
- It does not refuse a slot in the past. The caller knows the local time of the business.
