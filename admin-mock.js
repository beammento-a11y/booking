/* Admin → Mock Tests. Loaded AFTER admin-rentals.js. The admin adds mock test TIME SLOTS (with seats, like the exam), students request a slot from exam.html,
   and here the admin approves / rejects, sends the WhatsApp message and edits the instructions, terms and WhatsApp texts. Uses the "Registrations" permission. */
var mkBookings = [], mkSlots = [], mkCfg = {}, mkTab = 'pending', mkFirst = true, mkLastDate = '', mkAvail = {}, mkAvailReady = false, mkBkReady = false;
NAV.splice(NAV.findIndex(n => n.id === 'registrations') + 1, 0, { id: 'mock', icon: '📝', label: 'Mock Tests', perm: 'bookings' });

const MK_DEF = {
  enabled: true, maxDays: 60, freeOn: true, openTime: '09:00', closeTime: '18:00', duration: 60, price: 0,
  intro: 'Practise a one-to-one mock test at a time that suits you. Pick a date, choose a time slot and send your request. We will confirm it on WhatsApp.',
  instructions: 'Choose a date, then one of the time slots shown.\nYour request is only a request – it is confirmed when the admin approves it.\nAfter approval we will message you on WhatsApp.\nYou can see the approval on this page under “My Mock Test Requests”.',
  terms: 'Arrive (or log in) 15 minutes before your approved time.\nA mock test cannot be moved to another time on the same day.\nIf you cannot come, cancel your request or message us on WhatsApp early.\nThe admin may reject a request if needed.',
  waApproved: 'Hello {name}, your mock test request is APPROVED ✅\n\n📅 Date: {date}\n⏰ Time: {time}\n🔖 Code: {code}\n\n{note}\n\n– MentoBeam | Yes For PTE',
  waExtras: 'Please arrive 15 minutes early and bring a headset.',
  waRejected: 'Hello {name}, sorry – we could not approve your mock test request for {date} at {time}.\n{reason}\nYou are welcome to send a new request for another time.\n\n– MentoBeam | Yes For PTE'
};
const mkC = () => Object.assign({}, MK_DEF, mkCfg);
const mkMin = t => { const [h, m] = String(t || '0:0').split(':').map(Number); return h * 60 + m; };
const mkFill = (tpl, v) => String(tpl || '').replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? v[k] : m)).replace(/\n{3,}/g, '\n\n').trim();
const mkVars = (b, extra) => Object.assign({ name: b.name, date: fmtDate(b.date), time: fmtTime(b.time) + ' – ' + fmtTime(b.endTime), code: b.id, note: b.approvedNote || '', reason: '' }, extra || {});
const mkGet = id => mkBookings.find(x => x.id === id);
const mkSlotOf = id => mkSlots.find(x => x.id === id);
const mkActive = s => mkBookings.filter(b => b.slotId === s.id && ['pending', 'approved'].includes(b.status));

const MK_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];   // 0 = Sunday … 6 = Saturday (same as JS getDay)
const mkDaysOf = k => { const a = (mkC().dailyDays || {})[k]; return Array.isArray(a) && a.length ? a.filter(n => n >= 0 && n <= 6) : [0, 1, 2, 3, 4, 5, 6]; };   // no list saved = every day
const mkDaysLabel = a => a.length === 7 ? 'Every day' : ([1, 2, 3, 4, 5].every(n => a.includes(n)) && a.length === 5 ? 'Mon – Fri' : [1, 2, 3, 4, 5, 6, 0].filter(n => a.includes(n)).map(n => MK_DAYS[n]).join(', '));
const mkDaysBoxes = (id, sel) => `<div id="${id}" style="display:flex;gap:6px;flex-wrap:wrap">${[1, 2, 3, 4, 5, 6, 0].map(n => `<label style="display:inline-flex;align-items:center;gap:5px;padding:7px 11px;border:1.5px solid #d5dbe6;border-radius:10px;cursor:pointer;font-weight:700;font-size:13px"><input type="checkbox" value="${n}" ${sel.includes(n) ? 'checked' : ''} style="width:auto;margin:0"/>${MK_DAYS[n]}</label>`).join('')}</div>`;
const mkHmStr = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const MK_DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const mkValidR = r => /^\d{2}:\d{2}-\d{2}:\d{2}$/.test(r);
const mkOwnRanges = (c, d) => { const a = (c.freeDayRanges || {})[d]; return (Array.isArray(a) ? a : []).filter(mkValidR).sort(); };   // ranges added for ONE day of the week (0 = Sunday)
const mkGlobalRanges = c => (Array.isArray(c.freeRanges) ? c.freeRanges : []).filter(mkValidR).sort();                                   // older single list that applied to every day
const mkDayRanges = (c, d) => { const o = mkOwnRanges(c, d); return o.length ? o : mkGlobalRanges(c); };                                   // what a weekday really uses ([] = the default open / close times)
const mkEnv = (map, g) => { const all = (g || []).slice(); Object.keys(map || {}).forEach(k => (Array.isArray(map[k]) ? map[k] : []).forEach(r => { if (mkValidR(r)) all.push(r); })); return all.length ? { openTime: all.map(r => r.slice(0, 5)).sort()[0], closeTime: all.map(r => r.slice(6)).sort().pop() } : {}; };   // outer edges of every range, so the booking rules accept them all
function mkRangePreview(c, d, limit = 4) {   // the start times students see on that weekday (same rule as the student page: every 30 min, the mock test must finish by the end of the range)
  const rr = mkDayRanges(c, d), rg = rr.length ? rr.map(r => [mkMin(r.slice(0, 5)), mkMin(r.slice(6))]) : [[mkMin(c.openTime || '09:00'), mkMin(c.closeTime || '18:00')]];
  const dur = c.duration || 60, seen = {}, out = [];
  rg.forEach(([o, cl]) => { for (let m = o; m + dur <= cl; m += 30) if (!seen[m]) { seen[m] = 1; out.push(m); } });
  out.sort((x, y) => x - y);
  const t = out.map(m => fmtTime(mkHmStr(m)));
  return t.length ? t.length + ' times: ' + t.slice(0, limit).join(' · ') + (t.length > limit ? ' · …' : '') : 'No time fits – make the range longer or the mock test shorter.';
}
const mkDailyId = b => b.date + '_' + String(b.time).replace(':', '') + '-' + String(b.endTime).replace(':', '');   // seat counter of a daily slot on one date
/* change a booking's status and (if it held a seat) give the seat back – in ONE transaction, so the seat count never drifts */
async function mkSetStatus(b, upd, release) {
  await db.runTransaction(async tx => {
    const bref = db.collection('mockBookings').doc(b.id), sref = b.slotId ? db.collection('mockSlots').doc(b.slotId) : null;
    const ss = (release && sref) ? await tx.get(sref) : null;
    const cref = (release && b.dailySeat) ? db.collection('mockDaily').doc(mkDailyId(b)) : null, cs = cref ? await tx.get(cref) : null;
    tx.update(bref, upd);
    if (ss && ss.exists) tx.update(sref, { booked: Math.max(0, (ss.data().booked || 0) - 1) });
    if (cs && cs.exists) tx.update(cref, { booked: Math.max(0, (Number(cs.data().booked) || 0) - 1) });
  });
  Object.assign(b, upd);
}

