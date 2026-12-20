const db = require('../config/db');

async function runMigration() {
    try {
        console.log('Verificando colunas de alerta automático ao RH pós-expediente em app_settings...');

        const columnsToAdd = [
            { name: 'hr_incomplete_alert_enabled', def: 'TINYINT(1) DEFAULT 0' },
            { name: 'hr_incomplete_alert_mode', def: "VARCHAR(30) DEFAULT 'after_deadline'" },
            { name: 'hr_incomplete_alert_time', def: "VARCHAR(10) DEFAULT '18:05'" },
            { name: 'hr_incomplete_alert_delay_minutes', def: 'INT DEFAULT 5' },
            { name: 'hr_incomplete_alert_cc_manager', def: 'TINYINT(1) DEFAULT 1' },
            { name: 'hr_incomplete_alert_skip_holidays', def: 'TINYINT(1) DEFAULT 1' }
        ];

        for (const col of columnsToAdd) {
            const [existing] = await db.query(
                `SHOW COLUMNS FROM app_settings LIKE ?`,
                [col.name]
            );

            if (existing.length === 0) {
                console.log(`Adicionando coluna '${col.name}' na tabela app_settings...`);
                await db.query(`ALTER TABLE app_settings ADD COLUMN ${col.name} ${col.def}`);
            }
        }

        console.log('Migração de alerta automático ao RH pós-expediente concluída com sucesso.');
    } catch (error) {
        console.error('Erro na migração add_hr_incomplete_alert_settings:', error.message);
    }
}

module.exports = { runMigration };
