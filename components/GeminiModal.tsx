import React, { useState } from 'react';
import Modal from './Modal';
import { SparkleIcon, SpinnerIcon } from './Icons';

interface GeminiModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGenerate: (prompt: string) => void;
  isLoading: boolean;
  statusMessage?: string;
}

const GeminiModal: React.FC<GeminiModalProps> = ({ isOpen, onClose, onGenerate, isLoading, statusMessage }) => {
    const [prompt, setPrompt] = useState('');

    const handleGenerate = () => {
        if (!prompt.trim()) return;
        onGenerate(prompt);
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Gerar Escala com Inteligência Artificial" size="lg">
            <div className="p-6 space-y-4">
                <div>
                    <label htmlFor="ai-prompt" className="block text-sm font-medium text-gray-700">
                        Descreva como você quer a escala:
                    </label>
                    <textarea
                        id="ai-prompt"
                        rows={6}
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 bg-blue-100 text-gray-800"
                        placeholder="Ex: 'Na segunda todos em PRESENCIAL. Na terça e quarta, Carlos e Ana ficam de HOME e o restante presencial. Na sexta, todos de HOME, exceto o Roberto que estará de FOLGA.'"
                        autoFocus
                    />
                </div>
                 {isLoading && statusMessage && (
                    <div className="text-center p-3 bg-blue-50 border border-blue-200 rounded-md flex items-center justify-center space-x-2">
                        <SpinnerIcon className="w-4 h-4 text-blue-600" />
                        <p className="text-sm font-medium text-blue-700">{statusMessage}</p>
                    </div>
                )}
                <div className="text-xs text-gray-500 bg-gray-100 p-3 rounded-md">
                    <strong>Dicas:</strong> Seja específico. Mencione nomes, dias da semana e os status que deseja usar (ex: HOME, PRESENCIAL, FOLGA). A IA irá gerar a escala para todos os colaboradores na tabela com base no seu pedido.
                </div>
            </div>
            <footer className="flex items-center justify-end p-4 border-t space-x-2">
                <button onClick={onClose} className="px-4 py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300 transition">Cancelar</button>
                <button
                    onClick={handleGenerate}
                    disabled={isLoading || !prompt.trim()}
                    className="px-4 py-2 bg-[#003366] hover:bg-[#004488] text-white rounded-md transition flex items-center gap-2 disabled:opacity-50"
                >
                    {isLoading ? <SpinnerIcon /> : <SparkleIcon />}
                    {isLoading ? 'Processando...' : 'Gerar com IA'}
                </button>
            </footer>
        </Modal>
    );
};

export default GeminiModal;