import {
  generateKeyPair,
  sign,
  verify,
  canonicalize,
  gatewaySign,
  verifyGatewaySignature,
} from '../services/CryptoService';
import { KeyAlgorithm } from '../types';

describe('CryptoService', () => {
  // ─── Key Generation ───
  describe('generateKeyPair', () => {
    it('generates Ed25519 key pair', () => {
      const kp = generateKeyPair(KeyAlgorithm.Ed25519);
      expect(kp.algorithm).toBe(KeyAlgorithm.Ed25519);
      expect(kp.publicKey).toBeTruthy();
      expect(kp.privateKey).toBeTruthy();
      // Ed25519 SPKI DER is 44 bytes → ~60 chars in base64
      expect(Buffer.from(kp.publicKey, 'base64').length).toBeGreaterThan(30);
    });

    it('generates ECDSA P-256 key pair', () => {
      const kp = generateKeyPair(KeyAlgorithm.ECDSA_P256);
      expect(kp.algorithm).toBe(KeyAlgorithm.ECDSA_P256);
      expect(kp.publicKey).toBeTruthy();
      expect(kp.privateKey).toBeTruthy();
    });

    it('generates unique key pairs', () => {
      const kp1 = generateKeyPair(KeyAlgorithm.Ed25519);
      const kp2 = generateKeyPair(KeyAlgorithm.Ed25519);
      expect(kp1.publicKey).not.toBe(kp2.publicKey);
    });
  });

  // ─── Canonicalize ───
  describe('canonicalize', () => {
    it('sorts keys deterministically', () => {
      const a = canonicalize({ z: 1, a: 2, m: 3 });
      const b = canonicalize({ m: 3, z: 1, a: 2 });
      expect(a).toBe(b);
      expect(JSON.parse(a)).toEqual({ a: 2, m: 3, z: 1 });
    });
  });

  // ─── Sign / Verify ───
  describe('sign and verify', () => {
    it('Ed25519 round-trip', () => {
      const kp = generateKeyPair(KeyAlgorithm.Ed25519);
      const data = 'telemetry payload data';
      const sig = sign(data, kp.privateKey, KeyAlgorithm.Ed25519);
      expect(verify(data, sig, kp.publicKey, KeyAlgorithm.Ed25519)).toBe(true);
    });

    it('ECDSA P-256 round-trip', () => {
      const kp = generateKeyPair(KeyAlgorithm.ECDSA_P256);
      const data = 'telemetry payload data';
      const sig = sign(data, kp.privateKey, KeyAlgorithm.ECDSA_P256);
      expect(verify(data, sig, kp.publicKey, KeyAlgorithm.ECDSA_P256)).toBe(true);
    });

    it('rejects tampered data', () => {
      const kp = generateKeyPair(KeyAlgorithm.Ed25519);
      const sig = sign('original', kp.privateKey, KeyAlgorithm.Ed25519);
      expect(verify('tampered', sig, kp.publicKey, KeyAlgorithm.Ed25519)).toBe(false);
    });

    it('rejects wrong key', () => {
      const kp1 = generateKeyPair(KeyAlgorithm.Ed25519);
      const kp2 = generateKeyPair(KeyAlgorithm.Ed25519);
      const sig = sign('data', kp1.privateKey, KeyAlgorithm.Ed25519);
      expect(verify('data', sig, kp2.publicKey, KeyAlgorithm.Ed25519)).toBe(false);
    });
  });

  // ─── Gateway Signing ───
  describe('gateway signing', () => {
    it('full gateway Ed25519 sign + verify flow', () => {
      const gatewayKP = generateKeyPair(KeyAlgorithm.Ed25519);
      const payload = { deviceID: 'DEV-001', temperature: 5.2, humidity: 45, timestamp: '2025-01-15T10:00:00Z' };

      const { signedPayload, gatewaySignature } = gatewaySign(
        payload,
        gatewayKP.privateKey,
        KeyAlgorithm.Ed25519,
      );

      const valid = verifyGatewaySignature(
        signedPayload,
        gatewaySignature,
        gatewayKP.publicKey,
        KeyAlgorithm.Ed25519,
      );
      expect(valid).toBe(true);
    });

    it('full gateway ECDSA P-256 sign + verify flow', () => {
      const gatewayKP = generateKeyPair(KeyAlgorithm.ECDSA_P256);
      const payload = { deviceID: 'DEV-002', temperature: 6.0 };

      const { signedPayload, gatewaySignature } = gatewaySign(
        payload,
        gatewayKP.privateKey,
        KeyAlgorithm.ECDSA_P256,
      );

      const valid = verifyGatewaySignature(
        signedPayload,
        gatewaySignature,
        gatewayKP.publicKey,
        KeyAlgorithm.ECDSA_P256,
      );
      expect(valid).toBe(true);
    });

    it('signedPayload is deterministic (canonicalized)', () => {
      const gatewayKP = generateKeyPair(KeyAlgorithm.Ed25519);
      const payload1 = { z: 1, a: 2 };
      const payload2 = { a: 2, z: 1 };

      const r1 = gatewaySign(payload1, gatewayKP.privateKey, KeyAlgorithm.Ed25519);
      const r2 = gatewaySign(payload2, gatewayKP.privateKey, KeyAlgorithm.Ed25519);

      expect(r1.signedPayload).toBe(r2.signedPayload);
    });

    it('detects tampered payload', () => {
      const gatewayKP = generateKeyPair(KeyAlgorithm.Ed25519);
      const payload = { deviceID: 'DEV-001', temperature: 5.0 };

      const { signedPayload, gatewaySignature } = gatewaySign(
        payload,
        gatewayKP.privateKey,
        KeyAlgorithm.Ed25519,
      );

      const valid = verifyGatewaySignature(
        signedPayload.replace('5', '99'),
        gatewaySignature,
        gatewayKP.publicKey,
        KeyAlgorithm.Ed25519,
      );
      expect(valid).toBe(false);
    });

    it('detects wrong gateway key', () => {
      const gatewayKP = generateKeyPair(KeyAlgorithm.Ed25519);
      const wrongKP = generateKeyPair(KeyAlgorithm.Ed25519);
      const payload = { deviceID: 'DEV-001', temperature: 5.0 };

      const { signedPayload, gatewaySignature } = gatewaySign(
        payload,
        gatewayKP.privateKey,
        KeyAlgorithm.Ed25519,
      );

      const valid = verifyGatewaySignature(
        signedPayload,
        gatewaySignature,
        wrongKP.publicKey,
        KeyAlgorithm.Ed25519,
      );
      expect(valid).toBe(false);
    });

    it('detects tampered signature', () => {
      const gatewayKP = generateKeyPair(KeyAlgorithm.Ed25519);
      const payload = { deviceID: 'DEV-001', temperature: 5.0 };

      const { signedPayload, gatewaySignature } = gatewaySign(
        payload,
        gatewayKP.privateKey,
        KeyAlgorithm.Ed25519,
      );

      const valid = verifyGatewaySignature(
        signedPayload,
        gatewaySignature.slice(0, -4) + 'AAAA',
        gatewayKP.publicKey,
        KeyAlgorithm.Ed25519,
      );
      expect(valid).toBe(false);
    });
  });
});
