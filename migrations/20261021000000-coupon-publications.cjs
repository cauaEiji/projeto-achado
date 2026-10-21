module.exports = {
  async up(q, S) {
    await q.sequelize.transaction(async (transaction) => {
      const opts = { transaction };
      await q.createTable('coupon_publications', {
        id: { type: S.BIGINT, primaryKey: true, autoIncrement: true },
        source: { type: S.STRING(40), allowNull: false },
        external_id: { type: S.STRING(200), allowNull: false },
        title: { type: S.STRING(500), allowNull: false },
        code: { type: S.STRING(100) },
        url: { type: S.TEXT, allowNull: false },
        image_url: { type: S.TEXT },
        ends_at: { type: S.DATE },
        status: { type: S.STRING(20), allowNull: false, defaultValue: 'pending' },
        telegram_message_id: { type: S.BIGINT },
        published_at: { type: S.DATE },
        created_at: { type: S.DATE, allowNull: false }, updated_at: { type: S.DATE, allowNull: false }
      }, opts);
      await q.sequelize.query(`
        ALTER TABLE coupon_publications ADD CONSTRAINT coupon_publications_status_check CHECK (status IN ('pending','sent','failed'));
      `, opts);
      // Cada cupom é publicado uma única vez, mesmo com corrida entre processos.
      await q.addIndex('coupon_publications', ['source', 'external_id'], { unique: true, name: 'coupon_publications_source_external_id', ...opts });
      // Contagem do limite diário: só os enviados.
      await q.addIndex('coupon_publications', ['published_at'],
        { name: 'coupon_publications_sent_published_at', where: { status: 'sent' }, ...opts });
    });
  },
  async down(q) {
    await q.dropTable('coupon_publications');
  }
};
