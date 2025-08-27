import pkg from 'pg';
const { Pool } = pkg;

// Create PostgreSQL connection pool
export const pool = new Pool({
  connectionString: 'postgresql://testuser:JIQto1Vh8TbOawHe3BZhoE4XV1d3422y@dpg-d2natindiees73cdkfog-a.oregon-postgres.render.com/ttb_ki63',
  ssl: { rejectUnauthorized: false }
});

// Test connection
pool.on('connect', () => {
  console.log('✅ Connected to PostgreSQL database');
});

pool.on('error', (err) => {
  console.error('❌ Database connection error:', err);
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('🔌 Disconnecting from database...');
  await pool.end();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('🔌 Disconnecting from database...');
  await pool.end();
  process.exit(0);
});

// Helper function to generate unique IDs
export function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

// Helper function to execute queries
export async function query(text, params) {
  const client = await pool.connect();
  try {
    const result = await client.query(text, params);
    return result;
  } finally {
    client.release();
  }
}