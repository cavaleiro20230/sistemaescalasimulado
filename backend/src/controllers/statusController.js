const db = require('../config/db');
const auditService = require('../services/auditService');

const getAllStatuses = async (req, res) => {
    try {
        const [statuses] = await db.query('SELECT * FROM schedule_statuses ORDER BY id');
        res.json(statuses);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching statuses', error: error.message });
    }
};

const createStatus = async (req, res) => {
    const { name, backgroundColor, textColor, borderColor, abbreviation, description } = req.body;
    if (!name || !backgroundColor || !textColor || !borderColor) {
        return res.status(400).json({ message: 'All fields are required' });
    }

    try {
        const [result] = await db.query(
            'INSERT INTO schedule_statuses (name, backgroundColor, textColor, borderColor, abbreviation, description) VALUES (?, ?, ?, ?, ?, ?)',
            [name, backgroundColor, textColor, borderColor, abbreviation, description]
        );
        
        await auditService.logAction(req.user.id, 'STATUS_CREATE', `Created new status: '${name}'.`);
        
        res.status(201).json({
            id: result.insertId,
            ...req.body
        });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'A status with this name already exists.' });
        }
        res.status(500).json({ message: 'Error creating status', error: error.message });
    }
};

const updateStatus = async (req, res) => {
    const { id } = req.params;
    const { name, backgroundColor, textColor, borderColor, abbreviation, description } = req.body;
    
    // The '--' status is protected and cannot be edited.
    if (name === '--') {
        return res.status(403).json({ message: 'The default status "--" cannot be modified.' });
    }

    try {
        await db.query(
            'UPDATE schedule_statuses SET name = ?, backgroundColor = ?, textColor = ?, borderColor = ?, abbreviation = ?, description = ? WHERE id = ?',
            [name, backgroundColor, textColor, borderColor, abbreviation, description, id]
        );
        
        await auditService.logAction(req.user.id, 'STATUS_UPDATE', `Updated status '${name}' (ID: ${id}).`);
        
        res.json({ message: 'Status updated successfully' });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'A status with this name already exists.' });
        }
        res.status(500).json({ message: 'Error updating status', error: error.message });
    }
};

const deleteStatus = async (req, res) => {
    const { id } = req.params;
    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [statusRows] = await connection.query('SELECT name FROM schedule_statuses WHERE id = ?', [id]);
        if (statusRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: 'Status not found' });
        }

        const statusName = statusRows[0].name;
        if (statusName === '--') {
            await connection.rollback();
            return res.status(403).json({ message: 'The default status "--" cannot be deleted.' });
        }

        // Update any schedules using this status to the default '--'
        const days = ['seg', 'ter', 'qua', 'qui', 'sex'];
        for (const day of days) {
            await connection.query(`UPDATE schedules SET ${day} = '--' WHERE ${day} = ?`, [statusName]);
        }

        // Now delete the status
        await connection.query('DELETE FROM schedule_statuses WHERE id = ?', [id]);
        
        await auditService.logAction(req.user.id, 'STATUS_DELETE', `Deleted status '${statusName}' (ID: ${id}). Occurrences in schedules were reset.`);
        
        await connection.commit();
        res.status(204).send(); // No content
    } catch (error) {
        await connection.rollback();
        res.status(500).json({ message: 'Error deleting status', error: error.message });
    } finally {
        connection.release();
    }
};

module.exports = { getAllStatuses, createStatus, updateStatus, deleteStatus };
