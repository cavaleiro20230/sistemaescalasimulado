import React, { useState, useEffect } from 'react';
import Modal from './Modal';
import { SpinnerIcon } from './Icons';

interface CommentModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (comment: string) => void;
    initialComment: string;
    isLoading?: boolean;
}

const CommentModal: React.FC<CommentModalProps> = ({ isOpen, onClose, onSave, initialComment, isLoading = false }) => {
    const [comment, setComment] = useState(initialComment);

    useEffect(() => {
        if (isOpen) {
            setComment(initialComment);
        }
    }, [isOpen, initialComment]);

    const handleSave = () => {
        onSave(comment);
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Adicionar/Editar Comentário" size="md">
            <div className="p-6">
                <textarea
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    rows={6}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 bg-blue-100 text-gray-800 disabled:bg-gray-200"
                    placeholder="Digite sua observação aqui..."
                    autoFocus
                    disabled={isLoading}
                />
            </div>
            <footer className="flex items-center justify-end p-4 border-t space-x-2">
                <button onClick={onClose} disabled={isLoading} className="px-4 py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300 transition disabled:opacity-50">Cancelar</button>
                <button 
                    onClick={handleSave} 
                    disabled={isLoading}
                    className="px-4 py-2 bg-[#003366] hover:bg-[#004488] text-white rounded-md transition flex items-center gap-2 disabled:opacity-50"
                >
                    {isLoading ? <SpinnerIcon className="w-4 h-4" /> : null}
                    {isLoading ? 'Salvando...' : 'Salvar Comentário'}
                </button>
            </footer>
        </Modal>
    );
};

export default CommentModal;