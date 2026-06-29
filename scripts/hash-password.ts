// Genera un hash scrypt para una contraseña, p. ej. SUPERADMIN_PASSWORD_HASH.
// Uso:  npx tsx scripts/hash-password.ts "mi-contraseña-segura"
import { hashPassword } from "../lib/password";

const password = process.argv[2];
if (!password) {
  console.error('Uso: npx tsx scripts/hash-password.ts "<contraseña>"');
  process.exit(1);
}

hashPassword(password).then((hash) => {
  console.log(hash);
});
