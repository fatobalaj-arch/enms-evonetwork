"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");

const workflow = fs.readFileSync(".github/workflows/evo-monthly-backup.yml", "utf8");
const checks = [
  ["encryption passphrase is a required Actions secret", /BACKUP_ENCRYPTION_PASSPHRASE: \$\{\{ secrets\.BACKUP_ENCRYPTION_PASSPHRASE \}\}/.test(workflow) && /BACKUP_ENCRYPTION_PASSPHRASE is missing/.test(workflow)],
  ["AES-256 symmetric encryption is mandatory", /--symmetric --cipher-algo AES256/.test(workflow)],
  ["GPG reads the passphrase from a protected temporary file", /--passphrase-file "\$passphrase_file"/.test(workflow)],
  ["passphrase is not exposed in process arguments", !/--passphrase "\$BACKUP_ENCRYPTION_PASSPHRASE"/.test(workflow)],
  ["encrypted archive is verified before plaintext deletion", /--decrypt "\$encrypted" \| tar -tzf -/.test(workflow) && /shred -u "\$archive"/.test(workflow)],
  ["only encrypted archives are uploaded", /evo-supabase-backup-\*\.tar\.gz\.gpg/.test(workflow) && !/evo-supabase-backup-\*\.tar\.gz\n/.test(workflow)],
  ["checksum is generated from the encrypted archive", /sha256sum "\$encrypted" > backup-archive\.sha256/.test(workflow)],
  ["email attaches only encrypted archive files", /glob\.glob\("evo-supabase-backup-\*\.tar\.gz\.gpg"\)/.test(workflow) && /subtype="octet-stream"/.test(workflow)],
  ["oversized archive is retained as artifact and linked, not sent unencrypted", /artifact retention: 90 days/.test(workflow)]
];
let failed = 0;
for (const [name, ok] of checks) {
  process.stdout.write(`${ok ? "PASS" : "FAIL"} ${name}\n`);
  if (!ok) failed++;
}
assert.equal(failed, 0, `${failed} backup encryption checks failed`);
