/**
 * Generates an RFC 8292 P-256 VAPID key pair using Node's built-in crypto module.
 * Usage: node scripts/generate-vapid.mjs
 */
import { generateKeyPairSync } from 'node:crypto';

function toBase64Url(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pubJwk = publicKey.export({ format: 'jwk' });
const privJwk = privateKey.export({ format: 'jwk' });

const xBuf = Buffer.from(pubJwk.x, 'base64url');
const yBuf = Buffer.from(pubJwk.y, 'base64url');
const uncompressedPub = Buffer.concat([Buffer.from([0x04]), xBuf, yBuf]);

const vapidPublicKey = toBase64Url(uncompressedPub);
const vapidPrivateKey = privJwk.d;

console.log('\n=== KALA VAPID KEYS (P-256) ===\n');
console.log('VAPID_PUBLIC_KEY  =', vapidPublicKey);
console.log('VAPID_PRIVATE_KEY =', vapidPrivateKey);
console.log('\nLangkah selanjutnya:');
console.log('1. Simpan VAPID_PUBLIC_KEY dan VAPID_PRIVATE_KEY sebagai secret di Cloudflare Worker:');
console.log('   npx wrangler secret put VAPID_PUBLIC_KEY');
console.log('   npx wrangler secret put VAPID_PRIVATE_KEY');
console.log('2. Masukkan URL Worker & VAPID_PUBLIC_KEY di tab Profile Kala (atau di .env frontend).\n');
