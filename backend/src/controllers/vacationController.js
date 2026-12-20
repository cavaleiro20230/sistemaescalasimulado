const db = require('../config/db');
const auditService = require('../services/auditService');
const vacationService = require('../services/vacationService');

const getAllowedDepartmentsForUser = (user) => {
    const canEditAll =
        user.is_super_admin ||
        user.isSuperAdmin ||
        (user.permissions || []).includes('schedule:edit:all') ||
        (user.permissions || []).includes('schedule:read:all') ||
        (user.permissions || []).includes('schedule:read:all-viewonly');
    if (canEditAll) return null; // null = unrestricted
    return [user.department, ...(user.managed_departments || [])].filter(Boolean);
};

const canManageCollaboratorDepartment = (user, department) => {
    if (
        user.is_super_admin ||
        user.isSuperAdmin ||
        (user.permissions || []).includes('schedule:edit:all')
    ) {
        return true;
    }
    if (!(user.permissions || []).includes('schedule:edit:own')) {
        return false;
    }
    const allowedDepts = [user.department, ...(user.managed_departments || [])]
        .filter(Boolean)
        .map((d) => String(d).trim().toUpperCase());
    return allowedDepts.includes(String(department || '').trim().toUpperCase());
};

const listVacations = async (req, res) => {
    try {
        const { collaboratorId, startDate, endDate, activeOnly } = req.query;
        const allowedDepartments = getAllowedDepartmentsForUser(req.user);

        let query = `
            SELECT v.id,
                   v.collaborator_id,
                   c.name AS collaborator_name,
                   c.department AS collaborator_department,
                   DATE_FORMAT(v.start_date, '%Y-%m-%d') AS start_date,
                   DATE_FORMAT(v.end_date, '%Y-%m-%d') AS end_date,
                   v.status_name,
                   v.notes,
                   v.overwrite_existing,
                   v.include_weekends,
                   v.active,
                   v.created_by_user_id,
                   u.name AS created_by_name,
                   v.created_at,
                   v.updated_at
            FROM collaborator_vacations v
            INNER JOIN collaborators c ON c.id = v.collaborator_id
            LEFT JOIN users u ON u.id = v.created_by_user_id
            WHERE 1=1
        `;
        const params = [];

        if (allowedDepartments !== null) {
            if (allowedDepartments.length === 0) {
                return res.json([]);
            }
            const placeholders = allowedDepartments.map(() => '?').join(',');
            query += ` AND c.department IN (${placeholders})`;
            params.push(...allowedDepartments);
        }

        if (collaboratorId) {
            query += ' AND v.collaborator_id = ?';
            params.push(Number(collaboratorId));
        }

        if (startDate && endDate) {
            const s = vacationService.normalizeToIsoDate(startDate);
            const e = vacationService.normalizeToIsoDate(endDate);
            if (s && e) {
                query += ' AND v.start_date <= ? AND v.end_date >= ?';
                params.push(e, s);
            }
        }

        if (activeOnly === 'true' || activeOnly === '1') {
            query += ' AND v.active = 1';
        }

        query += ' ORDER BY v.start_date DESC, c.name ASC';
        const [rows] = await db.query(query, params);
        res.json(rows);
    } catch (error) {
        res.status(500).json({ message: 'Erro ao listar agendamentos de férias.', error: error.message });
    }
};

