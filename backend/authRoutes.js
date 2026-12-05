const crypto = require('crypto');
const express = require('express');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');

const IS_PROD = process.env.NODE_ENV === 'production';
const PORT = process.env.PORT || 3000;
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',').map((s) => s.trim()).filter(Boolean);
const FRONTEND_URL = (process.env.FRONTEND_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const RESET_TTL_MS = 60 * 60 * 1000;

let JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  if (IS_PROD) {
    console.error('Set JWT_SECRET in your environment.');
    process.exit(1);
  }
  JWT_SECRET = crypto.randomBytes(32).toString('hex');
  console.warn('JWT_SECRET is not set: using a temporary one. Everyone is logged out when the server restarts.');
}

const corsOptions = {
  origin(origin, cb) {
    if (!origin || !IS_PROD || ALLOWED_ORIGINS.includes(origin)) return cb(null, true);
    cb(null, false);
  },
  credentials: true,
};

async function initAuthTables(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS auth_users (
      id                  INT AUTO_INCREMENT PRIMARY KEY,
      email               VARCHAR(255) NOT NULL UNIQUE,
      name                VARCHAR(80),
      password_hash       VARCHAR(255) NOT NULL,
      password_changed_at DATETIME NULL,
      created_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS auth_password_resets (
      id         INT AUTO_INCREMENT PRIMARY KEY,
      user_id    INT NOT NULL,
      token_hash CHAR(64) NOT NULL UNIQUE,
      expires_at DATETIME NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES auth_users(id) ON DELETE CASCADE
    )`);
}

const mailer = process.env.SMTP_HOST
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
    })
  : null;

async function sendResetEmail(to, link) {
  if (!mailer) {
    if (IS_PROD) console.warn('SMTP is not configured; cannot send reset email.');
    else console.log(`\n[DEV] Password reset link for ${to}:\n${link}\n`);
    return;
  }
  await mailer.sendMail({
    from: process.env.MAIL_FROM || 'ComfyGrade <no-reply@example.com>',
    to,
    subject: 'Reset your ComfyGrade password',
    text:
      `We received a request to reset your ComfyGrade password.\n\n` +
      `Open this link within 1 hour to choose a new one:\n${link}\n\n` +
      `If you didn't ask for this, you can ignore this email.`,
    html:
      `<p>We received a request to reset your ComfyGrade password.</p>` +
      `<p><a href="${link}">Choose a new password</a> (valid for 1 hour).</p>` +
      `<p>If you didn't ask for this, you can ignore this email.</p>`,
  });
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normalizeEmail = (e) => String(e || '').trim().toLowerCase();
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const DUMMY_HASH = bcrypt.hashSync('dummy-password', 12);

const COOKIE_NAME = 'cg_token';
const cookieOptions = {
  httpOnly: true,
  secure: IS_PROD,
  sameSite: IS_PROD ? 'none' : 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: '/',
};

const issueToken = (user) => jwt.sign({ sub: user.id }, JWT_SECRET, { expiresIn: '7d' });
const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name });

function validatePassword(password) {
  if (password.length < 8 || password.length > 128) return 'Password must be 8–128 characters.';
  return null;
}

