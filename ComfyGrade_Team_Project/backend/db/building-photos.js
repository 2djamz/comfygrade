require('dotenv').config();
const mysql = require('mysql2/promise');

const apiKey = process.env.GOOGLE_PLACES_API_KEY || process.env.GOOGLE_GEOCODING_API_KEY;

async function findPhotoReference(buildingName) {
  const query = encodeURIComponent(`${buildingName}, San Jose State University, San Jose, CA`);
  const findUrl = `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=${query}&inputtype=textquery&fields=place_id&key=${apiKey}`;
  const findRes = await fetch(findUrl);
  const findData = await findRes.json();
  const placeId = findData.candidates?.[0]?.place_id;
  if (!placeId) return null;

  const detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${placeId}&fields=photos&key=${apiKey}`;
  const detailsRes = await fetch(detailsUrl);
  const detailsData = await detailsRes.json();
  return detailsData.result?.photos?.[0]?.photo_reference ?? null;
}

async function main() {
  const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'comfygrade123',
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
    await new Promise((r) => setTimeout(r, 200)); // small delay, be gentle on rate limits
  }

  await pool.end();
  console.log('Done.');
}

main();