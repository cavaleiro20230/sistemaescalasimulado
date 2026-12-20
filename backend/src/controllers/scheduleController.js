const { GoogleGenAI, Type } = require('@google/genai');
const db = require('../config/db');
const emailService = require('../services/emailService');
const auditService = require('../services/auditService');
const pdf = require('pdf-parse');
const crypto = require('crypto');
const holidayService = require('../services/holidayService');
const vacationService = require('../services/vacationService');
const governanceAnalyticsService = require('../services/governanceAnalyticsService');

const getCurrentMondayIso = () => {
    const d = new Date();
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    return new Date(d.setDate(diff)).toISOString().split('T')[0];
};

const isValidIsoDate = (val) => typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val);

const normalizeToIsoDate = (val) => {
    if (typeof val !== 'string') return null;
    const trimmed = val.trim();
    if (isValidIsoDate(trimmed)) return trimmed;
    const ptBrMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (ptBrMatch) return `${ptBrMatch[3]}-${ptBrMatch[2]}-${ptBrMatch[1]}`;
    return null;
};

const addDaysIso = (dateStr, days) => {
    const iso = normalizeToIsoDate(dateStr);
    if (!iso) return dateStr;
    const d = new Date(iso + 'T00:00:00Z');
    if (isNaN(d.getTime())) return iso;
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().split('T')[0];
};

const WEEKDAY_KEYS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];

const isUnsetScheduleValue = (val) => {
    if (val === null || val === undefined) return true;
    const trimmed = String(val).trim();
    return trimmed === '' || trimmed === '--';
};

const applyHolidayAutoFill = (collaborators, weekStartDate, weekHolidays, settings) => {
    const autoFillEnabled =
        settings?.auto_fill_holidays !== 0 &&
        settings?.auto_fill_holidays !== false &&
        settings?.auto_fill_holidays !== '0';

    if (!autoFillEnabled || !weekStartDate || !Array.isArray(weekHolidays) || weekHolidays.length === 0) {
        return collaborators;
    }

    const isoStart = normalizeToIsoDate(weekStartDate);
    if (!isoStart) return collaborators;

    const baseUtc = new Date(`${isoStart}T00:00:00Z`);
    if (isNaN(baseUtc.getTime())) return collaborators;

    const holidayByDayKey = new Map();
    WEEKDAY_KEYS.forEach((dayKey, idx) => {
        const d = new Date(baseUtc.getTime());
        d.setUTCDate(d.getUTCDate() + idx);
        const iso = d.toISOString().split('T')[0];
        const matchingHolidays = weekHolidays.filter(
            h => h && (h.active === undefined || h.active === 1 || h.active === true) &&
                 String(h.holiday_date || '').split('T')[0] === iso
        );
        if (matchingHolidays.length > 0) {
            const preferred = matchingHolidays.find(h => h.scope === 'NACIONAL') || matchingHolidays[0];
            holidayByDayKey.set(dayKey, preferred);
        }
    });

    if (holidayByDayKey.size === 0) return collaborators;

    const globalDefaultStatus = (settings?.holiday_default_status && String(settings.holiday_default_status).trim()) || 'FERIADO';

    return collaborators.map(collab => {
        const updatedSchedule = { ...collab.schedule };
        let changed = false;

        holidayByDayKey.forEach((holiday, dayKey) => {
            if (isUnsetScheduleValue(updatedSchedule[dayKey])) {
                const targetStatus = (holiday.default_status && String(holiday.default_status).trim()) || globalDefaultStatus;
                updatedSchedule[dayKey] = targetStatus;
                const commentKey = `${dayKey}_comment`;
                if (!updatedSchedule[commentKey] || String(updatedSchedule[commentKey]).trim() === '') {
                    updatedSchedule[commentKey] = `${holiday.name} (${holiday.scope})`;
                }
                changed = true;
            }
        });

        return changed ? { ...collab, schedule: updatedSchedule } : collab;
    });
};

const getPublicData = async (req, res) => {
    const { weekStartDate } = req.query;
    const targetDate = normalizeToIsoDate(weekStartDate) || getCurrentMondayIso();

    try {
        // Migration: ensure department manager_email column exists
        const [deptCols] = await db.query("SHOW COLUMNS FROM departments LIKE 'manager_email'");
        if (deptCols.length === 0) {
            await db.query("ALTER TABLE departments ADD COLUMN manager_email varchar(255) DEFAULT ''");
        }

        const [collaboratorsRows] = await db.query(`
            SELECT c.id, c.name, c.department, 
                   s.seg, s.ter, s.qua, s.qui, s.sex, s.sab, s.dom,
                   s.seg_comment, s.ter_comment, s.qua_comment, s.qui_comment, s.sex_comment, s.sab_comment, s.dom_comment 
            FROM collaborators c 
            LEFT JOIN schedules s ON c.id = s.collaborator_id AND s.week_start_date = ?
            WHERE c.department != 'SYSTEM'
        `, [targetDate]);

        const collaborators = collaboratorsRows.map(row => ({
            id: row.id,
            name: row.name,
            department: row.department,
            schedule: {
                seg: row.seg || '--',
                ter: row.ter || '--',
                qua: row.qua || '--',
                qui: row.qui || '--',
                sex: row.sex || '--',
                sab: row.sab || '--',
                dom: row.dom || '--',
                seg_comment: row.seg_comment || '',
                ter_comment: row.ter_comment || '',
                qua_comment: row.qua_comment || '',
                qui_comment: row.qui_comment || '',
                sex_comment: row.sex_comment || '',
                sab_comment: row.sab_comment || '',
                dom_comment: row.dom_comment || '',
            }
        }));
        
        let publicSettings = {};
        try {
            const [settingsRows] = await db.query('SELECT * FROM app_settings LIMIT 1');
            publicSettings = settingsRows[0] || {};
        } catch (colErr) {
            publicSettings = {};
        }
        const [statusRows] = await db.query('SELECT * FROM schedule_statuses ORDER BY id');
        const [departmentRows] = await db.query("SELECT * FROM departments WHERE name != 'SYSTEM' ORDER BY name");
        const weekEndDate = addDaysIso(targetDate, 6);
        const weekHolidays = await holidayService.getHolidaysInRange(targetDate, weekEndDate, { activeOnly: true });
        const weekVacations = await vacationService.getVacationsInRange(targetDate, weekEndDate, { activeOnly: true });
        const withHolidays = applyHolidayAutoFill(collaborators, targetDate, weekHolidays, publicSettings);
        const enrichedCollaborators = vacationService.applyVacationAutoFill(withHolidays, targetDate, weekVacations, publicSettings, weekHolidays);
        
        res.json({
            collaborators: enrichedCollaborators,
            settings: publicSettings,
            statuses: statusRows,
            departments: departmentRows,
            weekHolidays,
            weekVacations,
        });

    } catch (error) {
        res.status(500).json({ message: 'Error fetching public data', error: error.message });
    }
};

