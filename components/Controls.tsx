
import React from 'react';
import { MicIcon } from './icons/MicIcon';
import { StopIcon } from './icons/StopIcon';

interface ControlsProps {
    isRecording: boolean;
    isLoading: boolean;
    onToggleRecording: () => void;
}

export const Controls: React.FC<ControlsProps> = ({ isRecording, isLoading, onToggleRecording }) => {
    const buttonText = isRecording ? 'Stop Recording' : 'Start Recording';
    const Icon = isRecording ? StopIcon : MicIcon;

    return (
        <div className="flex flex-col items-center space-y-4">
            <button
                onClick={onToggleRecording}
                disabled={isLoading}
                className={`relative group flex items-center justify-center w-48 h-16 px-6 text-lg font-bold text-white rounded-full transition-all duration-300 ease-in-out overflow-hidden
                    ${isRecording ? 'bg-red-600 hover:bg-red-700 focus:ring-red-500' : 'bg-blue-600 hover:bg-blue-700 focus:ring-blue-500'}
                    ${isLoading ? 'cursor-not-allowed opacity-50' : ''}
                    focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900`}
            >
                <span className="absolute left-0 w-full h-full transform scale-x-0 bg-white opacity-20 group-hover:scale-x-100 transition-transform duration-300"></span>
                <div className="flex items-center space-x-3">
                    <Icon className="w-6 h-6" />
                    <span>{isLoading ? 'Please wait...' : buttonText}</span>
                </div>
            </button>
            {isRecording && (
                <div className="flex items-center space-x-2 text-red-400 animate-pulse" aria-hidden="true">
                    <div className="w-3 h-3 bg-red-500 rounded-full"></div>
                    <span>Recording...</span>
                </div>
            )}
        </div>
    );
};
