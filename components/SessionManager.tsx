
import React, { useState, useEffect } from 'react';
import { SaveIcon } from './icons/SaveIcon';
import { TrashIcon } from './icons/TrashIcon';
import { Session } from '../types';

interface SessionManagerProps {
    savedSessions: Session[];
    onSaveSession: () => void;
    onLoadSession: (sessionId: string) => void;
    onDeleteSession: (sessionId: string) => void;
    canSave: boolean;
    isDisabled: boolean;
}

export const SessionManager: React.FC<SessionManagerProps> = ({
    savedSessions,
    onSaveSession,
    onLoadSession,
    onDeleteSession,
    canSave,
    isDisabled
}) => {
    const [saveButtonText, setSaveButtonText] = useState('Save');
    const [selectedSessionId, setSelectedSessionId] = useState<string>('');

    const handleSaveClick = () => {
        onSaveSession();
        setSaveButtonText('Saved!');
        setTimeout(() => setSaveButtonText('Save'), 2000);
    };

    const handleLoadClick = () => {
        if (selectedSessionId) {
            onLoadSession(selectedSessionId);
        }
    };

    const handleDeleteClick = () => {
        if (selectedSessionId) {
            if (window.confirm('Are you sure you want to delete this saved session?')) {
                onDeleteSession(selectedSessionId);
                // After deleting, we need to reset the selection.
                // The useEffect below will handle selecting the first available session.
                const remainingSessions = savedSessions.filter(s => s.id !== selectedSessionId);
                setSelectedSessionId(remainingSessions.length > 0 ? remainingSessions[0].id : '');
            }
        }
    };
    
    // Effect to manage the selected session ID when the list of sessions changes.
    useEffect(() => {
        // If there are sessions but none is selected, select the first one.
        if (savedSessions.length > 0 && !savedSessions.some(s => s.id === selectedSessionId)) {
            setSelectedSessionId(savedSessions[0].id);
        } 
        // If there are no sessions, clear the selection.
        else if (savedSessions.length === 0) {
            setSelectedSessionId('');
        }
    }, [savedSessions, selectedSessionId]);


    return (
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-4 w-full">
            {canSave && (
                <button
                    onClick={handleSaveClick}
                    disabled={isDisabled}
                    className="flex items-center space-x-2 w-full sm:w-auto justify-center px-4 py-2 text-sm font-medium text-gray-300 bg-gray-700/50 rounded-md hover:bg-gray-600/50 transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 focus:ring-gray-500"
                    title="Save current session"
                >
                    <SaveIcon className="w-5 h-5" />
                    <span>{saveButtonText}</span>
                </button>
            )}
            
            {savedSessions.length > 0 && (
                 <div className="flex items-center gap-2 w-full sm:w-auto">
                    <select
                        value={selectedSessionId}
                        onChange={(e) => setSelectedSessionId(e.target.value)}
                        disabled={isDisabled}
                        className="bg-gray-700 border border-gray-600 text-white text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5 transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                        aria-label="Select a saved session to load"
                    >
                        {savedSessions.map(session => (
                            <option key={session.id} value={session.id}>
                                {new Date(session.timestamp).toLocaleString()}
                            </option>
                        ))}
                    </select>
                    <button
                        onClick={handleLoadClick}
                        disabled={!selectedSessionId || isDisabled}
                        className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 focus:ring-blue-500"
                        title="Load selected session"
                    >
                        Load
                    </button>
                    <button
                        onClick={handleDeleteClick}
                        disabled={!selectedSessionId || isDisabled}
                        className="p-2.5 text-sm font-medium text-gray-300 bg-red-800/80 rounded-md hover:bg-red-700/80 transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 focus:ring-red-500"
                        title="Delete selected session"
                    >
                        <TrashIcon className="w-5 h-5" />
                         <span className="sr-only">Delete Session</span>
                    </button>
                 </div>
            )}
        </div>
    );
};
