import { searchOffers } from '../src/jobs/searchOffers.job.js';
import { sequelize } from '../src/config/database.js';
try { await searchOffers(); } finally { await sequelize.close(); }
