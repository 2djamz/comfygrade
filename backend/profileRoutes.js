// ComfyGrade: Student Profile + Building Details API
//
// Hooked up in app.js:
//   const authRouter = createAuthRouter(pool);
//   app.use('/api/auth', authRouter);
//   app.use('/api', createProfileRouter(pool, authRouter.requireAuth));
//
// Building info (names, floors, seating) comes from docs/buildings-data.js, the same file the pages use.
// The database stores everything that belongs to a student:
//   user_profiles      major, university, study preferences, profile photo
//   saved_buildings    which buildings a student saved
//   building_reviews   star rating + review for one floor of a building
//   floor_conditions   "how busy / noisy / outlets / seating" updates from students

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const express = require('express');

// ---------- Building data (shared with the frontend) ----------
// Works whether this backend folder sits one or two levels below docs/
const DATA_FILE = [
  path.join(__dirname, '..', '..', 'docs', 'buildings-data.js'),
  path.join(__dirname, '..', 'docs', 'buildings-data.js'),
].find((file) => fs.existsSync(file));
if (!DATA_FILE) throw new Error('Could not find docs/buildings-data.js. Put it in the docs folder.');
function loadBuildings() {
  const context = {};
  vm.runInNewContext(`${fs.readFileSync(DATA_FILE, 'utf8')}\nthis.buildings = buildings;`, context);
  return context.buildings;
}
const BUILDINGS = loadBuildings();

// The team's `locations` table spells some building names differently
const LOCATION_NAME_TO_ID = {
  'wellness center': 'wellness',
  'charles w. davidson college of engineering': 'engineering',
  'student union': 'student-union',
  'spartan complex': 'spartan-complex',
  'srac': 'srac',
  'interdisciplinary science building': 'interdisciplinary-science',
  'dr. martin luther king jr. library': 'library',
  'sweeny hall': 'sweeny',
  'sweeney hall': 'sweeny',
  'boccardo business': 'bocardo-business',
  'clark hall': 'clark',
  'duncan hall': 'duncan',
};
for (const [id, b] of Object.entries(BUILDINGS)) LOCATION_NAME_TO_ID[b.name.toLowerCase()] = id;

const PREFERENCE_KEYS = ['wifi', 'food', 'quiet', 'seating', 'late', 'outlets'];
const REVIEW_TAGS = ['Quiet space', 'Good outlets', 'Comfortable seating', 'Great for groups', 'Too crowded'];
const MAX_PHOTO_CHARS = 700 * 1024; // a 400x400 JPEG from the page is ~40–80 KB

// ---------- Small helpers ----------
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const text = (v, max) => {
  const s = String(v ?? '').trim().slice(0, max);
  return s || null;
};
const parseJSON = (value, fallback) => {
  try { return value ? JSON.parse(value) : fallback; } catch { return fallback; }
};
// "Maria Lopez" -> "Maria L." so other students don't see full names
const shortName = (name, email) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return String(email || 'Student').split('@')[0];
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0];
};
const buildingOr404 = (req, res) => {
  const building = BUILDINGS[req.params.id];
  if (!building) res.status(404).json({ error: 'Building not found.' });
  return building;
};
const validFloor = (building, floor) =>
  Number.isInteger(floor) && floor >= 0 && floor < building.floors.length &&
  building.floors[floor].studySpace !== false;

async function initProfileTables(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_profiles (
      user_id     INT PRIMARY KEY,
      major       VARCHAR(100),
      university  VARCHAR(100),
      preferences TEXT,
      photo       MEDIUMTEXT,
      updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES auth_users(id) ON DELETE CASCADE
    )`);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS saved_buildings (
      user_id     INT NOT NULL,
      building_id VARCHAR(60) NOT NULL,
      created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, building_id),
      FOREIGN KEY (user_id) REFERENCES auth_users(id) ON DELETE CASCADE
    )`);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS building_reviews (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      user_id     INT NOT NULL,
      building_id VARCHAR(60) NOT NULL,
      floor_index INT NOT NULL,
      rating      TINYINT NOT NULL,
      comment     VARCHAR(1000) NOT NULL,
      tags        TEXT,
      created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX (building_id),
      FOREIGN KEY (user_id) REFERENCES auth_users(id) ON DELETE CASCADE
    )`);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS floor_conditions (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      user_id     INT NOT NULL,
      building_id VARCHAR(60) NOT NULL,
      floor_index INT NOT NULL,
      crowd       TINYINT NOT NULL,
      noise       TINYINT NOT NULL,
      outlets     TINYINT NOT NULL,
      seating     TINYINT NOT NULL,
      created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX (building_id, floor_index),
      FOREIGN KEY (user_id) REFERENCES auth_users(id) ON DELETE CASCADE
    )`);
}

