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
import { Phase2AbsenceTypeFilter, Phase2GovernancePayload } from '../../types';
import {
    exportAbsenceImpactCsv,
    filterAndComputeAbsenceImpact,
    formatIsoToBr,
    formatMonthKeyBr,
    getAbsenceFilterLabel
} from '../../utils/phase2Analytics';
import { BuildingOfficeIcon, CalendarIcon, DownloadIcon, UsersIcon } from '../Icons';

interface AbsenceImpactReportViewProps {
    governanceData: Phase2GovernancePayload | null;
    isLoading: boolean;
    startDate: string;
    endDate: string;
    selectedDepartment: string;
    availableDepartments: string[];
    onDepartmentChange: (dept: string) => void;
    onApplyPresetRange?: (preset: 'current_week' | 'current_month' | 'current_quarter' | 'hr_cycle') => void;
}

const AbsenceImpactReportView: React.FC<AbsenceImpactReportViewProps> = ({
    governanceData,
    isLoading,
    startDate,
    endDate,
    selectedDepartment,
    availableDepartments,
    onDepartmentChange,
    onApplyPresetRange
}) => {
    const [absenceTypeFilter, setAbsenceTypeFilter] = useState<Phase2AbsenceTypeFilter>('ALL');
    const [viewGranularity, setViewGranularity] = useState<'department' | 'monthly'>('department');

    const summary = useMemo(() => {
        if (!governanceData) return null;
        return filterAndComputeAbsenceImpact({
            byDepartment: governanceData.absenceImpact.byDepartment,
            byDepartmentMonth: governanceData.absenceImpact.byDepartmentMonth,
            departmentFilter: selectedDepartment,
            absenceTypeFilter
        });
    }, [governanceData, selectedDepartment, absenceTypeFilter]);

    const chartData = useMemo(() => {
        if (!summary) return [];
        return summary.rows.map(r => ({
            name: r.department.length > 16 ? `${r.department.slice(0, 14)}…` : r.department,
            fullName: r.department,
            capacidadeLiquida: r.netOperationalCapacityDays,
            ferias: r.vacationDays,
            feriados: r.holidayDays,
            licencas: r.medicalLeaveDays,
            outrasAusencias: r.otherAbsenceDays,
            netPct: r.netOperationalCapacityPct
        }));
    }, [summary]);

    if (isLoading) {
        return (
            <div className="p-10 text-center bg-white rounded-xl border border-slate-200">
                <p className="text-sm font-medium text-slate-600">Cruzando férias, feriados e licenças com os dias úteis do período...</p>
            </div>
        );
    }

    if (!governanceData || !summary) {
        return (
            <div className="p-8 text-center bg-slate-50 rounded-xl border border-slate-200">
                <p className="text-sm text-slate-500">Selecione um período válido para calcular a capacidade operacional líquida por setor.</p>
            </div>
        );
    }

    const activeRows = viewGranularity === 'monthly' ? summary.monthlyRows : summary.rows;

    return (
        <div className="report-section-phase2-absence space-y-6">
            {/* Filters & Export Bar */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 no-print space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                        <h3 className="text-lg font-bold text-slate-900">
                            Impacto de Férias e Ausências na Produção Setorial
                        </h3>
                        <p className="text-xs text-slate-500">
                            Cruza dias úteis ativos com férias programadas, feriados oficiais, atestados/licenças e folgas para medir a capacidade operacional líquida (%).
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
                        <button
                            type="button"
                            onClick={() => exportAbsenceImpactCsv(activeRows, startDate, endDate)}
                            disabled={activeRows.length === 0}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg transition"
                        >
                            <DownloadIcon className="w-4 h-4" />
                            Exportar CSV
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
                    <div>
                        <label htmlFor="abs-dept-filter" className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">
                            Departamento / Setor
                        </label>
                        <select
                            id="abs-dept-filter"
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
                        <label htmlFor="abs-type-filter" className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">
                            Tipo de Ausência em Foco
                        </label>
                        <select
                            id="abs-type-filter"
                            value={absenceTypeFilter}
                            onChange={e => setAbsenceTypeFilter(e.target.value as Phase2AbsenceTypeFilter)}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 text-sm text-slate-800"
                        >
                            <option value="ALL">Todas as Ausências e Feriados</option>
                            <option value="VACATION">Somente Férias</option>
                            <option value="HOLIDAY">Somente Feriados</option>
                            <option value="MEDICAL_LEAVE">Somente Licenças / Atestados</option>
                            <option value="OTHER">Somente Folgas / Faltas / Outros</option>
                        </select>
                    </div>
                    <div>
                        <span className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">
                            Granularidade da Tabela
                        </span>
                        <div className="inline-flex w-full rounded-lg border border-slate-300 bg-slate-50 p-0.5">
                            <button
                                type="button"
                                onClick={() => setViewGranularity('department')}
                                className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition ${viewGranularity === 'department' ? 'bg-[#003366] text-white' : 'text-slate-700 hover:bg-white'}`}
                            >
                                Por Setor
                            </button>
                            <button
                                type="button"
                                onClick={() => setViewGranularity('monthly')}
                                className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition ${viewGranularity === 'monthly' ? 'bg-[#003366] text-white' : 'text-slate-700 hover:bg-white'}`}
                            >
                                Setor × Mês
                            </button>
                        </div>
                    </div>
                    <div className="flex flex-col justify-end">
                        <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center justify-between">
                            <span>Dias úteis no período:</span>
                            <span className="font-semibold text-slate-900 tabular-nums">
                                {governanceData.absenceImpact.businessDaysCount}d ({formatIsoToBr(startDate)}–{formatIsoToBr(endDate)})
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Methodology Note */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 leading-relaxed">
                <span className="font-semibold text-slate-900">Regra de Capacidade Operacional Líquida: </span>
                Capacidade Bruta = colaboradores ativos × dias úteis do período. Dias úteis com status explícito de ausência/férias/feriado ou cobertos por férias programadas / feriados ativos são subtraídos para apurar a{' '}
                <strong>Capacidade Operacional Líquida (%)</strong>. Dias sem escala (<code className="font-mono">--</code>) permanecem na capacidade líquida disponível (não contam como afastamento).
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-xl border border-slate-200">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Capacidade Operacional Líquida</span>
                        <BuildingOfficeIcon className="w-5 h-5 text-[#003366]" />
                    </div>
                    <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
                        {summary.overallNetCapacityPct.toFixed(1)}%
                    </p>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        {summary.totalNetOperationalDays} de {summary.totalGrossDays} dias-pessoa úteis
                    </p>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                            {absenceTypeFilter === 'ALL' ? 'Total Afastado / Feriados' : `Impacto (${getAbsenceFilterLabel(absenceTypeFilter)})`}
                        </span>
                        <CalendarIcon className="w-5 h-5 text-amber-600" />
                    </div>
                    <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
                        {summary.totalFocusedAbsenceDays} <span className="text-sm font-semibold text-slate-500">dias-pessoa</span>
                    </p>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        {summary.overallFocusedAbsencePct.toFixed(1)}% da capacidade bruta do recorte
                    </p>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Férias × Feriados</span>
                        <CalendarIcon className="w-5 h-5 text-indigo-600" />
                    </div>
                    <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
                        {summary.totalVacationDays} <span className="text-slate-400 font-normal">/</span> {summary.totalHolidayDays}
                    </p>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        {summary.totalVacationDays} dias férias · {summary.totalHolidayDays} dias feriados
                    </p>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Licenças e Outras Ausências</span>
                        <UsersIcon className="w-5 h-5 text-rose-600" />
                    </div>
                    <p className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
                        {summary.totalMedicalLeaveDays + summary.totalOtherAbsenceDays}
                    </p>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        {summary.totalMedicalLeaveDays} licenças/atest. · {summary.totalOtherAbsenceDays} folgas/faltas
                    </p>
                </div>
            </div>

            {/* Stacked Composition Chart */}
            {chartData.length > 0 && (
                <div id="chart-phase2-absence" className="bg-white p-5 rounded-xl border border-slate-200">
                    <div className="border-b border-slate-100 pb-3 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                            <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                                Capacidade Líquida vs. Dias Afastados por Departamento (Dias-Pessoa)
                            </h4>
                            <p className="text-xs text-slate-500">
                                Composição entre disponibilidade operacional líquida e reduções por férias, feriados, licenças e demais ausências
                            </p>
                        </div>
                        <span className="text-xs text-slate-500 tabular-nums">
                            {summary.totalCollaborators} colaborador(es) no recorte
                        </span>
                    </div>
                    <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 20 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                            <XAxis dataKey="name" tick={{ fill: '#334155', fontSize: 11, fontWeight: 600 }} interval={0} />
                            <YAxis tick={{ fill: '#64748b', fontSize: 11 }} />
                            <Tooltip
                                labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName || ''}
                                contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0' }}
                            />
                            <Legend wrapperStyle={{ fontSize: '11px' }} />
                            <Bar dataKey="capacidadeLiquida" stackId="a" name="Capacidade Líquida" fill="#003366" isAnimationActive={false} />
                            {(absenceTypeFilter === 'ALL' || absenceTypeFilter === 'VACATION') && (
                                <Bar dataKey="ferias" stackId="a" name="Férias" fill="#4f46e5" isAnimationActive={false} />
                            )}
                            {(absenceTypeFilter === 'ALL' || absenceTypeFilter === 'HOLIDAY') && (
                                <Bar dataKey="feriados" stackId="a" name="Feriados" fill="#0d9488" isAnimationActive={false} />
                            )}
                            {(absenceTypeFilter === 'ALL' || absenceTypeFilter === 'MEDICAL_LEAVE') && (
                                <Bar dataKey="licencas" stackId="a" name="Licenças / Atest." fill="#ef4444" isAnimationActive={false} />
                            )}
                            {(absenceTypeFilter === 'ALL' || absenceTypeFilter === 'OTHER') && (
                                <Bar dataKey="outrasAusencias" stackId="a" name="Folgas / Outros" fill="#f59e0b" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                            )}
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            )}

            {/* Detailed Table */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                        <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                            {viewGranularity === 'monthly'
                                ? 'Detalhamento Mensal de Disponibilidade e Ausências por Setor'
                                : 'Detalhamento de Disponibilidade e Capacidade Operacional por Setor'}
                        </h4>
                        <p className="text-xs text-slate-500">
                            Filtro ativo: {getAbsenceFilterLabel(absenceTypeFilter)}. Ordenado pela menor capacidade líquida (ou maior impacto do tipo selecionado).
                        </p>
                    </div>
                    <span className="text-xs text-slate-500 tabular-nums">
                        {activeRows.length} linha(s)
                    </span>
                </div>

                {activeRows.length > 0 ? (
                    <div className="overflow-x-auto">
                        <table id="report-table-phase2-absence" className="report-table">
                            <thead>
                                <tr>
                                    <th>Setor</th>
                                    {viewGranularity === 'monthly' && <th className="text-center">Mês</th>}
                                    <th className="text-center">Colab.</th>
                                    <th className="text-center">Dias Úteis Brutos</th>
                                    <th className="text-center">Feriados</th>
                                    <th className="text-center">Férias</th>
                                    <th className="text-center">Licenças/Atest.</th>
                                    <th className="text-center">Folgas/Outros</th>
                                    <th className="text-center">
                                        {absenceTypeFilter === 'ALL' ? 'Total Afastado' : 'Foco Filtro'}
                                    </th>
                                    <th className="text-center">Dias Líquidos</th>
                                    <th className="text-center">Capacidade Líquida (%)</th>
                                </tr>
                            </thead>
                            <tbody>
                                {activeRows.map((row, idx) => {
                                    const capLow = row.netOperationalCapacityPct < 70;
                                    const capWarn = row.netOperationalCapacityPct >= 70 && row.netOperationalCapacityPct < 85;
                                    const capClasses = capLow
                                        ? 'bg-rose-50 text-rose-800 border-rose-200'
                                        : capWarn
                                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                                            : 'bg-emerald-50 text-emerald-800 border-emerald-200';
                                    return (
                                        <tr key={`${row.department}-${row.monthKey || 'all'}-${idx}`}>
                                            <td className="font-semibold text-slate-900">{row.department}</td>
                                            {viewGranularity === 'monthly' && (
                                                <td className="text-center tabular-nums text-xs">{formatMonthKeyBr(row.monthKey)}</td>
                                            )}
                                            <td className="text-center tabular-nums">{row.collaboratorsCount}</td>
                                            <td className="text-center tabular-nums">{row.grossCapacityDays}</td>
                                            <td className="text-center tabular-nums text-teal-700">{row.holidayDays}</td>
                                            <td className="text-center tabular-nums text-indigo-700">{row.vacationDays}</td>
                                            <td className="text-center tabular-nums text-rose-700">{row.medicalLeaveDays}</td>
                                            <td className="text-center tabular-nums text-amber-700">{row.otherAbsenceDays}</td>
                                            <td className="text-center tabular-nums font-semibold">
                                                {absenceTypeFilter === 'ALL'
                                                    ? row.totalAbsenceDays
                                                    : `${row.focusedAbsenceDays} (${row.focusedAbsencePct.toFixed(1)}%)`}
                                            </td>
                                            <td className="text-center tabular-nums font-bold text-[#003366]">
                                                {row.netOperationalCapacityDays}
                                            </td>
                                            <td className="text-center tabular-nums">
                                                <span className={`inline-block px-2 py-0.5 rounded border text-xs font-bold ${capClasses}`}>
                                                    {row.netOperationalCapacityPct.toFixed(1)}%
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="p-6 text-center text-sm text-slate-500">
                        Nenhum dado de capacidade ou ausência encontrado para o recorte selecionado.
                    </div>
                )}
            </div>
        </div>
    );
};

export default AbsenceImpactReportView;
