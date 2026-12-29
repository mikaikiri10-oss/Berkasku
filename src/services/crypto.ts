import type {EncryptedBackupEnvelope} from '../types/models';

const PBKDF2_ITERATIONS = 100_000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function generateSalt(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToBase64(bytes);
}

export async function hashSecret(secret: string, saltBase64: string): Promise<string> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const saltBytes = base64ToBytes(saltBase64);
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(saltBytes),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  return bytesToBase64(new Uint8Array(derivedBits));
}

export async function verifySecret(
  secret: string,
  expectedHash: string,
  saltBase64: string
): Promise<boolean> {
  const candidate = await hashSecret(secret, saltBase64);
  if (candidate.length !== expectedHash.length) {
    return false;
  }
  // Constant-time string comparison
  let diff = 0;
  for (let i = 0; i < candidate.length; i++) {
    diff |= candidate.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  }
  return diff === 0;
}

export function generateRecoveryKey(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  let chars = '';
  for (let i = 0; i < bytes.length; i++) {
    chars += alphabet[bytes[i] % alphabet.length];
  }
  return `MP-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

export function normalizeRecoveryKey(input: string): string {
  return input.trim().toUpperCase().replace(/\s+/g, '');
}

export async function sha256Hex(text: string): Promise<string> {
  const encoder = new TextEncoder();
  const hashBuffer = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function deriveAesKey(password: string, saltBytes: Uint8Array, iterations: number): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(saltBytes),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    {name: 'AES-GCM', length: 256},
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptBackupPayload(
  plaintextJson: string,
  password: string
): Promise<EncryptedBackupEnvelope> {
  const saltBytes = new Uint8Array(16);
  const ivBytes = new Uint8Array(12);
  crypto.getRandomValues(saltBytes);
  crypto.getRandomValues(ivBytes);

  const key = await deriveAesKey(password, saltBytes, PBKDF2_ITERATIONS);
  const encoder = new TextEncoder();
  const encryptedBuffer = await crypto.subtle.encrypt(
    {name: 'AES-GCM', iv: toArrayBuffer(ivBytes)},
    key,
    encoder.encode(plaintextJson)
  );

  const checksum = await sha256Hex(plaintextJson);

  return {
    format: 'MYPERSONAL_BACKUP',
    version: 1,
    createdAt: new Date().toISOString(),
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    cipher: 'AES-256-GCM',
    salt: bytesToBase64(saltBytes),
    iv: bytesToBase64(ivBytes),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuffer)),
    checksum,
  };
}

export async function decryptBackupPayload(
  envelope: EncryptedBackupEnvelope,
  password: string
): Promise<string> {
  if (!envelope || envelope.format !== 'MYPERSONAL_BACKUP' || envelope.cipher !== 'AES-256-GCM') {
    throw new Error('Format berkas backup tidak valid atau rusak.');
  }

  const saltBytes = base64ToBytes(envelope.salt);
  const ivBytes = base64ToBytes(envelope.iv);
  const cipherBytes = base64ToBytes(envelope.ciphertext);
  const iterations = envelope.iterations || PBKDF2_ITERATIONS;

  const key = await deriveAesKey(password, saltBytes, iterations);

  let decryptedBuffer: ArrayBuffer;
  try {
    decryptedBuffer = await crypto.subtle.decrypt(
      {name: 'AES-GCM', iv: toArrayBuffer(ivBytes)},
      key,
      toArrayBuffer(cipherBytes)
    );
  } catch {
    throw new Error('Kata sandi backup salah atau berkas telah termodifikasi.');
  }

  const plaintext = new TextDecoder().decode(decryptedBuffer);
  const computedChecksum = await sha256Hex(plaintext);
  if (computedChecksum !== envelope.checksum) {
    throw new Error('Validasi integritas backup gagal (checksum tidak cocok).');
  }

  return plaintext;
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  return bytesToBase64(new Uint8Array(buffer));
}

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const bytes = base64ToBytes(base64);
  return new Blob([toArrayBuffer(bytes)], {type: mimeType || 'application/octet-stream'});
}