function createProfileRouter(pool, requireAuth) {
  const router = express.Router();

  // Like requireAuth, but lets logged-out visitors through (req.user stays undefined)
  const optionalAuth = (req, res, next) => {
    const passThrough = { status: () => ({ json: () => next() }) };
    requireAuth(req, passThrough, next);
  };

  const reviewRow = (r, building, viewerId) => ({
    id: r.id,
    buildingId: r.building_id,
    buildingName: building ? building.name : r.building_id,
    floor: r.floor_index,
    floorName: building && building.floors[r.floor_index] ? building.floors[r.floor_index].name : 'Study area',
    rating: r.rating,
    text: r.comment,
    tags: parseJSON(r.tags, []),
    time: r.created_at,
    author: shortName(r.name, r.email),
    mine: viewerId != null && r.user_id === viewerId,
  });

  // ================= Student profile =================

  // Everything the profile page shows, in one request
  router.get('/profile', requireAuth, wrap(async (req, res) => {
    const userId = req.user.id;
    const [[profile]] = await pool.query('SELECT * FROM user_profiles WHERE user_id = ?', [userId]);
    const [savedRows] = await pool.query(
      'SELECT building_id, created_at FROM saved_buildings WHERE user_id = ? ORDER BY created_at DESC', [userId]);
    const [reviewRows] = await pool.query(
      `SELECT r.*, u.name, u.email FROM building_reviews r JOIN auth_users u ON u.id = r.user_id
        WHERE r.user_id = ? ORDER BY r.created_at DESC`, [userId]);

    res.json({
      user: { id: userId, name: req.user.name, email: req.user.email },
      profile: {
        major: profile ? profile.major : null,
        university: profile ? profile.university : null,
        preferences: parseJSON(profile && profile.preferences, []),
        photo: profile ? profile.photo : null,
      },
      saved: savedRows
        .filter((s) => BUILDINGS[s.building_id])
        .map((s) => ({ id: s.building_id, ...BUILDINGS[s.building_id], savedAt: s.created_at })),
      reviews: reviewRows.map((r) => reviewRow(r, BUILDINGS[r.building_id], userId)),
    });
  }));

  // Edit Profile + Study Preferences. Send only what changed.
  router.put('/profile', requireAuth, wrap(async (req, res) => {
    const b = req.body || {};
    const userId = req.user.id;

    if ('name' in b) {
      const name = text(b.name, 80);
      if (!name) return res.status(400).json({ error: 'Please enter your name.' });
      await pool.query('UPDATE auth_users SET name = ? WHERE id = ?', [name, userId]);
    }

    const [[current]] = await pool.query('SELECT * FROM user_profiles WHERE user_id = ?', [userId]);
    let preferences = current ? current.preferences : '[]';
    if ('preferences' in b) {
      if (!Array.isArray(b.preferences)) return res.status(400).json({ error: 'Preferences must be a list.' });
      preferences = JSON.stringify([...new Set(b.preferences)].filter((p) => PREFERENCE_KEYS.includes(p)));
    }
    const major = 'major' in b ? text(b.major, 100) : current ? current.major : null;
    const university = 'university' in b ? text(b.university, 100) : current ? current.university : null;

    await pool.query(
      `INSERT INTO user_profiles (user_id, major, university, preferences) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE major = VALUES(major), university = VALUES(university), preferences = VALUES(preferences)`,
      [userId, major, university, preferences]);
    res.json({ ok: true });
  }));

  // Profile picture: { photo: "data:image/jpeg;base64,..." } or { photo: null } to remove it
  router.put('/profile/photo', requireAuth, wrap(async (req, res) => {
    const photo = req.body ? req.body.photo : null;
    if (photo !== null) {
      if (typeof photo !== 'string' || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo)) {
        return res.status(400).json({ error: 'Please upload a JPG, PNG or WEBP image.' });
      }
      if (photo.length > MAX_PHOTO_CHARS) return res.status(413).json({ error: 'That picture is too large.' });
    }
    await pool.query(
      `INSERT INTO user_profiles (user_id, photo, preferences) VALUES (?, ?, '[]')
       ON DUPLICATE KEY UPDATE photo = VALUES(photo)`, [req.user.id, photo]);
    res.json({ ok: true });
  }));

  // ================= Building details =================

  // Teammates' spot cards link with a numeric location id: find which building that is
  router.get('/buildings/from-location/:locationId', wrap(async (req, res) => {
    const [[row]] = await pool.query('SELECT building_name FROM locations WHERE id = ?', [Number(req.params.locationId) || 0]);
    const id = row && LOCATION_NAME_TO_ID[String(row.building_name).trim().toLowerCase()];
    if (!id) return res.status(404).json({ error: 'Building not found.' });
    res.json({ id });
  }));

  // Reviews, latest floor conditions, and (if logged in) whether you saved it
  router.get('/buildings/:id', optionalAuth, wrap(async (req, res) => {
    const building = buildingOr404(req, res);
    if (!building) return;
    const viewerId = req.user ? req.user.id : null;

    const [reviewRows] = await pool.query(
      `SELECT r.*, u.name, u.email FROM building_reviews r JOIN auth_users u ON u.id = r.user_id
        WHERE r.building_id = ? ORDER BY r.created_at DESC`, [req.params.id]);

    // newest update per floor
    const [condRows] = await pool.query(
      `SELECT c.* FROM floor_conditions c
         JOIN (SELECT floor_index, MAX(id) AS id FROM floor_conditions WHERE building_id = ? GROUP BY floor_index) latest
           ON latest.id = c.id`, [req.params.id]);
    const conditions = {};
    condRows.forEach((c) => {
      conditions[c.floor_index] = { answers: [c.crowd, c.noise, c.outlets, c.seating], time: c.created_at };
    });

    let saved = false;
    if (viewerId) {
      const [[row]] = await pool.query(
        'SELECT 1 AS yes FROM saved_buildings WHERE user_id = ? AND building_id = ?', [viewerId, req.params.id]);
      saved = !!row;
    }

    res.json({
      id: req.params.id,
      loggedIn: !!viewerId,
      saved,
      conditions,
      reviews: reviewRows.map((r) => reviewRow(r, building, viewerId)),
    });
  }));

  // Save / unsave a building (shows up on the profile)
  router.post('/buildings/:id/save', requireAuth, wrap(async (req, res) => {
    if (!buildingOr404(req, res)) return;
    await pool.query('INSERT IGNORE INTO saved_buildings (user_id, building_id) VALUES (?, ?)', [req.user.id, req.params.id]);
    res.status(201).json({ saved: true });
  }));
  router.delete('/buildings/:id/save', requireAuth, wrap(async (req, res) => {
    await pool.query('DELETE FROM saved_buildings WHERE user_id = ? AND building_id = ?', [req.user.id, req.params.id]);
    res.json({ saved: false });
  }));

  // Floor condition update: { floor: 0, answers: [crowd, noise, outlets, seating] }, each 0–2
  router.post('/buildings/:id/conditions', requireAuth, wrap(async (req, res) => {
    const building = buildingOr404(req, res);
    if (!building) return;
    const floor = Number(req.body && req.body.floor);
    const answers = req.body && req.body.answers;
    if (!validFloor(building, floor)) return res.status(400).json({ error: 'Pick a floor with study space.' });
    if (!Array.isArray(answers) || answers.length !== 4 || !answers.every((a) => [0, 1, 2].includes(a))) {
      return res.status(400).json({ error: 'Please select an option for all four conditions.' });
    }
    await pool.query(
      `INSERT INTO floor_conditions (user_id, building_id, floor_index, crowd, noise, outlets, seating)
       VALUES (?, ?, ?, ?, ?, ?, ?)`, [req.user.id, req.params.id, floor, ...answers]);
    res.status(201).json({ ok: true });
  }));

  // ================= Reviews =================

  function readReview(body) {
    const rating = Number(body && body.rating);
    const comment = text(body && body.text, 1000);
    const tags = Array.isArray(body && body.tags) ? body.tags.filter((t) => REVIEW_TAGS.includes(t)) : [];
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { error: 'Please pick a rating from 1 to 5 stars.' };
    if (!comment) return { error: 'Please write a review.' };
    return { rating, comment, tags: JSON.stringify([...new Set(tags)]) };
  }

  router.post('/buildings/:id/reviews', requireAuth, wrap(async (req, res) => {
    const building = buildingOr404(req, res);
    if (!building) return;
    const floor = Number(req.body && req.body.floor);
    if (!validFloor(building, floor)) return res.status(400).json({ error: 'Pick a floor with study space.' });
    const r = readReview(req.body);
    if (r.error) return res.status(400).json({ error: r.error });
    await pool.query(
      `INSERT INTO building_reviews (user_id, building_id, floor_index, rating, comment, tags)
       VALUES (?, ?, ?, ?, ?, ?)`, [req.user.id, req.params.id, floor, r.rating, r.comment, r.tags]);
    res.status(201).json({ ok: true });
  }));

  // Edit your own review (from the profile's My Reviews tab)
  router.put('/reviews/:id', requireAuth, wrap(async (req, res) => {
    const r = readReview(req.body);
    if (r.error) return res.status(400).json({ error: r.error });
    const [result] = await pool.query(
      'UPDATE building_reviews SET rating = ?, comment = ? WHERE id = ? AND user_id = ?',
      [r.rating, r.comment, Number(req.params.id) || 0, req.user.id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Review not found.' });
    res.json({ ok: true });
  }));

  router.delete('/reviews/:id', requireAuth, wrap(async (req, res) => {
    const [result] = await pool.query(
      'DELETE FROM building_reviews WHERE id = ? AND user_id = ?', [Number(req.params.id) || 0, req.user.id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Review not found.' });
    res.json({ ok: true });
  }));

  return router;
}

module.exports = { initProfileTables, createProfileRouter };
