import React, { useState } from 'react';
import { ScheduleStatusOption } from '../../types';

interface StatusesTabProps {
    scheduleStatusOptions: ScheduleStatusOption[];
    onSaveStatus: (status: Omit<ScheduleStatusOption, 'id'> & { id?: number }) => void;
    onDeleteStatus: (statusId: number) => void;
}

const COLOR_PALETTE = [
    // Escala Cinza/Escuros
    { name: 'Cinza', bg: 'bg-gray-200', text: 'text-gray-800', border: 'border-gray-300' },
    { name: 'Slate', bg: 'bg-slate-300', text: 'text-slate-900', border: 'border-slate-400' },
    { name: 'Zinco', bg: 'bg-zinc-400', text: 'text-white', border: 'border-zinc-500' },
    
    // Escala Quente
    { name: 'Vermelho', bg: 'bg-red-200', text: 'text-red-800', border: 'border-red-300' },
    { name: 'Rosa', bg: 'bg-rose-300', text: 'text-rose-900', border: 'border-rose-400' },
    { name: 'Laranja', bg: 'bg-orange-200', text: 'text-orange-800', border: 'border-orange-300' },
    { name: 'Âmbar', bg: 'bg-amber-200', text: 'text-amber-800', border: 'border-amber-300' },
    { name: 'Amarelo', bg: 'bg-yellow-200', text: 'text-yellow-800', border: 'border-yellow-300' },
    
    // Escala Verde
    { name: 'Lima', bg: 'bg-lime-200', text: 'text-lime-800', border: 'border-lime-300' },
    { name: 'Verde', bg: 'bg-green-200', text: 'text-green-800', border: 'border-green-300' },
    { name: 'Esmeralda', bg: 'bg-emerald-300', text: 'text-emerald-900', border: 'border-emerald-400' },
    { name: 'Teal', bg: 'bg-teal-200', text: 'text-teal-800', border: 'border-teal-300' },
    
    // Escala Fria
    { name: 'Ciano', bg: 'bg-cyan-200', text: 'text-cyan-800', border: 'border-cyan-300' },
    { name: 'Sky', bg: 'bg-sky-200', text: 'text-sky-800', border: 'border-sky-300' },
    { name: 'Azul', bg: 'bg-blue-200', text: 'text-blue-800', border: 'border-blue-300' },
    { name: 'Indigo', bg: 'bg-indigo-200', text: 'text-indigo-800', border: 'border-indigo-300' },
    
    // Escala Roxa/Rosa
    { name: 'Violeta', bg: 'bg-violet-300', text: 'text-violet-900', border: 'border-violet-400' },
    { name: 'Roxo', bg: 'bg-purple-200', text: 'text-purple-800', border: 'border-purple-300' },
    { name: 'Fúcsia', bg: 'bg-fuchsia-200', text: 'text-fuchsia-800', border: 'border-fuchsia-300' },
    { name: 'Pink', bg: 'bg-pink-200', text: 'text-pink-800', border: 'border-pink-300' },

    // Tons de destaque
    { name: 'Brown', bg: 'bg-stone-300', text: 'text-stone-900', border: 'border-stone-400' },
    { name: 'Dark Blue', bg: 'bg-[#003366]', text: 'text-white', border: 'border-blue-900' },
    { name: 'Deep Green', bg: 'bg-green-700', text: 'text-white', border: 'border-green-900' },
    { name: 'Wine', bg: 'bg-red-900', text: 'text-white', border: 'border-black' },
];

