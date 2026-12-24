// All members use the same reporting day, regardless of device timezone.
// One pair of yes/no flags per day. No browsing history or exact times.
const DAY = 86400000;
const indiaOffset = 330 * 60000;
const dayNumber = now => Math.floor((now + indiaOffset) / DAY);
const label = day => new Date(day * DAY).toISOString().slice(0,10);
const SIGNED_IN = 1, USED = 2;
const period = 30;

export function sharing(row) {
 return row?.status === 'approved' && row.usage?.enabled === true;
}

export function chooseSharing(row, enabled, now = Date.now()) {
 if (enabled ? sharing(row) : row.usage === false) return false;
 if (enabled) row.usage = {enabled:true, since:dayNumber(now), days:{}, run:0, loginRun:0};
 else row.usage = false;
 return true;
}

// Limit even a stale or malformed register to known flags within the window.
function recent(record, today) {
 const since = Number.isSafeInteger(record.since) ? Math.max(today-period+1, Math.min(today,record.since)) : today;
 const days = {};
 let lastUse = -1, lastSignIn = -1;
 for (let d=since; d<=today; d++) {
  const value = record.days?.[d];
  if (![1,2,3].includes(value)) continue;
  days[d] = value;
  if (value & USED) lastUse = d;
  if (value & SIGNED_IN) lastSignIn = d;
 }
 const current = (last,n) => last >= today-1 && Number.isSafeInteger(n) && n>0 ? n : 0;
 return {since,days,lastUse,lastSignIn,run:current(lastUse,record.run),loginRun:current(lastSignIn,record.loginRun)};
}

// Called only after an approved password login or a foreground member action.
// Repeated events from different devices cause no further Drive write.
export function recordDay(row, kind, now = Date.now()) {
 if (!sharing(row)) return false;
 const bit = kind === 'login' ? SIGNED_IN : kind === 'active' ? USED : 0;
 if (!bit) return false;
 const today = dayNumber(now);
 const {since,days,lastUse,lastSignIn,run,loginRun} = recent(row.usage,today);
 if (days[today] & bit) return false;
 days[today] = (days[today] || 0) | bit;
 row.usage = {enabled:true,since,days,
  run:bit===USED ? (lastUse===today-1 ? run+1 : 1) : run,
  loginRun:bit===SIGNED_IN ? (lastSignIn===today-1 ? loginRun+1 : 1) : loginRun};
 return true;
}

export function usageSummary(row, now = Date.now()) {
 if (!sharing(row)) return null;
 const today = dayNumber(now);
 const {since,days,lastUse,lastSignIn,run,loginRun} = recent(row.usage,today);
 let active7=0, active30=0, login7=0, login30=0;
 const week=[];
 for (let d=today-period+1; d<=today; d++) {
  const signed = Boolean(days[d] & SIGNED_IN), used = Boolean(days[d] & USED);
  if (signed) login30++;
  if (used) active30++;
  if (d < today-6) continue;
  if (signed) login7++;
  if (used) active7++;
  week.push({date:label(d), covered:d>=since, signed, used});
 }
 return {week,active7,active30,login7,login30,streak:run,loginStreak:loginRun,
  coveredDays:today-since+1,lastActive:lastUse<0?null:label(lastUse),lastLogin:lastSignIn<0?null:label(lastSignIn)};
}
