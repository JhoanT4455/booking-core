import test from 'node:test';
import assert from 'node:assert/strict';
import { createCalendar, toMinutes } from '../src/booking.js';

const MONDAY = '2027-01-11';
const make = () => createCalendar({
  resources: ['Court 1', 'Court 2'],
  hours: { 1: ['08:00', '12:00'], 2: ['08:00', '12:30'] },
  closed: ['2027-01-18'],
});
const ask = (over = {}) => ({ resource: 'Court 1', date: MONDAY, time: '09:00', customer: 'ana', now: 0, ...over });

test('shows every free slot of an open day', () => {
  assert.deepEqual(make().free('Court 1', MONDAY, 0), ['08:00', '09:00', '10:00', '11:00']);
});
test('does not offer a slot that ends after closing time', () => {
  assert.equal(make().free('Court 1', '2027-01-12', 0).at(-1), '11:00');
});
test('closed weekdays and holidays have no slots', () => {
  assert.deepEqual(make().free('Court 1', '2027-01-17', 0), []);
  assert.deepEqual(make().free('Court 1', '2027-01-18', 0), []);
});
test('two customers cannot have the same slot, but another court is free', () => {
  const c = make();
  assert.equal(c.hold(ask()).ok, true);
  assert.equal(c.hold(ask({ customer: 'luis' })).reason, 'taken');
  assert.equal(c.hold(ask({ customer: 'luis', resource: 'Court 2' })).ok, true);
});
test('bookings can touch', () => {
  const c = make();
  c.hold(ask());
  assert.equal(c.hold(ask({ time: '10:00' })).ok, true);
});
test('a hold without a yes opens the slot again', () => {
  const c = make();
  const { id } = c.hold(ask());
  const later = 10 * 60_000;
  assert.ok(c.free('Court 1', MONDAY, later).includes('09:00'));
  assert.equal(c.confirm(id, 'ana', later).reason, 'expired');
});
test('the same yes twice is one booking', () => {
  const c = make();
  const { id } = c.hold(ask());
  assert.equal(c.confirm(id, 'ana', 1).ok, true);
  assert.equal(c.confirm(id, 'ana', 99 * 60_000).ok, true);
  assert.equal(c.reminders(MONDAY).length, 1);
});
test('nobody can confirm or cancel the booking of another customer', () => {
  const c = make();
  const { id } = c.hold(ask());
  assert.equal(c.confirm(id, 'luis', 1).reason, 'not-found');
  assert.equal(c.cancel(id, 'luis').reason, 'not-found');
});
test('a cancelled slot is free and gets no reminder', () => {
  const c = make();
  const { id } = c.hold(ask());
  c.confirm(id, 'ana', 1);
  c.cancel(id, 'ana');
  assert.ok(c.free('Court 1', MONDAY, 2).includes('09:00'));
  assert.deepEqual(c.reminders(MONDAY), []);
});
test('a reminder is given once', () => {
  const c = make();
  c.confirm(c.hold(ask()).id, 'ana', 1);
  assert.deepEqual(c.reminders(MONDAY), [{ id: 1, customer: 'ana', resource: 'Court 1', time: '09:00' }]);
  assert.deepEqual(c.reminders(MONDAY), []);
});
test('invented times, dates and courts are refused', () => {
  const c = make();
  assert.equal(c.hold(ask({ time: '09:30' })).reason, 'not-a-slot');
  assert.equal(c.hold(ask({ time: '07:00' })).reason, 'outside-hours');
  assert.equal(c.hold(ask({ resource: 'Court 9' })).reason, 'unknown-resource');
  assert.throws(() => c.hold(ask({ date: '2027-02-30' })), /Not a date/);
  assert.throws(() => toMinutes('25:00'), /Not a time/);
});
