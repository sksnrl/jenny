/**
 * 글로벌 인터넷 2P 원격 협동 통신 모듈 (CoopNetwork)
 * - 같은 Wi-Fi/로컬망 제한 없음! PC·모바일(LTE/5G/외부 Wi-Fi) 등 서로 다른 인터넷 망에서 즉시 접속 가능
 * - 순수 JS MQTT 3.1.1 over Secure WebSocket (WSS) 내장 (외부 CDN/백엔드 서버 불필요, 국내 이통사 CGNAT/방화벽 100% 통과)
 * - 멀티 브로커 자동 페일오버:
 *     Exxxxx -> wss://broker.emqx.io:8084/mqtt (아시아/글로벌 초저지연 기본)
 *     Hxxxxx -> wss://broker.hivemq.com:8884/mqtt (글로벌 자동 백업)
 * - 방 코드 첫 글자(E/H)에 브로커를 자동 매핑하므로, 링크 또는 6자리 코드만 공유하면 1P·2P가 항상 같은 인터넷 방에서 만납니다.
 */

const PUBLIC_PLAY_URL = 'https://sksnrl.github.io/jenny/roadfighter/';

const INTERNET_BROKERS = [
  { prefix: 'E', name: 'EMQX 글로벌 릴레이', url: 'wss://broker.emqx.io:8084/mqtt' },
  { prefix: 'H', name: 'HiveMQ 글로벌 릴레이', url: 'wss://broker.hivemq.com:8884/mqtt' },
];

const TOPIC_PREFIX = 'dd-jenny-rf/v2';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function isPrivateOrLocalHost(hostname) {
  if (!hostname) return true;
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1') return true;
  if (/^10\./.test(hostname)) return true;
  if (/^192\.168\./.test(hostname)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(hostname)) return true;
  return false;
}

