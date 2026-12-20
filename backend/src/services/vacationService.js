const db = require('../config/db');
const holidayService = require('./holidayService');

const WEEKDAY_KEYS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];

const normalizeToIsoDate = (val) => {
    if (!val) return null;
    if (val instanceof Date && !isNaN(val.getTime())) {
        return val.toISOString().split('T')[0];
    }
    const trimmed = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const isoPrefix = trimmed.match(/^(\d{4}-\d{2}-\d{2})T/);
    if (isoPrefix) return isoPrefix[1];
    const ptBrMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (ptBrMatch) return `${ptBrMatch[3]}-${ptBrMatch[2]}-${ptBrMatch[1]}`;
    return null;
};

const formatPtBrDate = (isoDate) => {
    const iso = normalizeToIsoDate(isoDate);
    if (!iso) return '';
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
};

const isUnsetScheduleValue = (val) => {
    if (val === null || val === undefined) return true;
    const trimmed = String(val).trim();
    return trimmed === '' || trimmed === '--';
};

const getActiveWeekdaysSet = (settings) => {
    const raw = (settings?.activeWeekdays && String(settings.activeWeekdays).trim()) || 'seg,ter,qua,qui,sex';
    const parts = raw
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter((s) => WEEKDAY_KEYS.includes(s));
    return new Set(parts.length > 0 ? parts : ['seg', 'ter', 'qua', 'qui', 'sex']);
};

const buildDefaultVacationComment = (vacation) => {
    const customNotes = vacation.notes ? String(vacation.notes).trim() : '';
    if (customNotes) return customNotes;
    const statusLabel = (vacation.status_name || 'FÉRIAS').trim();
    const startBr = formatPtBrDate(vacation.start_date);
    const endBr = formatPtBrDate(vacation.end_date);
    return `${statusLabel} programadas (${startBr} a ${endBr})`;
};

const buildHolidayByIsoMap = (holidaysList = []) => {
    const map = new Map();
    (holidaysList || []).forEach((h) => {
        if (!h || h.active === 0 || h.active === false) return;
        const iso = normalizeToIsoDate(h.holiday_date);
        if (!iso) return;
        const existing = map.get(iso);
        if (!existing || (existing.scope !== 'NACIONAL' && h.scope === 'NACIONAL')) {
            map.set(iso, h);
        }
    });
    return map;
};

/**
 * Given an ISO date (YYYY-MM-DD), returns { weekStartDate: Monday ISO, dayKey: 'seg'..'dom' }.
 */
const getWeekAndDayForIsoDate = (isoDate) => {
    const d = new Date(`${isoDate}T00:00:00Z`);
    if (isNaN(d.getTime())) return null;
    const utcDay = d.getUTCDay(); // 0=Sun, 1=Mon...6=Sat
    const offsetFromMonday = utcDay === 0 ? 6 : utcDay - 1;
    const monday = new Date(d.getTime());
    monday.setUTCDate(monday.getUTCDate() - offsetFromMonday);
    return {
        weekStartDate: monday.toISOString().split('T')[0],
        dayKey: WEEKDAY_KEYS[offsetFromMonday]
    };
};

/**
 * Fetches vacation schedules overlapping [startDate, endDate].
 */
