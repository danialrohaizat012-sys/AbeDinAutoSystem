// Only the two explicitly configured business accounts; never rotate or fall back.
export const SENDERS = Object.freeze({ default: '601156366925', tester: '601111022216' });
export function inspectSender(session, payload) {
  const expected = Object.hasOwn(SENDERS, session) ? SENDERS[session] : '';
  const phone = String(payload?.me?.id || '').match(/^(\d+)@(?:c\.us|s\.whatsapp\.net)$/)?.[1] || '';
  const lock = payload?.me?.reachoutTimelock;
  const restriction = lock?.isActive === true ? 'restricted' : lock === null || lock?.isActive === false ? 'clear' : 'unknown';
  const ready = !!expected && payload?.name === session && payload?.status === 'WORKING' && phone === expected && restriction === 'clear';
  return { session, phone: expected, status: typeof payload?.status === 'string' ? payload.status : 'UNKNOWN', restriction, ready };
}
export function selectSender(session, statuses, consent) {
  if (consent !== true) return null;
  if (!Object.hasOwn(SENDERS, session) || statuses.some(s => s.restriction === 'restricted')) return null;
  return statuses.find(s => s.session === session && s.ready && s.phone === SENDERS[session]) || null;
}