function generateRoomCode(brokerPrefix = 'E') {
  let out = brokerPrefix;
  for (let i = 0; i < 5; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

function resolveBrokerForCode(code) {
  const upper = (code || '').trim().toUpperCase();
  const found = INTERNET_BROKERS.find((b) => upper.startsWith(b.prefix));
  return found || INTERNET_BROKERS[0];
}

// ==================== 순수 JS MQTT 3.1.1 (over WSS) 경량 프레이밍 ====================

function encodeRemainingLength(length) {
  const out = [];
  let x = length;
  do {
    let digit = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) digit |= 0x80;
    out.push(digit);
  } while (x > 0);
  return out;
}

function encodeUtf8Field(str) {
  const bytes = textEncoder.encode(str);
  const out = new Uint8Array(2 + bytes.length);
  out[0] = (bytes.length >> 8) & 0xff;
  out[1] = bytes.length & 0xff;
  out.set(bytes, 2);
  return out;
}

function concatBytes(parts) {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function buildMqttConnect(clientId, keepAliveSec = 45) {
  // Protocol Name "MQTT" (len 4), Level 4 (3.1.1), Clean Session (0x02), KeepAlive
  const variableHeader = new Uint8Array([
    0x00, 0x04, 0x4d, 0x51, 0x54, 0x54,
    0x04,
    0x02,
    (keepAliveSec >> 8) & 0xff,
    keepAliveSec & 0xff,
  ]);
  const payload = encodeUtf8Field(clientId);
  const rem = encodeRemainingLength(variableHeader.length + payload.length);
  return concatBytes([new Uint8Array([0x10, ...rem]), variableHeader, payload]);
}

function buildMqttSubscribe(packetId, topic) {
  const variableHeader = new Uint8Array([(packetId >> 8) & 0xff, packetId & 0xff]);
  const topicField = encodeUtf8Field(topic);
  const qosByte = new Uint8Array([0x00]); // QoS 0 (초저지연)
  const rem = encodeRemainingLength(variableHeader.length + topicField.length + 1);
  return concatBytes([new Uint8Array([0x82, ...rem]), variableHeader, topicField, qosByte]);
}

function buildMqttPublish(topic, payloadText) {
  const topicField = encodeUtf8Field(topic);
  const payloadBytes = textEncoder.encode(payloadText);
  const rem = encodeRemainingLength(topicField.length + payloadBytes.length);
  return concatBytes([new Uint8Array([0x30, ...rem]), topicField, payloadBytes]);
}

function buildMqttPingReq() {
  return new Uint8Array([0xc0, 0x00]);
}

function buildMqttDisconnect() {
  return new Uint8Array([0xe0, 0x00]);
}

class MiniMqttWsClient {
  constructor(brokerUrl, clientId, { onMessage, onClose }) {
    this.brokerUrl = brokerUrl;
    this.clientId = clientId;
    this.onMessage = onMessage;
    this.onClose = onClose;
    this.ws = null;
    this.rxBuf = new Uint8Array(0);
    this.packetId = 1;
    this.keepAliveTimer = null;
    this.closedByUser = false;
    this.subResolvers = new Map();
  }

  connect(timeoutMs = 7000) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const done = (ok, val) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (ok) resolve(val);
        else reject(val);
      };

      const timer = setTimeout(() => {
        this.close();
        done(false, new Error('인터넷 릴레이 서버 연결 시간 초과'));
      }, timeoutMs);

      let ws;
      try {
        ws = new WebSocket(this.brokerUrl, ['mqtt']);
      } catch (err) {
        done(false, err);
        return;
      }
      this.ws = ws;
      ws.binaryType = 'arraybuffer';

      ws.onopen = () => {
        try {
          ws.send(buildMqttConnect(this.clientId, 45));
        } catch (err) {
          done(false, err);
        }
      };

      ws.onmessage = (ev) => {
        const chunk = new Uint8Array(ev.data);
        this.rxBuf = concatBytes([this.rxBuf, chunk]);
        this._drainBuffer((connAccepted) => {
          if (connAccepted) {
            this._startKeepAlive();
            done(true);
          } else {
            done(false, new Error('릴레이 서버 접속 거부'));
          }
        });
      };

      ws.onerror = () => {
        done(false, new Error('인터넷 릴레이 서버에 연결할 수 없습니다'));
      };

      ws.onclose = () => {
        this._stopKeepAlive();
        if (!settled) {
          done(false, new Error('릴레이 서버 연결이 종료되었습니다'));
        } else if (!this.closedByUser) {
          this.onClose?.();
        }
      };
    });
  }

  subscribe(topic, timeoutMs = 4000) {
    return new Promise((resolve, reject) => {
      if (!this.isOpen()) {
        reject(new Error('소켓이 열려 있지 않습니다'));
        return;
      }
      const pid = this.packetId++;
      if (this.packetId > 65000) this.packetId = 1;
      const timer = setTimeout(() => {
        this.subResolvers.delete(pid);
        resolve(); // 일부 브로커 지연 시에도 진행
      }, timeoutMs);
      this.subResolvers.set(pid, () => {
        clearTimeout(timer);
        resolve();
      });
      this.ws.send(buildMqttSubscribe(pid, topic));
    });
  }

  publish(topic, payloadText) {
    if (!this.isOpen()) return false;
    try {
      this.ws.send(buildMqttPublish(topic, payloadText));
      return true;
    } catch {
      return false;
    }
  }

  isOpen() {
    return Boolean(this.ws && this.ws.readyState === WebSocket.OPEN);
  }

  close() {
    this.closedByUser = true;
    this._stopKeepAlive();
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(buildMqttDisconnect());
        }
        this.ws.close();
      } catch {}
      this.ws = null;
    }
  }

  _startKeepAlive() {
    this._stopKeepAlive();
    this.keepAliveTimer = setInterval(() => {
      if (this.isOpen()) {
        try {
          this.ws.send(buildMqttPingReq());
        } catch {}
      }
    }, 20000);
  }

  _stopKeepAlive() {
    if (this.keepAliveTimer) {
      clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
  }

  _drainBuffer(onConnAck) {
    while (this.rxBuf.length >= 2) {
      const header = this.rxBuf[0];
      let multiplier = 1;
      let remLen = 0;
      let idx = 1;
      let hasFullLen = false;

      while (idx < this.rxBuf.length && idx <= 4) {
        const byte = this.rxBuf[idx];
        remLen += (byte & 0x7f) * multiplier;
        idx++;
        if ((byte & 0x80) === 0) {
          hasFullLen = true;
          break;
        }
        multiplier *= 128;
      }

      if (!hasFullLen) return;
      const totalLen = idx + remLen;
      if (this.rxBuf.length < totalLen) return;

      const body = this.rxBuf.subarray(idx, totalLen);
      this.rxBuf = this.rxBuf.subarray(totalLen);

      const packetType = (header >> 4) & 0x0f;
      if (packetType === 2) {
        // CONNACK
        onConnAck?.(body.length >= 2 && body[1] === 0);
      } else if (packetType === 9) {
        // SUBACK
        if (body.length >= 2) {
          const pid = (body[0] << 8) | body[1];
          const resolver = this.subResolvers.get(pid);
          if (resolver) {
            this.subResolvers.delete(pid);
            resolver();
          }
        }
      } else if (packetType === 3) {
        // PUBLISH
        if (body.length >= 2) {
          const topicLen = (body[0] << 8) | body[1];
          const topicEnd = 2 + topicLen;
          if (topicEnd <= body.length) {
            const topic = textDecoder.decode(body.subarray(2, topicEnd));
            const qos = (header >> 1) & 0x03;
            const payloadStart = topicEnd + (qos > 0 ? 2 : 0);
            const payloadText = textDecoder.decode(body.subarray(payloadStart));
            this.onMessage?.(topic, payloadText);
          }
        }
      }
    }
  }
}

