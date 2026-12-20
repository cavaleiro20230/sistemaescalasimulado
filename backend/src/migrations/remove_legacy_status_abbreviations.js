const db = require('../config/db');

const LEGACY_STATUS_NAMES = [
    'PL',
    'DIURNO',
    'NOTURNO',
    'F36',
    'FF',
    'DB',
    'PX',
    'COB',
    'AT',
    'F'
];

const WEEKDAY_COLUMNS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];

async function runMigration() {
    const migrationKey = 'remove_legacy_status_abbreviations_v1';
    console.log('[Migration] Verificando remoção de siglas legadas de status...');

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

        const placeholders = LEGACY_STATUS_NAMES.map(() => '?').join(',');

        // 1. Update any holiday defaults pointing to removed statuses -> FERIADO
        try {
            await db.query(
                `UPDATE app_settings
                 SET holiday_default_status = 'FERIADO'
                 WHERE UPPER(holiday_default_status) IN (${placeholders})`,
                LEGACY_STATUS_NAMES
            );
            await db.query(
                `UPDATE holidays
                 SET default_status = 'FERIADO'
                 WHERE UPPER(default_status) IN (${placeholders})`,
                LEGACY_STATUS_NAMES
            );
        } catch (err) {
            console.warn('[Migration] Aviso ao atualizar default_status de feriados:', err.message);
        }

        // 2. Update active draft schedules so dropdowns don't hold orphaned values
        for (const col of WEEKDAY_COLUMNS) {
            await db.query(
                `UPDATE schedules SET ${col} = 'FERIADO' WHERE UPPER(${col}) = 'FF'`
            );
            await db.query(
                `UPDATE schedules SET ${col} = '--' WHERE UPPER(${col}) IN (${placeholders})`,
                LEGACY_STATUS_NAMES
            );
        }

        // 3. Remove legacy status options from schedule_statuses
        const [delResult] = await db.query(
            `DELETE FROM schedule_statuses WHERE UPPER(name) IN (${placeholders})`,
            LEGACY_STATUS_NAMES
        );
        console.log(`[Migration] Siglas legadas removidas de schedule_statuses (${delResult.affectedRows || 0} registro(s)).`);

        await db.query('INSERT INTO schema_migrations (name) VALUES (?)', [migrationKey]);
    } catch (error) {
        console.error('[Migration] Erro na migration remove_legacy_status_abbreviations:', error.message);
    }
}

module.exports = { runMigration };
