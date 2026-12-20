const db = require('../config/db');

async function runMigration() {
    console.log('[Migration] Verificando status FERIADO e preenchimento automático de feriados...');

    try {
        // 1. Ensure auto_fill_holidays column exists in app_settings (enabled by default)
        const [autoFillCols] = await db.query("SHOW COLUMNS FROM app_settings LIKE 'auto_fill_holidays'");
        if (autoFillCols.length === 0) {
            await db.query("ALTER TABLE app_settings ADD COLUMN auto_fill_holidays TINYINT(1) NOT NULL DEFAULT 1");
            console.log("[Migration] Coluna 'auto_fill_holidays' adicionada em app_settings.");
        }

        // 2. Ensure 'FERIADO' status exists in schedule_statuses
        const [existingFeriado] = await db.query("SELECT id FROM schedule_statuses WHERE UPPER(name) = 'FERIADO'");
        if (existingFeriado.length === 0) {
            await db.query(
                `INSERT INTO schedule_statuses (name, abbreviation, description, backgroundColor, textColor, borderColor)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                ['FERIADO', 'FER', 'Feriado', 'bg-purple-200', 'text-purple-800', 'border-purple-300']
            );
            console.log("[Migration] Status 'FERIADO' adicionado em schedule_statuses.");

            // On initial creation of FERIADO status, migrate default holiday status from legacy 'FF' to 'FERIADO'
            try {
                await db.query(
                    `UPDATE app_settings
                     SET holiday_default_status = 'FERIADO'
                     WHERE holiday_default_status IS NULL OR holiday_default_status = '' OR holiday_default_status = 'FF'`
                );
                await db.query(
                    `UPDATE holidays
                     SET default_status = 'FERIADO'
                     WHERE default_status IS NULL OR default_status = '' OR default_status = 'FF'`
                );
                console.log("[Migration] Status padrão de feriados atualizado para 'FERIADO'.");
            } catch (updateErr) {
                console.warn('[Migration] Aviso ao atualizar status padrão dos feriados:', updateErr.message);
            }
        }
    } catch (error) {
        console.error('[Migration] Erro na migration add_feriado_status:', error.message);
    }
}

module.exports = { runMigration };
