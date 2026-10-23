'use client';
import { jsx as _jsx } from 'react/jsx-runtime';
import { useEffect, useRef, useState } from 'react';
import { getLoadingCount, subscribeLoading } from '@/lib/loading/loading-bus';
import LoadingWorker from './LoadingWorker';

/* start component */
/*
   Covers the app while the loading bus reports work (see lib/loading/loading-bus.js). Each done -> busy
   cycle gets a fresh worker (the run key), plays out, then the cover cross-fades away.
*/
export default function LoadingScreen() {
    const [state, setState] = useState('hidden'); // hidden | on | off
    const worker = useRef(null);
    const run = useRef(0); // remount key, so every cycle starts a fresh worker
    const shown = useRef(false); // a cycle is mounted or fading right now
    const start = () => { run.current += 1; shown.current = true; setState('on'); };
    useEffect(() => subscribeLoading((count) => {
        if (count > 0 && !shown.current)
            start();
        else if (count === 0 && shown.current)
            worker.current && worker.current.finish();
    }), []);
    const onDone = () => {
        setState('off');
        setTimeout(() => {
            if (getLoadingCount() > 0) { // work began again while the cover was fading
                start();
                return;
            }
            shown.current = false;
            setState('hidden');
        }, 700);
    };
    if (state === 'hidden')
        return null;
    return _jsx('div', { className: `lw-overlay${state === 'off' ? ' is-off' : ''}`, 'aria-hidden': 'true', children: _jsx(LoadingWorker, { key: run.current, ref: worker, onDone }) });
}
/* end component */
