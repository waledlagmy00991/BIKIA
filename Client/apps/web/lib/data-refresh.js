export const DATA_REFRESH_EVENT = 'bikia:data-refresh';

export function notifyDataRefresh() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(DATA_REFRESH_EVENT));
  }
}
