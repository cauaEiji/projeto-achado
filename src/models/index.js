import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';
// Esquema e índices são definidos só nas migrations; nunca usar sequelize.sync().
export const Product = sequelize.define('Product', {
  id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
  source: { type: DataTypes.STRING(40), allowNull: false },
  externalId: { type: DataTypes.STRING(200), allowNull: false },
  title: { type: DataTypes.STRING(500), allowNull: false },
  url: { type: DataTypes.TEXT, allowNull: false },
  imageUrl: { type: DataTypes.TEXT },
  currency: { type: DataTypes.STRING(3), allowNull: false, defaultValue: 'BRL' },
  lastPrice: { type: DataTypes.DECIMAL(12,2), validate: { min: 0.01 } },
  lastSeenAt: { type: DataTypes.DATE },
  isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true }
}, { tableName: 'products', underscored: true });
export const PriceHistory = sequelize.define('PriceHistory', {
  id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
  productId: { type: DataTypes.BIGINT, allowNull: false },
  price: { type: DataTypes.DECIMAL(12,2), allowNull: false, validate: { min: 0.01 } },
  observedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
}, { tableName: 'price_history', underscored: true, updatedAt: false });
export const PUBLICATION_STATUSES = Object.freeze(['pending', 'sent', 'failed']);
export const Publication = sequelize.define('Publication', {
  id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
  productId: { type: DataTypes.BIGINT, allowNull: false },
  price: { type: DataTypes.DECIMAL(12,2), allowNull: false },
  discountPercent: { type: DataTypes.DECIMAL(5,2), allowNull: false },
  status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'pending', validate: { isIn: [PUBLICATION_STATUSES] } },
  telegramMessageId: { type: DataTypes.BIGINT },
  publishedAt: { type: DataTypes.DATE }
}, { tableName: 'publications', underscored: true });
export const CouponPublication = sequelize.define('CouponPublication', {
  id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
  source: { type: DataTypes.STRING(40), allowNull: false },
  externalId: { type: DataTypes.STRING(200), allowNull: false },
  title: { type: DataTypes.STRING(500), allowNull: false },
  code: { type: DataTypes.STRING(100) },
  url: { type: DataTypes.TEXT, allowNull: false },
  imageUrl: { type: DataTypes.TEXT },
  endsAt: { type: DataTypes.DATE },
  status: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'pending', validate: { isIn: [PUBLICATION_STATUSES] } },
  telegramMessageId: { type: DataTypes.BIGINT },
  publishedAt: { type: DataTypes.DATE }
}, { tableName: 'coupon_publications', underscored: true });
Product.hasMany(PriceHistory, { foreignKey: 'productId' });
PriceHistory.belongsTo(Product, { foreignKey: 'productId' });
Product.hasMany(Publication, { foreignKey: 'productId' });
Publication.belongsTo(Product, { foreignKey: 'productId' });