const getVacationsInRange = async (startDate, endDate, options = {}) => {
    const startIso = normalizeToIsoDate(startDate);
    const endIso = normalizeToIsoDate(endDate);
    if (!startIso || !endIso) return [];

    const activeOnly = options.activeOnly !== false;
    const allowedDepartments = Array.isArray(options.allowedDepartments) ? options.allowedDepartments : null;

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
        WHERE v.start_date <= ? AND v.end_date >= ?
    `;
    const params = [endIso, startIso];

    if (activeOnly) {
        query += ' AND v.active = 1';
    }

    if (allowedDepartments && allowedDepartments.length > 0) {
        const placeholders = allowedDepartments.map(() => '?').join(',');
        query += ` AND c.department IN (${placeholders})`;
        params.push(...allowedDepartments);
    }

    query += ' ORDER BY v.start_date ASC, c.name ASC';

    try {
        const [rows] = await db.query(query, params);
        return rows;
    } catch (error) {
        if (error.code === 'ER_NO_SUCH_TABLE') {
            return [];
        }
        throw error;
    }
};

/**
 * Applies (or clears) a scheduled vacation directly on the `schedules` table across all weeks
 * covered by [start_date, end_date].
 */
const applyVacationToSchedulesTable = async (vacation, options = {}) => {
    const conn = options.connection || db;
    const clearMode = Boolean(options.clearMode);
    const forceOverwrite = Boolean(options.forceOverwrite);

    const startIso = normalizeToIsoDate(vacation.start_date);
    const endIso = normalizeToIsoDate(vacation.end_date);
    if (!startIso || !endIso || startIso > endIso) {
        return { weeksUpdated: 0, daysUpdated: 0 };
    }

    if (!clearMode && (vacation.active === 0 || vacation.active === false)) {
        return { weeksUpdated: 0, daysUpdated: 0 };
    }

    let settingsRow = {};
    try {
        const [settingsRows] = await conn.query('SELECT activeWeekdays, holiday_default_status FROM app_settings LIMIT 1');
        settingsRow = settingsRows[0] || {};
    } catch (err) {
        const [settingsRows] = await conn.query('SELECT activeWeekdays FROM app_settings LIMIT 1');
        settingsRow = settingsRows[0] || {};
    }
    const activeWeekdaysSet = getActiveWeekdaysSet(settingsRow);
    const globalHolidayDefaultStatus =
        (settingsRow?.holiday_default_status && String(settingsRow.holiday_default_status).trim()) || 'FERIADO';
    const includeWeekends = Boolean(vacation.include_weekends);
    const overwriteExisting = forceOverwrite || Boolean(vacation.overwrite_existing);

    const targetStatus = String(vacation.status_name || 'FÉRIAS').trim() || 'FÉRIAS';
    const targetComment = buildDefaultVacationComment(vacation);

    const rangeHolidays = !clearMode
        ? await holidayService.getHolidaysInRangeWithConnection(conn, startIso, endIso, { activeOnly: true })
        : [];
    const holidayByIso = buildHolidayByIsoMap(rangeHolidays);

    // Group matching days by week_start_date
    const weekDaysMap = new Map();
    const cursor = new Date(`${startIso}T00:00:00Z`);
    const endUtc = new Date(`${endIso}T00:00:00Z`);

    // Safety guard against huge ranges (> 366 days)
    let guard = 0;
    while (cursor <= endUtc && guard < 400) {
        guard++;
        const iso = cursor.toISOString().split('T')[0];
        const info = getWeekAndDayForIsoDate(iso);
        if (info && (includeWeekends || activeWeekdaysSet.has(info.dayKey))) {
            if (!weekDaysMap.has(info.weekStartDate)) {
                weekDaysMap.set(info.weekStartDate, []);
            }
            weekDaysMap.get(info.weekStartDate).push({ dayKey: info.dayKey, iso });
        }
        cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    if (weekDaysMap.size === 0) {
        return { weeksUpdated: 0, daysUpdated: 0 };
    }

    let weeksUpdated = 0;
    let daysUpdated = 0;

    for (const [weekStartDate, dayEntries] of weekDaysMap.entries()) {
        const [existingRows] = await conn.query(
            'SELECT * FROM schedules WHERE collaborator_id = ? AND week_start_date = ?',
            [vacation.collaborator_id, weekStartDate]
        );

        if (clearMode) {
            if (existingRows.length === 0) continue;
            const row = { ...existingRows[0] };
            let changed = false;

            for (const { dayKey } of dayEntries) {
                const currentVal = String(row[dayKey] || '').trim().toUpperCase();
                if (currentVal === targetStatus.toUpperCase()) {
                    row[dayKey] = '--';
                    const commentKey = `${dayKey}_comment`;
                    const currentComment = String(row[commentKey] || '').trim();
                    if (currentComment === targetComment || currentComment.startsWith(`${targetStatus} programad`)) {
                        row[commentKey] = '';
                    }
                    changed = true;
                    daysUpdated++;
                }
            }

            if (changed) {
                await conn.query(
                    `UPDATE schedules
                     SET seg=?, ter=?, qua=?, qui=?, sex=?, sab=?, dom=?,
                         seg_comment=?, ter_comment=?, qua_comment=?, qui_comment=?, sex_comment=?, sab_comment=?, dom_comment=?
                     WHERE collaborator_id = ? AND week_start_date = ?`,
                    [
                        row.seg || '--', row.ter || '--', row.qua || '--', row.qui || '--', row.sex || '--', row.sab || '--', row.dom || '--',
                        row.seg_comment || '', row.ter_comment || '', row.qua_comment || '', row.qui_comment || '', row.sex_comment || '', row.sab_comment || '', row.dom_comment || '',
                        vacation.collaborator_id, weekStartDate
                    ]
                );
                weeksUpdated++;
            }
            continue;
        }

        const existing = existingRows[0] || {};
        const merged = {
            seg: existing.seg || '--',
            ter: existing.ter || '--',
            qua: existing.qua || '--',
            qui: existing.qui || '--',
            sex: existing.sex || '--',
            sab: existing.sab || '--',
            dom: existing.dom || '--',
            seg_comment: existing.seg_comment || '',
            ter_comment: existing.ter_comment || '',
            qua_comment: existing.qua_comment || '',
            qui_comment: existing.qui_comment || '',
            sex_comment: existing.sex_comment || '',
            sab_comment: existing.sab_comment || '',
            dom_comment: existing.dom_comment || ''
        };

        let changed = false;
        const customNotes = vacation.notes ? String(vacation.notes).trim() : '';

        for (const { dayKey, iso } of dayEntries) {
            const holiday = holidayByIso.get(iso);
            const commentKey = `${dayKey}_comment`;

            if (holiday) {
                // Regra de precedência: FERIADO tem prioridade sobre FÉRIAS
                const holidayStatus = (holiday.default_status && String(holiday.default_status).trim()) || globalHolidayDefaultStatus;
                const holidayComment = `${holiday.name} (${holiday.scope})`;
                const currentUpper = String(merged[dayKey] || '').trim().toUpperCase();
                const isCurrentlyVacation =
                    currentUpper === targetStatus.toUpperCase() ||
                    currentUpper === 'FÉRIAS' ||
                    currentUpper === 'FERIAS';

                if (overwriteExisting || isUnsetScheduleValue(merged[dayKey]) || isCurrentlyVacation) {
                    if (merged[dayKey] !== holidayStatus) {
                        merged[dayKey] = holidayStatus;
                        changed = true;
                        daysUpdated++;
                    }
                    const currentComment = String(merged[commentKey] || '').trim();
                    if (
                        !currentComment ||
                        currentComment === targetComment ||
                        (customNotes && currentComment === customNotes) ||
                        currentComment.startsWith(`${targetStatus} programad`) ||
                        currentComment.startsWith('FÉRIAS programad')
                    ) {
                        if (merged[commentKey] !== holidayComment) {
                            merged[commentKey] = holidayComment;
                            changed = true;
                        }
                    }
                }
                continue;
            }

            if (overwriteExisting || isUnsetScheduleValue(merged[dayKey])) {
                if (merged[dayKey] !== targetStatus) {
                    merged[dayKey] = targetStatus;
                    changed = true;
                    daysUpdated++;
                }
                if (customNotes) {
                    if (merged[commentKey] !== customNotes) {
                        merged[commentKey] = customNotes;
                        changed = true;
                    }
                } else if (!merged[commentKey] || String(merged[commentKey]).trim() === '') {
                    merged[commentKey] = targetComment;
                    changed = true;
                }
            }
        }

        if (changed || existingRows.length === 0) {
            await conn.query(
                `INSERT INTO schedules (collaborator_id, week_start_date, seg, ter, qua, qui, sex, sab, dom, seg_comment, ter_comment, qua_comment, qui_comment, sex_comment, sab_comment, dom_comment)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE
                 seg=VALUES(seg), ter=VALUES(ter), qua=VALUES(qua), qui=VALUES(qui), sex=VALUES(sex), sab=VALUES(sab), dom=VALUES(dom),
                 seg_comment=VALUES(seg_comment), ter_comment=VALUES(ter_comment), qua_comment=VALUES(qua_comment), qui_comment=VALUES(qui_comment), sex_comment=VALUES(sex_comment), sab_comment=VALUES(sab_comment), dom_comment=VALUES(dom_comment)`,
                [
                    vacation.collaborator_id, weekStartDate,
                    merged.seg, merged.ter, merged.qua, merged.qui, merged.sex, merged.sab, merged.dom,
                    merged.seg_comment, merged.ter_comment, merged.qua_comment, merged.qui_comment, merged.sex_comment, merged.sab_comment, merged.dom_comment
                ]
            );
            weeksUpdated++;
        }
    }

    return { weeksUpdated, daysUpdated };
};

/**
 * Non-destructive dynamic auto-fill for unset cells when loading a week (e.g. future weeks
 * that don't have a `schedules` row yet, or newly added weeks).
 * Enforces FERIADO > FÉRIAS precedence when weekHolidays is provided.
 */
const applyVacationAutoFill = (collaborators, weekStartDate, weekVacations, settings, weekHolidays = []) => {
    if (!weekStartDate || !Array.isArray(weekVacations) || weekVacations.length === 0) {
        return collaborators;
    }

    const isoStart = normalizeToIsoDate(weekStartDate);
    if (!isoStart) return collaborators;

    const baseUtc = new Date(`${isoStart}T00:00:00Z`);
    if (isNaN(baseUtc.getTime())) return collaborators;

    const activeWeekdaysSet = getActiveWeekdaysSet(settings);
    const holidayByIso = buildHolidayByIsoMap(weekHolidays);
    const globalHolidayDefaultStatus =
        (settings?.holiday_default_status && String(settings.holiday_default_status).trim()) || 'FERIADO';

    const vacationsByCollab = new Map();
    weekVacations.forEach((v) => {
        if (!v || v.active === 0 || v.active === false) return;
        if (!vacationsByCollab.has(v.collaborator_id)) {
            vacationsByCollab.set(v.collaborator_id, []);
        }
        vacationsByCollab.get(v.collaborator_id).push(v);
    });

    if (vacationsByCollab.size === 0) return collaborators;

    const dayDatesIso = WEEKDAY_KEYS.map((_, idx) => {
        const d = new Date(baseUtc.getTime());
        d.setUTCDate(d.getUTCDate() + idx);
        return d.toISOString().split('T')[0];
    });

    return collaborators.map((collab) => {
        const collabVacations = vacationsByCollab.get(collab.id);
        if (!collabVacations || collabVacations.length === 0) return collab;

        const updatedSchedule = { ...collab.schedule };
        let changed = false;

        WEEKDAY_KEYS.forEach((dayKey, idx) => {
            const iso = dayDatesIso[idx];
            const matching = collabVacations.find((v) => {
                const s = normalizeToIsoDate(v.start_date);
                const e = normalizeToIsoDate(v.end_date);
                if (!s || !e) return false;
                if (iso < s || iso > e) return false;
                return Boolean(v.include_weekends) || activeWeekdaysSet.has(dayKey);
            });

            if (!matching) return;

            const holiday = holidayByIso.get(iso);
            const commentKey = `${dayKey}_comment`;

            if (holiday) {
                const holidayStatus =
                    (holiday.default_status && String(holiday.default_status).trim()) || globalHolidayDefaultStatus;
                const vacStatus = String(matching.status_name || 'FÉRIAS').trim() || 'FÉRIAS';
                const currentUpper = String(updatedSchedule[dayKey] || '').trim().toUpperCase();
                const isUnsetOrVac =
                    isUnsetScheduleValue(updatedSchedule[dayKey]) ||
                    currentUpper === vacStatus.toUpperCase() ||
                    currentUpper === 'FÉRIAS' ||
                    currentUpper === 'FERIAS';

                if (isUnsetOrVac) {
                    if (updatedSchedule[dayKey] !== holidayStatus) {
                        updatedSchedule[dayKey] = holidayStatus;
                        changed = true;
                    }
                    const currentComment = String(updatedSchedule[commentKey] || '').trim();
                    const vacAutoComment = buildDefaultVacationComment(matching);
                    if (
                        !currentComment ||
                        currentComment === vacAutoComment ||
                        currentComment.startsWith(`${vacStatus} programad`) ||
                        currentComment.startsWith('FÉRIAS programad')
                    ) {
                        updatedSchedule[commentKey] = `${holiday.name} (${holiday.scope})`;
                        changed = true;
                    }
                }
                return;
            }

            if (isUnsetScheduleValue(updatedSchedule[dayKey])) {
                updatedSchedule[dayKey] = String(matching.status_name || 'FÉRIAS').trim() || 'FÉRIAS';
                if (!updatedSchedule[commentKey] || String(updatedSchedule[commentKey]).trim() === '') {
                    updatedSchedule[commentKey] = buildDefaultVacationComment(matching);
                }
                changed = true;
            }
        });

        return changed ? { ...collab, schedule: updatedSchedule } : collab;
    });
};

module.exports = {
    normalizeToIsoDate,
    formatPtBrDate,
    getVacationsInRange,
    applyVacationToSchedulesTable,
    applyVacationAutoFill,
    buildDefaultVacationComment,
    getActiveWeekdaysSet
};
