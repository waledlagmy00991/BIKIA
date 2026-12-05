import { io } from 'socket.io-client';
import { ensureAccessToken, getAccessToken } from '@/api/client';

let socket = null;
let connecting = null;

const socketUrl = () =>
  (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api')
    .replace(/\/api\/?$/, '')
    .replace(/\/+$/, '');

export async function getChatSocket() {
  if (socket?.connected) return socket;
  if (connecting) return connecting;

  connecting = (async () => {
    const token = (await ensureAccessToken()) || getAccessToken();
    if (!token) return null;
    socket = io(socketUrl(), {
      auth: { token: `Bearer ${token}` },
      transports: ['websocket', 'polling'],
      reconnection: true,
    });
    socket.on('connect_error', () => {});
    return socket;
  })();

  try {
    return await connecting;
  } finally {
    connecting = null;
  }
}

export function disconnectChatSocket() {
  socket?.disconnect();
  socket = null;
}
