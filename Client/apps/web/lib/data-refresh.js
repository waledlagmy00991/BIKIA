export const DATA_REFRESH_EVENT = 'bikia:data-refresh';
export const REFRESH_END_EVENT = 'bikia:refresh-end';

export function notifyDataRefresh() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(DATA_REFRESH_EVENT));
  }
}

export function notifyDataRefreshEnd() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(REFRESH_END_EVENT));
  }
}
