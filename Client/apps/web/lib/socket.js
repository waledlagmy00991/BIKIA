'use client';

import { io } from 'socket.io-client';
import { getAccessToken, isTokenExpired, refreshAccessToken } from '../api/client';

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api').replace(/\/+$/, '');
const SOCKET_URL = API_BASE_URL.replace(/\/api$/, '');

let socket = null;
let connecting = null;

async function freshToken() {
  let token = getAccessToken();
  if (!token || isTokenExpired(token)) {
    token = await refreshAccessToken();
  }
  return token;
}

export async function getSocket() {
  if (typeof window === 'undefined') return null;
  if (socket) return socket;
  if (connecting) return connecting;

  connecting = (async () => {
    const token = await freshToken();
    if (!token) return null;

    socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
    });

    socket.on('connect_error', async () => {
      const fresh = await refreshAccessToken();
      if (fresh && socket) {
        socket.auth = { token: fresh };
        if (!socket.connected) socket.connect();
      }
    });

    return socket;
  })();

  try {
    return await connecting;
  } finally {
    connecting = null;
  }
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
