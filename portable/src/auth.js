"use strict";
const argon2 = require("argon2");

async function authenticateLocal(db, credentials) {
  const identity = String(credentials?.identity || "").trim().replace(/\s+/g, " ");
  const password = String(credentials?.password || "");
  if (!identity || !password) throw new Error("Plotëso emrin/emailin dhe fjalëkalimin.");
  const user = db.prepare(`
    SELECT user_id, login_name, email, display_name, role, password_hash, active
    FROM evo_local_users
    WHERE login_name = ? COLLATE NOCASE OR email = ? COLLATE NOCASE
    LIMIT 2
  `).all(identity, identity);
  if (user.length !== 1 || !user[0].active) throw new Error("Emri ose fjalëkalimi nuk përputhet me llogarinë.");
  const valid = await argon2.verify(user[0].password_hash, password, { type: argon2.argon2id });
  if (!valid) throw new Error("Emri ose fjalëkalimi nuk përputhet me llogarinë.");
  db.prepare("UPDATE evo_local_users SET last_login_at = ? WHERE user_id = ?").run(new Date().toISOString(), user[0].user_id);
  return { user: { id: user[0].user_id, name: user[0].display_name, role: user[0].role } };
}
module.exports = { authenticateLocal };
