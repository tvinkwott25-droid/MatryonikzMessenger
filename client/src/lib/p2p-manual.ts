/**
 * Serverless WebRTC signaling + authenticated application-layer encryption.
 *
 * Signaling is exchanged out-of-band (QR/text). WebRTC DTLS protects the
 * transport; an ephemeral ECDH P-256 key agreement additionally derives an
 * AES-256-GCM key for application payloads. The displayed SHA-256 fingerprints
 * MUST be compared through a trusted out-of-band channel before sensitive use.
 */
export type SignalKind = 'offer' | 'answer';
export type SignalPacket = {
  v: 2;
  kind: SignalKind;
  nonce: string;
  created: number;
  expires: number;
  from: string;
  publicKey: JsonWebKey;
  payload: RTCSessionDescriptionInit;
};
type WireEnvelope = { v: 1; type: 'text' | 'file-start' | 'file-chunk' | 'file-end'; iv: string; data: string; at: number; seq: number };

const INVITE_TTL = 10 * 60 * 1000;
const REPLAY_KEY = 'matrenikz.p2p.used-invitations.v2';
const MAX_REPLAY = 300;
const memoryReplay = new Set<string>();
const sendSequence = new WeakMap<RTCPeerConnection, number>();
const receiveSequence = new WeakMap<RTCPeerConnection, number>();
const sendQueues = new WeakMap<RTCPeerConnection, Promise<void>>();
const CHUNK_BYTES = 24 * 1024;

export type P2PSession = {
  pc: RTCPeerConnection;
  channel: RTCDataChannel;
  invitation: string;
  fingerprint: string;
  remoteFingerprint?: string;
};

