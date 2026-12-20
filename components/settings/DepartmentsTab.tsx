import React, { useState } from 'react';
import { Department, DepartmentDeadlineMode } from '../../types';

interface DepartmentsTabProps {
    departments: Department[];
    onSaveDepartment: (department: Omit<Department, 'id'> & { id?: number }) => void;
    onDeleteDepartment: (departmentId: number) => void;
}

const WEEKDAY_OPTIONS = [
    { value: 'seg', label: 'Segunda-feira' },
    { value: 'ter', label: 'Terça-feira' },
    { value: 'qua', label: 'Quarta-feira' },
    { value: 'qui', label: 'Quinta-feira' },
    { value: 'sex', label: 'Sexta-feira' }
];

const formatDeadlineSummary = (dept: Department): string => {
    const mode = (dept.deadline_mode || 'inherit') as DepartmentDeadlineMode;
    if (mode === 'none') return 'Sem prazo';
    if (mode === 'inherit') return 'Padrão global';
    const time = dept.deadline_time || '18:00';
    if (mode === 'weekly') {
        const dayLabel = WEEKDAY_OPTIONS.find(w => w.value === (dept.deadline_weekday || 'sex'))?.label || 'Sexta-feira';
        const offsetLabel = dept.deadline_week_offset === 0 ? 'mesma semana' : 'semana anterior';
        return `Semanal: ${dayLabel} (${offsetLabel}) às ${time}`;
    }
    return `Mensal: dia ${dept.deadline_day || 25} às ${time}`;
};

