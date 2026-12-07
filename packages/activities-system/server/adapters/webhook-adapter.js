/**
 * @campus-suite/activities-system — Generic Webhook & ICS Calendar Adapter
 *
 * Zero-secret template for ingesting campus activities from webhooks, RSS, or ICS calendars.
 */
function parseSimpleIcsEvents(icsText = '', defaultCampusId = 'starter-template') {
  const blocks = String(icsText).split(/BEGIN:VEVENT/i).slice(1);
  const events = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i].split(/END:VEVENT/i)[0] || '';
    const pick = (k) => {
      const m = b.match(new RegExp(`^${k}(?:;[^:]*)?:([^\\r\\n]+)`, 'im'));
      return m ? m[1].trim() : '';
    };
    const title = pick('SUMMARY');
    if (!title) continue;
    events.push({
      id: pick('UID') || `ics-evt-${i + 1}`,
      campusId: defaultCampusId,
      poiId: 'central_hall',
      title,
      organizer: pick('ORGANIZER') || 'Campus Organizer',
      category: 'notice',
      startAt: pick('DTSTART') || new Date().toISOString(),
      endAt: pick('DTEND') || new Date(Date.now() + 7200 * 1000).toISOString(),
      locationText: pick('LOCATION') || 'Campus Venue',
      status: 'approved',
    });
  }
  return events;
}

async function sendActivityWebhook(webhookUrl, eventPayload) {
  if (!webhookUrl) return { ok: false, skipped: true, reason: 'NO_WEBHOOK_URL' };
  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'campus.activity.published', event: eventPayload }),
  });
  return { ok: res.ok, status: res.status };
}

module.exports = { parseSimpleIcsEvents, sendActivityWebhook };
