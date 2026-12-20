import React from 'react';
import Modal from './Modal';
import { ScheduleVersion, ScheduleVersionData, DayOfWeek } from '../types';
import { SpinnerIcon } from './Icons';

interface HistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  versions: ScheduleVersion[];
  versionData: ScheduleVersionData[] | null;
  onSelectVersion: (versionId: number) => void;
  isLoading: boolean;
  displayedWeekdays: { key: DayOfWeek; label: string; abbr: string; }[];
}

const formatDate = (isoString: string) => {
  if (!isoString) return 'N/A';
  return new Date(isoString).toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'medium',
  });
};

const HistoryModal: React.FC<HistoryModalProps> = ({ isOpen, onClose, versions, versionData, onSelectVersion, isLoading, displayedWeekdays }) => {
  const [selectedVersionId, setSelectedVersionId] = React.useState<number | null>(null);

  const handleSelect = (id: number) => {
    setSelectedVersionId(id);
    onSelectVersion(id);
  }

  const selectedVersion = versions.find(v => v.id === selectedVersionId);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Histórico de Publicações" size="xl">
        <div className="flex flex-col md:flex-row h-[75vh]">
            {/* Sidebar with versions list */}
            <div className="w-full md:w-1/3 border-r overflow-y-auto p-4 bg-gray-50">
                <h3 className="font-semibold text-gray-800 mb-3">Versões Salvas</h3>
                {versions.length > 0 ? (
                    <ul className="space-y-2">
                        {versions.map(v => (
                            <li key={v.id}>
                                <button 
                                    onClick={() => handleSelect(v.id)} 
                                    className={`w-full text-left p-3 rounded-md transition-colors ${selectedVersionId === v.id ? 'bg-blue-100 shadow-sm' : 'hover:bg-gray-100'}`}
                                >
                                    <p className="font-semibold text-sm text-blue-800">
                                        {formatDate(v.published_at)}
                                    </p>
                                    <p className="text-xs text-gray-600">
                                        Publicado por: {v.publisherName || 'Usuário Desconhecido'}
                                    </p>
                                    <p className="text-xs text-blue-600 font-medium mt-0.5">
                                        Setor: {v.department}
                                    </p>
                                    <p className="text-xs text-gray-500 mt-1">
                                        Período: {new Date(v.week_start_date).toLocaleDateString('pt-BR', { timeZone: 'UTC' })} - {new Date(v.week_end_date).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}
                                    </p>
                                </button>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="text-sm text-gray-500">Nenhuma versão publicada encontrada.</p>
                )}
            </div>

            {/* Main content area */}
            <div className="w-full md:w-2/3 overflow-y-auto p-6">
                {isLoading ? (
                    <div className="flex items-center justify-center h-full">
                        <SpinnerIcon className="w-8 h-8 text-blue-600" />
                    </div>
                ) : versionData ? (
                    <div>
                        <h2 className="text-xl font-bold text-gray-800 mb-2">Detalhes da Versão</h2>
                        <div className="text-sm space-y-1 text-gray-600 mb-4 p-3 bg-gray-100 rounded-md">
                            <p><strong>Publicado em:</strong> {formatDate(selectedVersion?.published_at || '')}</p>
                            <p><strong>Período:</strong> {(selectedVersion?.week_start_date ? new Date(selectedVersion.week_start_date).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '')} a {(selectedVersion?.week_end_date ? new Date(selectedVersion.week_end_date).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '')}</p>
                            {selectedVersion?.notes && <p className="pt-2"><strong>Notas:</strong><br/> <span className="italic">{selectedVersion.notes}</span></p>}
                        </div>
                        <div className="overflow-x-auto">
                            <table className="min-w-full divide-y divide-gray-200">
                                <thead className="bg-gray-50">
                                    <tr>
                                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Colaborador</th>
                                        {displayedWeekdays.map(day => (
                                            <th key={day.key} className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">{day.abbr}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-200">
                                    {versionData.map(row => (
                                        <tr key={row.id}>
                                            <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">{row.collaborator_name}</td>
                                            {displayedWeekdays.map(day => (
                                                <td key={day.key} className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">
                                                    {row[day.key]}
                                                    {row[`${day.key}_comment`] && <span className="text-blue-500" title={row[`${day.key}_comment`]}>*</span>}
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                ) : (
                    <div className="flex items-center justify-center h-full text-gray-500">
                        <p>Selecione uma versão à esquerda para ver os detalhes.</p>
                    </div>
                )}
            </div>
        </div>
      <footer className="flex items-center justify-end p-4 border-t">
        <button onClick={onClose} className="px-4 py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300 transition">
          Fechar
        </button>
      </footer>
    </Modal>
  );
};

export default HistoryModal;
