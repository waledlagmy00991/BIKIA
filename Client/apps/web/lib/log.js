export function logAction(action, details = {}) {
  console.log(`BIKIA ${action}`, { ...details, time: new Date().toISOString() });
}
