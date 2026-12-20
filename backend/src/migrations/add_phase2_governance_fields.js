const db = require('../config/db');

async function addColumnIfMissing(tableName, columnName, columnDefinition) {
    const [cols] = await db.query(`SHOW COLUMNS FROM \`${tableName}\` LIKE ?`, [columnName]);
    if (cols.length === 0) {
        await db.query(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${columnDefinition}`);
        console.log(`[Migration] Coluna '${columnName}' adicionada em '${tableName}'.`);
    }
}

async function runMigration() {
    console.log('[Migration] Verificando campos da Fase 2 (Governança, Prazos e Impacto de Ausências)...');
    try {
        // 1. Configuração de prazo limite por departamento
        await addColumnIfMissing('departments', 'deadline_mode', "VARCHAR(20) NOT NULL DEFAULT 'inherit'");
        await addColumnIfMissing('departments', 'deadline_weekday', 'VARCHAR(10) NULL DEFAULT NULL');
        await addColumnIfMissing('departments', 'deadline_day', 'INT NULL DEFAULT NULL');
        await addColumnIfMissing('departments', 'deadline_time', 'VARCHAR(10) NULL DEFAULT NULL');
        await addColumnIfMissing('departments', 'deadline_week_offset', 'TINYINT NOT NULL DEFAULT -1');
        await addColumnIfMissing('departments', 'deadline_shift_on_holiday', 'TINYINT(1) NOT NULL DEFAULT 1');

        // 2. Snapshot de prazo e pontualidade em schedule_versions
        await addColumnIfMissing('schedule_versions', 'deadline_at', 'DATETIME NULL DEFAULT NULL');
        await addColumnIfMissing('schedule_versions', 'is_late_submission', 'TINYINT(1) NULL DEFAULT NULL');
        await addColumnIfMissing('schedule_versions', 'delay_minutes', 'INT NULL DEFAULT NULL');

        // 3. Tabela estruturada de alterações retroativas pós-publicação
        await db.query(`
            CREATE TABLE IF NOT EXISTS \`schedule_post_publish_changes\` (
                \`id\` INT NOT NULL AUTO_INCREMENT,
                \`week_start_date\` DATE NOT NULL,
                \`department\` VARCHAR(150) NOT NULL,
                \`collaborator_id\` INT NULL,
                \`collaborator_name\` VARCHAR(255) NOT NULL,
                \`day_key\` VARCHAR(10) NOT NULL,
                \`field_changed\` VARCHAR(50) NOT NULL,
                \`old_value\` VARCHAR(255) NULL,
                \`new_value\` VARCHAR(255) NULL,
                \`change_reason\` VARCHAR(500) NULL,
                \`changed_by_user_id\` INT NULL,
                \`changed_by_name\` VARCHAR(255) NULL,
                \`version_id_at_change\` INT NULL,
                \`changed_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (\`id\`),
                INDEX \`idx_sppc_week_dept\` (\`week_start_date\`, \`department\`),
                INDEX \`idx_sppc_changed_at\` (\`changed_at\`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        `);
    } catch (error) {
        console.error('[Migration] Erro na migration add_phase2_governance_fields:', error.message);
    }
}

module.exports = { runMigration };
