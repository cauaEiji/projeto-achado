require('dotenv').config();
// Fonte única das opções do banco: usada pelo sequelize-cli e por src/config/database.js.
const ssl = process.env.DATABASE_SSL === 'true'
  ? { require: true, rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false' }
  : undefined;
const base = { use_env_variable: 'DATABASE_URL', dialect: 'postgres', logging: false, ...(ssl && { dialectOptions: { ssl } }) };
module.exports = { development: base, test: base, production: base };
