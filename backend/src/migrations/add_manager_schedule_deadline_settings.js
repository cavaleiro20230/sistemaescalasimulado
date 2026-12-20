const db = require('../config/db');

async function runMigration() {
    try {
        console.log('Verificando colunas de lembrete e prazo de escala para gestores em app_settings...');

        const columnsToAdd = [
            { name: 'manager_schedule_deadline_enabled', def: 'TINYINT(1) DEFAULT 0' },
            { name: 'manager_schedule_deadline_type', def: "VARCHAR(20) DEFAULT 'monthly'" },
            { name: 'manager_schedule_deadline_weekday', def: "VARCHAR(10) DEFAULT 'sex'" },
            { name: 'manager_schedule_deadline_day', def: 'INT DEFAULT 25' },
            { name: 'manager_schedule_deadline_time', def: "VARCHAR(10) DEFAULT '18:00'" },
            { name: 'manager_schedule_reminder_send_time', def: "VARCHAR(10) DEFAULT '08:30'" },
            { name: 'manager_schedule_reminder_days_before', def: "VARCHAR(50) DEFAULT '3,1,0'" },
            { name: 'manager_schedule_reminder_custom_message', def: 'TEXT DEFAULT NULL' }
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

        console.log('Migração de configurações de prazo para gestores concluída com sucesso.');
    } catch (error) {
        console.error('Erro na migração add_manager_schedule_deadline_settings:', error.message);
    }
}

module.exports = { runMigration };
