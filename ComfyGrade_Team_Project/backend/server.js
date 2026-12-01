require('dotenv').config();
const crypto = require('crypto');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const { Pool } = require('pg');

const PORT = process.env.PORT || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const JWT_SECRET = process.env.JWT_SECRET;
const FRONTEND_URL = (process.env.FRONTEND_URL || '').replace(/\/$/, '');
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',').map(s => s.trim()).filter(Boolean);
const RESET_TTL_MS = 60 * 60 * 1000; // reset links last 1 hour

if (!JWT_SECRET || JWT_SECRET === 'change-me') {
  console.error('Set a strong JWT_SECRET in your environment.');
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error('Set DATABASE_URL to your Postgres connection string.');
  process.exit(1);
}

// ---------- Database ----------
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
});

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id                  SERIAL PRIMARY KEY,
      email               TEXT NOT NULL UNIQUE,
      name                TEXT,
      password_hash       TEXT NOT NULL,
      password_changed_at TIMESTAMPTZ,
      created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS password_resets (
      id         SERIAL PRIMARY KEY,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
}

// ---------- Email ----------
const mailer = process.env.SMTP_HOST
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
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

// ---------- Helpers ----------
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normalizeEmail = e => String(e || '').trim().toLowerCase();
const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');
const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);

// Keeps login timing similar whether or not the email exists
const DUMMY_HASH = bcrypt.hashSync('dummy-password', 12);

const COOKIE_NAME = 'cg_token';
const cookieOptions = {
  httpOnly: true,
  secure: IS_PROD,                       // required for SameSite=None
  sameSite: IS_PROD ? 'none' : 'lax',    // frontend (github.io) is cross-site in production
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: '/',
};

const issueToken = user => jwt.sign({ sub: user.id }, JWT_SECRET, { expiresIn: '7d' });
const publicUser = u => ({ id: u.id, email: u.email, name: u.name });

function validatePassword(password) {
  if (password.length < 8 || password.length > 128) return 'Password must be 8–128 characters.';
  return null;
}

const requireAuth = wrap(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = req.cookies[COOKIE_NAME] || (header.startsWith('Bearer ') ? header.slice(7) : null);
  if (!token) return res.status(401).json({ error: 'Not authenticated' });

  let payload;
  try { payload = jwt.verify(token, JWT_SECRET); }
  catch { return res.status(401).json({ error: 'Invalid or expired session' }); }

  const { rows } = await pool.query(
    'SELECT id, email, name, password_changed_at FROM users WHERE id = $1', [payload.sub]);
  const user = rows[0];
  if (!user) return res.status(401).json({ error: 'Not authenticated' });

  // Sessions issued before a password reset are no longer valid
  if (user.password_changed_at &&
      payload.iat < Math.floor(new Date(user.password_changed_at).getTime() / 1000)) {
    return res.status(401).json({ error: 'Session expired. Please log in again.' });
  }
  req.user = user;
  next();
});

// ---------- App ----------
const app = express();
if (IS_PROD) app.set('trust proxy', 1); // behind Render/Railway/Fly etc.

app.use(helmet());
app.use(cors({
  origin(origin, cb) {
    if (!origin || ALLOWED_ORIGINS.includes(origin)) return cb(null, true);
    cb(new Error('Origin not allowed by CORS'));
  },
  credentials: true,
}));
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 20,
  standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again later.' },
});
const resetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, max: 5,
  standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many reset requests. Please try again later.' },
});

app.get('/api/health', wrap(async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ ok: true });
}));

// Sign up
app.post('/api/auth/signup', authLimiter, wrap(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const password = String(req.body.password || '');
  const name = String(req.body.name || '').trim().slice(0, 80) || null;

  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
  const pwError = validatePassword(password);
  if (pwError) return res.status(400).json({ error: pwError });

  const hash = await bcrypt.hash(password, 12);
  try {
    const { rows } = await pool.query(
      'INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) RETURNING id, email, name',
      [email, name, hash]);
    const user = rows[0];
    const token = issueToken(user);
    res.cookie(COOKIE_NAME, token, cookieOptions);
    res.status(201).json({ user: publicUser(user), token });
  } catch (err) {
    if (err.code === '23505') // unique_violation
      return res.status(409).json({ error: 'An account with that email already exists.' });
    throw err;
  }
}));

// Log in
app.post('/api/auth/login', authLimiter, wrap(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const password = String(req.body.password || '');
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });

  const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
  const user = rows[0];
  const ok = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
  if (!user || !ok) return res.status(401).json({ error: 'Incorrect email or password.' });

  const token = issueToken(user);
  res.cookie(COOKIE_NAME, token, cookieOptions);
  res.json({ user: publicUser(user), token });
}));

// Log out
app.post('/api/auth/logout', (_req, res) => {
  res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: undefined });
  res.json({ ok: true });
});

// Current user
app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

// Forgot password: always answers the same way so emails can't be enumerated
app.post('/api/auth/forgot-password', resetLimiter, wrap(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const generic = { message: 'If an account exists for that email, a reset link is on its way.' };
  if (!EMAIL_RE.test(email)) return res.json(generic);

  const { rows } = await pool.query('SELECT id, email FROM users WHERE email = $1', [email]);
  const user = rows[0];
  if (user) {
    const rawToken = crypto.randomBytes(32).toString('hex');
    await pool.query('DELETE FROM password_resets WHERE user_id = $1', [user.id]);
    await pool.query(
      'INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES ($1, $2, $3)',
      [user.id, sha256(rawToken), new Date(Date.now() + RESET_TTL_MS)]);

    const link = `${FRONTEND_URL}/reset-password.html?token=${rawToken}`;
    // Not awaited, so response time doesn't reveal whether the account exists
    sendResetEmail(user.email, link).catch(err => console.error('Reset email failed:', err));
  }
  res.json(generic);
}));

// Reset password
app.post('/api/auth/reset-password', resetLimiter, wrap(async (req, res) => {
  const token = String(req.body.token || '');
  const password = String(req.body.password || '');
  const pwError = validatePassword(password);
  if (pwError) return res.status(400).json({ error: pwError });
  if (!token) return res.status(400).json({ error: 'Reset link is invalid or has expired.' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT user_id FROM password_resets WHERE token_hash = $1 AND expires_at > now() FOR UPDATE',
      [sha256(token)]);
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Reset link is invalid or has expired.' });
    }
    const userId = rows[0].user_id;
    const hash = await bcrypt.hash(password, 12);
    await client.query(
      'UPDATE users SET password_hash = $1, password_changed_at = now() WHERE id = $2', [hash, userId]);
    await client.query('DELETE FROM password_resets WHERE user_id = $1', [userId]);
    await client.query('COMMIT');
    res.json({ message: 'Password updated. You can now log in.' });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}));

// Error handler
app.use((err, _req, res, _next) => {
  if (err.message === 'Origin not allowed by CORS') return res.status(403).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong.' });
});

initDb()
  .then(() => app.listen(PORT, () => console.log(`ComfyGrade API listening on :${PORT}`)))
  .catch(err => { console.error('Database init failed:', err); process.exit(1); });
