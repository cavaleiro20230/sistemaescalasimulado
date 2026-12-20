const db = require('../config/db');

async function addColumnIfMissing(tableName, columnName, columnDefinition) {
    const [cols] = await db.query(`SHOW COLUMNS FROM \`${tableName}\` LIKE ?`, [columnName]);
    if (cols.length === 0) {
        await db.query(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${columnDefinition}`);
        console.log(`[Migration] Coluna '${columnName}' adicionada em '${tableName}'.`);
    }
}

async function addIndexIfMissing(tableName, indexName, indexDefinition) {
    const [indexes] = await db.query(`SHOW INDEX FROM \`${tableName}\` WHERE Key_name = ?`, [indexName]);
    if (indexes.length === 0) {
        await db.query(`ALTER TABLE \`${tableName}\` ADD INDEX \`${indexName}\` ${indexDefinition}`);
        console.log(`[Migration] Índice '${indexName}' criado em '${tableName}'.`);
    }
}

async function runMigration() {
    console.log('[Migration] Verificando campos analíticos da Fase 1 (BI / Governança)...');
    try {
        // 1. Timestamps e autoria na tabela schedules
        await addColumnIfMissing('schedules', 'created_at', 'TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP');
        await addColumnIfMissing('schedules', 'updated_at', 'TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP');
        await addColumnIfMissing('schedules', 'updated_by_user_id', 'INT NULL');

        // 2. Versionamento e rastreio de submissão/revisão em schedule_versions
        await addColumnIfMissing('schedule_versions', 'submitted_at', 'DATETIME NULL');
        await addColumnIfMissing('schedule_versions', 'revision_number', 'INT NOT NULL DEFAULT 1');
        await addColumnIfMissing('schedule_versions', 'supersedes_version_id', 'INT NULL');
        await addIndexIfMissing('schedule_versions', 'idx_sv_dept_week', '(`department`, `week_start_date`)');

        // 3. Vínculo por ID imutável (nullable para retrocompatibilidade) em schedule_version_data
        await addColumnIfMissing('schedule_version_data', 'collaborator_id', 'INT NULL');
        await addIndexIfMissing('schedule_version_data', 'idx_svd_collaborator_id', '(`collaborator_id`)');

        // 4. Capacidade física opcional por departamento
        await addColumnIfMissing('departments', 'physical_capacity', 'INT NULL');

        // 5. Metadados estruturados opcionais em audit_logs (para rastrear edições pós-publicação)
        await addColumnIfMissing('audit_logs', 'entity_type', 'VARCHAR(50) NULL');
        await addColumnIfMissing('audit_logs', 'entity_id', 'INT NULL');
        await addColumnIfMissing('audit_logs', 'department', 'VARCHAR(150) NULL');
        await addColumnIfMissing('audit_logs', 'week_start_date', 'DATE NULL');
        await addIndexIfMissing('audit_logs', 'idx_audit_entity_week', '(`action_type`, `week_start_date`, `department`)');
    } catch (error) {
        console.error('[Migration] Erro na migration add_phase1_bi_analytics_fields:', error.message);
    }
}

module.exports = { runMigration };
