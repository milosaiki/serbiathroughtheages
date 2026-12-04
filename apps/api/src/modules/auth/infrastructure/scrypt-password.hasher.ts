import {
  randomBytes,
  scrypt,
  type ScryptOptions,
  timingSafeEqual,
} from 'node:crypto';
import { PasswordHasher } from '../domain/auth.ports.js';

export type ScryptParams = {
  /** log2 of the CPU/memory cost N. */
  readonly logN: number;
  readonly r: number;
  readonly p: number;
  readonly keyLength: number;
  readonly saltLength: number;
};

/** OWASP Password Storage Cheat Sheet minimum for scrypt: N=2^17, r=8, p=1. */
export const DEFAULT_SCRYPT_PARAMS: ScryptParams = {
  logN: 17,
  r: 8,
  p: 1,
  keyLength: 64,
  saltLength: 16,
};

const PREFIX = 'scrypt';
// scrypt$ln=17,r=8,p=1$<salt base64url>$<key base64url>
const FORMAT =
  /^scrypt\$ln=(\d{1,2}),r=(\d{1,2}),p=(\d{1,2})\$([A-Za-z0-9_-]+)\$([A-Za-z0-9_-]+)$/;

function derive(
  password: string,
  salt: Buffer,
  keyLength: number,
  params: ScryptParams,
): Promise<Buffer> {
  const N = 2 ** params.logN;
  const options: ScryptOptions = {
    N,
    r: params.r,
    p: params.p,
    maxmem: 256 * N * params.r,
  };
  return new Promise((resolve, reject) => {
    scrypt(
      password.normalize('NFKC'),
      salt,
      keyLength,
      options,
      (error, key) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(key);
      },
    );
  });
}

type Parsed = { params: ScryptParams; salt: Buffer; key: Buffer };

function parse(stored: string): Parsed | null {
  const match = FORMAT.exec(stored);
  if (!match) {
    return null;
  }
  const [, logN, r, p, salt, key] = match;
  const params: ScryptParams = {
    logN: Number(logN),
    r: Number(r),
    p: Number(p),
    keyLength: 0,
    saltLength: 0,
  };
  // Bound the parameters so a tampered row cannot make verification hang or exhaust memory.
  if (
    params.logN < 10 ||
    params.logN > 20 ||
    params.r < 1 ||
    params.r > 16 ||
    params.p < 1 ||
    params.p > 4
  ) {
    return null;
  }
  const keyBuffer = Buffer.from(key, 'base64url');
  if (keyBuffer.length < 16 || keyBuffer.length > 128) {
    return null;
  }
  return { params, salt: Buffer.from(salt, 'base64url'), key: keyBuffer };
}

/**
 * ADAPTER: scrypt from node:crypto. Per-user random salt; the output string records its own
 * parameters so the cost can be raised later without invalidating existing hashes.
 */
export class ScryptPasswordHasher extends PasswordHasher {
  constructor(private readonly params: ScryptParams = DEFAULT_SCRYPT_PARAMS) {
    super();
  }

  async hash(password: string): Promise<string> {
    const salt = randomBytes(this.params.saltLength);
    const key = await derive(
      password,
      salt,
      this.params.keyLength,
      this.params,
    );
    const { logN, r, p } = this.params;
    return `${PREFIX}$ln=${logN},r=${r},p=${p}$${salt.toString('base64url')}$${key.toString('base64url')}`;
  }

  async verify(password: string, storedHash: string): Promise<boolean> {
    const parsed = parse(storedHash);
    if (!parsed) {
      return false;
    }
    const candidate = await derive(
      password,
      parsed.salt,
      parsed.key.length,
      parsed.params,
    );
    return timingSafeEqual(candidate, parsed.key);
  }
}
