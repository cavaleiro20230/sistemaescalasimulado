const db = require('../config/db');

async function runMigration() {
    try {
        const [rowsName] = await db.query("SHOW COLUMNS FROM app_settings LIKE 'system_name'");
        if (rowsName.length === 0) {
            await db.query(`
                ALTER TABLE app_settings
                ADD COLUMN system_name VARCHAR(255) DEFAULT 'Sistema de Escala'
            `);
            console.log('[Migration] Added system_name to app_settings.');
        } else {
            console.log('[Migration] system_name column already exists in app_settings.');
        }

        const [rowsInst] = await db.query("SHOW COLUMNS FROM app_settings LIKE 'institution_name'");
        if (rowsInst.length === 0) {
            await db.query(`
                ALTER TABLE app_settings
                ADD COLUMN institution_name VARCHAR(255) DEFAULT 'Fundação de Estudos do Mar - FEMAR'
            `);
            console.log('[Migration] Added institution_name to app_settings.');
        } else {
            console.log('[Migration] institution_name column already exists in app_settings.');
        }
    } catch (error) {
        console.error('[Migration Error] Failed to run migration for app_settings system_name/institution_name:', error);
    }
}

module.exports = { runMigration };
