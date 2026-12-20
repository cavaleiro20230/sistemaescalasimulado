const db = require('../config/db');
const auditService = require('../services/auditService');

const VALID_DEADLINE_MODES = new Set(['inherit', 'weekly', 'monthly', 'none']);
const VALID_WEEKDAYS = new Set(['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom']);

const ensureDepartmentColumns = async () => {
    const columnsToEnsure = [
        { name: 'manager_email', def: "varchar(255) DEFAULT ''" },
        { name: 'physical_capacity', def: 'INT NULL' },
        { name: 'deadline_mode', def: "VARCHAR(20) NOT NULL DEFAULT 'inherit'" },
        { name: 'deadline_weekday', def: 'VARCHAR(10) NULL DEFAULT NULL' },
        { name: 'deadline_day', def: 'INT NULL DEFAULT NULL' },
        { name: 'deadline_time', def: 'VARCHAR(10) NULL DEFAULT NULL' },
        { name: 'deadline_week_offset', def: 'TINYINT NOT NULL DEFAULT -1' },
        { name: 'deadline_shift_on_holiday', def: 'TINYINT(1) NOT NULL DEFAULT 1' }
    ];

    for (const col of columnsToEnsure) {
        const [cols] = await db.query('SHOW COLUMNS FROM departments LIKE ?', [col.name]);
        if (cols.length === 0) {
            await db.query(`ALTER TABLE departments ADD COLUMN \`${col.name}\` ${col.def}`);
        }
    }
};

const parsePhysicalCapacity = (val) => {
    if (val === undefined || val === null || val === '') return null;
    const parsed = parseInt(val, 10);
    if (!Number.isFinite(parsed) || parsed < 0) return null;
    return parsed;
};

const sanitizeDeadlineConfig = (body = {}) => {
    const rawMode = String(body.deadline_mode || 'inherit').trim().toLowerCase();
    const deadline_mode = VALID_DEADLINE_MODES.has(rawMode) ? rawMode : 'inherit';

    const rawWeekday = body.deadline_weekday ? String(body.deadline_weekday).trim().toLowerCase() : null;
    const deadline_weekday = rawWeekday && VALID_WEEKDAYS.has(rawWeekday) ? rawWeekday : null;

    let deadline_day = null;
    if (body.deadline_day !== undefined && body.deadline_day !== null && body.deadline_day !== '') {
        const parsedDay = parseInt(body.deadline_day, 10);
        if (Number.isFinite(parsedDay)) {
            deadline_day = Math.max(1, Math.min(31, parsedDay));
        }
    }

    let deadline_time = null;
    if (body.deadline_time && /^\d{1,2}:\d{2}$/.test(String(body.deadline_time).trim())) {
        const [hh, mm] = String(body.deadline_time).trim().split(':').map(Number);
        if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
            deadline_time = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
        }
    }

    const rawOffset = parseInt(body.deadline_week_offset, 10);
    const deadline_week_offset = rawOffset === 0 ? 0 : -1;

    const deadline_shift_on_holiday =
        body.deadline_shift_on_holiday === false || body.deadline_shift_on_holiday === 0 || body.deadline_shift_on_holiday === '0'
            ? 0
            : 1;

    return {
        deadline_mode,
        deadline_weekday,
        deadline_day,
        deadline_time,
        deadline_week_offset,
        deadline_shift_on_holiday
    };
};

const getAllDepartments = async (req, res) => {
    try {
        await ensureDepartmentColumns();

        const [departments] = await db.query('SELECT * FROM departments ORDER BY name');
        res.json(departments);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching departments', error: error.message });
    }
};

const createDepartment = async (req, res) => {
    const { name, manager_email, physical_capacity } = req.body;
    if (!name) {
        return res.status(400).json({ message: 'Name is required' });
    }

    try {
        await ensureDepartmentColumns();
        const cap = parsePhysicalCapacity(physical_capacity);
        const dl = sanitizeDeadlineConfig(req.body);

        const [result] = await db.query(
            `INSERT INTO departments (
                name, manager_email, physical_capacity,
                deadline_mode, deadline_weekday, deadline_day, deadline_time, deadline_week_offset, deadline_shift_on_holiday
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                name,
                manager_email || '',
                cap,
                dl.deadline_mode,
                dl.deadline_weekday,
                dl.deadline_day,
                dl.deadline_time,
                dl.deadline_week_offset,
                dl.deadline_shift_on_holiday
            ]
        );
        
        await auditService.logAction(req.user.id, 'DEPARTMENT_CREATE', `Created new department: '${name}'.`);
        
        res.status(201).json({
            id: result.insertId,
            name,
            manager_email: manager_email || '',
            physical_capacity: cap,
            ...dl
        });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'A department with this name already exists.' });
        }
        res.status(500).json({ message: 'Error creating department', error: error.message });
    }
};

const updateDepartment = async (req, res) => {
    const { id } = req.params;
    const { name, manager_email, physical_capacity } = req.body;
    
    try {
        await ensureDepartmentColumns();

        const [oldDept] = await db.query('SELECT name FROM departments WHERE id = ?', [id]);
        if (oldDept.length === 0) {
            return res.status(404).json({ message: 'Department not found' });
        }

        const cap = parsePhysicalCapacity(physical_capacity);
        const dl = sanitizeDeadlineConfig(req.body);

        await db.query(
            `UPDATE departments SET
                name = ?, manager_email = ?, physical_capacity = ?,
                deadline_mode = ?, deadline_weekday = ?, deadline_day = ?, deadline_time = ?,
                deadline_week_offset = ?, deadline_shift_on_holiday = ?
             WHERE id = ?`,
            [
                name,
                manager_email || '',
                cap,
                dl.deadline_mode,
                dl.deadline_weekday,
                dl.deadline_day,
                dl.deadline_time,
                dl.deadline_week_offset,
                dl.deadline_shift_on_holiday,
                id
            ]
        );
        
        await auditService.logAction(req.user.id, 'DEPARTMENT_UPDATE', `Updated department from '${oldDept[0].name}' to '${name}' (ID: ${id}).`);
        
        res.json({ message: 'Department updated successfully', physical_capacity: cap, ...dl });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'A department with this name already exists.' });
        }
        res.status(500).json({ message: 'Error updating department', error: error.message });
    }
};

const deleteDepartment = async (req, res) => {
    const { id } = req.params;
    
    try {
        const [dept] = await db.query('SELECT name FROM departments WHERE id = ?', [id]);
        if (dept.length === 0) {
            return res.status(404).json({ message: 'Department not found' });
        }
        
        await db.query('DELETE FROM departments WHERE id = ?', [id]);
        
        await auditService.logAction(req.user.id, 'DEPARTMENT_DELETE', `Deleted department '${dept[0].name}' (ID: ${id}).`);
        
        res.status(204).send();
    } catch (error) {
        res.status(500).json({ message: 'Error deleting department', error: error.message });
    }
};

module.exports = { getAllDepartments, createDepartment, updateDepartment, deleteDepartment };