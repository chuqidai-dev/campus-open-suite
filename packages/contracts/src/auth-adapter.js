/**
 * @campus-suite/contracts — AuthAdapter
 *
 * Pluggable identity & role-check contract shared by Activities and Community backends.
 * Implement this interface to connect Campus SSO, OAuth2, Email OTP, or local dev auth.
 */
const ROLE_RANK = { guest: 0, student: 1, club_admin: 2, admin: 3 };

export function createAuthAdapter({ getSession, roleRank = ROLE_RANK } = {}) {
  if (typeof getSession !== 'function') {
    throw new Error('createAuthAdapter requires a getSession(req) function');
  }
  return {
    async getSession(req) {
      return await getSession(req);
    },
    hasRole(session, requiredRole) {
      if (!requiredRole || requiredRole === 'guest') return true;
      if (!session) return false;
      const cur = roleRank[session.role] ?? 0;
      const reqRank = roleRank[requiredRole] ?? 99;
      return cur >= reqRank;
    },
    requireRole(requiredRole) {
      return async (req, res, next) => {
        const session = await this.getSession(req);
        if (!this.hasRole(session, requiredRole)) {
          if (res && typeof res.writeHead === 'function') {
            res.writeHead(session ? 403 : 401, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ ok: false, error: session ? 'FORBIDDEN' : 'UNAUTHORIZED', requiredRole }));
          }
          return false;
        }
        req.session = session;
        if (typeof next === 'function') return next();
        return true;
      };
    },
  };
}

export function createLocalDevAuthAdapter(defaultUser = {
  userId: 'dev-student-1',
  displayName: 'OpenCampus Explorer',
  role: 'student',
  campusVerified: true,
}) {
  return createAuthAdapter({
    async getSession() {
      return { ...defaultUser };
    },
  });
}
