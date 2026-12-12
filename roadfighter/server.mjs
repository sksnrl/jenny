import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wasm': 'application/wasm',
};

const PORT = Number(process.env.PORT || 3456);

// 같은 Wi-Fi / LAN 환경용 초저지연 실시간 협동(2P 도우미) 릴레이 방 저장소
// code -> { hostRes: ServerResponse | null, guestRes: ServerResponse | null, lastActive: number }
const rooms = new Map();

function getLocalLanIPv4s() {
  const ifaces = os.networkInterfaces();
  const ips = [];
  for (const list of Object.values(ifaces)) {
    if (!list) continue;
    for (const info of list) {
      if (info.family === 'IPv4' && !info.internal) {
        ips.push(info.address);
      }
    }
  }
  return ips;
}

function sendSse(res, eventName, payload) {
  if (!res || res.writableEnded) return false;
  try {
    res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
    return true;
  } catch {
    return false;
  }
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 512 * 1024) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(raw || '{}'));
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

// 오래된 빈 방 정리 (5분)
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (!room.hostRes && !room.guestRes && now - room.lastActive > 5 * 60 * 1000) {
      rooms.delete(code);
    }
  }
}, 60 * 1000);

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const pathname = reqUrl.pathname;

  // CORS 허용 (다른 기기/모바일 테스트 편의)
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // 1. 네트워크 정보 API (LAN 접속 주소 자동 표시용)
  if (pathname === '/api/network-info' && req.method === 'GET') {
    const ips = getLocalLanIPv4s();
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(JSON.stringify({
      port: PORT,
      lanIps: ips,
      primaryUrl: ips.length > 0 ? `http://${ips[0]}:${PORT}` : `http://127.0.0.1:${PORT}`,
    }));
    return;
  }

  // 2. 실시간 협동 릴레이 SSE 스트림 (/api/room/events?code=XXXX&role=host|guest)
  if (pathname === '/api/room/events' && req.method === 'GET') {
    const code = (reqUrl.searchParams.get('code') || '').trim().toUpperCase();
    const role = reqUrl.searchParams.get('role') === 'guest' ? 'guest' : 'host';
    if (!code) {
      res.writeHead(400);
      res.end('Missing room code');
      return;
    }

    let room = rooms.get(code);
    if (!room) {
      room = { hostRes: null, guestRes: null, lastActive: Date.now() };
      rooms.set(code, room);
    }
    room.lastActive = Date.now();

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-cache',
      Connection: 'keep-alive',
    });
    res.write(': connected\n\n');

    if (role === 'host') {
      if (room.hostRes && !room.hostRes.writableEnded) room.hostRes.end();
      room.hostRes = res;
      sendSse(res, 'system', { type: 'host_ready', code, guestConnected: Boolean(room.guestRes) });
      if (room.guestRes) {
        sendSse(room.guestRes, 'system', { type: 'peer_connected', role: 'host' });
      }
    } else {
      if (room.guestRes && !room.guestRes.writableEnded) room.guestRes.end();
      room.guestRes = res;
      sendSse(res, 'system', { type: 'guest_ready', code, hostConnected: Boolean(room.hostRes) });
      if (room.hostRes) {
        sendSse(room.hostRes, 'system', { type: 'peer_connected', role: 'guest' });
      }
    }

    // 15초마다 하트비트
    const pingId = setInterval(() => {
      if (res.writableEnded) {
        clearInterval(pingId);
        return;
      }
      res.write(': ping\n\n');
    }, 15000);

    req.on('close', () => {
      clearInterval(pingId);
      const cur = rooms.get(code);
      if (!cur) return;
      cur.lastActive = Date.now();
      if (role === 'host' && cur.hostRes === res) {
        cur.hostRes = null;
        if (cur.guestRes) sendSse(cur.guestRes, 'system', { type: 'peer_disconnected', role: 'host' });
      } else if (role === 'guest' && cur.guestRes === res) {
        cur.guestRes = null;
        if (cur.hostRes) sendSse(cur.hostRes, 'system', { type: 'peer_disconnected', role: 'guest' });
      }
    });
    return;
  }

  // 3. 실시간 협동 릴레이 메시지 전송 (/api/room/send)
  if (pathname === '/api/room/send' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const code = (body.code || '').trim().toUpperCase();
    const from = body.from === 'guest' ? 'guest' : 'host';
    const room = rooms.get(code);

    if (!room) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: 'Room not found' }));
      return;
    }

    room.lastActive = Date.now();
    const targetRes = from === 'host' ? room.guestRes : room.hostRes;
    const delivered = sendSse(targetRes, 'msg', body.payload || {});
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ ok: true, delivered }));
    return;
  }

  // 4. 정적 파일 서빙
  let safePath;
  try {
    safePath = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }

  if (safePath === '/') safePath = '/index.html';

  const fullPath = path.resolve(__dirname, '.' + safePath);
  if (!fullPath.startsWith(__dirname)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(fullPath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end('Not Found');
      return;
    }

    const ext = path.extname(fullPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      Pragma: 'no-cache',
      Expires: '0',
    });

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    const stream = fs.createReadStream(fullPath);
    stream.on('error', () => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
    stream.pipe(res);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  const ips = getLocalLanIPv4s();
  console.log(`Double Dragon game server running:`);
  console.log(`  - Local PC : http://127.0.0.1:${PORT}`);
  for (const ip of ips) {
    console.log(`  - Wi-Fi/Mobile : http://${ip}:${PORT}`);
  }
});
