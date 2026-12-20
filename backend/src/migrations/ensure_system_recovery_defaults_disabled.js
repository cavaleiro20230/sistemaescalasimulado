const db = require('../config/db');

async function runMigration() {
    const migrationKey = 'ensure_system_recovery_defaults_disabled_v1';

    try {
        await db.query(`
            CREATE TABLE IF NOT EXISTS schema_migrations (
                name VARCHAR(150) NOT NULL,
                applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (name)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);

        const [alreadyApplied] = await db.query(
            'SELECT name FROM schema_migrations WHERE name = ?',
            [migrationKey]
        );
        if (alreadyApplied.length > 0) {
            return;
        }

        const recoveryFlagColumns = [
            'system_recovery_email_enabled',
            'system_recovery_network_email_enabled',
            'system_recovery_notify_admins',
            'system_recovery_notify_managers',
            'system_recovery_notify_hr'
        ];

        for (const colName of recoveryFlagColumns) {
            const [existing] = await db.query('SHOW COLUMNS FROM app_settings LIKE ?', [colName]);
            if (existing.length === 0) {
                // New column on an existing production DB: add with NOT NULL DEFAULT 0 so all rows default to disabled (false)
                await db.query(`ALTER TABLE app_settings ADD COLUMN ${colName} TINYINT(1) NOT NULL DEFAULT 0`);
                console.log(`[Migration] Coluna '${colName}' criada com padrão desabilitado (0).`);
            } else {
                // Existing column: normalize only NULL values to 0 without overwriting explicit production settings
                await db.query(`UPDATE app_settings SET ${colName} = 0 WHERE ${colName} IS NULL`);
                await db.query(`ALTER TABLE app_settings MODIFY COLUMN ${colName} TINYINT(1) NOT NULL DEFAULT 0`);
            }
        }

        await db.query('INSERT INTO schema_migrations (name) VALUES (?)', [migrationKey]);
        console.log('[Migration] Padrão desabilitado (DEFAULT 0) garantido para notificações de energia e rede.');
    } catch (error) {
        console.error('[Migration] Erro em ensure_system_recovery_defaults_disabled:', error.message);
    }
}

module.exports = { runMigration };