const getInitialData = async (req, res) => {
    const { weekStartDate } = req.query;
    if (!weekStartDate) return res.status(400).json({ message: 'weekStartDate is required' });
    try {
        // Migration: ensure department manager_email column exists
        const [deptCols] = await db.query("SHOW COLUMNS FROM departments LIKE 'manager_email'");
        if (deptCols.length === 0) {
            await db.query("ALTER TABLE departments ADD COLUMN manager_email varchar(255) DEFAULT ''");
        }
        let collaboratorQuery = `
            SELECT c.id, c.name, c.department, 
                   s.seg, s.ter, s.qua, s.qui, s.sex, s.sab, s.dom, 
                   s.seg_comment, s.ter_comment, s.qua_comment, s.qui_comment, s.sex_comment, s.sab_comment, s.dom_comment 
            FROM collaborators c 
            LEFT JOIN schedules s ON c.id = s.collaborator_id AND s.week_start_date = ?`;
        
        const collaboratorParams = [weekStartDate];
        let departmentQuery = 'SELECT * FROM departments ORDER BY name';
        const departmentParams = [];

        const canReadAll = req.user.permissions.includes('schedule:read:all') || req.user.permissions.includes('schedule:read:all-viewonly');
        const isManager = req.user.permissions.includes('schedule:read:own') && !canReadAll;
        
        if (isManager) {
            const allowedDepts = [req.user.department, ...(req.user.managed_departments || [])];
            
            if (allowedDepts.length > 0) {
                const placeholders = allowedDepts.map(() => '?').join(',');
                collaboratorQuery += ` WHERE c.department IN (${placeholders})`;
                collaboratorParams.push(...allowedDepts);
                
                departmentQuery = `SELECT * FROM departments WHERE name IN (${placeholders})`;
                departmentParams.push(...allowedDepts);
            } else {
                // Fallback (should not happen if department is required)
                collaboratorQuery += ' WHERE c.department = ?';
                collaboratorParams.push(req.user.department);
                
                departmentQuery = 'SELECT * FROM departments WHERE name = ?';
                departmentParams.push(req.user.department);
            }
        }
        
        const [collaboratorsRows] = await db.query(collaboratorQuery, collaboratorParams);

        const collaborators = collaboratorsRows.map(row => ({
            id: row.id,
            name: row.name,
            department: row.department,
            schedule: {
                seg: row.seg || '--',
                ter: row.ter || '--',
                qua: row.qua || '--',
                qui: row.qui || '--',
                sex: row.sex || '--',
                sab: row.sab || '--',
                dom: row.dom || '--',
                seg_comment: row.seg_comment || '',
                ter_comment: row.ter_comment || '',
                qua_comment: row.qua_comment || '',
                qui_comment: row.qui_comment || '',
                sex_comment: row.sex_comment || '',
                sab_comment: row.sab_comment || '',
                dom_comment: row.dom_comment || '',
            }
        }));
        
        const [settingsRows] = await db.query('SELECT * FROM app_settings LIMIT 1');
        const settings = settingsRows[0] || {};
        const [statusRows] = await db.query('SELECT * FROM schedule_statuses ORDER BY id');
        const [departmentRows] = await db.query(departmentQuery, departmentParams);
        const weekEndDate = addDaysIso(weekStartDate, 6);
        const weekHolidays = await holidayService.getHolidaysInRange(weekStartDate, weekEndDate, { activeOnly: true });
        const weekVacations = await vacationService.getVacationsInRange(weekStartDate, weekEndDate, { activeOnly: true });
        const withHolidays = applyHolidayAutoFill(collaborators, weekStartDate, weekHolidays, settings);
        const enrichedCollaborators = vacationService.applyVacationAutoFill(withHolidays, weekStartDate, weekVacations, settings, weekHolidays);
        
        const userForFrontend = { ...req.user };
        delete userForFrontend.password;

        let publishedDepartmentsForWeek = [];
        try {
            let pubSql = 'SELECT DISTINCT department FROM schedule_versions WHERE week_start_date = ?';
            const pubParams = [weekStartDate];
            if (isManager) {
                const allowedDepts = Array.from(new Set([req.user.department, ...(req.user.managed_departments || [])].filter(Boolean)));
                if (allowedDepts.length > 0) {
                    const placeholders = allowedDepts.map(() => '?').join(',');
                    pubSql += ` AND (department IN (${placeholders}) OR department = 'TODOS')`;
                    pubParams.push(...allowedDepts);
                }
            }
            const [pubRows] = await db.query(pubSql, pubParams);
            publishedDepartmentsForWeek = (pubRows || []).map(r => r.department).filter(Boolean);
        } catch (e) {
            publishedDepartmentsForWeek = [];
        }

        res.json({
            user: userForFrontend,
            collaborators: enrichedCollaborators,
            settings,
            statuses: statusRows,
            departments: departmentRows,
            weekHolidays,
            weekVacations,
            publishedDepartmentsForWeek,
        });

    } catch (error) {
        res.status(500).json({ message: 'Error fetching initial data', error: error.message });
    }
};

