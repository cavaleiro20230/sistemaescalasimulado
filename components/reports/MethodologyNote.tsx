import React from 'react';
import { Phase1GovernanceInfo } from '../../types';
import { InformationCircleIcon } from '../Icons';

interface MethodologyNoteProps {
    totalBusinessDays: number;
    holidayBusinessDays: number;
    unscheduledSlots?: number;
    governance?: Phase1GovernanceInfo;
    contextLabel: string;
}

const MethodologyNote: React.FC<MethodologyNoteProps> = ({
    totalBusinessDays,
    holidayBusinessDays,
    unscheduledSlots = 0,
    governance,
    contextLabel
}) => {
    const hasGovernanceEvents = Boolean(
        governance && (governance.postPublishEditsCount > 0 || governance.republicationsCount > 0)
    );

    return (
        <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-3.5 text-xs text-slate-700">
            <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                <div className="flex items-start gap-2.5">
                    <InformationCircleIcon className="w-4 h-4 text-[#003366] flex-shrink-0 mt-0.5" />
                    <div className="space-y-1">
                        <p className="font-semibold text-slate-900">
                            Nota Metodológica ({contextLabel}) — Base em Escala Prevista
                        </p>
                        <p className="text-slate-600 leading-relaxed">
                            Os indicadores refletem exclusivamente a <strong>escala prevista/registrada</strong> no sistema (sem leitura de ponto eletrônico ou catraca).{' '}
                            Feriados oficiais{holidayBusinessDays > 0 ? ` (${holidayBusinessDays} dia(s) útil(eis) no período)` : ''}, férias programadas e licenças/atestados/folgas são deduzidos automaticamente do denominador de dias aplicáveis.{' '}
                            Células não preenchidas (<span className="font-mono font-semibold">--</span>) permanecem na base aplicável para não inflar percentuais{unscheduledSlots > 0 ? ` (${unscheduledSlots} registro(s) sem escala no recorte)` : ''}.
                            {' '}Período analisado: <span className="font-semibold tabular-nums">{totalBusinessDays}</span> dia(s) útil(eis) (segunda a sexta).
                        </p>
                    </div>
                </div>

                {hasGovernanceEvents && governance && (
                    <div className="flex flex-wrap items-center gap-2 md:flex-shrink-0">
                        {governance.postPublishEditsCount > 0 && (
                            <span
                                title="Alterações registradas na escala após a publicação da semana"
                                className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 tabular-nums"
                            >
                                {governance.postPublishEditsCount} edição(ões) pós-publicação
                            </span>
                        )}
                        {governance.republicationsCount > 0 && (
                            <span
                                title="Versões republicadas no período"
                                className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-800 tabular-nums"
                            >
                                {governance.republicationsCount} republicação(ões)
                            </span>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export default MethodologyNote;
