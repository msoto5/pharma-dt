/**
 * CryptoService - Software-based cryptographic signing/verification
 * Supports Ed25519 and ECDSA P-256 for the Gateway Signing scheme.
 *
 * In the Gateway Model:
 *  1. Gateway reads sensors, canonicalizes payload, and signs it
 *  2. API verifies the gateway signature using the registered public key
 *
 * Keys are software-based (no HSM/TPM for MVP).
 */

import crypto from 'crypto';
import { KeyAlgorithm } from '../types';

// ─── Key Types ───
export interface KeyPair {
  publicKey: string;  // Base64-encoded
  privateKey: string; // Base64-encoded (PEM internally)
  algorithm: KeyAlgorithm;
}

export interface GatewaySignatureBundle {
  signedPayload: string;       // JSON string of the canonical telemetry payload
  gatewaySignature: string;    // Base64-encoded gateway signature
  gatewayAlgorithm: KeyAlgorithm;
}

// ─── Key Generation ───

/**
 * Generate a key pair for the specified algorithm.
 * Returns keys in Base64-encoded format for storage.
 */
export function generateKeyPair(algorithm: KeyAlgorithm): KeyPair {
  if (algorithm === KeyAlgorithm.Ed25519) {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'der' },
      privateKeyEncoding: { type: 'pkcs8', format: 'der' },
    });
    return {
      publicKey: Buffer.from(publicKey).toString('base64'),
      privateKey: Buffer.from(privateKey).toString('base64'),
      algorithm: KeyAlgorithm.Ed25519,
    };
  }

  if (algorithm === KeyAlgorithm.ECDSA_P256) {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
      namedCurve: 'P-256',
      publicKeyEncoding: { type: 'spki', format: 'der' },
      privateKeyEncoding: { type: 'pkcs8', format: 'der' },
    });
    return {
      publicKey: Buffer.from(publicKey).toString('base64'),
      privateKey: Buffer.from(privateKey).toString('base64'),
      algorithm: KeyAlgorithm.ECDSA_P256,
    };
  }

  throw new Error(`Unsupported algorithm: ${algorithm}`);
}

// ─── Canonical Payload ───

/**
 * Create a canonical JSON string from a telemetry payload.
 * Sorts keys deterministically to ensure consistent signing.
 */
export function canonicalize(payload: Record<string, unknown>): string {
  return JSON.stringify(payload, Object.keys(payload).sort());
}

// ─── Signing ───

/**
 * Sign data with a private key (Base64-encoded DER).
 */
export function sign(data: string, privateKeyBase64: string, algorithm: KeyAlgorithm): string {
  const privateKeyDer = Buffer.from(privateKeyBase64, 'base64');

  if (algorithm === KeyAlgorithm.Ed25519) {
    const keyObj = crypto.createPrivateKey({
      key: privateKeyDer,
      format: 'der',
      type: 'pkcs8',
    });
    const signature = crypto.sign(null, Buffer.from(data, 'utf8'), keyObj);
    return signature.toString('base64');
  }

  if (algorithm === KeyAlgorithm.ECDSA_P256) {
    const keyObj = crypto.createPrivateKey({
      key: privateKeyDer,
      format: 'der',
      type: 'pkcs8',
    });
    const signature = crypto.sign('SHA256', Buffer.from(data, 'utf8'), keyObj);
    return signature.toString('base64');
  }

  throw new Error(`Unsupported algorithm: ${algorithm}`);
}

// ─── Verification ───

/**
 * Verify a signature against data using a public key (Base64-encoded DER).
 */
export function verify(
  data: string,
  signatureBase64: string,
  publicKeyBase64: string,
  algorithm: KeyAlgorithm,
): boolean {
  const publicKeyDer = Buffer.from(publicKeyBase64, 'base64');
  const signatureBuffer = Buffer.from(signatureBase64, 'base64');

  if (algorithm === KeyAlgorithm.Ed25519) {
    const keyObj = crypto.createPublicKey({
      key: publicKeyDer,
      format: 'der',
      type: 'spki',
    });
    return crypto.verify(null, Buffer.from(data, 'utf8'), keyObj, signatureBuffer);
  }

  if (algorithm === KeyAlgorithm.ECDSA_P256) {
    const keyObj = crypto.createPublicKey({
      key: publicKeyDer,
      format: 'der',
      type: 'spki',
    });
    return crypto.verify('SHA256', Buffer.from(data, 'utf8'), keyObj, signatureBuffer);
  }

  throw new Error(`Unsupported algorithm: ${algorithm}`);
}

// ─── Gateway Signing ───

/**
 * Gateway signs the canonical payload.
 * Returns the gateway signature and the canonical payload string.
 */
export function gatewaySign(
  payload: Record<string, unknown>,
  gatewayPrivateKey: string,
  algorithm: KeyAlgorithm,
): { signedPayload: string; gatewaySignature: string } {
  const signedPayload = canonicalize(payload);
  const gatewaySignature = sign(signedPayload, gatewayPrivateKey, algorithm);
  return { signedPayload, gatewaySignature };
}

/**
 * Verify a gateway signature against the signed payload.
 */
export function verifyGatewaySignature(
  signedPayload: string,
  gatewaySignature: string,
  gatewayPublicKey: string,
  algorithm: KeyAlgorithm,
): boolean {
  return verify(signedPayload, gatewaySignature, gatewayPublicKey, algorithm);
}
