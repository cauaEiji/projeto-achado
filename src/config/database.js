import 'dotenv/config';
import { Sequelize } from 'sequelize';
import dbConfig from '../../sequelize-config.cjs';
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL não configurada');
const env = process.env.NODE_ENV ?? 'development';
if (!dbConfig[env]) throw new Error(`Ambiente de banco desconhecido: ${env}`);
const { use_env_variable: _, ...options } = dbConfig[env];
export const sequelize = new Sequelize(process.env.DATABASE_URL, {
  ...options,
  pool: { max: Number(process.env.DATABASE_POOL_MAX ?? 5), idle: 10000 }
});
