import React, { useState } from 'react';
import { DayOfWeek, ScheduleStatusOption } from '../types';
import { CloseIcon } from './Icons';

interface BulkActionsBarProps {
    selectedCount: number;
    onApply: (startDay: DayOfWeek, endDay: DayOfWeek, status: string) => void;
    onClearSelection: () => void;
    scheduleStatusOptions: ScheduleStatusOption[];
    displayedWeekdays: { key: DayOfWeek; label: string; abbr: string; }[];
}

const BulkActionsBar: React.FC<BulkActionsBarProps> = ({ selectedCount, onApply, onClearSelection, scheduleStatusOptions, displayedWeekdays }) => {
    const [startDay, setStartDay] = useState<DayOfWeek>(displayedWeekdays[0]?.key || 'seg');
    const [endDay, setEndDay] = useState<DayOfWeek>(displayedWeekdays[displayedWeekdays.length - 1]?.key || 'sex');
    const [selectedStatus, setSelectedStatus] = useState<string>('--');

    const handleApply = () => {
        if (startDay && endDay && selectedStatus) {
            onApply(startDay, endDay, selectedStatus);
        }
    };

    return (
        <div className="fixed bottom-4 left-4 right-4 lg:left-72 lg:right-8 z-30 animate-slide-up">
            <div className="bg-slate-900/95 backdrop-blur-md text-white rounded-2xl shadow-elevated border border-slate-700/80 px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center space-x-2 bg-blue-600/30 border border-blue-500/40 text-blue-300 px-3 py-1.5 rounded-xl">
                            <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse"></span>
                            <span className="font-bold text-xs">{selectedCount} selecionado(s)</span>
                        </div>

                        <div className="flex items-center gap-1.5 bg-slate-800/80 border border-slate-700/80 px-2.5 py-1 rounded-xl">
                             <label htmlFor="bulk-start-day" className="text-[11px] font-bold text-slate-400 uppercase">De:</label>
                             <select
                                id="bulk-start-day"
                                value={startDay}
                                onChange={(e) => setStartDay(e.target.value as DayOfWeek)}
                                className="bg-transparent text-slate-100 text-xs font-semibold focus:outline-none cursor-pointer"
                            >
                                {displayedWeekdays.map(day => (
                                    <option key={day.key} value={day.key} className="bg-slate-900 text-white">{day.label}</option>
                                ))}
                            </select>
                        </div>

                        <div className="flex items-center gap-1.5 bg-slate-800/80 border border-slate-700/80 px-2.5 py-1 rounded-xl">
                             <label htmlFor="bulk-end-day" className="text-[11px] font-bold text-slate-400 uppercase">Até:</label>
                             <select
                                id="bulk-end-day"
                                value={endDay}
                                onChange={(e) => setEndDay(e.target.value as DayOfWeek)}
                                className="bg-transparent text-slate-100 text-xs font-semibold focus:outline-none cursor-pointer"
                            >
                                {displayedWeekdays.map(day => (
                                    <option key={day.key} value={day.key} className="bg-slate-900 text-white">{day.label}</option>
                                ))}
                            </select>
                        </div>

                        <div className="flex items-center gap-1.5 bg-slate-800/80 border border-slate-700/80 px-2.5 py-1 rounded-xl">
                            <label htmlFor="bulk-status" className="text-[11px] font-bold text-slate-400 uppercase">Status:</label>
                            <select
                                id="bulk-status"
                                value={selectedStatus}
                                onChange={(e) => setSelectedStatus(e.target.value)}
                                className="bg-transparent text-blue-300 font-bold text-xs focus:outline-none cursor-pointer"
                            >
                                {scheduleStatusOptions.map(option => (
                                    <option key={option.id} value={option.name} className="bg-slate-900 text-white font-medium">{option.name}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            onClick={handleApply}
                            className="bg-blue-600 hover:bg-blue-500 text-white font-bold py-1.5 px-4 rounded-xl transition duration-150 text-xs shadow-md shadow-blue-500/20"
                        >
                            Aplicar em Massa
                        </button>
                        <button
                            onClick={onClearSelection}
                            title="Limpar Seleção"
                            className="p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
                        >
                            <CloseIcon className="w-5 h-5" />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default BulkActionsBar;

