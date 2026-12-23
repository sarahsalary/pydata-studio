'use strict';
// Store only aggregate usage counters locally. Never send usage information.
function advance(previous, now) {
    const day = new Date(now).toISOString().slice(0,10);
    const s = { first: now, runs: 0, days: [], prompts: 0, next: 0, stopped: false, ...previous };
    s.runs = Math.min(10, s.runs + 1);
    s.days = [...new Set([...s.days, day])].slice(-3);
    return s;
}
function eligible(s, now) {
    return !s.stopped && s.prompts < 2 && s.runs >= 10 && s.days.length >= 3 && now-s.first >= 7*86400000 && now >= s.next;
}
module.exports = { advance, eligible };