const createVacation = async (req, res) => {
    const {
        collaborator_id,
        collaborator_ids,
        start_date,
        end_date,
        status_name,
        notes,
        overwrite_existing = true,
        include_weekends = false,
        active = true
    } = req.body;

    const targetIds = Array.isArray(collaborator_ids) && collaborator_ids.length > 0
        ? collaborator_ids.map(Number).filter((id) => Number.isFinite(id) && id > 0)
        : (collaborator_id ? [Number(collaborator_id)] : []);

    if (targetIds.length === 0) {
        return res.status(400).json({ message: 'Selecione pelo menos um colaborador.' });
    }

    const startIso = vacationService.normalizeToIsoDate(start_date);
    const endIso = vacationService.normalizeToIsoDate(end_date);
    if (!startIso || !endIso) {
        return res.status(400).json({ message: 'Informe a data de início e a data de término válidas.' });
    }
    if (startIso > endIso) {
        return res.status(400).json({ message: 'A data de início não pode ser posterior à data de término.' });
    }

    const diffMs = new Date(`${endIso}T00:00:00Z`).getTime() - new Date(`${startIso}T00:00:00Z`).getTime();
    const totalDays = Math.round(diffMs / 86400000) + 1;
    if (totalDays > 180) {
        return res.status(400).json({ message: 'O período máximo por agendamento é de 180 dias.' });
    }

    const cleanStatus = String(status_name || 'FÉRIAS').trim() || 'FÉRIAS';
    const cleanNotes = notes ? String(notes).trim().slice(0, 500) : null;
    const overwriteFlag = overwrite_existing === false || overwrite_existing === 0 ? 0 : 1;
    const weekendsFlag = include_weekends === true || include_weekends === 1 ? 1 : 0;
    const activeFlag = active === false || active === 0 ? 0 : 1;

    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();

        const placeholders = targetIds.map(() => '?').join(',');
        const [collabRows] = await connection.query(
            `SELECT id, name, department FROM collaborators WHERE id IN (${placeholders})`,
            targetIds
        );

        if (collabRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: 'Colaborador(es) não encontrado(s).' });
        }

        for (const collab of collabRows) {
            if (!canManageCollaboratorDepartment(req.user, collab.department)) {
                await connection.rollback();
                return res.status(403).json({
                    message: `Sem permissão para agendar férias para ${collab.name} (Setor: ${collab.department}).`
                });
            }
        }

        const createdItems = [];
        let totalWeeksUpdated = 0;
        let totalDaysUpdated = 0;

        for (const collab of collabRows) {
            const [result] = await connection.query(
                `INSERT INTO collaborator_vacations
                 (collaborator_id, start_date, end_date, status_name, notes, overwrite_existing, include_weekends, active, created_by_user_id)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [collab.id, startIso, endIso, cleanStatus, cleanNotes, overwriteFlag, weekendsFlag, activeFlag, req.user.id]
            );

            const [insertedRows] = await connection.query(
                `SELECT v.id, v.collaborator_id, c.name AS collaborator_name, c.department AS collaborator_department,
                        DATE_FORMAT(v.start_date, '%Y-%m-%d') AS start_date,
                        DATE_FORMAT(v.end_date, '%Y-%m-%d') AS end_date,
                        v.status_name, v.notes, v.overwrite_existing, v.include_weekends, v.active,
                        v.created_by_user_id, u.name AS created_by_name, v.created_at, v.updated_at
                 FROM collaborator_vacations v
                 INNER JOIN collaborators c ON c.id = v.collaborator_id
                 LEFT JOIN users u ON u.id = v.created_by_user_id
                 WHERE v.id = ?`,
                [result.insertId]
            );

            const created = insertedRows[0];
            createdItems.push(created);

            if (activeFlag === 1) {
                const syncStats = await vacationService.applyVacationToSchedulesTable(created, { connection });
                totalWeeksUpdated += syncStats.weeksUpdated;
                totalDaysUpdated += syncStats.daysUpdated;
            }
        }

        await connection.commit();

        const namesSummary = collabRows.map((c) => c.name).join(', ');
        await auditService.logAction(
            req.user.id,
            'VACATION_SCHEDULE_CREATE',
            `Agendamento (${cleanStatus}) criado para ${namesSummary} de ${vacationService.formatPtBrDate(startIso)} até ${vacationService.formatPtBrDate(endIso)}. (${totalDaysUpdated} dia(s) preenchido(s) em ${totalWeeksUpdated} semana(s)).`
        );

        res.status(201).json({
            message: `Agendamento salvo e aplicado em ${totalDaysUpdated} dia(s) (${totalWeeksUpdated} semana(s)).`,
            items: createdItems,
            syncStats: { weeksUpdated: totalWeeksUpdated, daysUpdated: totalDaysUpdated }
        });
    } catch (error) {
        await connection.rollback();
        res.status(500).json({ message: 'Erro ao agendar férias.', error: error.message });
    } finally {
        connection.release();
    }
};

const updateVacation = async (req, res) => {
    const { id } = req.params;
    const {
        collaborator_id,
        start_date,
        end_date,
        status_name,
        notes,
        overwrite_existing = true,
        include_weekends = false,
        active = true
    } = req.body;

    const startIso = vacationService.normalizeToIsoDate(start_date);
    const endIso = vacationService.normalizeToIsoDate(end_date);
    if (!startIso || !endIso) {
        return res.status(400).json({ message: 'Informe a data de início e a data de término válidas.' });
    }
    if (startIso > endIso) {
        return res.status(400).json({ message: 'A data de início não pode ser posterior à data de término.' });
    }

    const diffMs = new Date(`${endIso}T00:00:00Z`).getTime() - new Date(`${startIso}T00:00:00Z`).getTime();
    const totalDays = Math.round(diffMs / 86400000) + 1;
    if (totalDays > 180) {
        return res.status(400).json({ message: 'O período máximo por agendamento é de 180 dias.' });
    }

    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();

        const [existingRows] = await connection.query(
            `SELECT v.*, c.name AS collaborator_name, c.department AS collaborator_department,
                    DATE_FORMAT(v.start_date, '%Y-%m-%d') AS start_date_iso,
                    DATE_FORMAT(v.end_date, '%Y-%m-%d') AS end_date_iso
             FROM collaborator_vacations v
             INNER JOIN collaborators c ON c.id = v.collaborator_id
             WHERE v.id = ?`,
            [id]
        );

        if (existingRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: 'Agendamento não encontrado.' });
        }

        const existing = existingRows[0];
        if (!canManageCollaboratorDepartment(req.user, existing.collaborator_department)) {
            await connection.rollback();
            return res.status(403).json({ message: 'Sem permissão para alterar este agendamento.' });
        }

        const targetCollaboratorId = collaborator_id ? Number(collaborator_id) : existing.collaborator_id;
        const [targetCollabRows] = await connection.query('SELECT id, name, department FROM collaborators WHERE id = ?', [targetCollaboratorId]);
        if (targetCollabRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: 'Colaborador não encontrado.' });
        }
        if (!canManageCollaboratorDepartment(req.user, targetCollabRows[0].department)) {
            await connection.rollback();
            return res.status(403).json({ message: 'Sem permissão para o setor deste colaborador.' });
        }

        // Clear previously auto-filled cells from the old period before applying the updated one
        await vacationService.applyVacationToSchedulesTable(
            { ...existing, start_date: existing.start_date_iso, end_date: existing.end_date_iso },
            { connection, clearMode: true }
        );

        const cleanStatus = String(status_name || existing.status_name || 'FÉRIAS').trim() || 'FÉRIAS';
        const cleanNotes = notes ? String(notes).trim().slice(0, 500) : null;
        const overwriteFlag = overwrite_existing === false || overwrite_existing === 0 ? 0 : 1;
        const weekendsFlag = include_weekends === true || include_weekends === 1 ? 1 : 0;
        const activeFlag = active === false || active === 0 ? 0 : 1;

        await connection.query(
            `UPDATE collaborator_vacations
             SET collaborator_id = ?, start_date = ?, end_date = ?, status_name = ?, notes = ?,
                 overwrite_existing = ?, include_weekends = ?, active = ?
             WHERE id = ?`,
            [targetCollaboratorId, startIso, endIso, cleanStatus, cleanNotes, overwriteFlag, weekendsFlag, activeFlag, id]
        );

        const [updatedRows] = await connection.query(
            `SELECT v.id, v.collaborator_id, c.name AS collaborator_name, c.department AS collaborator_department,
                    DATE_FORMAT(v.start_date, '%Y-%m-%d') AS start_date,
                    DATE_FORMAT(v.end_date, '%Y-%m-%d') AS end_date,
                    v.status_name, v.notes, v.overwrite_existing, v.include_weekends, v.active,
                    v.created_by_user_id, u.name AS created_by_name, v.created_at, v.updated_at
             FROM collaborator_vacations v
             INNER JOIN collaborators c ON c.id = v.collaborator_id
             LEFT JOIN users u ON u.id = v.created_by_user_id
             WHERE v.id = ?`,
            [id]
        );

        const updated = updatedRows[0];
        let syncStats = { weeksUpdated: 0, daysUpdated: 0 };
        if (activeFlag === 1) {
            syncStats = await vacationService.applyVacationToSchedulesTable(updated, { connection });
        }

        await connection.commit();

        await auditService.logAction(
            req.user.id,
            'VACATION_SCHEDULE_UPDATE',
            `Agendamento (ID: ${id}) de ${updated.collaborator_name} atualizado para ${vacationService.formatPtBrDate(startIso)} até ${vacationService.formatPtBrDate(endIso)} (${cleanStatus}).`
        );

        res.json({
            message: activeFlag === 1
                ? `Agendamento atualizado e aplicado em ${syncStats.daysUpdated} dia(s) (${syncStats.weeksUpdated} semana(s)).`
                : 'Agendamento desativado e marcações anteriores removidas.',
            item: updated,
            syncStats
        });
    } catch (error) {
        await connection.rollback();
        res.status(500).json({ message: 'Erro ao atualizar agendamento.', error: error.message });
    } finally {
        connection.release();
    }
};

const reapplyVacation = async (req, res) => {
    const { id } = req.params;
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        const [rows] = await connection.query(
            `SELECT v.id, v.collaborator_id, c.name AS collaborator_name, c.department AS collaborator_department,
                    DATE_FORMAT(v.start_date, '%Y-%m-%d') AS start_date,
                    DATE_FORMAT(v.end_date, '%Y-%m-%d') AS end_date,
                    v.status_name, v.notes, v.overwrite_existing, v.include_weekends, v.active
             FROM collaborator_vacations v
             INNER JOIN collaborators c ON c.id = v.collaborator_id
             WHERE v.id = ?`,
            [id]
        );

        if (rows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: 'Agendamento não encontrado.' });
        }

        const item = rows[0];
        if (!canManageCollaboratorDepartment(req.user, item.collaborator_department)) {
            await connection.rollback();
            return res.status(403).json({ message: 'Sem permissão para reaplicar este agendamento.' });
        }

        if (item.active === 0) {
            await connection.rollback();
            return res.status(400).json({ message: 'Ative o agendamento antes de reaplicar na escala.' });
        }

        const syncStats = await vacationService.applyVacationToSchedulesTable(item, {
            connection,
            forceOverwrite: true
        });
        await connection.commit();

        await auditService.logAction(
            req.user.id,
            'VACATION_SCHEDULE_REAPPLY',
            `Agendamento (ID: ${id}) de ${item.collaborator_name} reaplicado nas escalas (${syncStats.daysUpdated} dia(s)).`
        );

        res.json({
            message: `Agendamento reaplicado com sucesso (${syncStats.daysUpdated} dia(s) em ${syncStats.weeksUpdated} semana(s)).`,
            syncStats
        });
    } catch (error) {
        await connection.rollback();
        res.status(500).json({ message: 'Erro ao reaplicar agendamento.', error: error.message });
    } finally {
        connection.release();
    }
};

const deleteVacation = async (req, res) => {
    const { id } = req.params;
    const clearSchedules = req.query.clearSchedules === 'true' || req.body?.clearSchedules === true;

    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();

        const [rows] = await connection.query(
            `SELECT v.*, c.name AS collaborator_name, c.department AS collaborator_department,
                    DATE_FORMAT(v.start_date, '%Y-%m-%d') AS start_date_iso,
                    DATE_FORMAT(v.end_date, '%Y-%m-%d') AS end_date_iso
             FROM collaborator_vacations v
             INNER JOIN collaborators c ON c.id = v.collaborator_id
             WHERE v.id = ?`,
            [id]
        );

        if (rows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: 'Agendamento não encontrado.' });
        }

        const item = rows[0];
        if (!canManageCollaboratorDepartment(req.user, item.collaborator_department)) {
            await connection.rollback();
            return res.status(403).json({ message: 'Sem permissão para excluir este agendamento.' });
        }

        let clearStats = { weeksUpdated: 0, daysUpdated: 0 };
        if (clearSchedules) {
            clearStats = await vacationService.applyVacationToSchedulesTable(
                { ...item, start_date: item.start_date_iso, end_date: item.end_date_iso },
                { connection, clearMode: true }
            );
        }

        await connection.query('DELETE FROM collaborator_vacations WHERE id = ?', [id]);
        await connection.commit();

        await auditService.logAction(
            req.user.id,
            'VACATION_SCHEDULE_DELETE',
            `Agendamento (ID: ${id}) de ${item.collaborator_name} (${vacationService.formatPtBrDate(item.start_date_iso)} a ${vacationService.formatPtBrDate(item.end_date_iso)}) removido.${clearSchedules ? ` (${clearStats.daysUpdated} dia(s) limpo(s)).` : ''}`
        );

        res.json({
            message: clearSchedules
                ? `Agendamento excluído e ${clearStats.daysUpdated} dia(s) limpo(s) da escala.`
                : 'Agendamento excluído com sucesso.',
            clearStats
        });
    } catch (error) {
        await connection.rollback();
        res.status(500).json({ message: 'Erro ao excluir agendamento.', error: error.message });
    } finally {
        connection.release();
    }
};

module.exports = {
    listVacations,
    createVacation,
    updateVacation,
    reapplyVacation,
    deleteVacation
};