const saveSchedule = async (req, res) => {
    const { collaborators, proofPdf, weekStartDate, department: reqDepartment, changeReason } = req.body;
    if (!weekStartDate) return res.status(400).json({ message: 'weekStartDate is required' });

    const normalizedChangeReason = typeof changeReason === 'string' ? changeReason.trim().slice(0, 500) : '';
    const user = req.user;
    const connection = await db.getConnection();
    const postPublishChanges = [];
    const postPublishFieldChanges = [];

    try {
        await connection.beginTransaction();

        const isManager = user.permissions.includes('schedule:edit:own') && !user.permissions.includes('schedule:edit:all');
        const allowedDepts = [user.department, ...(user.managed_departments || [])];

        // Check if schedule_versions already has a published version for this week
        let publishedDeptsSet = new Set();
        const latestVersionByDept = new Map();
        try {
            const [pubRows] = await connection.query(
                'SELECT id, department FROM schedule_versions WHERE week_start_date = ? ORDER BY id DESC',
                [weekStartDate]
            );
            (pubRows || []).forEach(r => {
                if (!r.department) return;
                publishedDeptsSet.add(r.department);
                if (!latestVersionByDept.has(r.department)) {
                    latestVersionByDept.set(r.department, r.id);
                }
            });
        } catch (e) {
            // Non-blocking
        }

        const hasUpdatedByCol = await connection.query("SHOW COLUMNS FROM schedules LIKE 'updated_by_user_id'")
            .then(([cols]) => cols.length > 0)
            .catch(() => false);

        for (const collaborator of collaborators) {
            if (isManager && !allowedDepts.includes(collaborator.department)) {
                continue;
            }

            // Detect post-publication edits safely (statuses + comments)
            if (publishedDeptsSet.has(collaborator.department) || publishedDeptsSet.has('TODOS')) {
                try {
                    const [prevRows] = await connection.query(
                        `SELECT seg, ter, qua, qui, sex, sab, dom,
                                seg_comment, ter_comment, qua_comment, qui_comment, sex_comment, sab_comment, dom_comment
                         FROM schedules
                         WHERE collaborator_id = ? AND week_start_date = ?`,
                        [collaborator.id, weekStartDate]
                    );
                    if (prevRows.length > 0) {
                        const prev = prevRows[0];
                        const diffs = [];
                        const versionIdAtChange =
                            latestVersionByDept.get(collaborator.department) ||
                            latestVersionByDept.get('TODOS') ||
                            null;

                        WEEKDAY_KEYS.forEach(dk => {
                            const oldVal = (prev[dk] || '--').trim();
                            const newVal = (collaborator.schedule?.[dk] || '--').trim();
                            const commentKey = `${dk}_comment`;
                            const oldComment = String(prev[commentKey] || '').trim();
                            const newComment = String(collaborator.schedule?.[commentKey] || '').trim();
                            const resolvedReason = normalizedChangeReason || newComment || null;

                            if (oldVal !== newVal) {
                                diffs.push(`${dk}: ${oldVal} -> ${newVal}`);
                                postPublishFieldChanges.push({
                                    collaboratorId: collaborator.id,
                                    collaboratorName: collaborator.name,
                                    department: collaborator.department,
                                    dayKey: dk,
                                    fieldChanged: dk,
                                    oldValue: oldVal,
                                    newValue: newVal,
                                    changeReason: resolvedReason,
                                    versionIdAtChange
                                });
                            }

                            if (oldComment !== newComment) {
                                diffs.push(`${dk}_obs: "${oldComment || '-'}" -> "${newComment || '-'}"`);
                                postPublishFieldChanges.push({
                                    collaboratorId: collaborator.id,
                                    collaboratorName: collaborator.name,
                                    department: collaborator.department,
                                    dayKey: dk,
                                    fieldChanged: commentKey,
                                    oldValue: oldComment || '-',
                                    newValue: newComment || '-',
                                    changeReason: resolvedReason,
                                    versionIdAtChange
                                });
                            }
                        });

                        if (diffs.length > 0) {
                            postPublishChanges.push({
                                collaboratorId: collaborator.id,
                                collaboratorName: collaborator.name,
                                department: collaborator.department,
                                summary: diffs.join(', ')
                            });
                        }
                    }
                } catch (diffErr) {
                    // Non-blocking diff detection
                }
            }

            await connection.query('UPDATE collaborators SET name = ?, department = ? WHERE id = ?', [collaborator.name, collaborator.department, collaborator.id]);
            
            const { seg, ter, qua, qui, sex, sab, dom, seg_comment, ter_comment, qua_comment, qui_comment, sex_comment, sab_comment, dom_comment } = collaborator.schedule;
            
            if (hasUpdatedByCol) {
                await connection.query(
                    `INSERT INTO schedules (collaborator_id, week_start_date, seg, ter, qua, qui, sex, sab, dom, seg_comment, ter_comment, qua_comment, qui_comment, sex_comment, sab_comment, dom_comment, updated_by_user_id) 
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) 
                     ON DUPLICATE KEY UPDATE 
                     seg=VALUES(seg), ter=VALUES(ter), qua=VALUES(qua), qui=VALUES(qui), sex=VALUES(sex), sab=VALUES(sab), dom=VALUES(dom),
                     seg_comment=VALUES(seg_comment), ter_comment=VALUES(ter_comment), qua_comment=VALUES(qua_comment), qui_comment=VALUES(qui_comment), sex_comment=VALUES(sex_comment), sab_comment=VALUES(sab_comment), dom_comment=VALUES(dom_comment),
                     updated_by_user_id=VALUES(updated_by_user_id)`,
                    [collaborator.id, weekStartDate, seg, ter, qua, qui, sex, sab, dom, seg_comment, ter_comment, qua_comment, qui_comment, sex_comment, sab_comment, dom_comment, user.id]
                );
            } else {
                await connection.query(
                    `INSERT INTO schedules (collaborator_id, week_start_date, seg, ter, qua, qui, sex, sab, dom, seg_comment, ter_comment, qua_comment, qui_comment, sex_comment, sab_comment, dom_comment) 
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) 
                     ON DUPLICATE KEY UPDATE 
                     seg=VALUES(seg), ter=VALUES(ter), qua=VALUES(qua), qui=VALUES(qui), sex=VALUES(sex), sab=VALUES(sab), dom=VALUES(dom),
                     seg_comment=VALUES(seg_comment), ter_comment=VALUES(ter_comment), qua_comment=VALUES(qua_comment), qui_comment=VALUES(qui_comment), sex_comment=VALUES(sex_comment), sab_comment=VALUES(sab_comment), dom_comment=VALUES(dom_comment)`,
                    [collaborator.id, weekStartDate, seg, ter, qua, qui, sex, sab, dom, seg_comment, ter_comment, qua_comment, qui_comment, sex_comment, sab_comment, dom_comment]
                );
            }
        }

        if (proofPdf && proofPdf.dataUrl) {
            const { name, dataUrl, weekStartDate: pdfStart, weekEndDate: pdfEnd } = proofPdf;
            const pdfDepartment = reqDepartment || user.department;
            await connection.query(
                'INSERT INTO proof_pdfs (file_name, data_url, user_id, department, week_start_date, week_end_date) VALUES (?, ?, ?, ?, ?, ?)',
                [name, dataUrl, user.id, pdfDepartment, pdfStart, pdfEnd]
            );
        }

        await connection.commit();
        
        await auditService.logAction(req.user.id, 'SCHEDULE_SAVE', `Saved draft for week starting ${weekStartDate}.`, {
            entityType: 'schedule',
            department: reqDepartment || user.department,
            weekStartDate
        });

        if (postPublishFieldChanges.length > 0) {
            try {
                const sppcValues = postPublishFieldChanges.map(fc => [
                    weekStartDate,
                    fc.department,
                    fc.collaboratorId || null,
                    fc.collaboratorName,
                    fc.dayKey,
                    fc.fieldChanged,
                    fc.oldValue,
                    fc.newValue,
                    fc.changeReason || null,
                    req.user.id,
                    req.user.name || req.user.username || 'Usuário',
                    fc.versionIdAtChange || null
                ]);
                await db.query(
                    `INSERT INTO schedule_post_publish_changes
                     (week_start_date, department, collaborator_id, collaborator_name, day_key, field_changed, old_value, new_value, change_reason, changed_by_user_id, changed_by_name, version_id_at_change)
                     VALUES ?`,
                    [sppcValues]
                );
            } catch (sppcErr) {
                // Non-blocking if migration hasn't run yet
            }
        }

        for (const change of postPublishChanges) {
            await auditService.logAction(
                req.user.id,
                'SCHEDULE_POST_PUBLISH_EDIT',
                `Edição pós-publicação na semana ${weekStartDate} para '${change.collaboratorName}' (${change.department}): ${change.summary}${normalizedChangeReason ? ` [Motivo: ${normalizedChangeReason}]` : ''}`,
                {
                    entityType: 'schedule',
                    entityId: change.collaboratorId,
                    department: change.department,
                    weekStartDate
                }
            );
        }

        res.json({ message: 'Schedule saved successfully', postPublishEditsRecorded: postPublishChanges.length });
    } catch (error) {
        await connection.rollback();
        res.status(500).json({ message: 'Error saving schedule', error: error.message });
    } finally {
        connection.release();
    }
};

