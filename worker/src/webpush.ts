/**
 * Pure Web Crypto API implementation of Web Push:
 * - RFC 8292: VAPID (ES256 JWT Authentication)
 * - RFC 8291 & RFC 8188: Message Encryption for Web Push (aes128gcm)
 *
 * Compatible with Cloudflare Workers, Apple Push Service (iOS Safari PWA),
 * Google FCM, and Mozilla Autopush without any Node-only dependencies.
 */

export interface PushSubscriptionData {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface VapidConfig {
  publicKey: string; // Base64url uncompressed 65-byte P-256 public key
  privateKey: string; // Base64url 32-byte P-256 private key scalar (d)
  subject: string; // "mailto:..." or "https://..."
}

export interface WebPushSendResult {
  ok: boolean;
  status: number;
  gone: boolean;
  errorText?: string;
}

const textEncoder = new TextEncoder();

export function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlDecode(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const arr of arrays) total += arr.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const arr of arrays) {
    out.set(arr, offset);
    offset += arr.length;
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

async function hmacSha256(keyBytes: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(keyBytes),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, toArrayBuffer(data));
  return new Uint8Array(sig);
}

/**
 * Generates an RFC 8292 VAPID Authorization header (`vapid t=<jwt>, k=<pub>`).
 */
export async function buildVapidAuthorizationHeader(
  endpoint: string,
  vapid: VapidConfig
): Promise<string> {
  const url = new URL(endpoint);
  const audience = `${url.protocol}//${url.host}`;
  const exp = Math.floor(Date.now() / 1000) + 12 * 60 * 60;

  const pubBytes = base64UrlDecode(vapid.publicKey);
  if (pubBytes.length !== 65 || pubBytes[0] !== 0x04) {
    throw new Error('Invalid VAPID public key: expected 65-byte uncompressed P-256 point.');
  }

  const x = base64UrlEncode(pubBytes.slice(1, 33));
  const y = base64UrlEncode(pubBytes.slice(33, 65));

  const signingKey = await crypto.subtle.importKey(
    'jwk',
    {
      kty: 'EC',
      crv: 'P-256',
      x,
      y,
      d: vapid.privateKey,
      ext: true,
    },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );

  const headerB64 = base64UrlEncode(
    textEncoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))
  );
  const payloadB64 = base64UrlEncode(
    textEncoder.encode(JSON.stringify({ aud: audience, exp, sub: vapid.subject }))
  );

  const unsignedToken = `${headerB64}.${payloadB64}`;
  const signatureBuf = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    signingKey,
    toArrayBuffer(textEncoder.encode(unsignedToken))
  );

  const sigB64 = base64UrlEncode(new Uint8Array(signatureBuf));
  return `vapid t=${unsignedToken}.${sigB64}, k=${vapid.publicKey}`;
}

/**
 * Encrypts a UTF-8 payload string using RFC 8291 + RFC 8188 (aes128gcm).
 */
export async function encryptWebPushPayload(
  plaintext: string,
  subscriptionKeys: PushSubscriptionData['keys']
): Promise<Uint8Array> {
  const uaPublicBytes = base64UrlDecode(subscriptionKeys.p256dh);
  const authSecret = base64UrlDecode(subscriptionKeys.auth);

  if (uaPublicBytes.length !== 65 || uaPublicBytes[0] !== 0x04) {
    throw new Error('Invalid subscription p256dh key.');
  }
  if (authSecret.length !== 16) {
    throw new Error('Invalid subscription auth secret.');
  }

  const uaPublicKey = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(uaPublicBytes),
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    []
  );

  // Ephemeral application server ECDH key pair
  const asKeyPair = (await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  )) as CryptoKeyPair;

  const asPublicBytes = new Uint8Array(
    (await crypto.subtle.exportKey('raw', asKeyPair.publicKey)) as ArrayBuffer
  );

  // Shared ECDH secret (32 bytes)
  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'ECDH', public: uaPublicKey } as unknown as SubtleCryptoDeriveKeyAlgorithm,
      asKeyPair.privateKey,
      256
    )
  );

  // RFC 8291 Section 3.3: IKM derivation
  const prkKey = await hmacSha256(authSecret, ecdhSecret);
  const keyInfo = concatBytes(
    textEncoder.encode('WebPush: info\0'),
    uaPublicBytes,
    asPublicBytes,
    new Uint8Array([0x01])
  );
  const ikm = await hmacSha256(prkKey, keyInfo);

  // RFC 8188: CEK & Nonce derivation with random 16-byte salt
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmacSha256(salt, ikm);

  const cekInfo = concatBytes(
    textEncoder.encode('Content-Encoding: aes128gcm\0'),
    new Uint8Array([0x01])
  );
  const cekBytes = (await hmacSha256(prk, cekInfo)).slice(0, 16);

  const nonceInfo = concatBytes(
    textEncoder.encode('Content-Encoding: nonce\0'),
    new Uint8Array([0x01])
  );
  const nonceBytes = (await hmacSha256(prk, nonceInfo)).slice(0, 12);

  // Plaintext + final record delimiter 0x02
  const recordPlaintext = concatBytes(
    textEncoder.encode(plaintext),
    new Uint8Array([0x02])
  );

  const aesKey = await crypto.subtle.importKey(
    'raw',
    toArrayBuffer(cekBytes),
    { name: 'AES-GCM' },
    false,
    ['encrypt']
  );

  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(nonceBytes) },
      aesKey,
      toArrayBuffer(recordPlaintext)
    )
  );

  // RFC 8188 coding header: salt(16) || rs(4, BE) || idlen(1=65) || asPublicKey(65)
  const rsBytes = new Uint8Array(4);
  new DataView(rsBytes.buffer).setUint32(0, 4096, false);

  const header = concatBytes(
    salt,
    rsBytes,
    new Uint8Array([asPublicBytes.length]),
    asPublicBytes
  );

  return concatBytes(header, ciphertext);
}

export async function sendWebPush(
  subscription: PushSubscriptionData,
  payloadObj: Record<string, unknown>,
  vapid: VapidConfig,
  ttlSeconds: number = 3600
): Promise<WebPushSendResult> {
  const bodyBytes = await encryptWebPushPayload(
    JSON.stringify(payloadObj),
    subscription.keys
  );
  const authHeader = await buildVapidAuthorizationHeader(
    subscription.endpoint,
    vapid
  );

  const response = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/octet-stream',
      'Content-Encoding': 'aes128gcm',
      TTL: String(ttlSeconds),
      Urgency: 'high',
    },
    body: toArrayBuffer(bodyBytes),
  });

  if (response.ok) {
    return { ok: true, status: response.status, gone: false };
  }

  const errorText = await response.text().catch(() => '');
  return {
    ok: false,
    status: response.status,
    gone: response.status === 404 || response.status === 410,
    errorText,
  };
}