/* ---------- live data ---------- */
const _mkSubscribe = window.subscribe;
window.subscribe = function () {
  _mkSubscribe();
  if (!can('bookings')) return;
  const bad = e => toast('Mock tests: ' + errMsg(e), 'err');
  unsubs.push(db.collection('settings').doc('mock').onSnapshot(s => { mkCfg = s.exists ? s.data() : {}; refresh(); }, bad));
  unsubs.push(db.collection('mockSlots').onSnapshot(s => { mkSlots = s.docs.map(d => ({ id: d.id, ...d.data() })); refresh(); }, bad));
  unsubs.push(db.collection('mockBookings').onSnapshot(s => {
    if (!mkFirst) s.docChanges().forEach(c => { if (c.type === 'added' && c.doc.data().status === 'pending') { toast('📝 New mock test request from ' + c.doc.data().name, 'ok'); notifyNew('New mock test request', c.doc.data().name + ' – ' + fmtDate(c.doc.data().date, true)); } });
    mkFirst = false; mkBookings = s.docs.map(d => ({ id: d.id, ...d.data() })); mkBkReady = true; refresh(); mkSyncAvail(); mkSheetKick();
  }, bad));
  /* public copy of the APPROVED mock test times (no names / codes) – students use it to hide taken times on dates without time slots */
  unsubs.push(db.collection('mockAvail').onSnapshot(s => { mkAvail = {}; s.docs.forEach(d => { mkAvail[d.id] = d.data().iv || {}; }); mkAvailReady = true; mkSyncAvail(); }, () => { /* not allowed / offline */ }));
};
/* keeps mockAvail equal to the approved mock tests (from today on). Runs after every change, so approving / cancelling / rejecting / deleting always updates it. */
function mkSyncAvail() {
  if (!mkAvailReady || !mkBkReady || !can('bookings')) return;
  const today = todayStr(), want = {};
  mkBookings.forEach(b => { if (b.status === 'approved' && b.date >= today && b.time && b.endTime) { const w = want[b.date] = want[b.date] || {}, k = b.time.replace(':', '') + '-' + b.endTime.replace(':', ''); w[k] = (w[k] || 0) + 1; } });
  new Set([...Object.keys(want), ...Object.keys(mkAvail).filter(d => d >= today)]).forEach(d => {
    const have = mkAvail[d] || {}, w = want[d] || {}, hk = Object.keys(have).filter(k => have[k] > 0);
    if (hk.length === Object.keys(w).length && Object.keys(w).every(k => have[k] === w[k])) return;
    db.collection('mockAvail').doc(d).set({ iv: w }).catch(() => { /* ignore – tried again after the next change */ });
  });
}
const _mkStop = window.stopApp;
window.stopApp = function () { mkBookings = []; mkSlots = []; mkCfg = {}; mkFirst = true; mkAvail = {}; mkAvailReady = false; mkBkReady = false; _mkStop(); };

/* ---------- the page ---------- */
views.mock = {
  render() { this.paint(); },
  refresh() {
    const ae = document.activeElement; if (ae && view.contains(ae) && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName)) return;
    this.paint();
  },
  paint() {
    if (current !== 'mock') return;
    const n = st => mkBookings.filter(b => st.includes(b.status)).length, pend = n(['pending']);
    const tabs = [['pending', 'Requests' + (pend ? ' (' + pend + ' new)' : '')], ['approved', 'Approved (' + n(['approved']) + ')'], ['closed', 'Rejected / cancelled'], ['slots', 'Time slots & seats'], ['settings', 'Instructions, terms & WhatsApp']];
    view.innerHTML = `<div class="tabs">${tabs.map(([k, t]) => `<button class="tab ${mkTab === k ? 'on' : ''}" data-act="mkTab" data-t="${k}">${t}</button>`).join('')}</div><div id="mkBody"></div>`;
    $('#mkBody').innerHTML = mkTab === 'settings' ? mkSettingsHTML() : mkTab === 'slots' ? mkSlotsHTML() : mkListHTML();
  }
};
function mkBadge(b) {
  return b.status === 'approved' ? '<span class="badge b-ok">Approved</span>' : b.status === 'pending' ? '<span class="badge b-warn">Waiting</span>'
    : b.status === 'rejected' ? '<span class="badge b-red">Rejected</span>' : '<span class="badge b-gray">Cancelled' + (b.cancelledBy === 'admin' ? ' by admin' : '') + '</span>';
}
function mkListHTML() {
  const f = mkTab === 'pending' ? ['pending'] : mkTab === 'approved' ? ['approved'] : ['rejected', 'cancelled'];
  const list = mkBookings.filter(b => f.includes(b.status)).sort((a, b) => mkTab === 'pending' ? (a.createdAt || 0) - (b.createdAt || 0) : (b.date + b.time).localeCompare(a.date + a.time));
  if (!list.length) return `<div class="card box"><div class="empty">${mkTab === 'pending' ? 'No new mock test requests.' : 'Nothing here yet.'}</div></div>`;
  return list.map(b => {
    const acts = [];
    if (b.status === 'pending') acts.push(`<button class="btn btn-primary btn-sm" data-act="mkApprove" data-id="${b.id}">✔ Approve</button><button class="btn btn-danger btn-sm" data-act="mkReject" data-id="${b.id}">✖ Reject</button>`);
    if (b.status === 'approved') acts.push(`<button class="btn btn-primary btn-sm" data-act="mkWa" data-id="${b.id}">💬 WhatsApp</button><button class="btn btn-ghost btn-sm" data-act="mkCancel" data-id="${b.id}">Cancel</button>`);
    if (b.status === 'rejected') acts.push(`<button class="btn btn-ghost btn-sm" data-act="mkWa" data-id="${b.id}">💬 WhatsApp</button>`);
    acts.push(`<button class="btn btn-ghost btn-sm" data-act="mkDel" data-id="${b.id}">🗑</button>`);
    return `<div class="card box"><div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:flex-start">
      <div><h3 style="margin:0">${esc(b.name)} ${mkBadge(b)}${b.status === 'approved' ? ' ' + attBadge(b.attended) : ''}</h3>
        <div style="margin-top:6px"><b>📅 ${fmtDate(b.date)}</b> · ⏰ ${fmtTime(b.time)} – ${fmtTime(b.endTime)}</div>
        <div class="muted" style="font-size:13px;margin-top:4px">📞 ${esc(b.phone)} · ✉️ ${esc(b.email)} · Fee: ${b.price > 0 ? rs(b.price) : 'not set'}<br>Requested ${b.createdAt ? new Date(b.createdAt).toLocaleString('en-GB') : ''} · Code <span style="font-family:monospace">${b.id}</span></div>
        ${b.notes ? `<div style="margin-top:6px;font-size:13.5px">💬 ${esc(b.notes)}</div>` : ''}
        ${b.approvedNote ? `<div class="help" style="margin-top:6px;white-space:pre-wrap">Note sent: ${esc(b.approvedNote)}</div>` : ''}
        ${b.rejectReason ? `<div class="help" style="margin-top:6px">Reason: ${esc(b.rejectReason)}</div>` : ''}
        ${b.status === 'approved' ? `<div class="att-btns" style="margin-top:8px"><button class="ab p ${b.attended === true ? 'on' : ''}" data-act="mkAtt" data-id="${b.id}" data-val="p">Present</button><button class="ab a ${b.attended === false ? 'on' : ''}" data-act="mkAtt" data-id="${b.id}" data-val="a">Absent</button></div>` : ''}</div>
      <div class="acts" style="flex-wrap:wrap">${acts.join('')}</div></div></div>`;
  }).join('');
}