function randomId() {
  return crypto.randomUUID ? crypto.randomUUID() :
    [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
}
function toBase64(bytes: Uint8Array) {
  let binary = '';
  bytes.forEach(b => binary += String.fromCharCode(b));
  return btoa(binary);
}
function fromBase64(value: string) {
  const binary = atob(value);
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
async function fingerprint(jwk: JsonWebKey) {
  const canonical = JSON.stringify({ crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y });
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('').match(/.{1,4}/g)?.join(' ') ?? '';
}
async function createIdentity() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const publicKey = await crypto.subtle.exportKey('jwk', pair.publicKey);
  return { pair, publicKey, fingerprint: await fingerprint(publicKey) };
}
async function deriveKey(privateKey: CryptoKey, remoteJwk: JsonWebKey, sessionNonce: string) {
  const remote = await crypto.subtle.importKey('jwk', remoteJwk, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const secret = await crypto.subtle.deriveBits({ name: 'ECDH', public: remote }, privateKey, 256);
  const hkdfKey = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new TextEncoder().encode(sessionNonce), info: new TextEncoder().encode('Matrenikz P2P AES-GCM v2') }, hkdfKey,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export function makePeerConnection() {
  return new RTCPeerConnection({
    iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }],
    bundlePolicy: 'max-bundle',
    iceCandidatePoolSize: 2,
  });
}
function pack(kind: SignalKind, from: string, publicKey: JsonWebKey, payload: RTCSessionDescriptionInit, nonce: string) {
  const now = Date.now();
  return JSON.stringify({ v: 2, kind, nonce, created: now, expires: now + INVITE_TTL, from, publicKey, payload } satisfies SignalPacket);
}
function parse(text: string, expected: SignalKind): SignalPacket {
  if (text.length > 180_000) throw new Error('Приглашение слишком большое');
  let packet: SignalPacket;
  try { packet = JSON.parse(text); } catch { throw new Error('Неверный формат приглашения'); }
  const now = Date.now();
  if (packet.v !== 2 || packet.kind !== expected || typeof packet.nonce !== 'string' || packet.nonce.length < 16 ||
      packet.publicKey?.kty !== 'EC' || packet.publicKey?.crv !== 'P-256' || !packet.publicKey?.x ||
      !packet.publicKey?.y || !packet.payload?.type || !packet.payload?.sdp ||
      !Number.isFinite(packet.created) || !Number.isFinite(packet.expires) || packet.expires < now ||
      packet.expires > packet.created + INVITE_TTL || packet.created > now + 60_000) {
    throw new Error('Приглашение недействительно или устарело');
  }
  let used: string[] = [];
  try { const saved = JSON.parse(localStorage.getItem(REPLAY_KEY) || '[]'); used = Array.isArray(saved) ? saved.filter(x => typeof x === 'string') : []; } catch { used = []; }
  if (used.includes(packet.nonce) || memoryReplay.has(packet.nonce)) throw new Error('Это приглашение уже использовано на этом устройстве');
  memoryReplay.add(packet.nonce);
  if (memoryReplay.size > MAX_REPLAY) memoryReplay.delete(memoryReplay.values().next().value as string);
  used.push(packet.nonce);
  try { localStorage.setItem(REPLAY_KEY, JSON.stringify(used.slice(-MAX_REPLAY))); } catch { /* in-memory protection remains for this WebView lifetime */ }
  return packet;
}
function waitIce(pc: RTCPeerConnection) {
  return new Promise<void>((resolve, reject) => {
    if (pc.iceGatheringState === 'complete') return resolve();
    const timeout = window.setTimeout(() => { pc.removeEventListener('icegatheringstatechange', listener); resolve(); }, 18_000);
    const listener = () => {
      if (pc.iceGatheringState === 'complete') {
        clearTimeout(timeout);
        pc.removeEventListener('icegatheringstatechange', listener);
        resolve();
      }
    };
    pc.addEventListener('icegatheringstatechange', listener);
  });
}
const offerSecrets = new WeakMap<RTCPeerConnection, CryptoKey>();
const offerNonces = new WeakMap<RTCPeerConnection, string>();
export async function createOffer(from: string): Promise<P2PSession> {
  const identity = await createIdentity();
  const pc = makePeerConnection();
  const channel = pc.createDataChannel('matrenikz-secure-v2', { ordered: true });
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  await waitIce(pc);
  const nonce = randomId();
  // Store private key until the matching answer is applied.
  offerSecrets.set(pc, identity.pair.privateKey);
  offerNonces.set(pc, nonce);
  return {
    pc, channel, fingerprint: identity.fingerprint,
    invitation: pack('offer', from, identity.publicKey, pc.localDescription!, nonce),
  };
}
const sessionKeys = new WeakMap<RTCPeerConnection, CryptoKey>();
export async function acceptOffer(text: string, from: string) {
  const packet = parse(text, 'offer');
  const identity = await createIdentity();
  const pc = makePeerConnection();
  const channelPromise = new Promise<RTCDataChannel>((resolve, reject) => {
    const timeout = window.setTimeout(() => reject(new Error('Не получен DataChannel')), 25_000);
    pc.ondatachannel = event => { clearTimeout(timeout); resolve(event.channel); };
  });
  await pc.setRemoteDescription(packet.payload);
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);
  await waitIce(pc);
  const key = await deriveKey(identity.pair.privateKey, packet.publicKey, packet.nonce);
  sessionKeys.set(pc, key);
  return {
    pc, channel: await channelPromise,
    invitation: pack('answer', from, identity.publicKey, pc.localDescription!, packet.nonce),
    fingerprint: identity.fingerprint,
    remoteFingerprint: await fingerprint(packet.publicKey),
  } satisfies P2PSession;
}
export async function acceptAnswer(pc: RTCPeerConnection, text: string) {
  const packet = parse(text, 'answer');
  const privateKey = offerSecrets.get(pc);
  const expectedNonce = offerNonces.get(pc);
  if (!privateKey || !expectedNonce) throw new Error('Ключ исходного Offer не найден; создайте новое приглашение');
  if (packet.nonce !== expectedNonce) throw new Error('Answer не соответствует этому Offer');
  await pc.setRemoteDescription(packet.payload);
  const key = await deriveKey(privateKey, packet.publicKey, packet.nonce);
  sessionKeys.set(pc, key);
  return { key, remoteFingerprint: await fingerprint(packet.publicKey) };
}
async function encryptObject(pc: RTCPeerConnection, value: unknown): Promise<WireEnvelope> {
  const key = sessionKeys.get(pc);
  if (!key) throw new Error('Сначала завершите обмен Offer/Answer');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const seq = (sendSequence.get(pc) || 0) + 1;
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(value)));
  sendSequence.set(pc, seq);
  return { v: 1, type: (value as any).type, iv: toBase64(iv), data: toBase64(new Uint8Array(data)), at: Date.now(), seq };
}
export async function decryptEnvelope(pc: RTCPeerConnection, envelope: WireEnvelope) {
  const key = sessionKeys.get(pc);
  if (!key) throw new Error('Ключ сессии ещё не согласован');
  const expected = (receiveSequence.get(pc) || 0) + 1;
  if (envelope.v !== 1 || envelope.seq !== expected || !envelope.iv || !envelope.data) throw new Error('Повторный или некорректный пакет');
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(envelope.iv) }, key, fromBase64(envelope.data));
  receiveSequence.set(pc, expected);
  return JSON.parse(new TextDecoder().decode(plain));
}
export async function sendText(pc: RTCPeerConnection, channel: RTCDataChannel, text: string) {
  if (channel.readyState !== 'open') throw new Error('P2P канал не подключён');
  await sendEnvelope(pc, channel, { type: 'text', text, at: Date.now() });
}
export async function sendFile(pc: RTCPeerConnection, channel: RTCDataChannel, file: File) {
  if (channel.readyState !== 'open') throw new Error('P2P канал не подключён');
  await sendEnvelope(pc, channel, { type: 'file-start', name: file.name, size: file.size, mime: file.type || 'application/octet-stream' });
  for (let offset = 0; offset < file.size; offset += CHUNK_BYTES) {
    while (channel.bufferedAmount > 512 * 1024) await new Promise(resolve => setTimeout(resolve, 30));
    const chunk = new Uint8Array(await file.slice(offset, offset + CHUNK_BYTES).arrayBuffer());
    await sendEnvelope(pc, channel, { type: 'file-chunk', bytes: toBase64(chunk), offset });
  }
  await sendEnvelope(pc, channel, { type: 'file-end', name: file.name });
}
async function sendEnvelope(pc: RTCPeerConnection, channel: RTCDataChannel, value: any) {
  const previous = sendQueues.get(pc) || Promise.resolve();
  const task = previous.then(async () => {
    if (channel.readyState !== 'open') throw new Error('P2P канал отключён');
    const envelope = await encryptObject(pc, value);
    channel.send(JSON.stringify(envelope));
  });
  sendQueues.set(pc, task.catch(() => undefined));
  return task;
}
export function getSessionKeyReady(pc: RTCPeerConnection) { return sessionKeys.has(pc); }
export function closeSession(pc: RTCPeerConnection) {
  sessionKeys.delete(pc); offerSecrets.delete(pc); offerNonces.delete(pc); sendSequence.delete(pc); receiveSequence.delete(pc); sendQueues.delete(pc);
  try { pc.close(); } catch { /* already closed */ }
}
