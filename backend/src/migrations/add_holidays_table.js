const db = require('../config/db');
const holidayService = require('../services/holidayService');

async function runMigration() {
    console.log('[Migration] Verificando tabela holidays e configurações de feriados...');

    try {
        await db.query(`
            CREATE TABLE IF NOT EXISTS holidays (
                id INT NOT NULL AUTO_INCREMENT,
                holiday_date DATE NOT NULL,
                name VARCHAR(150) NOT NULL,
                scope ENUM('NACIONAL', 'ESTADUAL', 'MUNICIPAL', 'FACULTATIVO') NOT NULL DEFAULT 'NACIONAL',
                state_uf VARCHAR(2) DEFAULT NULL,
                city_name VARCHAR(150) DEFAULT NULL,
                is_recurring TINYINT(1) NOT NULL DEFAULT 0,
                default_status VARCHAR(50) NOT NULL DEFAULT 'FERIADO',
                active TINYINT(1) NOT NULL DEFAULT 1,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (id),
                UNIQUE KEY uniq_holiday_date_name (holiday_date, name),
                INDEX idx_holiday_date (holiday_date),
                INDEX idx_holiday_scope (scope)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `);

        // Add holiday settings columns to app_settings if missing
        const columnsToAdd = [
            { name: 'holiday_default_uf', sql: "ALTER TABLE app_settings ADD COLUMN holiday_default_uf VARCHAR(2) DEFAULT 'RJ'" },
            { name: 'holiday_default_city', sql: "ALTER TABLE app_settings ADD COLUMN holiday_default_city VARCHAR(150) DEFAULT 'Rio de Janeiro'" },
            { name: 'holiday_default_status', sql: "ALTER TABLE app_settings ADD COLUMN holiday_default_status VARCHAR(50) DEFAULT 'FERIADO'" },
            { name: 'auto_fill_holidays', sql: "ALTER TABLE app_settings ADD COLUMN auto_fill_holidays TINYINT(1) NOT NULL DEFAULT 1" },
            { name: 'warnOnWorkInHoliday', sql: "ALTER TABLE app_settings ADD COLUMN warnOnWorkInHoliday TINYINT(1) NOT NULL DEFAULT 1" },
            { name: 'holiday_api_provider', sql: "ALTER TABLE app_settings ADD COLUMN holiday_api_provider VARCHAR(30) NOT NULL DEFAULT 'auto'" },
            { name: 'holiday_apibrasil_url', sql: "ALTER TABLE app_settings ADD COLUMN holiday_apibrasil_url VARCHAR(500) DEFAULT 'https://feriados.apibrasil.pro/feriados'" },
            { name: 'holiday_apibrasil_token', sql: "ALTER TABLE app_settings ADD COLUMN holiday_apibrasil_token TEXT DEFAULT NULL" },
            { name: 'holiday_apibrasil_device_token', sql: "ALTER TABLE app_settings ADD COLUMN holiday_apibrasil_device_token VARCHAR(255) DEFAULT NULL" },
            { name: 'holiday_apibrasil_include_local', sql: "ALTER TABLE app_settings ADD COLUMN holiday_apibrasil_include_local TINYINT(1) NOT NULL DEFAULT 0" }
        ];

        for (const col of columnsToAdd) {
            const [existing] = await db.query(`SHOW COLUMNS FROM app_settings LIKE ?`, [col.name]);
            if (existing.length === 0) {
                await db.query(col.sql);
                console.log(`[Migration] Coluna '${col.name}' adicionada em app_settings.`);
            }
        }

        // Seed national holidays for current and next year if table is completely empty
        const [countRows] = await db.query('SELECT COUNT(*) as total FROM holidays');
        if ((countRows[0]?.total || 0) === 0) {
            const currentYear = new Date().getFullYear();
            await holidayService.syncNationalHolidays(currentYear, { useExternalApi: false });
            await holidayService.syncNationalHolidays(currentYear + 1, { useExternalApi: false });
            console.log(`[Migration] Feriados nacionais de ${currentYear} e ${currentYear + 1} populados automaticamente.`);
        }
    } catch (error) {
        console.error('[Migration] Erro na migration add_holidays_table:', error.message);
    }
}

module.exports = { runMigration };
