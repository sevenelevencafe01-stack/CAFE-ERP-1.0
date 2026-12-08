import type { Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';

interface ClientMeta {
  ws: WebSocket;
  channels: Set<string>;
}

const clients = new Set<ClientMeta>();

export function initRealtimeHub(httpServer: HttpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws) => {
    const meta: ClientMeta = { ws, channels: new Set(['public']) };
    clients.add(meta);

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string; channel?: string };
        if (msg.type === 'subscribe' && typeof msg.channel === 'string' && msg.channel.length < 120) {
          meta.channels.add(msg.channel);
        } else if (msg.type === 'unsubscribe' && typeof msg.channel === 'string') {
          meta.channels.delete(msg.channel);
        }
      } catch {
        // Ignore malformed frames
      }
    });

    ws.on('close', () => {
      clients.delete(meta);
    });

    ws.on('error', () => {
      clients.delete(meta);
    });
  });

  return wss;
}

export function broadcastEvent(channel: string, event: string, payload: unknown) {
  const message = JSON.stringify({ event, channel, payload, timestamp: new Date().toISOString() });
  for (const client of clients) {
    if (client.ws.readyState === WebSocket.OPEN && client.channels.has(channel)) {
      client.ws.send(message);
    }
  }
}
