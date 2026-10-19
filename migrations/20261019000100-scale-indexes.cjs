module.exports = {
  async up(q, S) {
    await q.sequelize.transaction(async (transaction) => {
      const opts = { transaction };

      // Estado mais recente desnormalizado: evita consultar price_history para a maioria das decisões.
      await q.addColumn('products', 'last_price', { type: S.DECIMAL(12,2) }, opts);
      await q.addColumn('products', 'last_seen_at', { type: S.DATE }, opts);
      await q.addColumn('products', 'is_active', { type: S.BOOLEAN, allowNull: false, defaultValue: true }, opts);

      // ENUM nativo é difícil de evoluir; VARCHAR + CHECK permite novos status com uma migration simples.
      await q.sequelize.query(`
        ALTER TABLE publications ALTER COLUMN status DROP DEFAULT;
        ALTER TABLE publications ALTER COLUMN status TYPE VARCHAR(20) USING status::text;
        ALTER TABLE publications ALTER COLUMN status SET DEFAULT 'pending';
        ALTER TABLE publications ADD CONSTRAINT publications_status_check CHECK (status IN ('pending','sent','failed'));
        DROP TYPE IF EXISTS "enum_publications_status";
      `, opts);

      // FK sem índice: "produto já publicado recentemente?" e o ON DELETE CASCADE fariam seq scan.
      await q.addIndex('publications', ['product_id', { name: 'published_at', order: 'DESC' }],
        { name: 'publications_product_id_published_at', ...opts });
      // Fila de envio: índice parcial, pequeno e só com o que está pendente.
      await q.addIndex('publications', ['created_at'],
        { name: 'publications_pending_created_at', where: { status: 'pending' }, ...opts });
      // Garante no banco no máximo um envio por produto por dia (horário de Brasília), mesmo com corrida entre processos.
      await q.sequelize.query(`
        CREATE UNIQUE INDEX publications_product_sent_daily_unique
          ON publications (product_id, ((published_at AT TIME ZONE 'America/Sao_Paulo')::date))
          WHERE status = 'sent';
      `, opts);
    });
  },
  async down(q, S) {
    await q.sequelize.transaction(async (transaction) => {
      const opts = { transaction };
      await q.sequelize.query('DROP INDEX IF EXISTS publications_product_sent_daily_unique;', opts);
      await q.removeIndex('publications', 'publications_pending_created_at', opts);
      await q.removeIndex('publications', 'publications_product_id_published_at', opts);
      await q.sequelize.query(`
        ALTER TABLE publications DROP CONSTRAINT publications_status_check;
        ALTER TABLE publications ALTER COLUMN status DROP DEFAULT;
        CREATE TYPE "enum_publications_status" AS ENUM ('pending','sent','failed');
        ALTER TABLE publications ALTER COLUMN status TYPE "enum_publications_status" USING status::"enum_publications_status";
        ALTER TABLE publications ALTER COLUMN status SET DEFAULT 'pending';
      `, opts);
      await q.removeColumn('products', 'is_active', opts);
      await q.removeColumn('products', 'last_seen_at', opts);
      await q.removeColumn('products', 'last_price', opts);
    });
  }
};
