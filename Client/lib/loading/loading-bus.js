/* start loading bus */
/*
   A tiny ref-counted "busy" signal for the loading / transition screen.
   Anything that makes the app wait calls beginLoading() and must pair it with endLoading()
   (or just wraps a promise in trackLoading). While the count is above zero the screen shows.
*/
let count = 0;
const listeners = new Set();
/* end state */
/* start helpers */
function emit() {
    for (const fn of listeners)
        fn(count);
}
export function beginLoading() {
    count += 1;
    emit();
    return count;
}
export function endLoading() {
    if (count > 0)
        count -= 1; // never go negative: an extra endLoading is a no-op
    emit();
    return count;
}
/** begin on a promise, end when it settles (keeps the counter honest even on failure) */
export function trackLoading(promise) {
    beginLoading();
    return Promise.resolve(promise).finally(endLoading);
}
export function getLoadingCount() {
    return count;
}
/** subscribe to the count; the listener fires once immediately with the current value */
export function subscribeLoading(fn) {
    listeners.add(fn);
    fn(count);
    return () => listeners.delete(fn);
}
/* end helpers */
/* end loading bus */