/* ---------- time slots & seats ---------- */
function mkSlotsHTML() {
  const today = todayStr(), up = mkSlots.filter(s => s.date >= today).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)), past = mkSlots.length - up.length;
  const byDate = {}; up.forEach(s => (byDate[s.date] = byDate[s.date] || []).push(s));
  const dailyKeys = Object.keys(mkC().daily || {}).filter(k => /^\d{4}-\d{4}$/.test(k) && mkC().daily[k]).sort();
  return `<div class="card box"><h3>Add a mock test time slot</h3>
    <p class="help" style="margin-bottom:10px"><b>Time slots are optional.</b> On a date that has slots, students can only pick those slots. On a date with NO slots, students see the available times of the system (set in “Instructions, terms &amp; WhatsApp”), without the times of approved mock tests and simulation exams. Add as many slots as you need for a date (press “Add slot” again for the next one). Seats are optional too – leave empty for unlimited seats. A seat is held as soon as a student sends a request and is given back if the request is rejected or cancelled.</p>
    <div class="fr"><div class="field"><label>Date <span class="muted" style="font-weight:500">(empty = repeating slot)</span></label><input id="msDate" type="date" min="${today}" value="${esc(mkLastDate)}"/></div>
      <div class="field"><label>Start time</label><input id="msStart" type="time"/></div>
      <div class="field"><label>End time</label><input id="msEnd" type="time"/></div>
      <div class="field"><label>Seats (optional · per day for daily slots)</label><input id="msCap" type="number" min="1" placeholder="No limit"/></div>
      <div class="field" style="flex-basis:100%"><label>Repeat on <span class="muted" style="font-weight:500">(only used when the Date is empty – tick the days of the week)</span></label>${mkDaysBoxes('msDays', [0, 1, 2, 3, 4, 5, 6])}</div>
      <button class="btn btn-primary" data-act="mkSlotAdd">＋ Add slot</button></div></div>
    <div class="card box"><h3>🕒 Time ranges for the days NOT ticked in “Repeat on”</h3>
    <p class="help" style="margin-bottom:10px">Every day of the week can have its <b>own time range(s)</b>. On a date that has no slot of its own and where no repeating slot is ticked for that day of the week, students see a list of start times <b>inside the range(s) of that weekday</b> (approved mock tests and simulation exams are left out). A weekday with no range here uses the default ${fmtTime(mkC().openTime || '09:00')} – ${fmtTime(mkC().closeTime || '18:00')}.</p>
    <div class="tw" style="margin-bottom:12px"><table><thead><tr><th>Day</th><th>Time range(s)</th><th>Times students see</th></tr></thead><tbody>
    ${(() => {
      const c = mkC(), chip = (r, d, del) => `<span style="display:inline-flex;align-items:center;gap:6px;background:#eef3fb;border-radius:999px;padding:4px ${del ? 6 : 12}px 4px 12px;font-weight:700;font-size:12.5px;margin:2px">${fmtTime(r.slice(0, 5))} – ${fmtTime(r.slice(6))}${del ? `<button data-act="mkRangeDel" data-d="${d}" data-r="${r}" title="Delete" style="border:none;background:#fdecee;color:#c0001a;border-radius:50%;width:20px;height:20px;cursor:pointer;line-height:1;font-weight:800">✕</button>` : ''}</span>`;
      const rows = MK_DAY_ORDER.map(d => {
        const own = mkOwnRanges(c, d), glob = mkGlobalRanges(c), rep = Object.keys(c.daily || {}).some(k => mkDaysOf(k).includes(d));
        return `<tr><td><b>${MK_DAYS[d]}</b>${rep ? '<div class="muted" style="font-size:11px">has a repeating slot – that is shown instead</div>' : ''}</td><td>${own.length ? own.map(r => chip(r, d, true)).join('') : (glob.length ? glob.map(r => chip(r, d, false)).join('') : '<span class="muted">Default</span>')}</td><td class="muted" style="font-size:12.5px">${esc(mkRangePreview(c, d))}</td></tr>`;
      }).join('');
      const g = mkGlobalRanges(c);
      return rows + (g.length ? `<tr><td><b>All other days</b><div class="muted" style="font-size:11px">older range – used by a day with no range of its own</div></td><td>${g.map(r => chip(r, '*', true)).join('')}</td><td></td></tr>` : '');
    })()}
    </tbody></table></div>
    <div class="field" style="margin-bottom:10px"><label>Add a time range for these days</label>${mkDaysBoxes('mrDays', [])}</div>
    <div class="fr"><div class="field"><label>Range – from</label><input id="mrFrom" type="time"/></div>
      <div class="field"><label>Range – until</label><input id="mrTo" type="time"/></div>
      <button class="btn btn-primary" data-act="mkRangeAdd">＋ Add time range</button></div>
    <div class="row2" style="margin-top:14px"><div class="field"><label>On those days</label><select id="mfOn"><option value="1" ${mkC().freeOn !== false ? 'selected' : ''}>Show a list of times (inside the ranges)</option><option value="0" ${mkC().freeOn === false ? 'selected' : ''}>Students can only use the time slots I add</option></select></div>
      <div class="field"><label>Mock test length in minutes</label><input id="mfDur" type="number" min="15" max="480" value="${mkC().duration || 60}"/></div></div>
    <button class="btn btn-ghost" data-act="mkRangeSave" style="margin-top:6px">💾 Save these two options</button></div>
    <div class="card box"><h3>🔁 Daily repeating time slots</h3>
    <p class="help" style="margin-bottom:10px">These times repeat automatically on the <b>days of the week you tick</b> – no date needed. To add one, leave the <b>Date empty</b> in the form above, tick the days and enter the start and end time. On the days that are not ticked (and on days with no repeating slot at all) the system runs as normal – the available times of the system. They are hidden on a day when a simulation exam uses that time, and times already past or already approved are hidden too. A date that has its own slot below shows only that date's own slots.</p>
    ${dailyKeys.length ? `<div class="tw" style="margin-bottom:12px"><table><thead><tr><th>Time</th><th>Repeats on</th><th>Seats / day</th><th></th></tr></thead><tbody>${dailyKeys.map(k => `<tr><td><b>${fmtTime(k.slice(0, 2) + ':' + k.slice(2, 4))} – ${fmtTime(k.slice(5, 7) + ':' + k.slice(7, 9))}</b></td><td>${mkDaysLabel(mkDaysOf(k))}</td><td>${typeof mkC().daily[k] === 'number' ? mkC().daily[k] : 'No limit'}</td><td><div class="acts"><button class="btn btn-ghost btn-sm" data-act="mkDailyEdit" data-k="${k}">Edit</button><button class="btn btn-danger btn-sm" data-act="mkDailyDel" data-k="${k}">Delete</button></div></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted" style="margin-bottom:12px">No daily slots yet.</p>'}
    <div class="row2"><div class="field"><label>On a simulation exam day</label><select id="mdEx"><option value="time" ${mkC().dailyEx !== 'day' ? 'selected' : ''}>Hide only the daily times that overlap an exam</option><option value="day" ${mkC().dailyEx === 'day' ? 'selected' : ''}>Hide ALL daily slots on that day</option></select></div>
      <div class="field"><label></label><button class="btn btn-ghost" data-act="mkDailyExSave" style="margin-top:24px">💾 Save this option</button></div></div></div>

    ${up.length ? Object.keys(byDate).sort().map(d => `<div class="card box"><h3 style="margin:0 0 10px">📅 ${fmtDate(d)}</h3><div class="tw"><table><thead><tr><th>Time</th><th>Seats</th><th>Requests</th><th></th></tr></thead><tbody>${byDate[d].map(s => {
      const act = mkActive(s), pend = act.filter(b => b.status === 'pending').length, apr = act.length - pend, cap = s.capacity == null ? 'No limit' : (s.booked || 0) + ' / ' + s.capacity;
      return `<tr><td><b>${fmtTime(s.time)} – ${fmtTime(s.endTime)}</b></td><td>${cap}${s.capacity != null && (s.booked || 0) >= s.capacity ? ' <span class="badge b-red">Full</span>' : ''}</td><td>${pend ? `<span class="badge b-warn">${pend} waiting</span> ` : ''}${apr ? `<span class="badge b-ok">${apr} approved</span>` : ''}${!pend && !apr ? '<span class="muted">—</span>' : ''}</td>
        <td><div class="acts"><button class="btn btn-ghost btn-sm" data-act="mkSlotEdit" data-id="${s.id}">Edit</button><button class="btn btn-danger btn-sm" data-act="mkSlotDel" data-id="${s.id}">Delete</button></div></td></tr>`;
    }).join('')}</tbody></table></div></div>`).join('') : `<div class="card box"><div class="empty">No upcoming mock test slots. ${mkC().freeOn === false ? 'Add one above – students can only request a mock test in the slots you add.' : 'That is fine – slots are optional. Students will see the available times of the system on every date.'}</div></div>`}
    ${past ? `<p class="muted" style="font-size:12.5px">${past} past slot(s) are hidden.</p>` : ''}`;
}
A.mkSlotAdd = (d, btn) => run(btn, async () => {
  const date = $('#msDate').value, t = $('#msStart').value, e = $('#msEnd').value, capRaw = $('#msCap').value.trim();
  if (!t || !e) throw new Error('Enter the start and end time.');
  const cap = capRaw === '' ? null : Math.round(Number(capRaw)); if (cap !== null && !(cap >= 1)) throw new Error('Seats must be 1 or more (or leave it empty).');
  if (!date) {   // no date = a repeating slot on the ticked days of the week
    const days = [...document.querySelectorAll('#msDays input:checked')].map(i => Number(i.value));
    if (!days.length) throw new Error('Tick at least one day of the week to repeat on.');
    return mkDailyAdd(t, e, cap, days);
  }
   if (mkMin(e) <= mkMin(t)) throw new Error('End time must be after the start time.');
  if (mkSlots.some(s => s.date === date && s.time === t && s.endTime === e)) throw new Error('This slot already exists.');
  await db.collection('mockSlots').add({ date, time: t, endTime: e, capacity: cap, booked: 0, createdAt: Date.now() });
  mkLastDate = date;
  const clash = slots.find(s => s.date === date && mkMin(t) < mkMin(s.endTime || addMinutes(s.time, 120)) && mkMin(e) > mkMin(s.time));
  toast('Slot added' + (clash ? ' – note: it overlaps a simulation exam slot (' + slotLabel(clash) + ')' : ''), clash ? '' : 'ok');
  $('#msStart').value = ''; $('#msEnd').value = '';
});
A.mkSlotEdit = d => {
  const s = mkSlotOf(d.id); if (!s) return; const locked = mkActive(s).length > 0;
  const m = modal(`<h2 class="mh">Edit slot</h2><p class="msub">${fmtDate(s.date)} · ${fmtTime(s.time)} – ${fmtTime(s.endTime)}</p>
    <div class="row2"><div class="field"><label>Start time</label><input id="seS" type="time" value="${s.time}" ${locked ? 'disabled' : ''}/></div><div class="field"><label>End time</label><input id="seE" type="time" value="${s.endTime}" ${locked ? 'disabled' : ''}/></div></div>
    <div class="field"><label>Seats (empty = no limit)</label><input id="seC" type="number" min="1" value="${s.capacity == null ? '' : s.capacity}"/></div>
    ${locked ? '<p class="help">The time cannot be changed because students already have requests on this slot. You can still change the seats.</p>' : ''}
    <div class="err" id="seErr"></div><button class="btn btn-primary btn-block" id="seGo">Save</button>`);
  m.$('#seGo').onclick = () => run(m.$('#seGo'), async () => {
    const t = m.$('#seS').value, e = m.$('#seE').value, raw = m.$('#seC').value.trim(), er = m.$('#seErr'); er.textContent = '';
    if (!t || !e || mkMin(e) <= mkMin(t)) { er.textContent = 'End time must be after the start time.'; return; }
    const cap = raw === '' ? null : Math.round(Number(raw)); if (cap !== null && !(cap >= 1)) { er.textContent = 'Seats must be 1 or more.'; return; }
    if (cap !== null && cap < (s.booked || 0)) { er.textContent = (s.booked || 0) + ' seat(s) are already taken – seats cannot be less than that.'; return; }
    await db.collection('mockSlots').doc(s.id).update({ time: t, endTime: e, capacity: cap }); m.close(); toast('Saved', 'ok');
  });
};
A.mkSlotDel = async d => {
  const s = mkSlotOf(d.id); if (!s) return;
  if (mkActive(s).length) { toast('This slot has requests. Reject or cancel them first, then delete the slot.', 'err'); return; }
  if (!await confirmBox('Delete the slot ' + fmtDate(s.date) + ' · ' + fmtTime(s.time) + ' – ' + fmtTime(s.endTime) + '?', { okText: 'Delete', danger: true, title: 'Delete slot?' })) return;
  run(null, async () => { await db.collection('mockSlots').doc(s.id).delete(); toast('Deleted', 'ok'); });
};

/* ---------- settings ---------- */
function mkSettingsHTML() {
  const c = mkC(), f = (id, label, val, type = 'text') => `<div class="field"><label>${label}</label><input id="${id}" type="${type}" value="${esc(val)}"/></div>`;
  const ta = (id, label, val, help, h = 90) => `<div class="field"><label>${label}</label><textarea id="${id}" style="min-height:${h}px">${esc(val)}</textarea>${help ? `<p class="help">${help}</p>` : ''}</div>`;
  return `<div class="card box"><h3>Mock test settings</h3>
    <div class="row2"><div class="field"><label>Students can book mock tests</label><select id="mkOn"><option value="1" ${c.enabled !== false ? 'selected' : ''}>Yes – button visible</option><option value="0" ${c.enabled === false ? 'selected' : ''}>No – hide the button</option></select></div>
      ${f('mkMax', 'How many days ahead can students book', c.maxDays, 'number')}</div>
    <div class="row2"><div class="field"><label>Dates WITHOUT time slots</label><select id="mkFree"><option value="1" ${c.freeOn !== false ? 'selected' : ''}>Show the available times (system)</option><option value="0" ${c.freeOn === false ? 'selected' : ''}>Students can only use the time slots I add</option></select></div>
      ${f('mkDur', 'Mock test length in minutes (for available times)', c.duration, 'number')}</div>
    <div class="row2">${f('mkPrice', 'Price (Rs)', c.price || 0, 'number')}<div class="field"><label></label><p class="help" style="margin-top:28px">Charged per request. Saved on the request when a student sends it, and counted as income once the student is marked <b>Present</b> (under Approved).</p></div></div>
    <div class="row2">${f('mkOpen', 'Available times start from', c.openTime, 'time')}${f('mkClose', 'Last mock test must finish by', c.closeTime, 'time')}</div>
    <p class="help" style="margin:-4px 0 12px">Used only for dates where you did NOT add time slots. Times of approved mock tests and simulation exams are never shown.</p>
    ${ta('mkIntro', 'Short introduction (top of the form)', c.intro, '', 60)}
    ${ta('mkIns', 'Instructions shown in the form (one per line)', c.instructions, 'Each line becomes one point.', 110)}
    ${ta('mkTerms', 'Terms shown in the form (one per line)', c.terms, 'Students must tick “I agree” before sending a request.', 110)}</div>
    <div class="card box"><h3>WhatsApp messages</h3>
    <p class="help" style="margin-bottom:10px">After you approve (or reject) a request, press the WhatsApp button – WhatsApp opens with this message ready to send. You can change the text before sending. You can use: <b>{name}</b> <b>{date}</b> <b>{time}</b> <b>{code}</b> <b>{note}</b> <b>{reason}</b></p>
    ${ta('mkWaA', 'Message when APPROVED', c.waApproved, '', 170)}
    ${ta('mkWaX', 'Extra lines for the approved message (goes into {note}; you can change it for each student when approving)', c.waExtras, 'e.g. venue / online link, what to bring, payment details…', 90)}
    ${ta('mkWaR', 'Message when REJECTED', c.waRejected, '', 130)}
    <button class="btn btn-primary" data-act="mkSave">💾 Save settings</button></div>
    <div class="card box"><h3>📦 Old mock-test records</h3><p class="help" style="margin-bottom:10px">There is no Google Sheet for mock tests (only exams and rentals have one), so these are never auto-deleted. Use this any time to download a CSV backup of everything 30+ days old, then remove it from the database to keep things tidy. The CSV only downloads to this device — keep it somewhere safe.</p>
      <button class="btn btn-ghost btn-sm" data-act="mkArchive">⬇ Download CSV &amp; delete records older than 30 days</button></div>`;
}
A.mkTab = d => { mkTab = d.t; views.mock.paint(); };

/* ---------- daily repeating time slots (stored in settings/mock → daily: { '0900-1000': true }) ---------- */
async function mkDailyAdd(t, e, cap, days) {
  const len = mkMin(e) - mkMin(t);
  if (len <= 0) throw new Error('End time must be after the start time.');
  if (len < 15 || len > 480) throw new Error('A mock test slot must be between 15 minutes and 8 hours long.');
  const key = t.replace(':', '') + '-' + e.replace(':', ''), daily = Object.assign({}, mkCfg.daily || {});
  if (daily[key]) throw new Error('This daily slot already exists – use Edit to change its seats.');
  daily[key] = cap || true;   // a number = seats per day, true = no limit
  const dailyDays = Object.assign({}, mkCfg.dailyDays || {}); if (days.length === 7) delete dailyDays[key]; else dailyDays[key] = days.slice().sort();   // days of the week (0 = Sunday); none saved = every day
  await db.collection('settings').doc('mock').set({ daily, dailyDays, updatedAt: Date.now() }, { mergeFields: ['daily', 'dailyDays', 'updatedAt'] });
  mkCfg = Object.assign({}, mkCfg, { daily, dailyDays }); toast('Repeating slot added – ' + mkDaysLabel(days), 'ok'); views.mock.paint();
}
A.mkDailyEdit = d => {
  const daily0 = mkC().daily || {}; if (!daily0[d.k]) return;
  const hm = (k, o) => k.slice(o, o + 2) + ':' + k.slice(o + 2, o + 4);
  const m = modal(`<h2 class="mh">Edit daily slot</h2><p class="msub">${fmtTime(hm(d.k, 0))} – ${fmtTime(hm(d.k, 5))} · repeats ${esc(mkDaysLabel(mkDaysOf(d.k)).toLowerCase())}</p>
    <div class="row2"><div class="field"><label>Start time</label><input id="deS" type="time" value="${hm(d.k, 0)}"/></div><div class="field"><label>End time</label><input id="deE" type="time" value="${hm(d.k, 5)}"/></div></div>
    <div class="field"><label>Seats per day (optional)</label><input id="deC" type="number" min="1" placeholder="No limit" value="${typeof daily0[d.k] === 'number' ? daily0[d.k] : ''}"/></div>
    <div class="field"><label>Repeat on</label>${mkDaysBoxes('deDays', mkDaysOf(d.k))}</div>
    <p class="help">Requests students already sent keep their own time – only the daily slot changes from now on.</p>
    <div class="err" id="deErr"></div><button class="btn btn-primary btn-block" id="deGo">Save</button>`);
  m.$('#deGo').onclick = () => run(m.$('#deGo'), async () => {
    const t = m.$('#deS').value, e = m.$('#deE').value, er = m.$('#deErr'); er.textContent = '';
    if (!t || !e) { er.textContent = 'Enter the start and end time.'; return; }
    const len = mkMin(e) - mkMin(t);
    if (len <= 0) { er.textContent = 'End time must be after the start time.'; return; }
    if (len < 15 || len > 480) { er.textContent = 'A mock test slot must be between 15 minutes and 8 hours long.'; return; }
    const key = t.replace(':', '') + '-' + e.replace(':', ''), daily = Object.assign({}, mkCfg.daily || {});
    const cr = m.$('#deC').value.trim(), cap = cr === '' ? null : Math.round(Number(cr));
    if (cap !== null && !(cap >= 1)) { er.textContent = 'Seats must be 1 or more (or leave it empty).'; return; }
    if (key !== d.k && daily[key]) { er.textContent = 'This daily slot already exists.'; return; }
    const days = [...m.el.querySelectorAll('#deDays input:checked')].map(i => Number(i.value));
    if (!days.length) { er.textContent = 'Tick at least one day of the week.'; return; }
    const dailyDays = Object.assign({}, mkCfg.dailyDays || {}); delete dailyDays[d.k]; if (days.length < 7) dailyDays[key] = days.sort();
    delete daily[d.k]; daily[key] = cap || true;
    await db.collection('settings').doc('mock').set({ daily, dailyDays, updatedAt: Date.now() }, { mergeFields: ['daily', 'dailyDays', 'updatedAt'] });
    mkCfg = Object.assign({}, mkCfg, { daily, dailyDays }); m.close(); toast('Saved', 'ok'); views.mock.paint();
  });
};
A.mkRangeAdd = (d, btn) => run(btn, async () => {
  const f = $('#mrFrom').value, t = $('#mrTo').value, c = mkC(), dur = Math.round(Number($('#mfDur').value)) || c.duration || 60;
  const days = [...document.querySelectorAll('#mrDays input:checked')].map(i => Number(i.value));
  if (!days.length) throw new Error('Tick the day(s) of the week this time range is for.');
  if (!f || !t) throw new Error('Choose the start and the end of the time range.');
  if (mkMin(t) - mkMin(f) < dur) throw new Error('This range is shorter than one mock test (' + dur + ' min). Make it longer.');
  const key = f + '-' + t, map = Object.assign({}, c.freeDayRanges || {});
  days.forEach(n => { const l = mkOwnRanges(c, n); if (!l.includes(key)) l.push(key); map[n] = l.sort(); });
  const upd = Object.assign({ freeDayRanges: map, updatedAt: Date.now() }, mkEnv(map, mkGlobalRanges(c)));
  await db.collection('settings').doc('mock').set(upd, { mergeFields: Object.keys(upd) });
  mkCfg = Object.assign({}, mkCfg, upd); toast('Time range added for ' + days.map(n => MK_DAYS[n]).join(', '), 'ok'); views.mock.paint();
});
A.mkRangeDel = async d => {
  const c = mkC(), star = d.d === '*';
  if (!await confirmBox('Delete the time range ' + fmtTime(d.r.slice(0, 5)) + ' – ' + fmtTime(d.r.slice(6)) + (star ? '' : ' on ' + MK_DAYS[Number(d.d)]) + '?', { okText: 'Delete', danger: true, title: 'Delete time range?' })) return;
  run(null, async () => {
    const map = Object.assign({}, c.freeDayRanges || {}); let g = mkGlobalRanges(c), upd;
    if (star) { g = g.filter(r => r !== d.r); upd = { freeRanges: g }; }
    else { map[d.d] = mkOwnRanges(c, Number(d.d)).filter(r => r !== d.r); upd = { freeDayRanges: map }; }
    Object.assign(upd, mkEnv(map, g), { updatedAt: Date.now() });
    await db.collection('settings').doc('mock').set(upd, { mergeFields: Object.keys(upd) });
    mkCfg = Object.assign({}, mkCfg, upd); toast('Deleted', 'ok'); views.mock.paint();
  });
};
A.mkRangeSave = (d, btn) => run(btn, async () => {
  const dn = Math.round(Number($('#mfDur').value));
  if (!(dn >= 15 && dn <= 480)) throw new Error('Mock test length must be between 15 and 480 minutes.');
  const c = mkC(), all = mkGlobalRanges(c).slice(); MK_DAY_ORDER.forEach(n => all.push(...mkOwnRanges(c, n)));
  const rg = all.length ? all.map(r => [mkMin(r.slice(0, 5)), mkMin(r.slice(6))]) : [[mkMin(c.openTime || '09:00'), mkMin(c.closeTime || '18:00')]];
  if (!rg.some(r => r[1] - r[0] >= dn)) throw new Error('No time range is long enough for a ' + dn + ' minute mock test.');
  const upd = { duration: dn, freeOn: $('#mfOn').value === '1', updatedAt: Date.now() };
  await db.collection('settings').doc('mock').set(upd, { mergeFields: Object.keys(upd) });
  mkCfg = Object.assign({}, mkCfg, upd); toast('Saved', 'ok'); views.mock.paint();
});
A.mkDailyDel = async d => {
  const daily = Object.assign({}, mkCfg.daily || {}); if (!daily[d.k]) return;
  if (!await confirmBox('Delete the daily slot ' + fmtTime(d.k.slice(0, 2) + ':' + d.k.slice(2, 4)) + ' – ' + fmtTime(d.k.slice(5, 7) + ':' + d.k.slice(7, 9)) + '? Existing requests are not affected.', { okText: 'Delete', danger: true, title: 'Delete daily slot?' })) return;
  delete daily[d.k]; const dailyDays = Object.assign({}, mkCfg.dailyDays || {}); delete dailyDays[d.k];
  run(null, async () => {
    await db.collection('settings').doc('mock').set({ daily, dailyDays, updatedAt: Date.now() }, { mergeFields: ['daily', 'dailyDays', 'updatedAt'] });
    mkCfg = Object.assign({}, mkCfg, { daily, dailyDays }); toast('Deleted', 'ok'); views.mock.paint();
  });
};
A.mkDailyExSave = (d, btn) => run(btn, async () => {
  const dailyEx = $('#mdEx').value === 'day' ? 'day' : 'time';
  await db.collection('settings').doc('mock').set({ dailyEx, updatedAt: Date.now() }, { mergeFields: ['dailyEx', 'updatedAt'] });
  mkCfg = Object.assign({}, mkCfg, { dailyEx }); toast('Saved', 'ok');
});

A.mkSave = (d, btn) => run(btn, async () => {
  const v = id => $('#' + id).value, n = Number(v('mkMax'));
  const dn = Math.round(Number(v('mkDur'))), op = v('mkOpen') || '09:00', cl = v('mkClose') || '18:00', pr = Math.round(Number(v('mkPrice')));
  if (mkMin(cl) <= mkMin(op)) throw new Error('“Last mock test must finish by” must be later than the start time.');
  const data = { enabled: v('mkOn') === '1', maxDays: Number.isFinite(n) && n >= 1 && n <= 365 ? Math.round(n) : 60,
    freeOn: v('mkFree') === '1', openTime: op, closeTime: cl, duration: dn >= 15 && dn <= 480 ? dn : 60, price: Number.isFinite(pr) && pr >= 0 ? pr : 0,
    intro: v('mkIntro').trim(), instructions: v('mkIns').trim(), terms: v('mkTerms').trim(), waApproved: v('mkWaA').trim(), waExtras: v('mkWaX').trim(), waRejected: v('mkWaR').trim(), updatedAt: Date.now() };
  await db.collection('settings').doc('mock').set(data, { merge: true }); mkCfg = Object.assign({}, mkCfg, data); toast('Saved', 'ok');
});
// no Google Sheet exists for mock tests, so this is the free-plan stand-in for "archive, then delete": download a CSV
// backup of everything 30+ days old first, and only delete once that download has actually started.
A.mkArchive = (d, el) => run(el, async () => {
  const cutoff = addDays(todayStr(), -30);
  const [oldSlots, oldBk] = await Promise.all([
    db.collection('mockSlots').where('date', '<', cutoff).limit(300).get(),
    db.collection('mockBookings').where('date', '<', cutoff).limit(300).get()
  ]);
  if (!oldBk.size && !oldSlots.size) { toast('Nothing older than 30 days to archive', 'ok'); return; }
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const rows = [['Code', 'Name', 'Email', 'Phone', 'Date', 'Time', 'End time', 'Duration (min)', 'Status', 'Price (Rs)', 'Attended', 'Requested', 'Decided', 'Notes']];
  oldBk.docs.forEach(doc => { const b = doc.data(); rows.push([doc.id, b.name, b.email, b.phone, b.date, b.time, b.endTime, b.duration, b.status, b.price || 0, b.attended === true ? 'Present' : b.attended === false ? 'Absent' : '', b.createdAt ? new Date(b.createdAt).toISOString() : '', b.decidedAt ? new Date(b.decidedAt).toISOString() : '', b.notes || '']); });
  const blob = new Blob(['\ufeff' + rows.map(r => r.map(q).join(',')).join('\n')], { type: 'text/csv' }), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'mock_test_archive_' + todayStr() + '.csv'; document.body.appendChild(a); a.click(); a.remove();
  await new Promise(r => setTimeout(r, 600));                     // give the browser a moment to actually start the download before we delete anything
  URL.revokeObjectURL(a.href);
  await commitOps([...oldBk.docs.map(doc => ({ t: 'del', ref: doc.ref })), ...oldSlots.docs.map(doc => ({ t: 'del', ref: doc.ref }))]);
  toast(`Downloaded CSV and removed ${oldBk.size} request(s) + ${oldSlots.size} slot(s)`, 'ok');
});

/* ---------- approve / reject ---------- */
function mkWaModal(b, kind, reason) {
  const c = mkC(), text = mkFill(kind === 'rejected' ? c.waRejected : c.waApproved, mkVars(b, { reason: reason != null ? reason : (b.rejectReason || '') }));
  const m = modal(`<h2 class="mh">${kind === 'rejected' ? 'Request rejected' : 'Approved ✓'}</h2><p class="msub">Send this message to <b>${esc(b.name)}</b> (${esc(b.phone)}) on WhatsApp. You can edit it first.</p>
    <div class="field"><textarea id="mkMsg" style="min-height:230px">${esc(text)}</textarea></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn btn-primary" id="mkSend" target="_blank" rel="noopener" href="#">💬 Open WhatsApp</a><button class="btn btn-ghost" id="mkCopy">Copy message</button><button class="btn btn-ghost" id="mkClose">Close</button></div>
    ${kind === 'rejected' ? '' : '<p class="help" style="margin-top:10px">The student can also see this approval on the exam page under “My Mock Test Requests”.</p>'}`);
  const upd = () => { m.$('#mkSend').href = waLink(b.phone, m.$('#mkMsg').value); };
  m.$('#mkMsg').oninput = upd; upd();
  m.$('#mkCopy').onclick = () => { navigator.clipboard && navigator.clipboard.writeText(m.$('#mkMsg').value).then(() => toast('Copied', 'ok')); };
  m.$('#mkClose').onclick = m.close;
}
A.mkWa = d => { const b = mkGet(d.id); if (b) mkWaModal(b, b.status === 'rejected' ? 'rejected' : 'approved'); };
/* attendance – the mock test fee (Income report) is only counted once a student is marked Present here */
A.mkAtt = d => {
  const b = mkGet(d.id); if (!b) return;
  const want = d.val === 'p' ? true : false;
  const nv = b.attended === want ? null : want;
  db.collection('mockBookings').doc(b.id).update({ attended: nv, attendedAt: nv === true ? Date.now() : null }).then(() => { Object.assign(b, { attended: nv }); views.mock.paint(); }).catch(e => toast(errMsg(e), 'err'));
};
A.mkApprove = d => {
  const b = mkGet(d.id); if (!b) return; const c = mkC();
  const m = modal(`<h2 class="mh">Approve mock test</h2><p class="msub"><b>${esc(b.name)}</b> · ${fmtDate(b.date)} · ${fmtTime(b.time)} – ${fmtTime(b.endTime)}</p>
    <div class="field"><label>Note for the student (shown on their page and added to the WhatsApp message)</label><textarea id="apNote" style="min-height:90px">${esc(c.waExtras)}</textarea></div>
    <button class="btn btn-primary btn-block" id="apOk">✔ Approve</button>`);
  m.$('#apOk').onclick = () => run(m.$('#apOk'), async () => {
    const clash = !b.slotId && mkBookings.find(x => x.id !== b.id && x.status === 'approved' && x.date === b.date && mkMin(b.time) < mkMin(x.endTime) && mkMin(b.endTime) > mkMin(x.time));
    if (clash && !await confirmBox('This time overlaps the approved mock test of <b>' + esc(clash.name) + '</b> (' + fmtTime(clash.time) + ' – ' + fmtTime(clash.endTime) + '). Approve anyway?', { okText: 'Approve anyway', title: 'Time already booked' })) return;
    await mkSetStatus(b, { status: 'approved', approvedNote: m.$('#apNote').value.trim(), decidedAt: Date.now(), decidedBy: me.name || me.email }, false);
    m.close(); toast('Approved', 'ok'); mkWaModal(b, 'approved');
  });
};
A.mkReject = d => {
  const b = mkGet(d.id); if (!b) return;
  const m = modal(`<h2 class="mh">Reject request</h2><p class="msub"><b>${esc(b.name)}</b> · ${fmtDate(b.date)} · ${fmtTime(b.time)} – ${fmtTime(b.endTime)}</p>
    <div class="field"><label>Reason (shown to the student and added to the WhatsApp message)</label><textarea id="rjR" style="min-height:80px" placeholder="e.g. That slot is not available."></textarea></div>
    <p class="help">The seat is given back to the slot.</p><button class="btn btn-danger btn-block" id="rjOk">✖ Reject</button>`);
  m.$('#rjOk').onclick = () => run(m.$('#rjOk'), async () => {
    const reason = m.$('#rjR').value.trim().slice(0, 300);
    await mkSetStatus(b, { status: 'rejected', rejectReason: reason, decidedAt: Date.now(), decidedBy: me.name || me.email }, true);
    m.close(); toast('Rejected', 'ok'); mkWaModal(b, 'rejected', reason);
  });
};
A.mkCancel = async d => {
  const b = mkGet(d.id); if (!b) return;
  if (!await confirmBox('Cancel the approved mock test of <b>' + esc(b.name) + '</b> on ' + fmtDate(b.date) + '? The seat becomes free again.', { okText: 'Cancel it', danger: true, title: 'Cancel mock test?' })) return;
  run(null, async () => { await mkSetStatus(b, { status: 'cancelled', cancelledBy: 'admin', cancelledAt: Date.now() }, true); toast('Cancelled', 'ok'); });
};
A.mkDel = async d => {
  const b = mkGet(d.id); if (!b) return;
  if (!await confirmBox('Delete the request of <b>' + esc(b.name) + '</b>? This cannot be undone.' + (['pending', 'approved'].includes(b.status) ? ' The seat is given back.' : ''), { okText: 'Delete', danger: true, title: 'Delete request?' })) return;
  run(null, async () => {
    const held = ['pending', 'approved'].includes(b.status), hold = held && b.slotId;
    await db.runTransaction(async tx => {
      const bref = db.collection('mockBookings').doc(b.id), sref = hold ? db.collection('mockSlots').doc(b.slotId) : null, ss = sref ? await tx.get(sref) : null;
      const cref = (held && b.dailySeat) ? db.collection('mockDaily').doc(mkDailyId(b)) : null, cs = cref ? await tx.get(cref) : null;
      tx.delete(bref); if (ss && ss.exists) tx.update(sref, { booked: Math.max(0, (ss.data().booked || 0) - 1) });
      if (cs && cs.exists) tx.update(cref, { booked: Math.max(0, (Number(cs.data().booked) || 0) - 1) });
    });
    mkBookings = mkBookings.filter(x => x.id !== b.id); toast('Deleted', 'ok'); views.mock.paint();
  });
};


/* ===================== MOCK TESTS -> GOOGLE SHEET =====================
   Every mock test request is written to ONE tab, "Mock Tests", of the connected Google Sheet – the mock date is a column, rows are sorted by date and each
   date is shaded as its own block (no separate sheet per date). It runs by itself a few seconds after any change; only new / changed requests are sent. */
let mkSheetIdx = null, mkSheetBusy = false, mkSheetT = 0;
const MK_SHEET_ST = ['pending', 'approved', 'rejected', 'cancelled'];
const mkSig = b => [b.status, b.attended === true ? 1 : b.attended === false ? 0 : '', b.date, b.time, b.endTime, b.price || 0, b.name, b.phone, b.email, b.notes || ''].join('|');
const mkRec = b => ({ code: b.id, name: b.name || '', email: b.email || '', phone: b.phone || '', date: b.date || '', time: b.time || '', endTime: b.endTime || '', status: b.status, attended: b.attended === true ? true : b.attended === false ? false : null, price: b.price || 0, createdAt: b.createdAt || 0, notes: b.notes || '', sig: mkSig(b) });
function mkSheetKick(n = 0) { clearTimeout(mkSheetT); mkSheetT = setTimeout(() => { if (!sheetCfg.on && n < 6) mkSheetKick(n + 1); else mkSheetRun(); }, n ? 5000 : 4000); }
async function mkSheetRun(force) {
  if (mkSheetBusy || !sheetCfg.on || !sheetCfg.url || !can('bookings') || !mkBkReady) return null;
  mkSheetBusy = true;
  try {
    if (!mkSheetIdx || force) { const r = await sheetCall(sheetCfg.url, { action: 'mockIndex' }, 60000); if (!r || !r.ok) throw new Error((r && r.error) || 'Sheet did not answer – deploy the new Code.gs first'); mkSheetIdx = r.sigs || {}; }
    const todo = mkBookings.filter(b => b.id && b.date && MK_SHEET_ST.includes(b.status) && mkSheetIdx[b.id] !== mkSig(b));
    for (let i = 0; i < todo.length; i += 100) {
      const c = todo.slice(i, i + 100), r = await sheetCall(sheetCfg.url, { action: 'mock', token: await sheetTok(), entries: c.map(mkRec) }, 90000);
      if (!r || !r.ok) throw new Error((r && r.error) || 'Sheet refused the mock test update');
      c.forEach(b => { mkSheetIdx[b.id] = mkSig(b); });
    }
    return { sent: todo.length };
  } catch (e) { mkSheetIdx = null; if (force) throw e; return null; }
  finally { mkSheetBusy = false; }
}
