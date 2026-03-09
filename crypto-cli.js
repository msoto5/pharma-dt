#!/usr/bin/env node
/**
 * crypto-cli.js — Pharma DT Crypto CLI
 *
 * Utility for key generation, gateway signing, and verification.
 * Used by sensor-simulator.sh / gateway for signed telemetry.
 *
 * Commands:
 *   generate-keys <algorithm>         → outputs JSON {publicKey, privateKey, algorithm}
 *   gateway-sign <payload-json> <private-key-b64> <algorithm>
 *   verify <signed-payload> <signature-b64> <public-key-b64> <algorithm>
 */

const crypto = require('crypto');

const command = process.argv[2];

function canonicalize(obj) {
  return JSON.stringify(obj, Object.keys(obj).sort());
}

function sign(data, privKeyB64, algorithm) {
  const privDer = Buffer.from(privKeyB64, 'base64');
  const keyObj = crypto.createPrivateKey({ key: privDer, format: 'der', type: 'pkcs8' });

  if (algorithm === 'Ed25519') {
    return crypto.sign(null, Buffer.from(data, 'utf8'), keyObj).toString('base64');
  }
  if (algorithm === 'ECDSA-P256') {
    return crypto.sign('SHA256', Buffer.from(data, 'utf8'), keyObj).toString('base64');
  }
  throw new Error(`Unsupported algorithm: ${algorithm}`);
}

function verifySignature(data, sigB64, pubKeyB64, algorithm) {
  const pubDer = Buffer.from(pubKeyB64, 'base64');
  const keyObj = crypto.createPublicKey({ key: pubDer, format: 'der', type: 'spki' });
  const sig = Buffer.from(sigB64, 'base64');

  if (algorithm === 'Ed25519') {
    return crypto.verify(null, Buffer.from(data, 'utf8'), keyObj, sig);
  }
  if (algorithm === 'ECDSA-P256') {
    return crypto.verify('SHA256', Buffer.from(data, 'utf8'), keyObj, sig);
  }
  throw new Error(`Unsupported algorithm: ${algorithm}`);
}

switch (command) {
  case 'generate-keys': {
    const algo = process.argv[3] || 'Ed25519';
    let pair;
    if (algo === 'Ed25519') {
      pair = crypto.generateKeyPairSync('ed25519', {
        publicKeyEncoding: { type: 'spki', format: 'der' },
        privateKeyEncoding: { type: 'pkcs8', format: 'der' },
      });
    } else if (algo === 'ECDSA-P256') {
      pair = crypto.generateKeyPairSync('ec', {
        namedCurve: 'P-256',
        publicKeyEncoding: { type: 'spki', format: 'der' },
        privateKeyEncoding: { type: 'pkcs8', format: 'der' },
      });
    } else {
      console.error('Unsupported algorithm:', algo);
      process.exit(1);
    }
    console.log(JSON.stringify({
      publicKey: Buffer.from(pair.publicKey).toString('base64'),
      privateKey: Buffer.from(pair.privateKey).toString('base64'),
      algorithm: algo,
    }));
    break;
  }

  case 'gateway-sign': {
    const payload = JSON.parse(process.argv[3]);
    const privKey = process.argv[4];
    const algo = process.argv[5] || 'Ed25519';
    const signedPayload = canonicalize(payload);
    const gatewaySignature = sign(signedPayload, privKey, algo);
    console.log(JSON.stringify({
      signedPayload,
      gatewaySignature,
      gatewayAlgorithm: algo,
    }));
    break;
  }

  case 'verify': {
    const signedPayload = process.argv[3];
    const sigB64 = process.argv[4];
    const pubKey = process.argv[5];
    const algo = process.argv[6] || 'Ed25519';
    const valid = verifySignature(signedPayload, sigB64, pubKey, algo);
    console.log(JSON.stringify({ valid }));
    break;
  }

  default:
    console.error('Usage: crypto-cli.js <command> [args...]');
    console.error('  generate-keys [Ed25519|ECDSA-P256]');
    console.error('  gateway-sign <payload-json> <priv-key-b64> [algo]');
    console.error('  verify <signed-payload> <sig-b64> <pub-key-b64> [algo]');
    process.exit(1);
}
