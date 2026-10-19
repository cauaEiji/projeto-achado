module.exports = {
  async up(q, S) {
    await q.createTable('products', {
      id: { type: S.BIGINT, primaryKey: true, autoIncrement: true },
      source: { type: S.STRING(40), allowNull: false },
      external_id: { type: S.STRING(200), allowNull: false },
      title: { type: S.STRING(500), allowNull: false },
      url: { type: S.TEXT, allowNull: false },
      image_url: { type: S.TEXT },
      currency: { type: S.STRING(3), allowNull: false, defaultValue: 'BRL' },
      created_at: { type: S.DATE, allowNull: false }, updated_at: { type: S.DATE, allowNull: false }
    });
    await q.addIndex('products', ['source','external_id'], { unique: true });
    await q.createTable('price_history', {
      id: { type: S.BIGINT, primaryKey: true, autoIncrement: true },
      product_id: { type: S.BIGINT, allowNull: false, references: { model: 'products', key: 'id' }, onDelete: 'CASCADE' },
      price: { type: S.DECIMAL(12,2), allowNull: false },
      observed_at: { type: S.DATE, allowNull: false }, created_at: { type: S.DATE, allowNull: false }
    });
    await q.addIndex('price_history', ['product_id','observed_at']);
    await q.createTable('publications', {
      id: { type: S.BIGINT, primaryKey: true, autoIncrement: true },
      product_id: { type: S.BIGINT, allowNull: false, references: { model: 'products', key: 'id' }, onDelete: 'CASCADE' },
      price: { type: S.DECIMAL(12,2), allowNull: false },
      discount_percent: { type: S.DECIMAL(5,2), allowNull: false },
      status: { type: S.ENUM('pending','sent','failed'), allowNull: false, defaultValue: 'pending' },
      telegram_message_id: { type: S.BIGINT }, published_at: { type: S.DATE },
      created_at: { type: S.DATE, allowNull: false }, updated_at: { type: S.DATE, allowNull: false }
    });
    await q.addIndex('publications', ['status','published_at']);
  },
  async down(q) {
    await q.dropTable('publications'); await q.dropTable('price_history'); await q.dropTable('products');
    await q.sequelize.query('DROP TYPE IF EXISTS "enum_publications_status";');
  }
};
