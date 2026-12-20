import React, { useMemo, useState } from 'react';
import {
    Bar,
    BarChart,
    CartesianGrid,
    Legend,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis
} from 'recharts';
import { Phase2GovernancePayload, Phase2SubmissionStatus, User } from '../../types';
import {
    exportAdherenceCsv,
    exportRetroactiveChangesCsv,
    filterAndSummarizeAdherence,
    formatDelayDuration,
    formatIsoToBr,
    formatLocalDateTimeBr,
    formatMonthKeyBr,
    getSubmissionStatusLabel
} from '../../utils/phase2Analytics';
import { BellAlertIcon, CheckCircleIcon, ClockIcon, DownloadIcon, ExclamationTriangleIcon, HistoryIcon } from '../Icons';
import IncompleteScheduleAlertModal from './IncompleteScheduleAlertModal';

interface ManagerAdherenceReportViewProps {
    governanceData: Phase2GovernancePayload | null;
    isLoading: boolean;
    startDate: string;
    endDate: string;
    selectedDepartment: string;
    availableDepartments: string[];
    onDepartmentChange: (dept: string) => void;
    onApplyPresetRange?: (preset: 'current_week' | 'current_month' | 'current_quarter' | 'hr_cycle') => void;
    apiFetch?: (endpoint: string, options?: RequestInit) => Promise<any>;
    currentUser?: User | null;
}

const getStatusBadgeClasses = (status: Phase2SubmissionStatus): string => {
    if (status === 'NO_PRAZO') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    if (status === 'ATENCAO') return 'bg-amber-50 text-amber-800 border-amber-200';
    return 'bg-rose-50 text-rose-800 border-rose-200';
};

const getFieldLabel = (field: string): string => {
    if (field.endsWith('_comment')) {
        return `Obs (${field.replace('_comment', '').toUpperCase()})`;
    }
    return field.toUpperCase();
};

