import {
    Phase2AbsenceTypeFilter,
    Phase2AdherenceSubmission,
    Phase2DepartmentAbsenceImpact,
    Phase2ManagerSummaryRow,
    Phase2RetroactiveChange,
    Phase2SubmissionStatus
} from '../types';
import { downloadCsvReport } from './scheduleAnalytics';

export function formatIsoToBr(iso: string | null | undefined): string {
    if (!iso) return '-';
    const datePart = iso.slice(0, 10);
    const parts = datePart.split('-');
    if (parts.length !== 3) return iso;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatLocalDateTimeBr(dateTimeStr: string | null | undefined): string {
    if (!dateTimeStr) return '-';
    const match = String(dateTimeStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
    if (match) {
        return `${match[3]}/${match[2]}/${match[1]} ${match[4]}:${match[5]}`;
    }
    const parsed = new Date(dateTimeStr);
    if (Number.isNaN(parsed.getTime())) return String(dateTimeStr);
    return parsed.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

export function formatMonthKeyBr(monthKey: string | null | undefined): string {
    if (!monthKey) return '-';
    const parts = monthKey.split('-');
    if (parts.length !== 2) return monthKey;
    const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const idx = parseInt(parts[1], 10) - 1;
    const label = months[idx] || parts[1];
    return `${label}/${parts[0]}`;
}

export function formatDelayDuration(minutes: number | null | undefined): string {
    if (minutes === null || minutes === undefined || Number.isNaN(minutes) || minutes <= 0) {
        return '0 min';
    }
    const total = Math.round(minutes);
    if (total < 60) {
        return `${total} min`;
    }
    const hours = Math.floor(total / 60);
    const remMins = total % 60;
    if (hours < 24) {
        return remMins > 0 ? `${hours}h ${remMins}m` : `${hours}h`;
    }
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
}

export function getSubmissionStatusLabel(status: Phase2SubmissionStatus): string {
    if (status === 'NO_PRAZO') return 'No prazo';
    if (status === 'ATENCAO') return 'Atenção';
    return 'Atrasado';
}

export interface AdherenceFilterParams {
    submissions: Phase2AdherenceSubmission[];
    retroactiveChanges: Phase2RetroactiveChange[];
    departmentFilter: string;
    managerFilter: string;
    statusFilter: 'ALL' | Phase2SubmissionStatus;
    referenceMonth: string; // 'ALL' or 'YYYY-MM'
}

export interface AdherenceReportSummary {
    filteredSubmissions: Phase2AdherenceSubmission[];
    filteredRetroactiveChanges: Phase2RetroactiveChange[];
    managerSummary: Phase2ManagerSummaryRow[];
    availableManagers: string[];
    availableMonths: string[];
    totalSubmissions: number;
    evaluatedCount: number;
    onTimeCount: number;
    attentionCount: number;
    lateCount: number;
    onTimePct: number | null;
    avgDelayMinutesLateOnly: number;
    avgDelayMinutesAllEvaluated: number;
    totalPostPublishChanges: number;
    legacyTimestampCount: number;
}

export function filterAndSummarizeAdherence(params: AdherenceFilterParams): AdherenceReportSummary {
    const {
        submissions,
        retroactiveChanges,
        departmentFilter,
        managerFilter,
        statusFilter,
        referenceMonth
    } = params;

    const availableManagers = Array.from(
        new Set((submissions || []).map(s => s.managerName).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));

    const availableMonths = Array.from(
        new Set((submissions || []).map(s => (s.weekStartDate || '').slice(0, 7)).filter(Boolean))
    ).sort((a, b) => b.localeCompare(a));

    const filteredSubmissions = (submissions || []).filter(sub => {
        if (departmentFilter !== 'TODOS' && sub.department !== departmentFilter && sub.department !== 'TODOS') {
            return false;
        }
        if (managerFilter !== 'TODOS' && sub.managerName !== managerFilter) {
            return false;
        }
        if (statusFilter !== 'ALL' && sub.statusIndicator !== statusFilter) {
            return false;
        }
        if (referenceMonth !== 'ALL' && !sub.weekStartDate.startsWith(referenceMonth)) {
            return false;
        }
        return true;
    });

    const filteredDeptSet = new Set(filteredSubmissions.map(s => s.department));
    const filteredRetroactiveChanges = (retroactiveChanges || []).filter(rc => {
        if (departmentFilter !== 'TODOS' && rc.department !== departmentFilter) {
            return false;
        }
        if (referenceMonth !== 'ALL' && !rc.weekStartDate.startsWith(referenceMonth)) {
            return false;
        }
        if (managerFilter !== 'TODOS') {
            if (!filteredDeptSet.has(rc.department)) {
                return false;
            }
        }
        return true;
    });

    let onTimeCount = 0;
    let attentionCount = 0;
    let lateCount = 0;
    let evaluatedOnTimeOrLate = 0;
    let evaluatedOnTimeCount = 0;
    let totalLateMinutes = 0;
    let evaluatedCountWithDelayMetric = 0;
    let legacyTimestampCount = 0;

    const managerMap = new Map<string, {
        managerKey: string;
        managerName: string;
        managerEmail: string;
        departments: Set<string>;
        totalSubmissions: number;
        onTimeCount: number;
        attentionCount: number;
        lateCount: number;
        evaluatedCount: number;
        evaluatedOnTimeCount: number;
        delayMinutesSum: number;
        lateWithMinutesCount: number;
        postPublishChangesCount: number;
    }>();

    filteredSubmissions.forEach(sub => {
        if (sub.isLegacyTimestamp) legacyTimestampCount++;

        if (sub.statusIndicator === 'NO_PRAZO') onTimeCount++;
        else if (sub.statusIndicator === 'ATENCAO') attentionCount++;
        else if (sub.statusIndicator === 'ATRASADO') lateCount++;

        if (sub.isLate !== null) {
            evaluatedOnTimeOrLate++;
            evaluatedCountWithDelayMetric++;
            if (!sub.isLate) {
                evaluatedOnTimeCount++;
            } else {
                totalLateMinutes += Math.max(0, sub.delayMinutes || 0);
            }
        }

        const mKey = (sub.managerEmail || sub.managerName || 'Não atribuído').toLowerCase();
        if (!managerMap.has(mKey)) {
            managerMap.set(mKey, {
                managerKey: mKey,
                managerName: sub.managerName,
                managerEmail: sub.managerEmail,
                departments: new Set<string>(),
                totalSubmissions: 0,
                onTimeCount: 0,
                attentionCount: 0,
                lateCount: 0,
                evaluatedCount: 0,
                evaluatedOnTimeCount: 0,
                delayMinutesSum: 0,
                lateWithMinutesCount: 0,
                postPublishChangesCount: 0
            });
        }
        const mAcc = managerMap.get(mKey)!;
        mAcc.departments.add(sub.department);
        mAcc.totalSubmissions++;
        if (sub.statusIndicator === 'NO_PRAZO') mAcc.onTimeCount++;
        else if (sub.statusIndicator === 'ATENCAO') mAcc.attentionCount++;
        else mAcc.lateCount++;

        if (sub.isLate !== null) {
            mAcc.evaluatedCount++;
            if (!sub.isLate) {
                mAcc.evaluatedOnTimeCount++;
            } else {
                mAcc.delayMinutesSum += Math.max(0, sub.delayMinutes || 0);
                mAcc.lateWithMinutesCount++;
            }
        }
        mAcc.postPublishChangesCount += sub.postPublishChangesCount || 0;
    });

    const managerSummary: Phase2ManagerSummaryRow[] = Array.from(managerMap.values())
        .map(m => ({
            managerKey: m.managerKey,
            managerName: m.managerName,
            managerEmail: m.managerEmail,
            departments: Array.from(m.departments).sort(),
            totalSubmissions: m.totalSubmissions,
            onTimeCount: m.onTimeCount,
            attentionCount: m.attentionCount,
            lateCount: m.lateCount,
            onTimePct: m.evaluatedCount > 0
                ? Number(((m.evaluatedOnTimeCount / m.evaluatedCount) * 100).toFixed(1))
                : null,
            avgDelayMinutes: m.lateWithMinutesCount > 0
                ? Math.round(m.delayMinutesSum / m.lateWithMinutesCount)
                : 0,
            postPublishChangesCount: m.postPublishChangesCount
        }))
        .sort((a, b) => (b.lateCount - a.lateCount) || (b.postPublishChangesCount - a.postPublishChangesCount) || a.managerName.localeCompare(b.managerName));

    const onTimePct = evaluatedOnTimeOrLate > 0
        ? Number(((evaluatedOnTimeCount / evaluatedOnTimeOrLate) * 100).toFixed(1))
        : null;
    const avgDelayMinutesLateOnly = lateCount > 0 ? Math.round(totalLateMinutes / lateCount) : 0;
    const avgDelayMinutesAllEvaluated = evaluatedCountWithDelayMetric > 0
        ? Math.round(totalLateMinutes / evaluatedCountWithDelayMetric)
        : 0;

    return {
        filteredSubmissions,
        filteredRetroactiveChanges,
        managerSummary,
        availableManagers,
        availableMonths,
        totalSubmissions: filteredSubmissions.length,
        evaluatedCount: evaluatedOnTimeOrLate,
        onTimeCount,
        attentionCount,
        lateCount,
        onTimePct,
        avgDelayMinutesLateOnly,
        avgDelayMinutesAllEvaluated,
        totalPostPublishChanges: filteredRetroactiveChanges.length,
        legacyTimestampCount
    };
}

export interface AbsenceImpactRowView extends Phase2DepartmentAbsenceImpact {
    focusedAbsenceDays: number;
    focusedAbsencePct: number;
}

export interface AbsenceImpactReportSummary {
    rows: AbsenceImpactRowView[];
    monthlyRows: AbsenceImpactRowView[];
    totalCollaborators: number;
    totalGrossDays: number;
    totalHolidayDays: number;
    totalVacationDays: number;
    totalMedicalLeaveDays: number;
    totalOtherAbsenceDays: number;
    totalAbsenceDays: number;
    totalFocusedAbsenceDays: number;
    totalNetOperationalDays: number;
    overallNetCapacityPct: number;
    overallAbsenteeismLossPct: number;
    overallFocusedAbsencePct: number;
}

export function getFocusedAbsenceCount(
    row: Phase2DepartmentAbsenceImpact,
    absenceFilter: Phase2AbsenceTypeFilter
): number {
    if (absenceFilter === 'VACATION') return row.vacationDays;
    if (absenceFilter === 'HOLIDAY') return row.holidayDays;
    if (absenceFilter === 'MEDICAL_LEAVE') return row.medicalLeaveDays;
    if (absenceFilter === 'OTHER') return row.otherAbsenceDays;
    return row.totalAbsenceDays;
}

export function getAbsenceFilterLabel(filter: Phase2AbsenceTypeFilter): string {
    if (filter === 'VACATION') return 'Férias';
    if (filter === 'HOLIDAY') return 'Feriados';
    if (filter === 'MEDICAL_LEAVE') return 'Licenças / Atestados';
    if (filter === 'OTHER') return 'Folgas / Faltas / Outros';
    return 'Todas as Ausências e Feriados';
}

export function filterAndComputeAbsenceImpact(params: {
    byDepartment: Phase2DepartmentAbsenceImpact[];
    byDepartmentMonth: Phase2DepartmentAbsenceImpact[];
    departmentFilter: string;
    absenceTypeFilter: Phase2AbsenceTypeFilter;
}): AbsenceImpactReportSummary {
    const { byDepartment, byDepartmentMonth, departmentFilter, absenceTypeFilter } = params;

    const enrichRow = (r: Phase2DepartmentAbsenceImpact): AbsenceImpactRowView => {
        const focused = getFocusedAbsenceCount(r, absenceTypeFilter);
        const focusedPct = r.grossCapacityDays > 0
            ? Number(((focused / r.grossCapacityDays) * 100).toFixed(1))
            : 0;
        return {
            ...r,
            focusedAbsenceDays: focused,
            focusedAbsencePct: focusedPct
        };
    };

    const rows = (byDepartment || [])
        .filter(r => departmentFilter === 'TODOS' || r.department === departmentFilter)
        .map(enrichRow)
        .sort((a, b) => {
            if (absenceTypeFilter !== 'ALL') {
                return b.focusedAbsencePct - a.focusedAbsencePct || a.department.localeCompare(b.department);
            }
            return a.netOperationalCapacityPct - b.netOperationalCapacityPct || a.department.localeCompare(b.department);
        });

    const monthlyRows = (byDepartmentMonth || [])
        .filter(r => departmentFilter === 'TODOS' || r.department === departmentFilter)
        .map(enrichRow);

    const totalCollaborators = rows.reduce((s, r) => s + r.collaboratorsCount, 0);
    const totalGrossDays = rows.reduce((s, r) => s + r.grossCapacityDays, 0);
    const totalHolidayDays = rows.reduce((s, r) => s + r.holidayDays, 0);
    const totalVacationDays = rows.reduce((s, r) => s + r.vacationDays, 0);
    const totalMedicalLeaveDays = rows.reduce((s, r) => s + r.medicalLeaveDays, 0);
    const totalOtherAbsenceDays = rows.reduce((s, r) => s + r.otherAbsenceDays, 0);
    const totalAbsenceDays = rows.reduce((s, r) => s + r.totalAbsenceDays, 0);
    const totalFocusedAbsenceDays = rows.reduce((s, r) => s + r.focusedAbsenceDays, 0);
    const totalNetOperationalDays = rows.reduce((s, r) => s + r.netOperationalCapacityDays, 0);

    const overallNetCapacityPct = totalGrossDays > 0
        ? Number(((totalNetOperationalDays / totalGrossDays) * 100).toFixed(1))
        : 0;
    const overallAbsenteeismLossPct = totalGrossDays > 0
        ? Number(((totalAbsenceDays / totalGrossDays) * 100).toFixed(1))
        : 0;
    const overallFocusedAbsencePct = totalGrossDays > 0
        ? Number(((totalFocusedAbsenceDays / totalGrossDays) * 100).toFixed(1))
        : 0;

    return {
        rows,
        monthlyRows,
        totalCollaborators,
        totalGrossDays,
        totalHolidayDays,
        totalVacationDays,
        totalMedicalLeaveDays,
        totalOtherAbsenceDays,
        totalAbsenceDays,
        totalFocusedAbsenceDays,
        totalNetOperationalDays,
        overallNetCapacityPct,
        overallAbsenteeismLossPct,
        overallFocusedAbsencePct
    };
}

export function exportAdherenceCsv(
    submissions: Phase2AdherenceSubmission[],
    startDate: string,
    endDate: string
) {
    const headers = [
        'Semana Início',
        'Semana Fim',
        'Setor',
        'Gestor Responsável',
        'E-mail Gestor',
        'Publicado Por',
        'Revisão',
        'Enviado Em',
        'Origem Timestamp',
        'Prazo Limite Efetivo',
        'Ajuste Feriado/FDS',
        'Status',
        'Atraso',
        'Edições Pós-Publicação'
    ];
    const rows = submissions.map(s => [
        formatIsoToBr(s.weekStartDate),
        formatIsoToBr(s.weekEndDate),
        s.department,
        s.managerName,
        s.managerEmail || '-',
        s.publisherName,
        `v${s.revisionNumber}`,
        formatLocalDateTimeBr(s.submittedAt),
        s.isLegacyTimestamp ? 'Legado (published_at)' : 'submitted_at',
        s.effectiveDeadlineAt ? formatLocalDateTimeBr(s.effectiveDeadlineAt) : 'Sem prazo',
        s.deadlineShiftedReason || '-',
        getSubmissionStatusLabel(s.statusIndicator),
        s.isLate ? formatDelayDuration(s.delayMinutes) : 'No prazo',
        s.postPublishChangesCount
    ]);
    downloadCsvReport(`aderencia_envio_chefias_${startDate}_a_${endDate}.csv`, headers, rows);
}

export function exportRetroactiveChangesCsv(
    changes: Phase2RetroactiveChange[],
    startDate: string,
    endDate: string
) {
    const headers = [
        'Data/Hora Alteração',
        'Semana',
        'Setor',
        'Colaborador',
        'Campo/Dia',
        'Valor Anterior',
        'Novo Valor',
        'Motivo/Justificativa',
        'Alterado Por',
        'Versão Vigente'
    ];
    const rows = changes.map(c => [
        formatLocalDateTimeBr(c.changedAt),
        formatIsoToBr(c.weekStartDate),
        c.department,
        c.collaboratorName,
        c.fieldChanged,
        c.oldValue,
        c.newValue,
        c.changeReason || '-',
        c.changedByName,
        c.versionIdAtChange ? `#${c.versionIdAtChange}` : '-'
    ]);
    downloadCsvReport(`alteracoes_pos_publicacao_${startDate}_a_${endDate}.csv`, headers, rows);
}

export function exportAbsenceImpactCsv(
    rowsData: AbsenceImpactRowView[],
    startDate: string,
    endDate: string
) {
    const headers = [
        'Setor',
        'Mês',
        'Colaboradores',
        'Dias Úteis Período',
        'Capacidade Bruta (Dias-Pessoa)',
        'Feriados',
        'Férias',
        'Licenças / Atestados',
        'Folgas / Faltas / Outros',
        'Total Afastado',
        'Capacidade Líquida (Dias-Pessoa)',
        '% Capacidade Operacional Líquida',
        '% Perda por Ausências',
        'Dias Trabalhados Previstos',
        'Sem Escala (--)'
    ];
    const rows = rowsData.map(r => [
        r.department,
        r.monthKey ? formatMonthKeyBr(r.monthKey) : 'Período Total',
        r.collaboratorsCount,
        r.businessDaysCount,
        r.grossCapacityDays,
        r.holidayDays,
        r.vacationDays,
        r.medicalLeaveDays,
        r.otherAbsenceDays,
        r.totalAbsenceDays,
        r.netOperationalCapacityDays,
        `${r.netOperationalCapacityPct.toFixed(1)}%`,
        `${r.absenteeismLossPct.toFixed(1)}%`,
        r.scheduledWorkDays,
        r.unscheduledDays
    ]);
    downloadCsvReport(`impacto_ferias_ausencias_${startDate}_a_${endDate}.csv`, headers, rows);
}
