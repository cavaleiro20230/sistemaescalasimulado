const db = require('../config/db');

/**
 * Logs an action to the audit_logs table.
 * @param {number | null} userId - The ID of the user performing the action. Can be null for system actions.
 * @param {string} actionType - The type of action (e.g., 'USER_LOGIN', 'SCHEDULE_UPDATE').
 * @param {string} details - A detailed description of the action.
 * @param {object | null} meta - Optional structured metadata { entityType, entityId, department, weekStartDate }.
 */
const logAction = async (userId, actionType, details, meta = null) => {
    try {
        if (meta && (meta.entityType || meta.entityId || meta.department || meta.weekStartDate)) {
            try {
                const queryWithMeta = `
                    INSERT INTO audit_logs (user_id, action_type, details, entity_type, entity_id, department, week_start_date)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                `;
                await db.query(queryWithMeta, [
                    userId,
                    actionType,
                    details,
                    meta.entityType || null,
                    meta.entityId || null,
                    meta.department || null,
                    meta.weekStartDate || null
                ]);
                return;
            } catch (metaErr) {
                // Fallback gracefully if metadata columns haven't been migrated yet
            }
        }
        const query = 'INSERT INTO audit_logs (user_id, action_type, details) VALUES (?, ?, ?)';
        await db.query(query, [userId, actionType, details]);
    } catch (error) {
        // Log to console if auditing fails, but don't crash the application
        console.error('Failed to write to audit log:', error);
    }
};

module.exports = { logAction };