const ManagerAdherenceReportView: React.FC<ManagerAdherenceReportViewProps> = ({
    governanceData,
    isLoading,
    startDate,
    endDate,
    selectedDepartment,
    availableDepartments,
    onDepartmentChange,
    onApplyPresetRange,
    apiFetch,
    currentUser
}) => {
    const [managerFilter, setManagerFilter] = useState<string>('TODOS');
    const [statusFilter, setStatusFilter] = useState<'ALL' | Phase2SubmissionStatus>('ALL');
    const [referenceMonth, setReferenceMonth] = useState<string>('ALL');
    const [isIncompleteModalOpen, setIsIncompleteModalOpen] = useState<boolean>(false);

    const summary = useMemo(() => {
        if (!governanceData) return null;
        return filterAndSummarizeAdherence({
            submissions: governanceData.adherence.submissions,
            retroactiveChanges: governanceData.adherence.retroactiveChanges,
            departmentFilter: selectedDepartment,
            managerFilter,
            statusFilter,
            referenceMonth
        });
    }, [governanceData, selectedDepartment, managerFilter, statusFilter, referenceMonth]);

    const managerChartData = useMemo(() => {
        if (!summary) return [];
        return summary.managerSummary.slice(0, 12).map(m => ({
            name: m.managerName.length > 18 ? `${m.managerName.slice(0, 16)}…` : m.managerName,
            fullName: m.managerName,
            noPrazo: m.onTimeCount,
            atencao: m.attentionCount,
            atrasado: m.lateCount
        }));
    }, [summary]);

    if (isLoading) {
        return (
            <div className="p-10 text-center bg-white rounded-xl border border-slate-200">
                <p className="text-sm font-medium text-slate-600">Calculando indicadores de aderência, prazos e alterações pós-publicação...</p>
            </div>
        );
    }

    if (!governanceData || !summary) {
        return (
            <div className="p-8 text-center bg-slate-50 rounded-xl border border-slate-200">
                <p className="text-sm text-slate-500">Selecione um período válido para carregar o relatório de aderência das chefias.</p>
            </div>
        );
    }

    return (
        <div className="report-section-phase2-adherence space-y-6">
            {/* Filters & Export Bar */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 no-print space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                        <h3 className="text-lg font-bold text-slate-900">
                            Aderência e Pontualidade de Envio das Chefias
                        </h3>
                        <p className="text-xs text-slate-500">
                            Avalia entregas contra o prazo configurado por setor (com deslocamento automático em feriados/fins de semana) e trilha alterações pós-publicação.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {onApplyPresetRange && (
                            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                                <button
                                    type="button"
                                    onClick={() => onApplyPresetRange('current_month')}
                                    className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white hover:text-[#003366] rounded-md transition"
                                >
                                    Mês Atual
                                </button>
                                <button
                                    type="button"
                                    onClick={() => onApplyPresetRange('current_quarter')}
                                    className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white hover:text-[#003366] rounded-md transition"
                                >
                                    Trimestre
                                </button>
                                <button
                                    type="button"
                                    onClick={() => onApplyPresetRange('hr_cycle')}
                                    className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white hover:text-[#003366] rounded-md transition"
                                >
                                    Ciclo RH
                                </button>
                            </div>
                        )}
                        {apiFetch && (
                            <button
                                type="button"
                                onClick={() => setIsIncompleteModalOpen(true)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#003366] hover:bg-[#002244] text-white rounded-lg shadow-xs transition"
                                title="Auditar preenchimento incompleto de escalas com exclusão de férias/feriados e notificar o RH"
                            >
                                <BellAlertIcon className="w-4 h-4 text-amber-300" />
                                Auditar e Notificar RH
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => exportAdherenceCsv(summary.filteredSubmissions, startDate, endDate)}
                            disabled={summary.filteredSubmissions.length === 0}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg transition"
                        >
                            <DownloadIcon className="w-4 h-4" />
                            Exportar Entregas CSV
                        </button>
                        {summary.filteredRetroactiveChanges.length > 0 && (
                            <button
                                type="button"
                                onClick={() => exportRetroactiveChangesCsv(summary.filteredRetroactiveChanges, startDate, endDate)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-700 hover:bg-slate-800 text-white rounded-lg transition"
                            >
                                <DownloadIcon className="w-4 h-4" />
                                Exportar Alterações CSV
                            </button>
                        )}
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
                    <div>
                        <label htmlFor="adh-manager-filter" className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">
                            Gestor Responsável
                        </label>
                        <select
                            id="adh-manager-filter"
                            value={managerFilter}
                            onChange={e => setManagerFilter(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 text-sm text-slate-800"
                        >
                            <option value="TODOS">Todos os Gestores</option>
                            {summary.availableManagers.map(m => (
                                <option key={m} value={m}>{m}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label htmlFor="adh-dept-filter" className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">
                            Departamento / Setor
                        </label>
                        <select
                            id="adh-dept-filter"
                            value={selectedDepartment}
                            onChange={e => onDepartmentChange(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 text-sm text-slate-800"
                        >
                            {availableDepartments.map(d => (
                                <option key={d} value={d}>{d}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label htmlFor="adh-month-filter" className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">
                            Mês de Referência
                        </label>
                        <select
                            id="adh-month-filter"
                            value={referenceMonth}
                            onChange={e => setReferenceMonth(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 text-sm text-slate-800"
                        >
                            <option value="ALL">Todos no período</option>
                            {summary.availableMonths.map(mk => (
                                <option key={mk} value={mk}>{formatMonthKeyBr(mk)}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label htmlFor="adh-status-filter" className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">
                            Indicador de Status
                        </label>
                        <select
                            id="adh-status-filter"
                            value={statusFilter}
                            onChange={e => setStatusFilter(e.target.value as 'ALL' | Phase2SubmissionStatus)}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 text-sm text-slate-800"
                        >
                            <option value="ALL">Todos os Status</option>
                            <option value="NO_PRAZO">No prazo</option>
                            <option value="ATENCAO">Atenção (reedição / sem regra)</option>
                            <option value="ATRASADO">Atrasado</option>
                        </select>
                    </div>
                </div>
            </div>

            {/* Governance Methodology Note */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 leading-relaxed">
                <span className="font-semibold text-slate-900">Critério de Pontualidade e Governança: </span>
                Prazos que recaem em feriados oficiais ou fins de semana são postergados automaticamente para o próximo dia útil no mesmo horário de corte.
                {' '}Status <strong>Atenção</strong> sinaliza entregas pontuais com republicação ou edições retroativas pós-publicação (ou setores sem regra de prazo ativa).
                {summary.legacyTimestampCount > 0 && (
                    <span className="text-slate-700">
                        {' '}· <span className="tabular-nums font-semibold">{summary.legacyTimestampCount}</span> registro(s) históricos utilizaram <code className="font-mono">published_at</code> como fallback de <code className="font-mono">submitted_at</code>.
                    </span>
                )}
            </div>

            {/* 4 KPI Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-xl border border-slate-200">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Entregas no Prazo</span>
                        <CheckCircleIcon className="w-5 h-5 text-emerald-600" />
                    </div>
                    <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
                        {summary.onTimePct !== null ? `${summary.onTimePct.toFixed(1)}%` : 'N/A'}
                    </p>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        {summary.onTimeCount} no prazo · {summary.attentionCount} atenção · {summary.evaluatedCount} avaliada(s)
                    </p>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Tempo Médio de Atraso</span>
                        <ClockIcon className="w-5 h-5 text-amber-600" />
                    </div>
                    <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
                        {formatDelayDuration(summary.avgDelayMinutesLateOnly)}
                    </p>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        Média sobre atrasos · Geral: {formatDelayDuration(summary.avgDelayMinutesAllEvaluated)}
                    </p>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Envios Atrasados</span>
                        <ExclamationTriangleIcon className="w-5 h-5 text-rose-600" />
                    </div>
                    <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
                        {summary.lateCount}
                    </p>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        De {summary.totalSubmissions} publicação(ões) no recorte
                    </p>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Alterações Pós-Publicação</span>
                        <HistoryIcon className="w-5 h-5 text-[#003366]" />
                    </div>
                    <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
                        {summary.totalPostPublishChanges}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                        Edições retroativas auditadas por campo
                    </p>
                </div>
            </div>

            {/* Chart + Manager Summary */}
            {managerChartData.length > 0 && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div id="chart-phase2-adherence" className="bg-white p-5 rounded-xl border border-slate-200">
                        <div className="border-b border-slate-100 pb-3 mb-4">
                            <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                                Pontualidade por Gestor Responsável
                            </h4>
                            <p className="text-xs text-slate-500">
                                Distribuição de entregas no prazo, atenção e atrasadas por chefia
                            </p>
                        </div>
                        <ResponsiveContainer width="100%" height={270}>
                            <BarChart data={managerChartData} margin={{ top: 10, right: 16, left: 0, bottom: 20 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                <XAxis dataKey="name" tick={{ fill: '#334155', fontSize: 11, fontWeight: 600 }} interval={0} />
                                <YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 11 }} />
                                <Tooltip
                                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
                                    contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0' }}
                                />
                                <Legend wrapperStyle={{ fontSize: '11px' }} />
                                <Bar dataKey="noPrazo" stackId="a" name="No prazo" fill="#10b981" isAnimationActive={false} />
                                <Bar dataKey="atencao" stackId="a" name="Atenção" fill="#f59e0b" isAnimationActive={false} />
                                <Bar dataKey="atrasado" stackId="a" name="Atrasado" fill="#ef4444" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>

                    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                            <div>
                                <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                                    Consolidado por Gestor
                                </h4>
                                <p className="text-xs text-slate-500">Ranking por atrasos e edições pós-publicação</p>
                            </div>
                            <span className="text-xs text-slate-500 tabular-nums">{summary.managerSummary.length} gestor(es)</span>
                        </div>
                        <div className="overflow-x-auto max-h-[295px] overflow-y-auto">
                            <table className="report-table">
                                <thead>
                                    <tr>
                                        <th>Gestor</th>
                                        <th>Setores</th>
                                        <th className="text-center">% Prazo</th>
                                        <th className="text-center">Atrasos</th>
                                        <th className="text-center">Atraso Méd.</th>
                                        <th className="text-center">Pós-Publ.</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {summary.managerSummary.map(m => (
                                        <tr key={m.managerKey}>
                                            <td className="font-semibold text-slate-900">{m.managerName}</td>
                                            <td className="text-xs text-slate-600">{m.departments.join(', ')}</td>
                                            <td className="text-center tabular-nums font-semibold">
                                                {m.onTimePct !== null ? `${m.onTimePct.toFixed(1)}%` : '-'}
                                            </td>
                                            <td className="text-center tabular-nums text-rose-700 font-semibold">{m.lateCount}</td>
                                            <td className="text-center tabular-nums text-xs">{m.lateCount > 0 ? formatDelayDuration(m.avgDelayMinutes) : '-'}</td>
                                            <td className="text-center tabular-nums">{m.postPublishChangesCount}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* Main Submissions Table */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                        <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                            Detalhamento das Entregas de Escala por Semana e Setor
                        </h4>
                        <p className="text-xs text-slate-500">
                            Comparativo entre envio (<code className="font-mono">submitted_at</code>) e prazo efetivo do setor.
                        </p>
                    </div>
                    <span className="text-xs text-slate-500 tabular-nums">
                        {summary.filteredSubmissions.length} registro(s)
                    </span>
                </div>

                {summary.filteredSubmissions.length > 0 ? (
                    <div className="overflow-x-auto">
                        <table id="report-table-phase2-adherence" className="report-table">
                            <thead>
                                <tr>
                                    <th>Semana</th>
                                    <th>Setor</th>
                                    <th>Gestor / Emissor</th>
                                    <th className="text-center">Enviado Em</th>
                                    <th className="text-center">Prazo Efetivo</th>
                                    <th className="text-center">Status</th>
                                    <th className="text-center">Atraso</th>
                                    <th className="text-center">Rev. / Pós-Publ.</th>
                                </tr>
                            </thead>
                            <tbody>
                                {summary.filteredSubmissions.map(sub => (
                                    <tr key={sub.versionId}>
                                        <td className="tabular-nums font-medium text-slate-900 whitespace-nowrap">
                                            {formatIsoToBr(sub.weekStartDate)} – {formatIsoToBr(sub.weekEndDate)}
                                        </td>
                                        <td className="font-semibold text-slate-900">{sub.department}</td>
                                        <td className="text-xs">
                                            <div className="font-medium text-slate-800">{sub.managerName}</div>
                                            <div className="text-slate-500">Pub.: {sub.publisherName}</div>
                                        </td>
                                        <td className="text-center tabular-nums text-xs whitespace-nowrap">
                                            <div>{formatLocalDateTimeBr(sub.submittedAt)}</div>
                                            {sub.isLegacyTimestamp && (
                                                <div className="text-[10px] text-slate-400">via published_at</div>
                                            )}
                                        </td>
                                        <td className="text-center tabular-nums text-xs whitespace-nowrap">
                                            <div>{sub.effectiveDeadlineAt ? formatLocalDateTimeBr(sub.effectiveDeadlineAt) : 'Sem prazo'}</div>
                                            {sub.deadlineShiftedReason && (
                                                <div className="text-[10px] text-indigo-700" title={sub.deadlineShiftedReason}>
                                                    Ajustado: {sub.deadlineShiftedReason}
                                                </div>
                                            )}
                                        </td>
                                        <td className="text-center whitespace-nowrap">
                                            <span className={`inline-block px-2 py-0.5 rounded border text-xs font-semibold ${getStatusBadgeClasses(sub.statusIndicator)}`}>
                                                {getSubmissionStatusLabel(sub.statusIndicator)}
                                            </span>
                                        </td>
                                        <td className="text-center tabular-nums text-xs font-semibold">
                                            {sub.isLate ? (
                                                <span className="text-rose-700">{formatDelayDuration(sub.delayMinutes)}</span>
                                            ) : sub.isLate === false ? (
                                                <span className="text-emerald-700">No prazo</span>
                                            ) : (
                                                <span className="text-slate-400">-</span>
                                            )}
                                        </td>
                                        <td className="text-center tabular-nums text-xs">
                                            v{sub.revisionNumber} · {sub.postPublishChangesCount} alt.
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="p-6 text-center text-sm text-slate-500">
                        Nenhuma publicação encontrada no período e filtros selecionados.
                    </div>
                )}
            </div>

            {/* Post-Publication Retroactive Changes Audit Table */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                        <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                            Trilha de Alterações Retroativas Pós-Publicação
                        </h4>
                        <p className="text-xs text-slate-500">
                            Registra quem alterou, quando, qual colaborador/dia mudou e motivo informado após publicação oficial.
                        </p>
                    </div>
                    <span className="text-xs text-slate-500 tabular-nums">
                        {summary.filteredRetroactiveChanges.length} alteração(ões)
                    </span>
                </div>

                {summary.filteredRetroactiveChanges.length > 0 ? (
                    <div className="overflow-x-auto max-h-96 overflow-y-auto">
                        <table id="report-table-phase2-retroactive" className="report-table">
                            <thead>
                                <tr>
                                    <th>Data/Hora</th>
                                    <th>Semana</th>
                                    <th>Setor</th>
                                    <th>Colaborador</th>
                                    <th className="text-center">Campo/Dia</th>
                                    <th className="text-center">De → Para</th>
                                    <th>Motivo / Justificativa</th>
                                    <th>Alterado Por</th>
                                </tr>
                            </thead>
                            <tbody>
                                {summary.filteredRetroactiveChanges.map(rc => (
                                    <tr key={rc.id}>
                                        <td className="tabular-nums text-xs whitespace-nowrap">{formatLocalDateTimeBr(rc.changedAt)}</td>
                                        <td className="tabular-nums text-xs whitespace-nowrap">{formatIsoToBr(rc.weekStartDate)}</td>
                                        <td className="text-xs font-semibold text-slate-800">{rc.department}</td>
                                        <td className="text-xs font-medium text-slate-900">{rc.collaboratorName}</td>
                                        <td className="text-center text-xs font-mono">{getFieldLabel(rc.fieldChanged)}</td>
                                        <td className="text-center text-xs tabular-nums">
                                            <span className="text-slate-500">{rc.oldValue}</span>
                                            <span className="mx-1 text-slate-400">→</span>
                                            <span className="font-semibold text-[#003366]">{rc.newValue}</span>
                                        </td>
                                        <td className="text-xs text-slate-700 max-w-xs break-words">{rc.changeReason || '-'}</td>
                                        <td className="text-xs font-medium text-slate-800">{rc.changedByName}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="p-6 text-center text-sm text-slate-500">
                        Nenhuma alteração retroativa pós-publicação registrada para os filtros atuais.
                    </div>
                )}
            </div>

            {apiFetch && isIncompleteModalOpen && (
                <IncompleteScheduleAlertModal
                    isOpen={isIncompleteModalOpen}
                    onClose={() => setIsIncompleteModalOpen(false)}
                    initialWeekStartDate={startDate}
                    availableDepartments={availableDepartments}
                    initialDepartment={selectedDepartment}
                    apiFetch={apiFetch}
                    currentUser={currentUser}
                />
            )}
        </div>
    );
};

export default ManagerAdherenceReportView;
