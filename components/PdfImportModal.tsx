import React, { useState, useCallback, useMemo } from 'react';
import Modal from './Modal';
import { UploadIcon, SpinnerIcon, SparkleIcon } from './Icons';
import { ExtractedCollaborator } from '../types';

type ImportStage = 'upload' | 'parsing' | 'confirm' | 'error';

interface PdfImportModalProps {
    isOpen: boolean;
    onClose: () => void;
    onImport: (file: File) => Promise<ExtractedCollaborator[]>;
    onConfirm: (collaborators: ExtractedCollaborator[]) => void;
    existingCollaboratorNames: string[];
}

const PdfImportModal: React.FC<PdfImportModalProps> = ({ isOpen, onClose, onImport, onConfirm, existingCollaboratorNames }) => {
    const [stage, setStage] = useState<ImportStage>('upload');
    const [dragActive, setDragActive] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [extractedData, setExtractedData] = useState<ExtractedCollaborator[]>([]);
    const [selectedToImport, setSelectedToImport] = useState<Set<number>>(new Set());

    const existingNamesSet = useMemo(() => new Set(existingCollaboratorNames.map(name => name.toUpperCase())), [existingCollaboratorNames]);

    const resetState = () => {
        setStage('upload');
        setError(null);
        setExtractedData([]);
        setSelectedToImport(new Set());
    };

    const handleClose = () => {
        resetState();
        onClose();
    };

    const handleFile = useCallback(async (file: File | null) => {
        if (!file) return;

        if (file.type !== 'application/pdf') {
            setError('Por favor, envie apenas arquivos no formato PDF.');
            setStage('error');
            return;
        }

        setError(null);
        setStage('parsing');
        try {
            const data = await onImport(file);
            setExtractedData(data);
            // Pre-select collaborators that are not already in the system
            const initialSelection = new Set<number>();
            data.forEach((col, index) => {
                if (!existingNamesSet.has(col.name.toUpperCase())) {
                    initialSelection.add(index);
                }
            });
            setSelectedToImport(initialSelection);
            setStage('confirm');
        } catch (err: any) {
            setError(err.message || 'Ocorreu um erro desconhecido durante o processamento.');
            setStage('error');
        }
    }, [onImport, existingNamesSet]);

    const handleDrag = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.type === 'dragenter' || e.type === 'dragover') {
            setDragActive(true);
        } else if (e.type === 'dragleave') {
            setDragActive(false);
        }
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setDragActive(false);
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            handleFile(e.dataTransfer.files[0]);
        }
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            handleFile(e.target.files[0]);
        }
    };
    
    const handleToggleSelection = (index: number) => {
        setSelectedToImport(prev => {
            const newSet = new Set(prev);
            if (newSet.has(index)) {
                newSet.delete(index);
            } else {
                newSet.add(index);
            }
            return newSet;
        });
    };
    
    const handleToggleSelectAll = (isChecked: boolean) => {
        if (isChecked) {
            const allSelectable = new Set<number>();
            extractedData.forEach((col, index) => {
                 if (!existingNamesSet.has(col.name.toUpperCase())) {
                    allSelectable.add(index);
                }
            });
            setSelectedToImport(allSelectable);
        } else {
            setSelectedToImport(new Set());
        }
    };

    const handleConfirm = () => {
        const collaboratorsToImport = extractedData.filter((_, index) => selectedToImport.has(index));
        onConfirm(collaboratorsToImport);
        handleClose();
    };
    
    const isAllSelected = extractedData.filter(col => !existingNamesSet.has(col.name.toUpperCase())).length === selectedToImport.size && selectedToImport.size > 0;

    return (
        <Modal isOpen={isOpen} onClose={handleClose} title="Importar Colaboradores de PDF" size="xl">
            <div className="p-6">
                {stage === 'upload' && (
                    <div
                        onDragEnter={handleDrag}
                        onDragLeave={handleDrag}
                        onDragOver={handleDrag}
                        onDrop={handleDrop}
                        className={`border-4 border-dashed rounded-lg p-10 text-center transition-colors ${dragActive ? 'border-blue-500 bg-blue-50' : 'border-gray-300 bg-gray-50'}`}
                    >
                        <input type="file" id="pdf-upload" accept="application/pdf" className="hidden" onChange={handleFileSelect} />
                        <label htmlFor="pdf-upload" className="cursor-pointer">
                            <UploadIcon className="w-12 h-12 mx-auto text-gray-400" />
                            <p className="mt-2 text-lg font-semibold text-gray-700">Arraste e solte o arquivo PDF aqui</p>
                            <p className="text-gray-500">ou clique para selecionar</p>
                        </label>
                    </div>
                )}
                {stage === 'parsing' && (
                    <div className="text-center py-10">
                        <SpinnerIcon className="w-12 h-12 mx-auto text-blue-600" />
                        <p className="mt-4 text-lg font-semibold text-gray-700">Analisando PDF com IA...</p>
                        <p className="text-gray-500">Isso pode levar alguns segundos.</p>
                    </div>
                )}
                {stage === 'error' && (
                     <div className="text-center py-10 bg-red-50 border border-red-200 rounded-lg">
                        <p className="text-lg font-semibold text-red-700">Erro na Importação</p>
                        <p className="text-red-600 mt-2">{error}</p>
                        <button onClick={resetState} className="mt-6 px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 transition">Tentar Novamente</button>
                    </div>
                )}
                {stage === 'confirm' && (
                    <div>
                        <h3 className="text-lg font-semibold text-gray-800">Confirme os Colaboradores a Importar</h3>
                        <p className="text-sm text-gray-600 mb-4">A IA extraiu os seguintes dados. Desmarque os que você não deseja importar. Nomes já existentes estão desabilitados.</p>
                        <div className="max-h-[50vh] overflow-y-auto border rounded-lg">
                            <table className="min-w-full divide-y divide-gray-200">
                                <thead className="bg-gray-50">
                                    <tr>
                                        <th className="px-4 py-3 text-left w-12">
                                            <input
                                                type="checkbox"
                                                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                                                checked={isAllSelected}
                                                onChange={(e) => handleToggleSelectAll(e.target.checked)}
                                            />
                                        </th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Nome</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Setor</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-200">
                                    {extractedData.map((col, index) => {
                                        const isExisting = existingNamesSet.has(col.name.toUpperCase());
                                        return (
                                            <tr key={index} className={isExisting ? 'bg-gray-100 text-gray-400' : ''}>
                                                <td className="px-4 py-4">
                                                    <input
                                                        type="checkbox"
                                                        className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 disabled:bg-gray-200"
                                                        checked={selectedToImport.has(index)}
                                                        onChange={() => handleToggleSelection(index)}
                                                        disabled={isExisting}
                                                    />
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap font-medium">{col.name}</td>
                                                <td className="px-6 py-4 whitespace-nowrap">{col.department}</td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm">
                                                    {isExisting ? (
                                                        <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-yellow-100 text-yellow-800">
                                                            Já existe
                                                        </span>
                                                    ) : (
                                                        <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-800">
                                                            Novo
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>
            {stage === 'confirm' && (
                 <footer className="flex items-center justify-between p-4 border-t">
                    <span className="text-sm font-semibold text-gray-800">{selectedToImport.size} novo(s) colaborador(es) selecionado(s)</span>
                    <div className="space-x-2">
                        <button onClick={handleClose} className="px-4 py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300 transition">Cancelar</button>
                        <button onClick={handleConfirm} disabled={selectedToImport.size === 0} className="px-4 py-2 bg-[#003366] hover:bg-[#004488] text-white rounded-md transition disabled:opacity-50">
                            Importar Selecionados
                        </button>
                    </div>
                </footer>
            )}
        </Modal>
    );
};

export default PdfImportModal;