// ==================== CoopNetwork 메인 클래스 ====================

export class CoopNetwork {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.role = null; // 'host' | 'guest'
    this.transport = 'internet';
    this.broker = INTERNET_BROKERS[0];
    this.code = '';
    this.connected = false;
    this.sessionId = Math.random().toString(36).slice(2, 10);

    this.client = null;
    this.heartbeatTimer = null;
    this.helloRetryTimer = null;
    this.reconnectTimer = null;
    this.lastPeerSeenAt = 0;
    this.peerSessionId = '';
    this.intentionalDisconnect = false;

    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', () => {
        if (this.client?.isOpen() && this.code) {
          this._sendRaw({ type: '__bye', sid: this.sessionId });
        }
      });
    }
  }

  getPublicBaseUrl() {
    if (typeof window === 'undefined') return PUBLIC_PLAY_URL;
    if (isPrivateOrLocalHost(window.location.hostname)) {
      return PUBLIC_PLAY_URL;
    }
    const base = window.location.origin.replace(/\/$/, '');
    const pathPart = window.location.pathname && window.location.pathname !== '/'
      ? window.location.pathname
      : '/';
    return `${base}${pathPart}`;
  }

  getJoinUrl(code = this.code) {
    const base = this.getPublicBaseUrl();
    const sep = base.includes('?') ? '&' : '?';
    return `${base}${sep}join=${encodeURIComponent(code)}`;
  }

  _topics() {
    const base = `${TOPIC_PREFIX}/${this.code}`;
    if (this.role === 'host') {
      return { rx: `${base}/g2h`, tx: `${base}/h2g` };
    }
    return { rx: `${base}/h2g`, tx: `${base}/g2h` };
  }

  disconnect() {
    this.intentionalDisconnect = true;
    if (this.client?.isOpen() && this.code) {
      this._sendRaw({ type: '__bye', sid: this.sessionId });
    }
    this._clearTimers();
    if (this.client) {
      this.client.close();
      this.client = null;
    }
    this.connected = false;
    this.peerSessionId = '';
  }

  _clearTimers() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.helloRetryTimer) {
      clearInterval(this.helloRetryTimer);
      this.helloRetryTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  /**
   * 1P 호스트 인터넷 방 개설 (EMQX -> 실패 시 HiveMQ 자동 전환)
   */
  async hostRoom(preferredCode = '') {
    this.disconnect();
    this.intentionalDisconnect = false;
    this.role = 'host';
    this.transport = 'internet';

    const brokersToTry = preferredCode
      ? [resolveBrokerForCode(preferredCode)]
      : INTERNET_BROKERS;

    let lastErr = null;
    for (const broker of brokersToTry) {
      const code = (preferredCode || generateRoomCode(broker.prefix)).trim().toUpperCase();
      try {
        this.broker = broker;
        this.code = code;
        await this._connectBroker(broker);
        this._startHeartbeat();
        return {
          code: this.code,
          transport: 'internet',
          brokerName: broker.name,
          joinUrl: this.getJoinUrl(this.code),
          isLocalHostPage: typeof window !== 'undefined' && isPrivateOrLocalHost(window.location.hostname),
        };
      } catch (err) {
        lastErr = err;
        if (this.client) {
          this.client.close();
          this.client = null;
        }
      }
    }

    throw lastErr || new Error('인터넷 방 개설에 실패했습니다. 네트워크 연결을 확인해 주세요.');
  }

  /**
   * 2P 도우미 인터넷 방 참가 (방 코드로 호스트 자동 탐색 및 연결)
   */
  async joinRoom(roomCode) {
    this.disconnect();
    this.intentionalDisconnect = false;
    this.role = 'guest';
    this.transport = 'internet';
    this.code = (roomCode || '').trim().toUpperCase();
    if (!this.code || this.code.length < 4) {
      throw new Error('올바른 6자리 방 코드를 입력해 주세요.');
    }

    const broker = resolveBrokerForCode(this.code);
    this.broker = broker;
    this.callbacks.onStatus?.(`🌐 인터넷 서버(${broker.name}) 접속 중...`);
    await this._connectBroker(broker);

    this.callbacks.onStatus?.('🔎 1P 호스트 응답 확인 중...');

    // 호스트 응답(__welcome) 대기 (1초마다 __hello 재전송, 최대 12초)
    await new Promise((resolve, reject) => {
      let done = false;
      const finish = (ok, err) => {
        if (done) return;
        done = true;
        if (this.helloRetryTimer) {
          clearInterval(this.helloRetryTimer);
          this.helloRetryTimer = null;
        }
        clearTimeout(timeout);
        this._onWelcomeResolve = null;
        if (ok) resolve();
        else reject(err);
      };

      this._onWelcomeResolve = () => finish(true);

      const sendHello = () => {
        this._sendRaw({ type: '__hello', sid: this.sessionId, ts: Date.now() });
      };
      sendHello();
      this.helloRetryTimer = setInterval(sendHello, 1000);

      const timeout = setTimeout(() => {
        this.disconnect();
        finish(false, new Error('호스트 응답이 없습니다. 방 코드와 1P 방 개설 여부를 확인해 주세요.'));
      }, 12000);
    });

    this._startHeartbeat();
    return {
      code: this.code,
      transport: 'internet',
      brokerName: broker.name,
    };
  }

  async _connectBroker(broker) {
    const clientId = `dd_${this.role}_${this.code}_${this.sessionId}`;
    const client = new MiniMqttWsClient(broker.url, clientId, {
      onMessage: (_topic, payloadText) => this._handleIncoming(payloadText),
      onClose: () => this._handleUnexpectedClose(),
    });
    this.client = client;
    await client.connect(7500);
    await client.subscribe(this._topics().rx);
  }

  _handleUnexpectedClose() {
    if (this.intentionalDisconnect || !this.code) return;
    this.callbacks.onStatus?.('🔄 인터넷 연결 재시도 중...');
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(async () => {
      if (this.intentionalDisconnect || !this.code) return;
      try {
        await this._connectBroker(this.broker);
        if (this.role === 'guest') {
          this._sendRaw({ type: '__hello', sid: this.sessionId, ts: Date.now() });
        }
      } catch {
        this._handleUnexpectedClose();
      }
    }, 2000);
  }

  _startHeartbeat() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = setInterval(() => {
      if (!this.client?.isOpen()) return;
      if (this.connected) {
        this._sendRaw({ type: '__ping', sid: this.sessionId, ts: Date.now() });
        if (this.lastPeerSeenAt > 0 && Date.now() - this.lastPeerSeenAt > 9000) {
          this.connected = false;
          this.callbacks.onPeerDisconnected?.();
        }
      }
    }, 2500);
  }

  _handleIncoming(payloadText) {
    let msg;
    try {
      msg = JSON.parse(payloadText);
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') return;
    if (msg.sid && msg.sid === this.sessionId) return;

    this.lastPeerSeenAt = Date.now();

    if (msg.type === '__hello') {
      if (this.role === 'host') {
        const wasConnected = this.connected && this.peerSessionId === msg.sid;
        this.peerSessionId = msg.sid || '';
        this.connected = true;
        this._sendRaw({ type: '__welcome', sid: this.sessionId, ts: Date.now() });
        if (!wasConnected) {
          this.callbacks.onPeerConnected?.();
        }
      }
      return;
    }

    if (msg.type === '__welcome') {
      if (this.role === 'guest') {
        const wasConnected = this.connected;
        this.peerSessionId = msg.sid || '';
        this.connected = true;
        if (this._onWelcomeResolve) {
          const fn = this._onWelcomeResolve;
          this._onWelcomeResolve = null;
          fn();
        }
        if (!wasConnected) {
          this.callbacks.onPeerConnected?.();
        }
      }
      return;
    }

    if (msg.type === '__ping') {
      this._sendRaw({ type: '__pong', sid: this.sessionId, ts: msg.ts });
      return;
    }

    if (msg.type === '__pong') {
      return;
    }

    if (msg.type === '__bye') {
      if (this.connected) {
        this.connected = false;
        this.peerSessionId = '';
        this.callbacks.onPeerDisconnected?.();
      }
      return;
    }

    // 일반 게임 메시지 수신 시에도 피어가 살아있음을 보장
    if (!this.connected) {
      this.connected = true;
      this.callbacks.onPeerConnected?.();
    }
    this.callbacks.onMessage?.(msg);
  }

  _sendRaw(obj) {
    if (!this.client?.isOpen() || !this.code) return false;
    return this.client.publish(this._topics().tx, JSON.stringify(obj));
  }

  send(payload) {
    if (!this.connected || !this.client?.isOpen()) return false;
    return this._sendRaw(payload);
  }
}
