require('dotenv').config();
const mysql = require('mysql2/promise');

const SJSU_CAMPUS = { lat: 37.3352, lng: -121.8811 };
const apiKey = process.env.GOOGLE_PLACES_API_KEY || process.env.GOOGLE_GEOCODING_API_KEY;

async function findPhotoReference(buildingName) {
  const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': 'places.id,places.displayName,places.photos',
    },
    body: JSON.stringify({
      textQuery: `${buildingName}, San Jose State University, San Jose, CA`,
      locationBias: {
        circle: {
          center: { latitude: SJSU_CAMPUS.lat, longitude: SJSU_CAMPUS.lng },
          radius: 1000,
        },
      },
      maxResultCount: 1,
    }),
  });

  const data = await r.json();
  if (!r.ok) {
    console.warn('  Places API error:', data.error?.message);
    return null;
  }
  return data.places?.[0]?.photos?.[0]?.name ?? null;
}

async function main() {
  const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'comfygrade_db',
  });

  const [rows] = await pool.query('SELECT id, building_name FROM locations');

  for (const row of rows) {
    console.log(`Looking up: ${row.building_name}`);
    try {
      const photoRef = await findPhotoReference(row.building_name);
      if (photoRef) {
        await pool.query('UPDATE locations SET photo_reference = ? WHERE id = ?', [photoRef, row.id]);
        console.log('  ✓ found photo');
      } else {
        console.log('  ✗ no photo found');
      }
    } catch (err) {
      console.error(`  error for ${row.building_name}:`, err.message);
    }
    await new Promise((r) => setTimeout(r, 200)); 
  }

  await pool.end();
  console.log('Done.');
}

main();