const saveComment = async (req, res) => {
    const { collaboratorId, weekStartDate, day, comment, changeReason } = req.body;
    if (!WEEKDAY_KEYS.includes(day)) {
        return res.status(400).json({ message: 'Dia da semana inválido.' });
    }
    if (!collaboratorId || !weekStartDate) {
        return res.status(400).json({ message: 'collaboratorId e weekStartDate são obrigatórios.' });
    }

    const column = `${day}_comment`;
    const normalizedComment = typeof comment === 'string' ? comment : String(comment ?? '');
    const normalizedReason = typeof changeReason === 'string' ? changeReason.trim().slice(0, 500) : '';

    try {
        let prevComment = '';
        let collabMeta = null;
        let publishedVersionId = null;

        try {
            const [collabRows] = await db.query('SELECT id, name, department FROM collaborators WHERE id = ? LIMIT 1', [collaboratorId]);
            collabMeta = collabRows[0] || null;
            if (collabMeta) {
                const [pubRows] = await db.query(
                    `SELECT id FROM schedule_versions
                     WHERE week_start_date = ? AND (department = ? OR department = 'TODOS')
                     ORDER BY id DESC LIMIT 1`,
                    [weekStartDate, collabMeta.department]
                );
                if (pubRows.length > 0) {
                    publishedVersionId = pubRows[0].id;
                    const [prevSched] = await db.query(
                        `SELECT ${column} AS prev_val FROM schedules WHERE collaborator_id = ? AND week_start_date = ? LIMIT 1`,
                        [collaboratorId, weekStartDate]
                    );
                    prevComment = String(prevSched[0]?.prev_val || '').trim();
                }
            }
        } catch (metaErr) {
            // Non-blocking audit metadata check
        }

        try {
            await db.query(`
                INSERT INTO schedules (collaborator_id, week_start_date, ${column}, updated_by_user_id)
                VALUES (?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE ${column} = VALUES(${column}), updated_by_user_id = VALUES(updated_by_user_id)
            `, [collaboratorId, weekStartDate, normalizedComment, req.user?.id || null]);
        } catch (colErr) {
            await db.query(`
                INSERT INTO schedules (collaborator_id, week_start_date, ${column})
                VALUES (?, ?, ?)
                ON DUPLICATE KEY UPDATE ${column} = VALUES(${column})
            `, [collaboratorId, weekStartDate, normalizedComment]);
        }

        const trimmedNew = normalizedComment.trim();
        if (publishedVersionId && collabMeta && prevComment !== trimmedNew) {
            try {
                await db.query(
                    `INSERT INTO schedule_post_publish_changes
                     (week_start_date, department, collaborator_id, collaborator_name, day_key, field_changed, old_value, new_value, change_reason, changed_by_user_id, changed_by_name, version_id_at_change)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        weekStartDate,
                        collabMeta.department,
                        collabMeta.id,
                        collabMeta.name,
                        day,
                        column,
                        prevComment || '-',
                        trimmedNew || '-',
                        normalizedReason || trimmedNew || null,
                        req.user?.id || null,
                        req.user?.name || req.user?.username || 'Usuário',
                        publishedVersionId
                    ]
                );
            } catch (sppcErr) {
                // Non-blocking
            }
        }

        res.json({ message: 'Comentário salvo com sucesso.' });
    } catch (error) {
        res.status(500).json({ message: 'Erro ao salvar comentário.', error: error.message });
    }
};

const addCollaborator = async (req, res) => {
    const user = req.user;
    const isManager = user.permissions.includes('schedule:edit:own') && !user.permissions.includes('schedule:edit:all');
    const { name, department: reqDepartment } = req.body;

    const collaboratorName = name || 'NOVO COLABORADOR';
    const department = isManager ? user.department : (reqDepartment || 'UNASSIGNED');

    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        
        const [result] = await connection.query('INSERT INTO collaborators (name, department) VALUES (?, ?)', [collaboratorName, department]);
        const newId = result.insertId;

        await connection.commit();
        await auditService.logAction(req.user.id, 'COLLABORATOR_ADD', `Added new collaborator '${collaboratorName}' (ID: ${newId}) to department '${department}'.`);

        res.status(201).json({
            id: newId,
            name: collaboratorName,
            department: department,
            schedule: { seg: '--', ter: '--', qua: '--', qui: '--', sex: '--', sab: '--', dom: '--', seg_comment: '', ter_comment: '', qua_comment: '', qui_comment: '', sex_comment: '', sab_comment: '', dom_comment: '' }
        });
    } catch (error) {
        await connection.rollback();
        res.status(500).json({ message: 'Error adding collaborator', error: error.message });
    } finally {
        connection.release();
    }
};

const deleteCollaborator = async (req, res) => {
    const { id } = req.params;
    const user = req.user;
    
    const [rows] = await db.query('SELECT name, department FROM collaborators WHERE id = ?', [id]);
    if (rows.length === 0) {
        return res.status(404).json({ message: 'Collaborator not found' });
    }
    const collaborator = rows[0];
    const isManager = user.permissions.includes('schedule:edit:own') && !user.permissions.includes('schedule:edit:all');
    const allowedDepts = [user.department, ...(user.managed_departments || [])];

    if (isManager && !allowedDepts.includes(collaborator.department)) {
        return res.status(403).json({ message: 'Forbidden: You can only delete collaborators from your allowed departments.' });
    }

    await db.query('DELETE FROM collaborators WHERE id = ?', [id]);
    await auditService.logAction(req.user.id, 'COLLABORATOR_DELETE', `Deleted collaborator '${collaborator.name}' (ID: ${id}) from department '${collaborator.department}'.`);

    res.json({ message: 'Collaborator deleted successfully' });
};

const publishSchedule = async (req, res) => {
    const { collaborators, weekStartDate, weekEndDate, notes, ccEmails, saveCcEmails, department: reqDepartment } = req.body;
    const user = req.user;
    
    // Determine target department
    const targetDepartment = reqDepartment || user.department;
    
    // Permission check for managers
    const isManager = user.permissions.includes('schedule:publish') && !user.permissions.includes('schedule:edit:all');
    if (isManager) {
        const allowedDepts = [user.department, ...(user.managed_departments || [])];
        if (!allowedDepts.includes(targetDepartment)) {
            return res.status(403).json({ message: 'Você não tem permissão para publicar escalas deste setor.' });
        }
    }

    const connection = await db.getConnection();
    
    try {
        await connection.beginTransaction();

        let versionId;
        let revisionNumber = 1;
        const submittedAtNow = new Date();
        const deadlineSnap = await governanceAnalyticsService.computeSubmissionDeadlineSnapshot(connection, {
            targetDepartment,
            weekStartDate,
            submittedAt: submittedAtNow
        });

        try {
            const [prevVersions] = await connection.query(
                'SELECT id, revision_number FROM schedule_versions WHERE department = ? AND week_start_date = ? ORDER BY id DESC LIMIT 1',
                [targetDepartment, weekStartDate]
            );
            const supersedesId = prevVersions.length > 0 ? prevVersions[0].id : null;
            revisionNumber = prevVersions.length > 0 ? (Number(prevVersions[0].revision_number || 1) + 1) : 1;

            try {
                const [versionResult] = await connection.query(
                    `INSERT INTO schedule_versions
                     (published_by_user_id, submitted_at, revision_number, supersedes_version_id, deadline_at, is_late_submission, delay_minutes, week_start_date, week_end_date, department, notes)
                     VALUES (?, NOW(), ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        user.id,
                        revisionNumber,
                        supersedesId,
                        deadlineSnap.deadlineAt,
                        deadlineSnap.isLate,
                        deadlineSnap.delayMinutes,
                        weekStartDate,
                        weekEndDate,
                        targetDepartment,
                        notes
                    ]
                );
                versionId = versionResult.insertId;
            } catch (phase2ColErr) {
                const [versionResult] = await connection.query(
                    'INSERT INTO schedule_versions (published_by_user_id, submitted_at, revision_number, supersedes_version_id, week_start_date, week_end_date, department, notes) VALUES (?, NOW(), ?, ?, ?, ?, ?, ?)',
                    [user.id, revisionNumber, supersedesId, weekStartDate, weekEndDate, targetDepartment, notes]
                );
                versionId = versionResult.insertId;
            }
        } catch (svColErr) {
            const [versionResult] = await connection.query(
                'INSERT INTO schedule_versions (published_by_user_id, week_start_date, week_end_date, department, notes) VALUES (?, ?, ?, ?, ?)',
                [user.id, weekStartDate, weekEndDate, targetDepartment, notes]
            );
            versionId = versionResult.insertId;
        }

        if (collaborators.length > 0) {
            try {
                const versionDataWithId = collaborators.map(c => [
                    versionId,
                    c.id || null,
                    c.name,
                    c.department,
                    c.schedule.seg, c.schedule.ter, c.schedule.qua, c.schedule.qui, c.schedule.sex, c.schedule.sab, c.schedule.dom,
                    c.schedule.seg_comment, c.schedule.ter_comment, c.schedule.qua_comment, c.schedule.qui_comment, c.schedule.sex_comment, c.schedule.sab_comment, c.schedule.dom_comment,
                ]);
                await connection.query(
                    `INSERT INTO schedule_version_data (version_id, collaborator_id, collaborator_name, collaborator_department, seg, ter, qua, qui, sex, sab, dom, seg_comment, ter_comment, qua_comment, qui_comment, sex_comment, sab_comment, dom_comment) VALUES ?`,
                    [versionDataWithId]
                );
            } catch (svdColErr) {
                const versionDataLegacy = collaborators.map(c => [
                    versionId,
                    c.name,
                    c.department,
                    c.schedule.seg, c.schedule.ter, c.schedule.qua, c.schedule.qui, c.schedule.sex, c.schedule.sab, c.schedule.dom,
                    c.schedule.seg_comment, c.schedule.ter_comment, c.schedule.qua_comment, c.schedule.qui_comment, c.schedule.sex_comment, c.schedule.sab_comment, c.schedule.dom_comment,
                ]);
                await connection.query(
                    `INSERT INTO schedule_version_data (version_id, collaborator_name, collaborator_department, seg, ter, qua, qui, sex, sab, dom, seg_comment, ter_comment, qua_comment, qui_comment, sex_comment, sab_comment, dom_comment) VALUES ?`,
                    [versionDataLegacy]
                );
            }
        }

        const [settingsRows] = await connection.query('SELECT * FROM app_settings LIMIT 1');
        const settings = settingsRows[0];
        
        const formattedStartDate = new Date(weekStartDate).toLocaleDateString('pt-BR', {timeZone: 'UTC'});
        const formattedEndDate = new Date(weekEndDate).toLocaleDateString('pt-BR', {timeZone: 'UTC'});
        
        const emailResult = await emailService.sendPublishNotification({ settings, user, collaborators, weekStartDate: formattedStartDate, weekEndDate: formattedEndDate, ccEmails, notes });
        
        if (saveCcEmails) {
            await connection.query('UPDATE users SET saved_cc_emails = ? WHERE id = ?', [ccEmails, user.id]);
        }
        
        await connection.commit();
        
        await auditService.logAction(user.id, 'SCHEDULE_PUBLISH', `Schedule published for department ${targetDepartment} (Version ID: ${versionId}, Rev: ${revisionNumber}).`, {
            entityType: 'schedule_version',
            entityId: versionId,
            department: targetDepartment,
            weekStartDate
        });
        
        if (emailResult && emailResult.queued) {
            return res.json({
                message: 'Escala publicada! Como o servidor de e-mail (SMTP/Outlook 365) apresentou instabilidade, a notificação foi salva na Fila de Reenvio e será enviada assim que o serviço estabilizar.',
                queued: true
            });
        }

        res.json({ message: 'Schedule published successfully!' });
    } catch (error) {
        await connection.rollback();
        res.status(500).json({ message: 'Failed to publish schedule.', error: error.message });
    } finally {
        connection.release();
    }
};