const DepartmentsTab: React.FC<DepartmentsTabProps> = ({ departments, onSaveDepartment, onDeleteDepartment }) => {
    const initialFormState: {
        id?: number;
        name: string;
        manager_email: string;
        physical_capacity: string;
        deadline_mode: DepartmentDeadlineMode;
        deadline_weekday: string;
        deadline_day: string;
        deadline_time: string;
        deadline_week_offset: string;
        deadline_shift_on_holiday: boolean;
    } = {
        id: undefined,
        name: '',
        manager_email: '',
        physical_capacity: '',
        deadline_mode: 'inherit',
        deadline_weekday: 'sex',
        deadline_day: '25',
        deadline_time: '18:00',
        deadline_week_offset: '-1',
        deadline_shift_on_holiday: true
    };
    const [departmentForm, setDepartmentForm] = useState(initialFormState);

    const handleEdit = (department: Department) => {
        setDepartmentForm({
            id: department.id,
            name: department.name,
            manager_email: department.manager_email || '',
            physical_capacity: department.physical_capacity != null ? String(department.physical_capacity) : '',
            deadline_mode: (department.deadline_mode || 'inherit') as DepartmentDeadlineMode,
            deadline_weekday: department.deadline_weekday || 'sex',
            deadline_day: department.deadline_day != null ? String(department.deadline_day) : '25',
            deadline_time: department.deadline_time || '18:00',
            deadline_week_offset: department.deadline_week_offset === 0 ? '0' : '-1',
            deadline_shift_on_holiday: department.deadline_shift_on_holiday !== 0 && department.deadline_shift_on_holiday !== false
        });
    };

    const handleSave = (e: React.FormEvent) => {
        e.preventDefault();
        if (!departmentForm.name) return;
        const parsedCap = departmentForm.physical_capacity.trim() === ''
            ? null
            : Math.max(0, parseInt(departmentForm.physical_capacity, 10));
        const parsedDay = parseInt(departmentForm.deadline_day, 10);

        onSaveDepartment({
            id: departmentForm.id,
            name: departmentForm.name,
            manager_email: departmentForm.manager_email,
            physical_capacity: parsedCap !== null && !Number.isNaN(parsedCap) ? parsedCap : null,
            deadline_mode: departmentForm.deadline_mode,
            deadline_weekday: departmentForm.deadline_mode === 'weekly' ? departmentForm.deadline_weekday : null,
            deadline_day: departmentForm.deadline_mode === 'monthly' && !Number.isNaN(parsedDay)
                ? Math.max(1, Math.min(31, parsedDay))
                : null,
            deadline_time: (departmentForm.deadline_mode === 'weekly' || departmentForm.deadline_mode === 'monthly')
                ? (departmentForm.deadline_time || '18:00')
                : null,
            deadline_week_offset: departmentForm.deadline_week_offset === '0' ? 0 : -1,
            deadline_shift_on_holiday: departmentForm.deadline_shift_on_holiday
        });
        setDepartmentForm(initialFormState);
    };

    const isEditing = departmentForm.id !== undefined;

    return (
        <div className="space-y-6">
            <h3 className="text-lg font-semibold text-gray-800">Gerenciamento de Setores</h3>
            <p className="text-sm text-gray-500 -mt-4">Adicione, edite ou remova os setores, configure o e-mail do gerente responsável, capacidade física e regra de prazo limite de envio.</p>
            <div className="p-4 border rounded-md space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <form onSubmit={handleSave} className="space-y-4">
                        <h4 className="font-medium text-gray-700">{isEditing ? 'Editar Setor' : 'Adicionar Novo Setor'}</h4>
                        <div className="space-y-4">
                            <div>
                                <label htmlFor="deptName" className="block text-sm font-medium text-gray-700">Nome do Setor</label>
                                <input
                                    type="text"
                                    id="deptName"
                                    value={departmentForm.name}
                                    onChange={e => setDepartmentForm(p => ({ ...p, name: e.target.value.toUpperCase() }))}
                                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm bg-blue-100"
                                    required
                                />
                            </div>
                            <div>
                                <label htmlFor="managerEmail" className="block text-sm font-medium text-gray-700">E-mail do Gerente (Aprovação)</label>
                                <input
                                    type="email"
                                    id="managerEmail"
                                    value={departmentForm.manager_email || ''}
                                    onChange={e => setDepartmentForm(p => ({ ...p, manager_email: e.target.value }))}
                                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm"
                                    placeholder="exemplo@empresa.com"
                                />
                                <p className="text-xs text-gray-400 mt-1">Este e-mail será o destinatário padrão para pedidos de aprovação deste setor.</p>
                            </div>
                            <div>
                                <label htmlFor="physicalCapacity" className="block text-sm font-medium text-gray-700">Capacidade Física (Postos - Opcional)</label>
                                <input
                                    type="number"
                                    id="physicalCapacity"
                                    min="0"
                                    step="1"
                                    value={departmentForm.physical_capacity}
                                    onChange={e => setDepartmentForm(p => ({ ...p, physical_capacity: e.target.value }))}
                                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm"
                                    placeholder="Ex: 12 (deixe vazio se não aplicável)"
                                />
                                <p className="text-xs text-gray-400 mt-1">Usado nos relatórios gerenciais para calcular % de lotação física prevista por setor.</p>
                            </div>

                            <div className="pt-3 border-t border-gray-200 space-y-3">
                                <div>
                                    <label htmlFor="deadlineMode" className="block text-sm font-medium text-gray-700">
                                        Regra de Prazo Limite de Envio
                                    </label>
                                    <select
                                        id="deadlineMode"
                                        value={departmentForm.deadline_mode}
                                        onChange={e => setDepartmentForm(p => ({ ...p, deadline_mode: e.target.value as DepartmentDeadlineMode }))}
                                        className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm bg-white text-sm"
                                    >
                                        <option value="inherit">Herdar regra global do sistema</option>
                                        <option value="weekly">Prazo semanal específico do setor</option>
                                        <option value="monthly">Prazo mensal específico do setor</option>
                                        <option value="none">Sem controle de prazo limite</option>
                                    </select>
                                </div>

                                {departmentForm.deadline_mode === 'weekly' && (
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-slate-50 p-3 rounded-md border border-slate-200">
                                        <div>
                                            <label htmlFor="deadlineWeekday" className="block text-xs font-medium text-gray-700">Dia da semana</label>
                                            <select
                                                id="deadlineWeekday"
                                                value={departmentForm.deadline_weekday}
                                                onChange={e => setDepartmentForm(p => ({ ...p, deadline_weekday: e.target.value }))}
                                                className="mt-1 block w-full px-2 py-1.5 border border-gray-300 rounded-md text-xs bg-white"
                                            >
                                                {WEEKDAY_OPTIONS.map(opt => (
                                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label htmlFor="deadlineWeekOffset" className="block text-xs font-medium text-gray-700">Referência</label>
                                            <select
                                                id="deadlineWeekOffset"
                                                value={departmentForm.deadline_week_offset}
                                                onChange={e => setDepartmentForm(p => ({ ...p, deadline_week_offset: e.target.value }))}
                                                className="mt-1 block w-full px-2 py-1.5 border border-gray-300 rounded-md text-xs bg-white"
                                            >
                                                <option value="-1">Semana anterior</option>
                                                <option value="0">Mesma semana</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label htmlFor="deadlineTimeWeekly" className="block text-xs font-medium text-gray-700">Horário de corte</label>
                                            <input
                                                id="deadlineTimeWeekly"
                                                type="time"
                                                value={departmentForm.deadline_time}
                                                onChange={e => setDepartmentForm(p => ({ ...p, deadline_time: e.target.value }))}
                                                className="mt-1 block w-full px-2 py-1.5 border border-gray-300 rounded-md text-xs bg-white"
                                            />
                                        </div>
                                    </div>
                                )}

                                {departmentForm.deadline_mode === 'monthly' && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-slate-50 p-3 rounded-md border border-slate-200">
                                        <div>
                                            <label htmlFor="deadlineDay" className="block text-xs font-medium text-gray-700">Dia limite (mês anterior)</label>
                                            <input
                                                id="deadlineDay"
                                                type="number"
                                                min="1"
                                                max="31"
                                                value={departmentForm.deadline_day}
                                                onChange={e => setDepartmentForm(p => ({ ...p, deadline_day: e.target.value }))}
                                                className="mt-1 block w-full px-2 py-1.5 border border-gray-300 rounded-md text-xs bg-white"
                                            />
                                        </div>
                                        <div>
                                            <label htmlFor="deadlineTimeMonthly" className="block text-xs font-medium text-gray-700">Horário de corte</label>
                                            <input
                                                id="deadlineTimeMonthly"
                                                type="time"
                                                value={departmentForm.deadline_time}
                                                onChange={e => setDepartmentForm(p => ({ ...p, deadline_time: e.target.value }))}
                                                className="mt-1 block w-full px-2 py-1.5 border border-gray-300 rounded-md text-xs bg-white"
                                            />
                                        </div>
                                    </div>
                                )}

                                {(departmentForm.deadline_mode === 'weekly' || departmentForm.deadline_mode === 'monthly') && (
                                    <label className="flex items-start gap-2 text-xs text-gray-600 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={departmentForm.deadline_shift_on_holiday}
                                            onChange={e => setDepartmentForm(p => ({ ...p, deadline_shift_on_holiday: e.target.checked }))}
                                            className="mt-0.5 rounded border-gray-300 text-[#003366]"
                                        />
                                        <span>
                                            Postergar automaticamente o prazo para o próximo dia útil quando cair em feriado oficial ou fim de semana (evita falso atraso).
                                        </span>
                                    </label>
                                )}
                            </div>
                        </div>
                        <div className="flex items-center justify-end space-x-2 pt-2">
                            {isEditing && <button type="button" onClick={() => setDepartmentForm(initialFormState)} className="px-3 py-1.5 text-sm bg-gray-500 text-white rounded-md hover:bg-gray-600">Cancelar</button>}
                            <button type="submit" className="px-3 py-1.5 text-sm bg-[#003366] hover:bg-[#004488] text-white rounded-md transition">{isEditing ? 'Salvar Alterações' : 'Adicionar'}</button>
                        </div>
                    </form>

                    <div className="max-h-[460px] overflow-y-auto pr-2">
                        <h4 className="font-medium text-gray-700 mb-2">Setores Atuais</h4>
                        <ul className="space-y-2">
                            {departments.map(dept => (
                                <li key={dept.id} className="bg-gray-50 p-3 rounded-md border border-gray-200">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-sm font-semibold text-gray-800">{dept.name}</span>
                                        <div className="space-x-2 shrink-0">
                                            <button onClick={() => handleEdit(dept)} className="text-xs text-blue-600 hover:underline">Editar</button>
                                            <button onClick={() => onDeleteDepartment(dept.id)} className="text-xs text-red-600 hover:underline">Excluir</button>
                                        </div>
                                    </div>
                                    <div className="text-xs text-gray-500 mt-1 tabular-nums">
                                        <span>{formatDeadlineSummary(dept)}</span>
                                        {dept.physical_capacity != null && dept.physical_capacity > 0 && (
                                            <span> · {dept.physical_capacity} postos</span>
                                        )}
                                        {dept.manager_email && (
                                            <span> · {dept.manager_email}</span>
                                        )}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default DepartmentsTab;
