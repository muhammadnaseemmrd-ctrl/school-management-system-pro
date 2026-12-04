// What "today" means for a school.
//
// The server almost always runs on UTC, but a school's day is its own. For a school at
// UTC+5, every evening from 19:00 local the UTC date is still yesterday, so a UTC "today"
// rejects today's attendance as a future day, refuses today's cover as a past date, and
// leaves a roll call that was taken looking un-taken. Attendance and Teacher Today already
// read the school clock; this is the same answer for everything else that says "today".
const School = require('../models/School');
const { nowInTz } = require('./time');

const tzCache = new Map();          // schoolId -> { tz, at } — a school's timezone changes about never
const TTL = 5 * 60 * 1000;

const zoneOf = async (schoolId) => {
  const key = String(schoolId || '');
  const hit = tzCache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.tz;
  let tz = process.env.DEFAULT_TIMEZONE || 'UTC';
  try {
    const school = key ? await School.findById(key).select('timezone') : null;
    tz = school?.timezone || tz;
  } catch (e) { /* no school, no connection: fall back to the default zone */ }
  tzCache.set(key, { tz, at: Date.now() });
  return tz;
};

// YYYY-MM-DD in the school's own zone.
const today = async (schoolId) => nowInTz(await zoneOf(schoolId)).dateKey;

// The school's local day of an instant, for comparing a stored timestamp against a day key.
const dayOf = async (schoolId, at) => nowInTz(await zoneOf(schoolId), at).dateKey;

// Minutes since local midnight, for cutoffs.
const minutesNow = async (schoolId) => nowInTz(await zoneOf(schoolId)).minutes;

const forget = (schoolId) => tzCache.delete(String(schoolId || ''));

module.exports = { today, dayOf, minutesNow, zoneOf, forget };
