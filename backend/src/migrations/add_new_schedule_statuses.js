const db = require('../config/db');

async function runMigration() {
    const newStatuses = [
        { name: 'PL', backgroundColor: 'bg-blue-200', textColor: 'text-blue-800', borderColor: 'border-blue-300' },
        { name: 'DIURNO', backgroundColor: 'bg-orange-100', textColor: 'text-orange-800', borderColor: 'border-orange-200' },
        { name: 'NOTURNO', backgroundColor: 'bg-indigo-100', textColor: 'text-indigo-800', borderColor: 'border-indigo-200' },
        { name: 'F36', backgroundColor: 'bg-gray-200', textColor: 'text-gray-800', borderColor: 'border-gray-300' },
        { name: 'FF', backgroundColor: 'bg-purple-200', textColor: 'text-purple-800', borderColor: 'border-purple-300' },
        { name: 'DB', backgroundColor: 'bg-red-200', textColor: 'text-red-800', borderColor: 'border-red-300' },
        { name: 'PX', backgroundColor: 'bg-yellow-200', textColor: 'text-yellow-800', borderColor: 'border-yellow-300' },
        { name: 'COB', backgroundColor: 'bg-orange-200', textColor: 'text-orange-800', borderColor: 'border-orange-300' },
        { name: 'AT', backgroundColor: 'bg-teal-200', textColor: 'text-teal-800', borderColor: 'border-teal-300' },
        { name: 'F', backgroundColor: 'bg-red-300', textColor: 'text-red-900', borderColor: 'border-red-400' }
    ];

    try {
        for (const status of newStatuses) {
            const [rows] = await db.query("SELECT id FROM schedule_statuses WHERE name = ?", [status.name]);
            if (rows.length === 0) {
                await db.query(`
                    INSERT INTO schedule_statuses (name, backgroundColor, textColor, borderColor)
                    VALUES (?, ?, ?, ?)
                `, [status.name, status.backgroundColor, status.textColor, status.borderColor]);
                console.log(`[Migration] Added schedule status: ${status.name}`);
            } else {
                console.log(`[Migration] Schedule status ${status.name} already exists.`);
            }
        }
    } catch (error) {
        console.error('[Migration Error] Failed to run migration for new schedule statuses:', error);
    }
}

module.exports = { runMigration };