const getScheduleHistory = async (req, res) => {
    try {
        let query = `
            SELECT sv.id, sv.published_at, sv.week_start_date, sv.week_end_date, sv.department, sv.notes, u.name as publisherName 
            FROM schedule_versions sv 
            LEFT JOIN users u ON sv.published_by_user_id = u.id 
        `;
        const queryParams = [];

        if (req.user.permissions.includes('schedule:read:own') && !req.user.permissions.includes('schedule:read:all')) {
            const allowedDepts = [req.user.department, ...(req.user.managed_departments || [])];
            if (allowedDepts.length > 0) {
                const placeholders = allowedDepts.map(() => '?').join(',');
                query += ` WHERE sv.department IN (${placeholders})`;
                queryParams.push(...allowedDepts);
            } else {
                query += ' WHERE sv.department = ?';
                queryParams.push(req.user.department);
            }
        }

        query += ' ORDER BY sv.published_at DESC LIMIT 50';
        const [versions] = await db.query(query, queryParams);
        res.json(versions);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching schedule history', error: error.message });
    }
};

const getScheduleVersionData = async (req, res) => {
    const { id } = req.params;
    try {
        const [data] = await db.query('SELECT * FROM schedule_version_data WHERE version_id = ? ORDER BY collaborator_name', [id]);
        res.json(data);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching schedule version data', error: error.message });
    }
};

const generateScheduleWithAI = async (req, res) => {
    const { prompt, collaborators, statuses, weekStartDate, weekEndDate } = req.body;
    const user = req.user;

    const apiKey = process.env.API_KEY || process.env.GEMINI_API_KEY;
    if (!apiKey) {
        return res.status(500).json({ message: 'Chave Gemini não configurada no servidor.' });
    }

    try {
        const ai = new GoogleGenAI({ apiKey });
        const availableStatuses = statuses.map(s => s.name).join(', ');

        let holidayContext = '';
        if (weekStartDate) {
            const end = weekEndDate || addDaysIso(weekStartDate, 6);
            const weekHolidays = await holidayService.getHolidaysInRange(weekStartDate, end, { activeOnly: true });
            if (weekHolidays.length > 0) {
                const dayKeys = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
                const formattedHolidays = weekHolidays.map(h => {
                    const d = new Date(h.holiday_date + 'T00:00:00Z');
                    const dayKey = dayKeys[d.getUTCDay()];
                    return `${h.holiday_date} (${dayKey}): ${h.name} [${h.scope}] -> status padrão recomendado: ${h.default_status || 'FERIADO'}`;
                }).join('; ');
                holidayContext = `\nIMPORTANT HOLIDAYS IN THIS WEEK: ${formattedHolidays}. Unless the user explicitly requests duty/shift work on the holiday, assign the holiday's recommended status (e.g. FERIADO) and include the holiday name in the corresponding '<day>_comment' field.`;
            }
        }

        let vacationContext = '';
        if (weekStartDate) {
            const end = weekEndDate || addDaysIso(weekStartDate, 6);
            const weekVacations = await vacationService.getVacationsInRange(weekStartDate, end, { activeOnly: true });
            if (weekVacations.length > 0) {
                const formattedVacations = weekVacations.map(v =>
                    `${v.collaborator_name} (ID ${v.collaborator_id}): ${v.status_name} from ${v.start_date} to ${v.end_date}`
                ).join('; ');
                vacationContext = `\nSCHEDULED VACATIONS/LEAVES IN THIS WEEK (${weekStartDate} to ${end}): ${formattedVacations}. Keep their scheduled status on those dates unless explicitly instructed otherwise.`;
            }
        }

        const systemInstruction = `You are an expert schedule assistant for a company. 
        You will receive a list of collaborators and a prompt describing how the schedule should be set up for this week.
        Return ONLY a JSON array of collaborator objects with updated "schedule" fields. 
        Preserve collaborator "id", "name", and "department". 
        Allowed statuses are: ${availableStatuses}.${holidayContext}${vacationContext}
        Input collaborators: ${JSON.stringify(collaborators)}`;
        
        const response = await ai.models.generateContent({
            model: "gemini-3-pro-preview",
            contents: prompt,
            config: {
                systemInstruction,
                responseMimeType: "application/json",
            },
        });

        const updatedCollaborators = JSON.parse(response.text);
        await auditService.logAction(user.id, 'SCHEDULE_GENERATE_AI', `AI prompt: "${prompt}"`);
        res.json(updatedCollaborators);
    } catch (error) {
        console.error("Gemini AI Error:", error);
        res.status(500).json({ message: 'Erro na IA do Gemini', error: error.message });
    }
};

const importScheduleFromPdf = async (req, res) => {
    if (!req.file) return res.status(400).json({ message: 'Nenhum arquivo PDF fornecido.' });
    if (!process.env.API_KEY) return res.status(500).json({ message: 'Chave Gemini não configurada.' });

    try {
        const data = await pdf(req.file.buffer);
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
        
        const prompt = `Extraia nomes de colaboradores e seus departamentos do seguinte texto extraído de um PDF:
        ---
        ${data.text}
        ---
        Retorne um array JSON de objetos com as propriedades "name" (em maiúsculas) e "department" (em maiúsculas).`;

        const response = await ai.models.generateContent({
            model: "gemini-3-flash-preview",
            contents: prompt,
            config: { 
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            name: { type: Type.STRING },
                            department: { type: Type.STRING }
                        },
                        required: ["name", "department"]
                    }
                }
            }
        });

        const extracted = JSON.parse(response.text);
        res.json(extracted);
    } catch (error) {
        console.error("PDF Import Error:", error);
        res.status(500).json({ message: 'Erro ao importar PDF', error: error.message });
    }
};

