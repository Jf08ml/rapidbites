import { scrypt, randomBytes, timingSafeEqual, type ScryptOptions } from "node:crypto";

// Password hashing with Node's built-in scrypt — no external dependency.
// Stored format: "scrypt$N$r$p$saltBase64$hashBase64".
// IMPORTANT: only import this from the Node.js runtime (route handlers / server
// actions). It must never be pulled into the edge proxy bundle.

// Hand-rolled promise wrapper: promisify drops scrypt's options overload.
function scryptAsync(
  password: string,
  salt: Buffer,
  keylen: number,
  options: ScryptOptions
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keylen, options, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

const N = 16384; // CPU/memory cost
const R = 8;     // block size
const P = 1;     // parallelization
const KEYLEN = 64;
const SALT_BYTES = 16;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const derived = (await scryptAsync(password, salt, KEYLEN, { N, r: R, p: P })) as Buffer;
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${derived.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, nStr, rStr, pStr, saltB64, hashB64] = parts;
  const salt = Buffer.from(saltB64, "base64");
  const expected = Buffer.from(hashB64, "base64");
  const derived = (await scryptAsync(password, salt, expected.length, {
    N: Number(nStr),
    r: Number(rStr),
    p: Number(pStr),
  })) as Buffer;
  // timingSafeEqual requires equal lengths.
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

// Shared rule so signup, invite, and reset all agree on minimum strength.
export function isStrongEnough(password: string): boolean {
  return typeof password === "string" && password.length >= 8;
}
