const db = require('../config/db');

async function runMigration() {
    try {
        const [rows] = await db.query("SELECT id FROM permissions WHERE name = 'reports:read:payroll_only'");
        if (rows.length === 0) {
            await db.query(`
                INSERT INTO permissions (name, description, category) 
                VALUES ('reports:read:payroll_only', 'Ver apenas Resumo Operacional (Folha)', 'Relatórios')
            `);
            console.log('[Migration] reports:read:payroll_only permission added.');
        } else {
            console.log('[Migration] reports:read:payroll_only permission already exists.');
        }
    } catch (error) {
        console.error('[Migration Error] Failed to add reports:read:payroll_only permission:', error);
    }
}

module.exports = { runMigration };