const requestScheduleApproval = async (req, res) => {
    const { managerEmail, notes, collaborators, weekStartDate, weekEndDate, ccEmails, department: reqDepartment } = req.body;
    const coordinator = req.user;
    
    // Determine target department
    const targetDepartment = reqDepartment || coordinator.department;

    // Permission check
    const isManager = coordinator.permissions.includes('schedule:request-approval') && !coordinator.permissions.includes('schedule:edit:all');
    if (isManager) {
        const allowedDepts = [coordinator.department, ...(coordinator.managed_departments || [])];
        if (!allowedDepts.includes(targetDepartment)) {
            return res.status(403).json({ message: 'Você não tem permissão para solicitar aprovação de escalas deste setor.' });
        }
    }

    try {
        const [settingsRows] = await db.query('SELECT * FROM app_settings LIMIT 1');
        
        // Tentar identificar o nome do gerente pelo e-mail para personalizar o e-mail de solicitação
        const [managerRows] = await db.query('SELECT name FROM users WHERE email = ?', [managerEmail]);
        const managerName = managerRows.length > 0 ? managerRows[0].name : null;

        const token = crypto.randomBytes(32).toString('hex');
        await db.query('INSERT INTO approval_requests (token, coordinator_id, manager_email, department, week_start_date, week_end_date, schedule_snapshot, notes, cc_emails) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [token, coordinator.id, managerEmail, targetDepartment, weekStartDate, weekEndDate, JSON.stringify(collaborators), notes, ccEmails]);
        
        // Use APP_URL if available, otherwise fallback to host header
        let baseUrl = process.env.APP_URL || process.env.API_BASE_URL;
        let frontendUrl = '';
        if (!baseUrl) {
            const protocol = req.protocol;
            const host = req.get('host');
            frontendUrl = `${protocol}://${host}`;
        } else {
            // Remove /api if present to get frontend base URL
            frontendUrl = baseUrl.replace(/\/api\/?$/, '');
        }

        const approvalLink = `${frontendUrl}/schedule/approve/${token}`;
        
        const emailResult = await emailService.sendApprovalRequest({ 
            settings: settingsRows[0], 
            managerEmail, 
            managerName, // Passando o nome se encontrado
            coordinator, 
            notes, 
            collaborators, 
            weekStartDate, 
            weekEndDate, 
            approvalLink 
        });

        await auditService.logAction(coordinator.id, 'SCHEDULE_APPROVAL_REQUEST', `Solicitação de aprovação enviada para ${managerEmail} (Setor: ${targetDepartment}).`);

        if (emailResult && emailResult.queued) {
            return res.json({
                message: 'Solicitação registrada! O serviço de e-mail apresentou instabilidade no momento; o e-mail para o gestor foi colocado na Fila de Reenvio Automático.',
                queued: true
            });
        }

        res.json({ message: 'Solicitação de aprovação enviada com sucesso!' });
    } catch (error) {
        console.error("Approval request error:", error);
        res.status(500).json({ message: 'Erro ao solicitar aprovação', error: error.message });
    }
};

const processApprovalDecision = async (req, res) => {
    const { token } = req.params;
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        const [requests] = await connection.query('SELECT * FROM approval_requests WHERE token = ?', [token]);
        if (requests.length === 0 || requests[0].status !== 'pending') {
             return res.status(400).send('<html><body><h1>Link inválido ou já processado.</h1></body></html>');
        }
        const request = requests[0];
        const collaborators = JSON.parse(request.schedule_snapshot);
        
        // Tentar encontrar o ID e dados do gestor que aprovou pelo e-mail
        const [managerRows] = await connection.query('SELECT id, name, email, department FROM users WHERE email = ?', [request.manager_email]);
        
        // Se o gestor for um usuário cadastrado, usamos os dados dele. Caso contrário, mantemos o coordenador como autor da publicação (fallback)
        const approverId = managerRows.length > 0 ? managerRows[0].id : request.coordinator_id;
        const approverName = managerRows.length > 0 ? managerRows[0].name : 'Gestor Externo';

        // Fetch coordinator details for the notification email (needed for context)
        const [coordinatorRows] = await connection.query('SELECT id, name, email, department FROM users WHERE id = ?', [request.coordinator_id]);
        const coordinator = coordinatorRows[0];

        const versionNotes = request.notes ? `${request.notes} (Aprovado via e-mail por ${request.manager_email})` : `Aprovado via e-mail por ${request.manager_email}`;

        let versionId;
        let revisionNumber = 1;
        const deadlineSnap = await governanceAnalyticsService.computeSubmissionDeadlineSnapshot(connection, {
            targetDepartment: request.department,
            weekStartDate: request.week_start_date,
            submittedAt: request.created_at || new Date()
        });

        try {
            const [prevVersions] = await connection.query(
                'SELECT id, revision_number FROM schedule_versions WHERE department = ? AND week_start_date = ? ORDER BY id DESC LIMIT 1',
                [request.department, request.week_start_date]
            );
            const supersedesId = prevVersions.length > 0 ? prevVersions[0].id : null;
            revisionNumber = prevVersions.length > 0 ? (Number(prevVersions[0].revision_number || 1) + 1) : 1;

            try {
                const [versionResult] = await connection.query(
                    `INSERT INTO schedule_versions
                     (published_by_user_id, submitted_at, revision_number, supersedes_version_id, deadline_at, is_late_submission, delay_minutes, week_start_date, week_end_date, department, notes)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        approverId,
                        request.created_at || null,
                        revisionNumber,
                        supersedesId,
                        deadlineSnap.deadlineAt,
                        deadlineSnap.isLate,
                        deadlineSnap.delayMinutes,
                        request.week_start_date,
                        request.week_end_date,
                        request.department,
                        versionNotes
                    ]
                );
                versionId = versionResult.insertId;
            } catch (phase2ColErr) {
                const [versionResult] = await connection.query(
                    'INSERT INTO schedule_versions (published_by_user_id, submitted_at, revision_number, supersedes_version_id, week_start_date, week_end_date, department, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                    [approverId, request.created_at || null, revisionNumber, supersedesId, request.week_start_date, request.week_end_date, request.department, versionNotes]
                );
                versionId = versionResult.insertId;
            }
        } catch (svColErr) {
            const [versionResult] = await connection.query(
                'INSERT INTO schedule_versions (published_by_user_id, week_start_date, week_end_date, department, notes) VALUES (?, ?, ?, ?, ?)',
                [approverId, request.week_start_date, request.week_end_date, request.department, versionNotes]
            );
            versionId = versionResult.insertId;
        }

        if (collaborators.length > 0) {
            try {
                const versionDataWithId = collaborators.map(c => [
                    versionId, c.id || null, c.name, c.department, 
                    c.schedule.seg, c.schedule.ter, c.schedule.qua, c.schedule.qui, c.schedule.sex, c.schedule.sab, c.schedule.dom, 
                    c.schedule.seg_comment, c.schedule.ter_comment, c.schedule.qua_comment, c.schedule.qui_comment, c.schedule.sex_comment, c.schedule.sab_comment, c.schedule.dom_comment
                ]);
                await connection.query('INSERT INTO schedule_version_data (version_id, collaborator_id, collaborator_name, collaborator_department, seg, ter, qua, qui, sex, sab, dom, seg_comment, ter_comment, qua_comment, qui_comment, sex_comment, sab_comment, dom_comment) VALUES ?', [versionDataWithId]);
            } catch (svdColErr) {
                const versionDataLegacy = collaborators.map(c => [
                    versionId, c.name, c.department, 
                    c.schedule.seg, c.schedule.ter, c.schedule.qua, c.schedule.qui, c.schedule.sex, c.schedule.sab, c.schedule.dom, 
                    c.schedule.seg_comment, c.schedule.ter_comment, c.schedule.qua_comment, c.schedule.qui_comment, c.schedule.sex_comment, c.schedule.sab_comment, c.schedule.dom_comment
                ]);
                await connection.query('INSERT INTO schedule_version_data (version_id, collaborator_name, collaborator_department, seg, ter, qua, qui, sex, sab, dom, seg_comment, ter_comment, qua_comment, qui_comment, sex_comment, sab_comment, dom_comment) VALUES ?', [versionDataLegacy]);
            }
        }
        await connection.query('UPDATE approval_requests SET status = ? WHERE id = ?', ['approved', request.id]);
        
        const [settingsRows] = await connection.query('SELECT * FROM app_settings LIMIT 1');
        const settings = settingsRows[0];
        
        const formattedStartDate = new Date(request.week_start_date).toLocaleDateString('pt-BR', {timeZone: 'UTC'});
        const formattedEndDate = new Date(request.week_end_date).toLocaleDateString('pt-BR', {timeZone: 'UTC'});
        
        // Send official publication notification
        // Aqui passamos o 'approver' (ou o objeto simulado) para que o e-mail saia com o nome de quem aprovou
        const approverObj = managerRows.length > 0 ? managerRows[0] : { name: approverName, email: request.manager_email };

        const emailResult = await emailService.sendPublishNotification({ 
            settings, 
            user: approverObj, 
            collaborators, 
            weekStartDate: formattedStartDate, 
            weekEndDate: formattedEndDate, 
            ccEmails: request.cc_emails, 
            notes: request.notes 
        });

        await auditService.logAction(approverId, 'SCHEDULE_APPROVE', `Escala aprovada via e-mail por ${request.manager_email} para o setor ${request.department} (Versão ID: ${versionId}, Rev: ${revisionNumber}).`, {
            entityType: 'schedule_version',
            entityId: versionId,
            department: request.department,
            weekStartDate: normalizeToIsoDate(request.week_start_date) || null
        });

        await connection.commit();
        if (emailResult && emailResult.queued) {
            return res.send('<html><body><h1 style="color: green;">Escala Publicada com Sucesso!</h1><p>Obs.: O servidor de e-mail apresentou instabilidade no momento. O aviso para o RH foi colocado na Fila de Reenvio Automático e será entregue assim que o provedor estabilizar.</p><p>Você pode fechar esta aba.</p></body></html>');
        }
        res.send('<html><body><h1 style="color: green;">Escala Publicada com Sucesso!</h1><p>O RH e os demais interessados foram notificados por e-mail.</p><p>Você pode fechar esta aba.</p></body></html>');
    } catch (error) {
        await connection.rollback();
        console.error("Approval process error:", error);
        res.status(500).send('<html><body><h1>Erro interno ao processar aprovação.</h1></body></html>');
    } finally {
        connection.release();
    }
};

const getLatestPublishedSchedule = async (req, res) => {
    const { department } = req.query;
    const user = req.user;

    // Permission check for managers
    const isManager = user.permissions.includes('schedule:edit:own') && !user.permissions.includes('schedule:edit:all');
    if (isManager) {
        const allowedDepts = [user.department, ...(user.managed_departments || [])];
        if (!allowedDepts.includes(department)) {
            return res.status(403).json({ message: 'Você não tem permissão para acessar escalas deste setor.' });
        }
    }

    try {
        const [versions] = await db.query('SELECT id FROM schedule_versions WHERE department = ? ORDER BY published_at DESC LIMIT 1', [department]);
        
        if (versions.length === 0) {
            return res.json([]);
        }

        const latestVersionId = versions[0].id;
        const [rows] = await db.query('SELECT * FROM schedule_version_data WHERE version_id = ?', [latestVersionId]);
        
        res.json(rows.map(r => ({ 
            name: r.collaborator_name, 
            schedule: { 
                seg: r.seg, ter: r.ter, qua: r.qua, qui: r.qui, sex: r.sex, sab: r.sab, dom: r.dom,
                seg_comment: r.seg_comment, ter_comment: r.ter_comment, qua_comment: r.qua_comment, qui_comment: r.qui_comment, sex_comment: r.sex_comment, sab_comment: r.sab_comment, dom_comment: r.dom_comment
            } 
        })));
    } catch (error) {
        res.status(500).json({ message: 'Erro ao copiar última escala' });
    }
};

const getPeriodData = async (req, res) => {
    const { startDate, endDate } = req.query;
    if (!startDate || !endDate) return res.status(400).json({ message: 'startDate and endDate are required' });

    try {
        let collaboratorQuery = `
            SELECT c.id, c.name, c.department, 
                   s.week_start_date,
                   s.seg, s.ter, s.qua, s.qui, s.sex, s.sab, s.dom, 
                   s.seg_comment, s.ter_comment, s.qua_comment, s.qui_comment, s.sex_comment, s.sab_comment, s.dom_comment 
            FROM collaborators c 
            LEFT JOIN schedules s ON c.id = s.collaborator_id 
            WHERE s.week_start_date <= ? AND DATE_ADD(s.week_start_date, INTERVAL 6 DAY) >= ?`;
        
        const collaboratorParams = [endDate, startDate];

        const canReadAll = req.user.permissions.includes('schedule:read:all') || req.user.permissions.includes('schedule:read:all-viewonly') || req.user.permissions.includes('reports:read');
        const isManager = req.user.permissions.includes('schedule:read:own') && !canReadAll;
        
        if (isManager) {
            const allowedDepts = [req.user.department, ...(req.user.managed_departments || [])];
            if (allowedDepts.length > 0) {
                const placeholders = allowedDepts.map(() => '?').join(',');
                collaboratorQuery += ` AND c.department IN (${placeholders})`;
                collaboratorParams.push(...allowedDepts);
            } else {
                collaboratorQuery += ' AND c.department = ?';
                collaboratorParams.push(req.user.department);
            }
        }

        const [rows] = await db.query(collaboratorQuery, collaboratorParams);
        
        // Group by collaborator
        const collaboratorsMap = {};
        rows.forEach(row => {
            if (!collaboratorsMap[row.id]) {
                collaboratorsMap[row.id] = {
                    id: row.id,
                    name: row.name,
                    department: row.department,
                    schedules: []
                };
            }
            if (row.week_start_date) {
                collaboratorsMap[row.id].schedules.push({
                    week_start_date: row.week_start_date,
                    seg: row.seg || '--',
                    ter: row.ter || '--',
                    qua: row.qua || '--',
                    qui: row.qui || '--',
                    sex: row.sex || '--',
                    sab: row.sab || '--',
                    dom: row.dom || '--',
                    seg_comment: row.seg_comment || '',
                    ter_comment: row.ter_comment || '',
                    qua_comment: row.qua_comment || '',
                    qui_comment: row.qui_comment || '',
                    sex_comment: row.sex_comment || '',
                    sab_comment: row.sab_comment || '',
                    dom_comment: row.dom_comment || '',
                });
            }
        });

        res.json(Object.values(collaboratorsMap));
    } catch (error) {
        res.status(500).json({ message: 'Erro ao buscar dados do período', error: error.message });
    }
};

const getPhase1AnalyticsData = async (req, res) => {
    const startDate = normalizeToIsoDate(req.query.startDate);
    const endDate = normalizeToIsoDate(req.query.endDate);
    if (!startDate || !endDate) {
        return res.status(400).json({ message: 'startDate e endDate válidos (YYYY-MM-DD) são obrigatórios.' });
    }

    try {
        const canReadAll =
            req.user.permissions.includes('schedule:read:all') ||
            req.user.permissions.includes('schedule:read:all-viewonly') ||
            req.user.permissions.includes('reports:read');
        const isManager = req.user.permissions.includes('schedule:read:own') && !canReadAll;

        const allowedDepts = isManager
            ? Array.from(new Set([req.user.department, ...(req.user.managed_departments || [])].filter(Boolean)))
            : null;

        let collabQuery = `SELECT id, name, department FROM collaborators WHERE department != 'SYSTEM'`;
        const collabParams = [];
        if (allowedDepts && allowedDepts.length > 0) {
            const placeholders = allowedDepts.map(() => '?').join(',');
            collabQuery += ` AND department IN (${placeholders})`;
            collabParams.push(...allowedDepts);
        } else if (allowedDepts && allowedDepts.length === 0) {
            return res.json({
                collaborators: [],
                departments: [],
                holidays: [],
                vacations: [],
                governance: { postPublishEditsCount: 0, republicationsCount: 0 }
            });
        }
        collabQuery += ' ORDER BY name ASC';

        const [collabRows] = await db.query(collabQuery, collabParams);
        const collabIds = collabRows.map(c => c.id);

        const schedulesByCollab = new Map();
        if (collabIds.length > 0) {
            const idPlaceholders = collabIds.map(() => '?').join(',');
            const [schedRows] = await db.query(
                `SELECT collaborator_id, DATE_FORMAT(week_start_date, '%Y-%m-%d') AS week_start_date,
                        seg, ter, qua, qui, sex, sab, dom,
                        seg_comment, ter_comment, qua_comment, qui_comment, sex_comment, sab_comment, dom_comment
                 FROM schedules
                 WHERE collaborator_id IN (${idPlaceholders})
                   AND week_start_date <= ?
                   AND DATE_ADD(week_start_date, INTERVAL 6 DAY) >= ?`,
                [...collabIds, endDate, startDate]
            );

            schedRows.forEach(row => {
                if (!schedulesByCollab.has(row.collaborator_id)) {
                    schedulesByCollab.set(row.collaborator_id, []);
                }
                schedulesByCollab.get(row.collaborator_id).push({
                    week_start_date: row.week_start_date,
                    seg: row.seg || '--',
                    ter: row.ter || '--',
                    qua: row.qua || '--',
                    qui: row.qui || '--',
                    sex: row.sex || '--',
                    sab: row.sab || '--',
                    dom: row.dom || '--',
                    seg_comment: row.seg_comment || '',
                    ter_comment: row.ter_comment || '',
                    qua_comment: row.qua_comment || '',
                    qui_comment: row.qui_comment || '',
                    sex_comment: row.sex_comment || '',
                    sab_comment: row.sab_comment || '',
                    dom_comment: row.dom_comment || '',
                });
            });
        }

        const collaborators = collabRows.map(c => ({
            id: c.id,
            name: c.name,
            department: c.department,
            schedules: schedulesByCollab.get(c.id) || []
        }));

        let deptQuery = `SELECT id, name, manager_email, physical_capacity FROM departments WHERE name != 'SYSTEM'`;
        const deptParams = [];
        if (allowedDepts && allowedDepts.length > 0) {
            const placeholders = allowedDepts.map(() => '?').join(',');
            deptQuery += ` AND name IN (${placeholders})`;
            deptParams.push(...allowedDepts);
        }
        deptQuery += ' ORDER BY name ASC';

        let departments = [];
        try {
            const [deptRows] = await db.query(deptQuery, deptParams);
            departments = deptRows;
        } catch (deptErr) {
            const fallbackQuery = deptQuery.replace(', physical_capacity', '');
            const [deptRows] = await db.query(fallbackQuery, deptParams);
            departments = deptRows.map(d => ({ ...d, physical_capacity: null }));
        }

        const holidays = await holidayService.getHolidaysInRange(startDate, endDate, { activeOnly: true });
        const vacations = await vacationService.getVacationsInRange(startDate, endDate, {
            activeOnly: true,
            allowedDepartments: allowedDepts || undefined
        });

        let postPublishEditsCount = 0;
        let republicationsCount = 0;
        try {
            const [auditCountRows] = await db.query(
                `SELECT COUNT(*) AS cnt FROM audit_logs
                 WHERE action_type = 'SCHEDULE_POST_PUBLISH_EDIT'
                   AND week_start_date IS NOT NULL
                   AND week_start_date <= ?
                   AND DATE_ADD(week_start_date, INTERVAL 6 DAY) >= ?`,
                [endDate, startDate]
            );
            postPublishEditsCount = Number(auditCountRows[0]?.cnt || 0);
        } catch (e) {
            postPublishEditsCount = 0;
        }

        try {
            const [repubRows] = await db.query(
                `SELECT COUNT(*) AS cnt FROM schedule_versions
                 WHERE revision_number > 1
                   AND week_start_date <= ?
                   AND week_end_date >= ?`,
                [endDate, startDate]
            );
            republicationsCount = Number(repubRows[0]?.cnt || 0);
        } catch (e) {
            republicationsCount = 0;
        }

        res.json({
            collaborators,
            departments,
            holidays,
            vacations,
            governance: {
                postPublishEditsCount,
                republicationsCount
            }
        });
    } catch (error) {
        console.error('Error fetching Phase 1 analytics data:', error);
        res.status(500).json({ message: 'Erro ao carregar dados analíticos da Fase 1', error: error.message });
    }
};

const getPhase2GovernanceData = async (req, res) => {
    const startDate = normalizeToIsoDate(req.query.startDate);
    const endDate = normalizeToIsoDate(req.query.endDate);
    if (!startDate || !endDate) {
        return res.status(400).json({ message: 'startDate e endDate válidos (YYYY-MM-DD) são obrigatórios.' });
    }
    if (startDate > endDate) {
        return res.status(400).json({ message: 'startDate não pode ser maior que endDate.' });
    }

    try {
        const perms = req.user?.permissions || [];
        const canReadAll =
            Boolean(req.user?.isSuperAdmin) ||
            perms.includes('schedule:read:all') ||
            perms.includes('schedule:read:all-viewonly') ||
            perms.includes('reports:read') ||
            perms.includes('reports:read:all');
        const canReadOwn = perms.includes('schedule:read:own');

        if (!canReadAll && !canReadOwn) {
            return res.status(403).json({ message: 'Sem permissão para acessar relatórios gerenciais de governança e capacidade.' });
        }

        const allowedDepts = (!canReadAll && canReadOwn)
            ? Array.from(new Set([req.user.department, ...(req.user.managed_departments || [])].filter(Boolean)))
            : null;

        if (allowedDepts && allowedDepts.length === 0) {
            return res.json({
                startDate,
                endDate,
                adherence: {
                    submissions: [],
                    retroactiveChanges: [],
                    legacyTimestampCount: 0,
                    departmentsConfig: []
                },
                absenceImpact: {
                    businessDaysCount: 0,
                    byDepartment: [],
                    byDepartmentMonth: [],
                    holidaysCount: 0,
                    vacationsCount: 0
                }
            });
        }

        const payload = await governanceAnalyticsService.getPhase2GovernanceReport({
            startDate,
            endDate,
            allowedDepts
        });

        res.json(payload);
    } catch (error) {
        console.error('Error fetching Phase 2 governance data:', error);
        res.status(500).json({ message: 'Erro ao carregar dados de governança e ausências (Fase 2)', error: error.message });
    }
};

const getIncompleteSchedulesAudit = async (req, res) => {
    try {
        const { weekStartDate, department } = req.query;
        const user = req.user;

        const canReadAll = user.isSuperAdmin || 
            user.permissions.includes('schedule:read:all') || 
            user.permissions.includes('schedule:read:all-viewonly') ||
            user.permissions.includes('reports:read') ||
            user.permissions.includes('reports:read:all') ||
            user.permissions.includes('settings:manage:hr');

        const allowedDepts = canReadAll ? null : [user.department, ...(user.managed_departments || [])];

        const auditResult = await governanceAnalyticsService.auditSectorScheduleCompleteness({
            weekStartDate,
            departmentFilter: department,
            allowedDepts
        });

        res.json(auditResult);
    } catch (error) {
        console.error('Error auditing incomplete schedules:', error);
        res.status(500).json({ message: 'Erro ao auditar preenchimento de escalas', error: error.message });
    }
};

const generateIncompleteScheduleNotification = async (req, res) => {
    try {
        const { weekStartDate, department, customInstructions } = req.body;
        const user = req.user;

        if (!department || department === 'TODOS') {
            return res.status(400).json({ message: 'Informe um setor específico para gerar a notificação.' });
        }

        const canReadAll = user.isSuperAdmin || 
            user.permissions.includes('schedule:read:all') || 
            user.permissions.includes('schedule:read:all-viewonly') ||
            user.permissions.includes('reports:read') ||
            user.permissions.includes('reports:read:all') ||
            user.permissions.includes('settings:manage:hr');

        const allowedDepts = canReadAll ? null : [user.department, ...(user.managed_departments || [])];

        const auditResult = await governanceAnalyticsService.auditSectorScheduleCompleteness({
            weekStartDate,
            departmentFilter: department,
            allowedDepts
        });

        const deptAudit = auditResult.departments.find(d => d.department === department) || auditResult.departments[0];
        if (!deptAudit) {
            return res.status(404).json({ message: `Setor "${department}" não encontrado.` });
        }

        const notification = await governanceAnalyticsService.generateIncompleteScheduleNotificationWithAI({
            auditData: deptAudit,
            customInstructions
        });

        res.json(notification);
    } catch (error) {
        console.error('Error generating incomplete schedule notification:', error);
        res.status(500).json({ message: 'Erro ao gerar notificação de escala incompleta', error: error.message });
    }
};

const sendIncompleteScheduleAlert = async (req, res) => {
    try {
        const { weekStartDate, department, customSubject, customMessage, recipientEmail, ccManager } = req.body;
        const user = req.user;

        if (!department || department === 'TODOS') {
            return res.status(400).json({ message: 'Informe um setor específico para enviar o alerta.' });
        }

        const result = await governanceAnalyticsService.sendIncompleteScheduleNotificationToHr({
            weekStartDate,
            department,
            customSubject,
            customMessage,
            recipientEmail,
            ccManager: ccManager !== false,
            userId: user.id
        });

        res.json({ message: 'Alerta de escala incompleta enviado com sucesso!', ...result });
    } catch (error) {
        console.error('Error sending incomplete schedule alert:', error);
        res.status(500).json({ message: error.message || 'Erro ao enviar alerta ao RH', error: error.message });
    }
};

module.exports = { 
    getInitialData, 
    getPublicData, 
    saveSchedule, 
    addCollaborator, 
    deleteCollaborator, 
    publishSchedule, 
    getScheduleHistory, 
    getScheduleVersionData, 
    generateScheduleWithAI, 
    importScheduleFromPdf, 
    requestScheduleApproval, 
    processApprovalDecision, 
    getLatestPublishedSchedule,
    saveComment,
    getPeriodData,
    getPhase1AnalyticsData,
    getPhase2GovernanceData,
    getIncompleteSchedulesAudit,
    generateIncompleteScheduleNotification,
    sendIncompleteScheduleAlert
};