function createAuthRouter(pool) {
  const router = express.Router();

  const requireAuth = wrap(async (req, res, next) => {
    const header = req.headers.authorization || '';
    const token = req.cookies[COOKIE_NAME] || (header.startsWith('Bearer ') ? header.slice(7) : null);
    if (!token) return res.status(401).json({ error: 'Not authenticated' });

    let payload;
    try { payload = jwt.verify(token, JWT_SECRET); }
    catch { return res.status(401).json({ error: 'Invalid or expired session' }); }

    const [rows] = await pool.query(
      'SELECT id, email, name, password_changed_at FROM auth_users WHERE id = ?', [payload.sub]);
    const user = rows[0];
    if (!user) return res.status(401).json({ error: 'Not authenticated' });

    if (user.password_changed_at &&
        payload.iat < Math.floor(new Date(user.password_changed_at).getTime() / 1000)) {
      return res.status(401).json({ error: 'Session expired. Please log in again.' });
    }
    req.user = user;
    next();
  });
  router.requireAuth = requireAuth;

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, max: 30,
    standardHeaders: true, legacyHeaders: false,
    message: { error: 'Too many attempts. Please try again later.' },
  });
  const resetLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, max: 10,
    standardHeaders: true, legacyHeaders: false,
    message: { error: 'Too many reset requests. Please try again later.' },
  });

  router.post('/signup', authLimiter, wrap(async (req, res) => {
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password || '');
    const name = String(req.body.name || '').trim().slice(0, 80) || null;

    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
    const pwError = validatePassword(password);
    if (pwError) return res.status(400).json({ error: pwError });

    const hash = await bcrypt.hash(password, 12);
    try {
      const [result] = await pool.query(
        'INSERT INTO auth_users (email, name, password_hash) VALUES (?, ?, ?)',
        [email, name, hash]);
      const user = { id: result.insertId, email, name };
      const token = issueToken(user);
      res.cookie(COOKIE_NAME, token, cookieOptions);
      res.status(201).json({ user: publicUser(user), token });
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY')
        return res.status(409).json({ error: 'An account with that email already exists.' });
      throw err;
    }
  }));

  router.post('/login', authLimiter, wrap(async (req, res) => {
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password || '');
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });

    const [rows] = await pool.query('SELECT * FROM auth_users WHERE email = ?', [email]);
    const user = rows[0];
    const ok = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
    if (!user || !ok) return res.status(401).json({ error: 'Incorrect email or password.' });

    const token = issueToken(user);
    res.cookie(COOKIE_NAME, token, cookieOptions);
    res.json({ user: publicUser(user), token });
  }));

  router.post('/logout', (_req, res) => {
    res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: undefined });
    res.json({ ok: true });
  });

  router.get('/me', requireAuth, (req, res) => {
    res.json({ user: publicUser(req.user) });
  });

  router.post('/forgot-password', resetLimiter, wrap(async (req, res) => {
    const email = normalizeEmail(req.body.email);
    console.log('[forgot-password] received for:', JSON.stringify(email));
    const generic = { message: 'If an account exists for that email, a reset link is on its way.' };
    if (!EMAIL_RE.test(email)) {
      console.log('[forgot-password] failed email format check');
      return res.json(generic);
    }

    const [rows] = await pool.query('SELECT id, email FROM auth_users WHERE email = ?', [email]);
    const user = rows[0];
    console.log('[forgot-password] user found:', !!user);
    if (user) {
      const rawToken = crypto.randomBytes(32).toString('hex');
      await pool.query('DELETE FROM auth_password_resets WHERE user_id = ?', [user.id]);
      await pool.query(
        'INSERT INTO auth_password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)',
        [user.id, sha256(rawToken), new Date(Date.now() + RESET_TTL_MS)]);

      const link = `${FRONTEND_URL}/reset-password.html?token=${rawToken}`;
      console.log('[forgot-password] sending to', user.email, 'link:', link);
      sendResetEmail(user.email, link)
        .then(() => console.log('[forgot-password] email sent OK'))
        .catch((err) => console.error('[forgot-password] EMAIL FAILED:', err));
    }
    res.json(generic);
  }));

  router.post('/reset-password', resetLimiter, wrap(async (req, res) => {
    const token = String(req.body.token || '');
    const password = String(req.body.password || '');
    const pwError = validatePassword(password);
    if (pwError) return res.status(400).json({ error: pwError });
    if (!token) return res.status(400).json({ error: 'Reset link is invalid or has expired.' });

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [rows] = await conn.query(
        'SELECT user_id FROM auth_password_resets WHERE token_hash = ? AND expires_at > ? FOR UPDATE',
        [sha256(token), new Date()]);
      if (!rows[0]) {
        await conn.rollback();
        return res.status(400).json({ error: 'Reset link is invalid or has expired.' });
      }
      const userId = rows[0].user_id;
      const hash = await bcrypt.hash(password, 12);
      await conn.query(
        'UPDATE auth_users SET password_hash = ?, password_changed_at = ? WHERE id = ?',
        [hash, new Date(), userId]);
      await conn.query('DELETE FROM auth_password_resets WHERE user_id = ?', [userId]);
      await conn.commit();
      res.json({ message: 'Password updated. You can now log in.' });
    } catch (err) {
      await conn.rollback().catch(() => {});
      throw err;
    } finally {
      conn.release();
    }
  }));

  router.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong.' });
  });

  return router;
}

module.exports = { corsOptions, initAuthTables, createAuthRouter };
