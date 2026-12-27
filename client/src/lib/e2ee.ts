import type { MessageWithSender } from "@shared/schema";

const DB_NAME = "matreniksz-e2ee";
const STORE_NAME = "identities";
const DB_VERSION = 1;

export interface Identity {
  userId: string;
  publicKey: CryptoKey;
  privateKey: CryptoKey;
  publicKeyBase64: string;
}

export interface MessagePayload {
  content: string;
  imageUrl?: string | null;
  style?: string | null;
  forwardedFromName?: string | null;
  audioUrl?: string | null;
  pollData?: string | null;
  stickerPackData?: string | null;
  stickerData?: string | null;
  replyToId?: string | null;
  replyToContent?: string | null;
  replyToSenderName?: string | null;
}

interface EncryptionEnvelope {
  version: 1;
  algorithm: "RSA-OAEP-256/AES-GCM";
  iv: string;
  keys: Record<string, string>;
}

function openKeyDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME, { keyPath: "userId" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Не удалось открыть хранилище ключей"));
  });
}

async function readStoredIdentity(userId: string): Promise<Identity | undefined> {
  const db = await openKeyDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get(userId);
    request.onsuccess = () => resolve(request.result as Identity | undefined);
    request.onerror = () => reject(request.error ?? new Error("Не удалось прочитать ключ устройства"));
  });
}

async function storeIdentity(identity: Identity): Promise<void> {
  const db = await openKeyDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, "readwrite").objectStore(STORE_NAME).put(identity);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error("Не удалось сохранить ключ устройства"));
  });
}

function toBase64(bytes: ArrayBuffer | Uint8Array): string {
  const array = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (let index = 0; index < array.length; index += 1) {
    binary += String.fromCharCode(array[index]);
  }
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function importPublicKey(publicKeyBase64: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "spki",
    fromBase64(publicKeyBase64),
    { name: "RSA-OAEP", hash: "SHA-256" },
    false,
    ["encrypt", "wrapKey"],
  );
}

export async function ensureIdentity(userId: string): Promise<Identity> {
  const existing = await readStoredIdentity(userId);
  if (existing?.privateKey && existing.publicKey && existing.publicKeyBase64) return existing;

  const keyPair = await crypto.subtle.generateKey(
    {
      name: "RSA-OAEP",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["encrypt", "decrypt", "wrapKey", "unwrapKey"],
  ) as CryptoKeyPair;
  const publicKey = await crypto.subtle.exportKey("spki", keyPair.publicKey);
  const identity: Identity = {
    userId,
    publicKey: keyPair.publicKey,
    privateKey: keyPair.privateKey,
    publicKeyBase64: toBase64(publicKey),
  };
  await storeIdentity(identity);
  return identity;
}

export async function encryptMessagePayload(
  payload: MessagePayload,
  senderId: string,
  senderPublicKeyBase64: string,
  recipientPublicKeys: Record<string, string>,
): Promise<{ ciphertext: string; encryptionData: string }> {
  const contentKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, contentKey, plaintext);
  const keys: Record<string, string> = {};
  const recipients = { ...recipientPublicKeys, [senderId]: senderPublicKeyBase64 };

  for (const [userId, publicKeyBase64] of Object.entries(recipients)) {
    const publicKey = await importPublicKey(publicKeyBase64);
    const wrappedKey = await crypto.subtle.wrapKey("raw", contentKey, publicKey, { name: "RSA-OAEP" });
    keys[userId] = toBase64(wrappedKey);
  }

  const envelope: EncryptionEnvelope = {
    version: 1,
    algorithm: "RSA-OAEP-256/AES-GCM",
    iv: toBase64(iv),
    keys,
  };
  return { ciphertext: toBase64(ciphertext), encryptionData: JSON.stringify(envelope) };
}

export async function decryptMessagePayload(
  message: MessageWithSender,
  identity: Identity,
): Promise<MessageWithSender> {
  if (!message.encryptionData) return message;

  const envelope = JSON.parse(message.encryptionData) as EncryptionEnvelope;
  if (envelope.version !== 1 || envelope.algorithm !== "RSA-OAEP-256/AES-GCM") {
    throw new Error("Неподдерживаемый формат шифрования");
  }
  const wrappedKey = envelope.keys[identity.userId];
  if (!wrappedKey) throw new Error("Для этого устройства нет ключа сообщения");
  const contentKey = await crypto.subtle.unwrapKey(
    "raw",
    fromBase64(wrappedKey),
    identity.privateKey,
    { name: "RSA-OAEP" },
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"],
  );
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64(envelope.iv) },
    contentKey,
    fromBase64(message.content),
  );
  const payload = JSON.parse(new TextDecoder().decode(plaintext)) as MessagePayload;
  return {
    ...message,
    ...payload,
    encryptionData: message.encryptionData,
  };
}