const StatusesTab: React.FC<StatusesTabProps> = ({ scheduleStatusOptions, onSaveStatus, onDeleteStatus }) => {
    const initialFormState = { id: undefined, name: '', abbreviation: '', description: '', backgroundColor: 'bg-gray-200', textColor: 'text-gray-800', borderColor: 'border-gray-300' };
    const [statusForm, setStatusForm] = useState(initialFormState);

    const handleColorSelect = (color: typeof COLOR_PALETTE[0]) => {
        setStatusForm(prev => ({ ...prev, backgroundColor: color.bg, textColor: color.text, borderColor: color.border }));
    };

    const handleEdit = (status: ScheduleStatusOption) => {
        setStatusForm({
            ...status,
            abbreviation: status.abbreviation || '',
            description: status.description || ''
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleSave = (e: React.FormEvent) => {
        e.preventDefault();
        if (!statusForm.name) return;
        onSaveStatus(statusForm);
        setStatusForm(initialFormState);
    };

    const isEditing = statusForm.id !== undefined;

    return (
        <div className="space-y-6">
            <h3 className="text-lg font-semibold text-gray-800">Gerenciamento de Status</h3>
            <p className="text-sm text-gray-500 -mt-4">Personalize as opções disponíveis na escala. Não há limite de quantidade.</p>
            
            <div className="p-4 border rounded-md bg-white shadow-sm space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    <form onSubmit={handleSave} className="space-y-4 border-b lg:border-b-0 lg:border-r lg:pr-8 pb-6 lg:pb-0">
                        <h4 className="font-bold text-gray-700 flex items-center gap-2">
                            <span className="w-2 h-2 bg-blue-600 rounded-full"></span>
                            {isEditing ? 'Editar Status' : 'Criar Novo Status'}
                        </h4>
                        
                        <div>
                            <label htmlFor="statusName" className="block text-xs font-bold text-gray-500 uppercase mb-1">Nome da Opção</label>
                            <input
                                type="text"
                                id="statusName"
                                value={statusForm.name}
                                onChange={e => setStatusForm(p => ({ ...p, name: e.target.value.toUpperCase() }))}
                                className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-blue-50 text-gray-900 font-medium"
                                placeholder="Ex: VIAGEM, TREINAMENTO..."
                                required
                                disabled={statusForm.name === '--'}
                            />
                        </div>

                        <div>
                            <label htmlFor="statusAbbr" className="block text-xs font-bold text-gray-500 uppercase mb-1">Sigla (Opcional)</label>
                            <input
                                type="text"
                                id="statusAbbr"
                                value={statusForm.abbreviation || ''}
                                onChange={e => setStatusForm(p => ({ ...p, abbreviation: e.target.value.toUpperCase().substring(0, 5) }))}
                                className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-blue-50 text-gray-900 font-medium"
                                placeholder="Ex: V, T, PL..."
                                maxLength={5}
                                disabled={statusForm.name === '--'}
                            />
                            <p className="text-[10px] text-gray-400 mt-1">Usada em relatórios compactos (Mapa Mensal).</p>
                        </div>

                        <div>
                            <label htmlFor="statusDesc" className="block text-xs font-bold text-gray-500 uppercase mb-1">Descrição / Significado (Opcional)</label>
                            <textarea
                                id="statusDesc"
                                value={statusForm.description || ''}
                                onChange={e => setStatusForm(p => ({ ...p, description: e.target.value }))}
                                className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-blue-50 text-gray-900 font-medium"
                                placeholder="Ex: Plantão em regime de viagem, treinamento externo..."
                                rows={2}
                                disabled={statusForm.name === '--'}
                            />
                            <p className="text-[10px] text-gray-400 mt-1">Será exibido na legenda dos relatórios para facilitar o entendimento.</p>
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-gray-500 uppercase mb-2">Cor de Identificação</label>
                            <div className="grid grid-cols-6 sm:grid-cols-8 gap-2 max-h-40 overflow-y-auto p-1 border rounded bg-gray-50">
                                {COLOR_PALETTE.map((color, idx) => (
                                    <button
                                        key={idx}
                                        type="button"
                                        onClick={() => handleColorSelect(color)}
                                        className={`h-7 w-full rounded shadow-sm border-2 transition-transform hover:scale-110 ${color.bg} ${statusForm.backgroundColor === color.bg ? 'border-blue-600 ring-2 ring-blue-200 scale-110' : 'border-transparent'}`}
                                        title={color.name}
                                    />
                                ))}
                            </div>
                        </div>

                        <div className="pt-4 border-t border-gray-100">
                            <p className="text-xs font-bold text-gray-500 uppercase mb-2">Prévia:</p>
                            <div className="flex items-center justify-between bg-gray-50 p-3 rounded-lg border border-dashed border-gray-300">
                                <span className={`px-3 py-1.5 rounded-md border text-sm font-bold shadow-sm ${statusForm.backgroundColor} ${statusForm.textColor} ${statusForm.borderColor}`}>
                                    {statusForm.name || 'EXEMPLO'}
                                </span>
                                <div className="flex gap-2">
                                    {isEditing && (
                                        <button type="button" onClick={() => setStatusForm(initialFormState)} className="px-3 py-1.5 text-xs font-bold bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300 transition">Cancelar</button>
                                    )}
                                    <button type="submit" className="px-4 py-1.5 text-xs font-bold bg-[#003366] hover:bg-[#004488] text-white rounded-md shadow-md transition">
                                        {isEditing ? 'Atualizar' : 'Adicionar'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </form>

                    <div className="flex flex-col">
                        <h4 className="font-bold text-gray-700 mb-4 flex items-center gap-2">
                            <span className="w-2 h-2 bg-green-600 rounded-full"></span>
                            Status Configurados ({scheduleStatusOptions.length})
                        </h4>
                        <div className="overflow-y-auto pr-2 custom-scrollbar" style={{ maxHeight: '400px' }}>
                            <div className="grid grid-cols-1 gap-2">
                                {scheduleStatusOptions.map(opt => (
                                    <div key={opt.id} className="flex items-center justify-between bg-white p-2.5 rounded-md border border-gray-200 hover:border-blue-300 transition-colors group">
                                        <div className="flex flex-col">
                                            <span className={`px-2.5 py-1 rounded border text-xs font-bold shadow-sm ${opt.backgroundColor} ${opt.textColor} ${opt.borderColor}`}>
                                                {opt.name}
                                            </span>
                                            <div className="flex flex-wrap gap-x-3 mt-1 ml-1">
                                                {opt.abbreviation && (
                                                    <span className="text-[10px] text-gray-400">Sigla: {opt.abbreviation}</span>
                                                )}
                                                {opt.description && (
                                                    <span className="text-[10px] text-indigo-400 italic">Significado: {opt.description}</span>
                                                )}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-3 opacity-0 group-hover:opacity-100 transition-opacity">
                                            {opt.name !== '--' && (
                                                <>
                                                    <button onClick={() => handleEdit(opt)} className="text-xs font-bold text-blue-600 hover:text-blue-800">Editar</button>
                                                    <button onClick={() => onDeleteStatus(opt.id)} className="text-xs font-bold text-red-500 hover:text-red-700">Remover</button>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            <style>{`
                .custom-scrollbar::-webkit-scrollbar { width: 6px; }
                .custom-scrollbar::-webkit-scrollbar-track { background: #f1f1f1; border-radius: 10px; }
                .custom-scrollbar::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 10px; }
                .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
            `}</style>
        </div>
    );
};

export default StatusesTab;