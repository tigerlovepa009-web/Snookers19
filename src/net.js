/**
 * src/net.js
 * ระบบออนไลน์ผ่าน PeerJS (host-authoritative)
 * host: สร้างห้อง จำลองฟิสิกส์ แจก trace + state ให้ทุกคน
 * guest: ส่ง shot ให้ host แล้วรับ trace + state กลับมาเล่นซ้ำ
 */

import Peer from 'peerjs';

const ROOM_PREFIX = 'snkr2026_';

/** สร้างหัวข้อเหตุการณ์ที่เรียบง่าย */
function createEmitter() {
  const handlers = {};
  return {
    on(event, fn) {
      (handlers[event] ??= []).push(fn);
    },
    emit(event, data) {
      (handlers[event] ?? []).forEach((fn) => fn(data));
    },
  };
}

/**
 * สร้างห้องในฐานะ host
 * @param {string} roomCode - รหัสห้อง 4 ตัวอักษร
 * @param {object} opts - { maxPlayers }
 * @returns {{ events: Emitter, sendToAll(type, data), close() }}
 */
export function createHost(roomCode, opts = {}) {
  const maxPlayers = opts.maxPlayers ?? 3;
  const events = createEmitter();
  const peers = new Map(); // peerId -> DataConnection
  let peerCount = 1; // host เป็นผู้เล่นที่ 0

  const peer = new Peer(ROOM_PREFIX + roomCode);

  peer.on('open', (id) => {
    events.emit('ready', { peerId: id, roomCode });
  });

  peer.on('error', (err) => {
    events.emit('error', err);
  });

  peer.on('connection', (conn) => {
    if (peerCount >= maxPlayers) {
      conn.close();
      return;
    }
    const playerIndex = peerCount++;
    conn.on('open', () => {
      peers.set(conn.peer, conn);
      events.emit('player-joined', { peerId: conn.peer, playerIndex });
      // บอกจำนวนผู้เล่นปัจจุบันให้ทุกคนทราบ
      sendToAll('lobby', { playerCount: peerCount, maxPlayers });
    });
    conn.on('data', (msg) => {
      events.emit('message', { from: conn.peer, playerIndex, msg });
    });
    conn.on('close', () => {
      peers.delete(conn.peer);
      peerCount--;
      events.emit('player-left', { peerId: conn.peer, playerIndex });
    });
    conn.on('error', (err) => {
      events.emit('connection-error', { peerId: conn.peer, err });
    });
  });

  function sendToAll(type, data) {
    const payload = JSON.stringify({ type, data });
    for (const conn of peers.values()) {
      if (conn.open) conn.send(payload);
    }
  }

  function sendTo(peerId, type, data) {
    const conn = peers.get(peerId);
    if (conn?.open) conn.send(JSON.stringify({ type, data }));
  }

  function close() {
    for (const conn of peers.values()) conn.close();
    peer.destroy();
  }

  return { events, sendToAll, sendTo, getPeerCount: () => peerCount, close };
}

/**
 * เข้าร่วมห้องในฐานะ guest
 * @param {string} roomCode
 * @returns {{ events: Emitter, send(type, data), close() }}
 */
export function joinRoom(roomCode) {
  const events = createEmitter();
  const peer = new Peer();

  peer.on('open', () => {
    const conn = peer.connect(ROOM_PREFIX + roomCode);
    conn.on('open', () => {
      events.emit('connected', { roomCode });
    });
    conn.on('data', (raw) => {
      try {
        const { type, data } = JSON.parse(raw);
        events.emit('message', { type, data });
      } catch {}
    });
    conn.on('close', () => events.emit('disconnected', {}));
    conn.on('error', (err) => events.emit('error', err));

    function send(type, data) {
      if (conn.open) conn.send(JSON.stringify({ type, data }));
    }
    // แนบ send กลับไปยัง events object หลังเชื่อมต่อ
    events._send = send;
  });

  peer.on('error', (err) => events.emit('error', err));

  function send(type, data) {
    if (events._send) events._send(type, data);
  }
  function close() {
    peer.destroy();
  }

  return { events, send, close };
}
