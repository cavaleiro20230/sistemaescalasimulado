import React, { useMemo } from 'react';
import {
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    Legend,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis
} from 'recharts';
import {
    DayOfWeek,
    OccupancyModalityFilter,
    OccupancyReportResult,
    Phase1AnalyticsPayload,
    Phase1GovernanceInfo,
    ScheduleStatusOption
} from '../../types';
import { computeOccupancyReport, downloadCsvReport } from '../../utils/scheduleAnalytics';
import { BuildingOfficeIcon, CalendarIcon, DownloadIcon, UsersIcon } from '../Icons';
import MethodologyNote from './MethodologyNote';

interface OccupancyReportViewProps {
    analyticsData: Phase1AnalyticsPayload | null;
    isLoading: boolean;
    startDate: string;
    endDate: string;
    selectedDepartment: string;
    availableDepartments: string[];
    onDepartmentChange: (dept: string) => void;
    modalityFilter: OccupancyModalityFilter;
    onModalityChange: (modality: OccupancyModalityFilter) => void;
    scheduleStatusOptions: ScheduleStatusOption[];
    activeWeekdayKeys?: DayOfWeek[];
    onApplyPresetRange?: (preset: 'current_week' | 'current_month' | 'hr_cycle') => void;
}

const formatIsoToBr = (iso: string | null | undefined) => {
    if (!iso) return '-';
    const parts = iso.split('-');
    if (parts.length !== 3) return iso;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

const getModalityLabel = (modality: OccupancyModalityFilter): string => {
    if (modality === 'FEMAR') return 'Presencial (Sede)';
    if (modality === 'PRESENCIAL_ALL') return 'Todos Presenciais (Sede + Externo)';
    if (modality === 'HOME') return 'Home Office';
    return modality;
};

const OccupancyReportView: React.FC<OccupancyReportViewProps> = ({
    analyticsData,
    isLoading,
    startDate,
    endDate,
    selectedDepartment,
    availableDepartments,
    onDepartmentChange,
    modalityFilter,
    onModalityChange,
    scheduleStatusOptions,
    activeWeekdayKeys,
    onApplyPresetRange
}) => {
    const report: OccupancyReportResult | null = useMemo(() => {
        if (!analyticsData || !startDate || !endDate) return null;
        return computeOccupancyReport({
            collaborators: analyticsData.collaborators,
            departments: analyticsData.departments,
            holidays: analyticsData.holidays,
            vacations: analyticsData.vacations,
            startDate,
            endDate,
            departmentFilter: selectedDepartment,
            modalityFilter,
            activeWeekdayKeys
        });
    }, [analyticsData, startDate, endDate, selectedDepartment, modalityFilter, activeWeekdayKeys]);

    const modalityLabel = getModalityLabel(modalityFilter);

    const extraStatuses = useMemo(() => {
        const standard = new Set(['--', 'FEMAR', 'HOME', 'PRESENCIAL', 'HOME OFFICE']);
        return scheduleStatusOptions.filter(s => !standard.has(s.name.trim().toUpperCase()));
    }, [scheduleStatusOptions]);

    const weekdayChartData = useMemo(() => {
        if (!report) return [];
        return report.byWeekday.map(w => {
            const occ = Math.max(1, w.occurrencesCount);
            return {
                name: w.dayAbbr,
                fullLabel: w.dayLabel,
                occupancyPct: Number(w.occupancyPct.toFixed(1)),
                avgTarget: Number(w.avgTargetPerDay.toFixed(1)),
                avgHome: Number((w.homeCount / occ).toFixed(1)),
                avgUnscheduled: Number((w.unscheduledCount / occ).toFixed(1)),
                avgAbsenceHoliday: Number((w.absenceHolidayCount / occ).toFixed(1)),
                peakDateCount: w.peakDateCount,
                peakDateIso: w.peakDateIso,
                isHolidayAllDates: w.isHolidayAllDates
            };
        });
    }, [report]);

    const handleExportCsv = () => {
        if (!report) return;
        const headers = [
            'Setor',
            'Colaboradores',
            'Slots Aplicáveis',
            `Previsto (${modalityLabel})`,
            'Home Office',
            'Ausências/Férias/Feriados',
            'Sem Escala (--)',
            '% Presença Prevista',
            'Média Diária',
            'Pico Diário',
            'Capacidade Física (Postos)',
            '% Lotação Média s/ Capacidade',
            '% Lotação Pico s/ Capacidade'
        ];
        const rows = report.byDepartment.map(d => [
            d.department,
            d.collaboratorsCount,
            d.applicableSlots,
            d.targetSlots,
            d.homeSlots,
            d.absenceHolidaySlots,
            d.unscheduledSlots,
            `${d.occupancyPct.toFixed(1)}%`,
            d.avgDailyTarget.toFixed(1),
            d.peakDailyTarget,
            d.physicalCapacity != null ? d.physicalCapacity : 'Não config.',
            d.capacityUtilizationAvgPct != null ? `${d.capacityUtilizationAvgPct.toFixed(1)}%` : '-',
            d.capacityUtilizationPeakPct != null ? `${d.capacityUtilizationPeakPct.toFixed(1)}%` : '-'
        ]);
        downloadCsvReport(`ocupacao_presencial_${startDate}_a_${endDate}.csv`, headers, rows);
    };

    const governance: Phase1GovernanceInfo | undefined = analyticsData?.governance;

    if (isLoading) {
        return (
            <div className="p-10 text-center bg-white rounded-xl border border-slate-200">
                <p className="text-sm font-medium text-slate-600">Calculando indicadores de ocupação e lotação física prevista...</p>
            </div>
        );
    }

    if (!report) {
        return (
            <div className="p-8 text-center bg-slate-50 rounded-xl border border-slate-200">
                <p className="text-sm text-slate-500">Selecione um período válido para visualizar os indicadores de ocupação.</p>
            </div>
        );
    }

    return (
        <div className="report-section-occupancy space-y-6">
            {/* Sub-header & Dedicated Filters */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs no-print space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                        <h3 className="text-lg font-bold text-slate-900">
                            Taxa de Ocupação e Lotação Física Prevista
                        </h3>
                        <p className="text-xs text-slate-500">
                            Analisa presença prevista por dia da semana, pico de ocupação e comparativo por setor sobre a base aplicável.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {onApplyPresetRange && (
                            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                                <button
                                    type="button"
                                    onClick={() => onApplyPresetRange('current_week')}
                                    className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white hover:text-[#003366] rounded-md transition"
                                >
                                    Semana Atual
                                </button>
                                <button
                                    type="button"
                                    onClick={() => onApplyPresetRange('current_month')}
                                    className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white hover:text-[#003366] rounded-md transition"
                                >
                                    Mês Atual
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
                        <button
                            type="button"
                            onClick={handleExportCsv}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition shadow-2xs"
                        >
                            <DownloadIcon className="w-4 h-4" />
                            Exportar CSV
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                    <div>
                        <label htmlFor="occ-dept-filter" className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">
                            Departamento / Setor
                        </label>
                        <select
                            id="occ-dept-filter"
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
                        <label htmlFor="occ-modality-filter" className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">
                            Modalidade / Status Analisado
                        </label>
                        <select
                            id="occ-modality-filter"
                            value={modalityFilter}
                            onChange={e => onModalityChange(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 text-sm text-slate-800"
                        >
                            <option value="FEMAR">Presencial Sede (Padrão)</option>
                            <option value="PRESENCIAL_ALL">Todos Presenciais (Sede + Externo)</option>
                            <option value="HOME">Home Office (Teletrabalho)</option>
                            {extraStatuses.map(st => (
                                <option key={st.id} value={st.name}>{st.name}</option>
                            ))}
                        </select>
                    </div>
                    <div className="flex flex-col justify-end">
                        <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center justify-between">
                            <span>Período ativo:</span>
                            <span className="font-semibold text-slate-900 tabular-nums">
                                {formatIsoToBr(startDate)} — {formatIsoToBr(endDate)}
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            <MethodologyNote
                contextLabel={`Ocupação • ${modalityLabel}`}
                totalBusinessDays={report.totalBusinessDays}
                holidayBusinessDays={report.holidayBusinessDays}
                unscheduledSlots={report.totalUnscheduledSlots}
                governance={governance}
            />

            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                            Presença Prevista ({modalityFilter === 'HOME' ? 'HOME' : 'Presencial'})
                        </span>
                        <BuildingOfficeIcon className="w-5 h-5 text-[#003366]" />
                    </div>
                    <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
                        {report.overallOccupancyPct.toFixed(1)}%
                    </p>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        {report.totalTargetSlots} de {report.totalApplicableSlots} alocações aplicáveis
                    </p>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                            Pico na Semana (Seg–Sex)
                        </span>
                        <CalendarIcon className="w-5 h-5 text-indigo-600" />
                    </div>
                    <p className="text-2xl font-black text-slate-900 mt-1">
                        {report.peakWeekday ? `${report.peakWeekday.dayAbbr} (${report.peakWeekday.occupancyPct.toFixed(1)}%)` : '-'}
                    </p>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        {report.peakDate
                            ? `Maior pico pontual: ${formatIsoToBr(report.peakDate.dateIso)} (${report.peakDate.targetCount} pess.)`
                            : 'Sem dados no período'}
                    </p>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                            Média Diária Prevista
                        </span>
                        <UsersIcon className="w-5 h-5 text-emerald-600" />
                    </div>
                    <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
                        {report.avgDailyTarget.toFixed(1)} <span className="text-sm font-semibold text-slate-500">pess./dia</span>
                    </p>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        Universo visível: {report.totalCollaborators} colaborador(es)
                    </p>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                            {report.totalConfiguredCapacity ? 'Lotação vs. Capacidade' : 'Sem Escala (--) no Recorte'}
                        </span>
                        <BuildingOfficeIcon className="w-5 h-5 text-amber-600" />
                    </div>
                    {report.totalConfiguredCapacity && report.overallCapacityUtilizationAvgPct !== null ? (
                        <>
                            <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
                                {report.overallCapacityUtilizationAvgPct.toFixed(1)}%
                            </p>
                            <p className="text-xs text-slate-500 mt-1 tabular-nums">
                                Pico: {report.overallCapacityUtilizationPeakPct?.toFixed(1) || '0.0'}% ({report.totalConfiguredCapacity} postos)
                            </p>
                        </>
                    ) : (
                        <>
                            <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
                                {report.totalUnscheduledSlots}
                            </p>
                            <p className="text-xs text-slate-500 mt-1">
                                Configure postos em Configurações &gt; Setores para ver % lotação
                            </p>
                        </>
                    )}
                </div>
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div id="chart-occupancy-weekday-pct" className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                        <div>
                            <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                                Taxa de Presença Prevista por Dia da Semana (%)
                            </h4>
                            <p className="text-xs text-slate-500">
                                {modalityLabel} dividido pela base aplicável (excluindo férias, feriados e licenças)
                            </p>
                        </div>
                    </div>
                    <ResponsiveContainer width="100%" height={280}>
                        <BarChart data={weekdayChartData} margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                            <XAxis dataKey="name" tick={{ fill: '#334155', fontSize: 12, fontWeight: 600 }} />
                            <YAxis
                                domain={[0, 100]}
                                unit="%"
                                tick={{ fill: '#64748b', fontSize: 11 }}
                            />
                            <Tooltip
                                formatter={(value: any) => [`${Number(value).toFixed(1)}%`, modalityLabel]}
                                labelFormatter={(label, payload) => payload?.[0]?.payload?.fullLabel || label}
                                contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0' }}
                            />
                            <Bar dataKey="occupancyPct" name="% Presença Prevista" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                                {weekdayChartData.map((entry, idx) => {
                                    const isPeak = report.peakWeekday?.dayAbbr === entry.name && entry.occupancyPct > 0;
                                    return (
                                        <Cell
                                            key={`cell-pct-${idx}`}
                                            fill={entry.isHolidayAllDates ? '#cbd5e1' : isPeak ? '#003366' : '#3b82f6'}
                                        />
                                    );
                                })}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </div>

                <div id="chart-occupancy-weekday-headcount" className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                        <div>
                            <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                                Composição Média Diária da Equipe (Pessoas/Dia)
                            </h4>
                            <p className="text-xs text-slate-500">
                                Comparativo entre modalidade selecionada, Home Office, sem escala (--) e ausências
                            </p>
                        </div>
                    </div>
                    <ResponsiveContainer width="100%" height={280}>
                        <BarChart data={weekdayChartData} margin={{ top: 10, right: 16, left: 0, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                            <XAxis dataKey="name" tick={{ fill: '#334155', fontSize: 12, fontWeight: 600 }} />
                            <YAxis tick={{ fill: '#64748b', fontSize: 11 }} />
                            <Tooltip
                                labelFormatter={(label, payload) => payload?.[0]?.payload?.fullLabel || label}
                                contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0' }}
                            />
                            <Legend wrapperStyle={{ fontSize: '11px' }} />
                            <Bar dataKey="avgTarget" stackId="a" name={modalityLabel} fill="#003366" isAnimationActive={false} />
                            {modalityFilter !== 'HOME' && (
                                <Bar dataKey="avgHome" stackId="a" name="Home Office" fill="#0d9488" isAnimationActive={false} />
                            )}
                            <Bar dataKey="avgUnscheduled" stackId="a" name="Sem Escala (--)" fill="#cbd5e1" isAnimationActive={false} />
                            <Bar dataKey="avgAbsenceHoliday" stackId="a" name="Férias/Feriados/Licenças" fill="#f59e0b" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </div>

            {/* Comparative Department Table */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                        <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                            Comparativo de Ocupação Prevista por Departamento
                        </h4>
                        <p className="text-xs text-slate-500">
                            Ordenado pela maior taxa de presença prevista sobre a base aplicável do setor.
                        </p>
                    </div>
                    <span className="text-xs text-slate-500 tabular-nums">
                        {report.byDepartment.length} setor(es) no recorte
                    </span>
                </div>

                {report.byDepartment.length > 0 ? (
                    <div className="overflow-x-auto">
                        <table id="report-table-occupancy-dept" className="report-table">
                            <thead>
                                <tr>
                                    <th>Setor</th>
                                    <th className="text-center">Colab.</th>
                                    <th className="text-center">Base Aplicável</th>
                                    <th className="text-center">{modalityFilter === 'HOME' ? 'HOME' : 'Previsto'}</th>
                                    <th className="text-center">Home Office</th>
                                    <th className="text-center">Férias/Fer./Lic.</th>
                                    <th className="text-center">Sem Escala (--)</th>
                                    <th className="text-center">% Presença</th>
                                    <th className="text-center">Média / Pico Dia</th>
                                    <th className="text-center">Capac. / Lotação</th>
                                </tr>
                            </thead>
                            <tbody>
                                {report.byDepartment.map(dept => {
                                    const peakExceedsCap =
                                        dept.capacityUtilizationPeakPct != null && dept.capacityUtilizationPeakPct > 100;
                                    return (
                                        <tr key={dept.department}>
                                            <td className="font-semibold text-slate-900">{dept.department}</td>
                                            <td className="text-center tabular-nums">{dept.collaboratorsCount}</td>
                                            <td className="text-center tabular-nums">{dept.applicableSlots}</td>
                                            <td className="text-center font-bold text-[#003366] tabular-nums">{dept.targetSlots}</td>
                                            <td className="text-center text-teal-700 tabular-nums">{dept.homeSlots}</td>
                                            <td className="text-center text-amber-700 tabular-nums">{dept.absenceHolidaySlots}</td>
                                            <td className="text-center text-slate-500 tabular-nums">{dept.unscheduledSlots}</td>
                                            <td className="text-center tabular-nums">
                                                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-blue-50 text-[#003366] border border-blue-200">
                                                    {dept.occupancyPct.toFixed(1)}%
                                                </span>
                                            </td>
                                            <td className="text-center tabular-nums text-xs">
                                                <span className="font-semibold text-slate-800">{dept.avgDailyTarget.toFixed(1)}</span>
                                                <span className="text-slate-400 mx-1">/</span>
                                                <span className="font-bold text-indigo-700">{dept.peakDailyTarget}</span>
                                            </td>
                                            <td className="text-center tabular-nums text-xs">
                                                {dept.physicalCapacity != null ? (
                                                    <div className="inline-flex flex-col items-center">
                                                        <span className={`font-bold ${peakExceedsCap ? 'text-rose-700' : 'text-emerald-700'}`}>
                                                            {dept.capacityUtilizationAvgPct?.toFixed(0)}% méd / {dept.capacityUtilizationPeakPct?.toFixed(0)}% pico
                                                        </span>
                                                        <span className="text-[10px] text-slate-500">
                                                            {dept.physicalCapacity} posto(s)
                                                        </span>
                                                    </div>
                                                ) : (
                                                    <span className="text-slate-400">Não config.</span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="p-6 text-center text-sm text-slate-500">
                        Nenhum colaborador encontrado para os filtros selecionados.
                    </div>
                )}
            </div>
        </div>
    );
};

export default OccupancyReportView;
