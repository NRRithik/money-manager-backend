const { Pool } = require("pg");

let pool;

if (process.env.NODE_ENV === 'production') {
  // Production - Vercel with DATABASE_URL
  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {
      rejectUnauthorized: false
    }
  });
  console.log("✅ Connected to production database");
} else {
  // Development - local PostgreSQL
  pool = new Pool({
    user: process.env.DB_USER || "postgres",
    host: process.env.DB_HOST || "localhost",
    database: process.env.DB_NAME || "money_manager",
    password: process.env.DB_PASS || "password",
    port: process.env.DB_PORT || 5432,
  });
  console.log("✅ Connected to local database");
}

module.exports = pool;