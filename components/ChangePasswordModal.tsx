import React, { useState } from 'react';
import Modal from './Modal';
import { ShieldCheckIcon, SpinnerIcon } from './Icons';

interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  onChangePassword: (passwords: object) => Promise<boolean>;
  isLoading: boolean;
}

const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({ isOpen, onClose, onChangePassword, isLoading }) => {
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (!currentPassword || !newPassword || !confirmPassword) {
            setError('Todos os campos são obrigatórios.');
            return;
        }
        if (newPassword !== confirmPassword) {
            setError('A nova senha e a confirmação não correspondem.');
            return;
        }
        if (newPassword.length < 6) {
            setError('A nova senha deve ter pelo menos 6 caracteres.');
            return;
        }

        const success = await onChangePassword({ currentPassword, newPassword, confirmPassword });
        if (success) {
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
            onClose(); // Close modal on success
        }
    };
    
    const baseInputClasses = "mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm bg-blue-100 text-gray-900";

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Alterar Senha" size="md">
            <form onSubmit={handleSubmit}>
                <div className="p-6 space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Senha Atual</label>
                        <input type="password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} className={baseInputClasses} required autoFocus />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Nova Senha</label>
                        <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} className={baseInputClasses} required />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700">Confirmar Nova Senha</label>
                        <input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className={baseInputClasses} required />
                    </div>
                    {error && <p className="text-sm text-red-600">{error}</p>}
                </div>
                <footer className="flex items-center justify-end p-4 border-t space-x-2">
                    <button type="button" onClick={onClose} className="px-4 py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300 transition">Cancelar</button>
                    <button type="submit" disabled={isLoading} className="flex items-center justify-center gap-2 px-4 py-2 text-sm bg-[#003366] hover:bg-[#004488] text-white font-semibold rounded-md transition disabled:opacity-50">
                        {isLoading ? <SpinnerIcon /> : <ShieldCheckIcon />}
                        {isLoading ? 'Alterando...' : 'Alterar Senha'}
                    </button>
                </footer>
            </form>
        </Modal>
    );
};

export default ChangePasswordModal;
