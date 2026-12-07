/**
 * @campus-suite/contracts — ActivityFeedProvider
 *
 * Standard schema & client contract for campus real-world events anchored to 2D/3D POIs.
 */
export const ACTIVITY_CATEGORIES = ['lecture', 'club', 'exhibition', 'sports', 'notice'];
export const ACTIVITY_STATUSES = ['draft', 'approved', 'ended'];

export function validateActivityEvent(ev) {
  const errors = [];
  if (!ev || typeof ev !== 'object') return { ok: false, errors: ['EVENT_NOT_OBJECT'] };
  if (!ev.id || typeof ev.id !== 'string') errors.push('MISSING_ID');
  if (!ev.title || typeof ev.title !== 'string') errors.push('MISSING_TITLE');
  if (!ev.campusId || typeof ev.campusId !== 'string') errors.push('MISSING_CAMPUS_ID');
  if (!ev.poiId || typeof ev.poiId !== 'string') errors.push('MISSING_POI_ID');
  if (ev.category && !ACTIVITY_CATEGORIES.includes(ev.category)) errors.push(`INVALID_CATEGORY:${ev.category}`);
  if (ev.status && !ACTIVITY_STATUSES.includes(ev.status)) errors.push(`INVALID_STATUS:${ev.status}`);
  return { ok: errors.length === 0, errors };
}

export function createActivityFeedClient({ baseUrl = '/api/events', fallbackEvents = [] } = {}) {
  return {
    async listEvents({ campusId, category, range = 'week' } = {}) {
      try {
        const qs = new URLSearchParams();
        if (campusId) qs.set('campus', campusId);
        if (category) qs.set('category', category);
        if (range) qs.set('range', range);
        const r = await fetch(`${baseUrl}?${qs.toString()}`);
        if (r.ok) {
          const data = await r.json();
          if (Array.isArray(data?.events)) return data.events;
          if (Array.isArray(data)) return data;
        }
      } catch {}
      return fallbackEvents.filter((e) => (!campusId || e.campusId === campusId) && (!category || e.category === category));
    },
  };
}
