require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const mysql = require('mysql2/promise');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '1mb' })); // room for a profile photo
app.use(require('cookie-parser')());

app.use(express.static(path.join(__dirname, '..', 'docs')));

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'comfygrade_db',
});

const SJSU_CAMPUS = { lat: 37.3352, lng: -121.8811 };

function distanceMiles(a, b) {
  const R = 3958.8;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return R * c;
}

// GET locations API
app.get('/api/locations', async (req, res) => {
  try {
    const { noise, minSeating, seatingBucket, outletsBucket, accessType, amenities, q, maxDistance } = req.query;
    const lat = req.query.lat ? Number(req.query.lat) : SJSU_CAMPUS.lat;
    const lng = req.query.lng ? Number(req.query.lng) : SJSU_CAMPUS.lng;
    const origin = { lat, lng };

    let sql = 'SELECT * FROM locations WHERE 1=1';
    const params = [];

    if (noise) {
      sql += ' AND noise_level = ?';
      params.push(noise);
    }

    if (minSeating) {
      sql += ' AND (seating_max >= ? OR seating_min >= ?)';
      params.push(Number(minSeating), Number(minSeating));
    }

    if (seatingBucket === 'small') {
      sql += ' AND seating_max IS NOT NULL AND seating_max <= 20';
    } else if (seatingBucket === 'medium') {
      sql += ' AND seating_max IS NOT NULL AND seating_max BETWEEN 21 AND 50';
    } else if (seatingBucket === 'large') {
      sql += ' AND seating_max IS NOT NULL AND seating_max > 50';
    }

    if (outletsBucket === 'low') {
      sql += ' AND outlets_max IS NOT NULL AND outlets_max <= 5';
    } else if (outletsBucket === 'moderate') {
      sql += ' AND outlets_max IS NOT NULL AND outlets_max BETWEEN 6 AND 10';
    } else if (outletsBucket === 'high') {
      sql += ' AND outlets_max IS NOT NULL AND outlets_max > 10';
    }

    if (accessType) {
      sql += ' AND access_type = ?';
      params.push(accessType);
    }

    if (amenities) {
      const keywords = String(amenities).split(',').map((k) => k.trim()).filter(Boolean);
      if (keywords.length) {
        sql += ' AND (' + keywords.map(() => 'notes LIKE ?').join(' OR ') + ')';
        keywords.forEach((k) => params.push(`%${k}%`));
      }
    }

    if (q) {
      sql += ' AND (building_name LIKE ? OR floor_desc LIKE ? OR notes LIKE ?)';
      const term = `%${q}%`;
      params.push(term, term, term);
    }

    const [rawRows] = await pool.query(sql, params);

    let rows = rawRows.map((row) => ({
      ...row,
      distanceMiles:
        row.lat != null && row.lng != null
          ? Math.round(distanceMiles(origin, { lat: row.lat, lng: row.lng }) * 10) / 10
          : null,
    }));

    if (maxDistance && !q) {
  const radius = Number(maxDistance);
  rows = rows.filter((row) => row.distanceMiles != null && row.distanceMiles <= radius);
}

    rows.sort((a, b) => {
      if (a.distanceMiles == null && b.distanceMiles == null) return 0;
      if (a.distanceMiles == null) return 1;
      if (b.distanceMiles == null) return -1;
      return a.distanceMiles - b.distanceMiles;
    });

    res.json({ origin, count: rows.length, results: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'server_error' });
  }
});

app.get('/api/nearby-food', async (req, res) => {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const radiusMiles = req.query.radius ? Number(req.query.radius) : 1;
    if (!lat || !lng) return res.status(400).json({ error: 'lat_lng_required' });

    const radiusMeters = Math.round(radiusMiles * 1609.34);
    const apiKey = process.env.GOOGLE_PLACES_API_KEY || process.env.GOOGLE_GEOCODING_API_KEY;
    if (!apiKey) return res.json({ count: 0, results: [] });

    const origin = { lat, lng };
    const seen = new Map();

    for (const type of ['cafe', 'restaurant']) {
      const r = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask':
            'places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.currentOpeningHours.openNow,places.photos',
        },
        body: JSON.stringify({
          includedTypes: [type],
          maxResultCount: 20,
          locationRestriction: {
            circle: { center: { latitude: lat, longitude: lng }, radius: radiusMeters },
          },
        }),
      });
      const data = await r.json();
      if (!r.ok) {
        console.warn('Places API error:', data.error?.status, data.error?.message);
        continue;
      }
      for (const place of data.places || []) {
        if (seen.has(place.id)) continue;
        const plat = place.location?.latitude ?? null;
        const plng = place.location?.longitude ?? null;
        seen.set(place.id, {
          id: `google-${place.id}`,
          source: 'google',
          building_name: place.displayName?.text || null,
          floor_desc: place.formattedAddress || null,
          lat: plat,
          lng: plng,
          rating: place.rating ?? null,
          open_now: place.currentOpeningHours?.openNow ?? null,
          place_id: place.id,
          photo_reference: place.photos?.[0]?.name ?? null,
          distanceMiles:
            plat != null && plng != null
              ? Math.round(distanceMiles(origin, { lat: plat, lng: plng }) * 10) / 10
              : null,
        });
      }
    }

    const results = [...seen.values()];
    res.json({ count: results.length, results });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'server_error' });
  }
});

app.get('/api/place-photo', async (req, res) => {
  try {
    const ref = req.query.ref;
    const maxwidth = req.query.maxwidth || 400;
    if (!ref) return res.status(400).json({ error: 'missing_ref' });

    const apiKey = process.env.GOOGLE_PLACES_API_KEY || process.env.GOOGLE_GEOCODING_API_KEY;
    if (!apiKey) return res.status(404).end();

    const googleUrl = `https://places.googleapis.com/v1/${ref}/media?maxWidthPx=${maxwidth}&key=${apiKey}`;
    const googleRes = await fetch(googleUrl);
    if (!googleRes.ok) return res.status(404).end();
    const buffer = Buffer.from(await googleRes.arrayBuffer());

    res.set('Content-Type', googleRes.headers.get('content-type') || 'image/jpeg');
    res.send(buffer);
  } catch (err) {
    console.error(err);
    res.status(500).end();
  }
});


// ---- Login/signup (EJ's authRoutes.js) ----
const { initAuthTables, createAuthRouter } = require('./authRoutes');
const authRouter = createAuthRouter(pool);
app.use('/api/auth', authRouter);

// ---- Student profile + building details (profileRoutes.js) ----
// Saved buildings, reviews, floor conditions, profile info and photo
const { initProfileTables, createProfileRouter } = require('./profileRoutes');
app.use('/api', createProfileRouter(pool, authRouter.requireAuth));

// Login tables first, then the profile tables that point at them
Promise.resolve(initAuthTables(pool))
  .then(() => initProfileTables(pool))
  .catch(err => console.error('Table setup failed:', err));


// ---- Load Google Maps with the key from .env (keeps it out of the HTML/GitHub) ----
app.get('/api/maps-loader.js', (req, res) => {
  const src = 'https://maps.googleapis.com/maps/api/js?key=' +
    encodeURIComponent(process.env.GOOGLE_MAPS_JS_KEY || '') + '&callback=initComfyGradeMap';
  res.type('application/javascript').send(
    '(function(){var s=document.createElement("script");s.src=' + JSON.stringify(src) +
    ';s.async=true;document.head.appendChild(s);})();'
  );
});

app.listen(PORT, () => {
  console.log(`ComfyGrade server running on http://localhost:${PORT}`);
});