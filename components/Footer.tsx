
import React from 'react';
import { BriefcaseIcon } from './icons/BriefcaseIcon';
import { CheckIcon } from './icons/CheckIcon';

interface FooterProps {
    onOpenJobBoard: () => void;
    onOpenExpertPortal: () => void;
    onOpenAdminDashboard: () => void;
}

export const Footer: React.FC<FooterProps> = ({ onOpenJobBoard, onOpenExpertPortal, onOpenAdminDashboard }) => {
    return (
        <footer className="w-full bg-gray-900 border-t border-gray-800 py-4 mt-auto">
            <div className="max-w-7xl mx-auto px-4 flex flex-col md:flex-row justify-between items-center gap-4">
                <p className="text-gray-600 text-xs text-center md:text-left">
                    &copy; 2025 FloScriber. Providing accessible communication for all.
                </p>

                <div className="flex items-center gap-6">
                    <button 
                        onClick={onOpenAdminDashboard}
                        className="text-xs font-bold text-gray-600 hover:text-gray-400 transition-colors uppercase tracking-wider"
                    >
                        Admin Portal
                    </button>

                    <button 
                        onClick={onOpenExpertPortal}
                        className="flex items-center gap-2 text-sm font-medium text-gray-400 hover:text-teal-400 transition-colors group"
                    >
                        <div className="p-1.5 rounded-md bg-gray-800 group-hover:bg-teal-900/30 transition-colors">
                            <CheckIcon className="w-4 h-4" />
                        </div>
                        Join as Expert
                    </button>

                    <div className="h-4 w-px bg-gray-800 hidden md:block"></div>

                    <button 
                        onClick={onOpenJobBoard}
                        className="flex items-center gap-2 text-sm font-medium text-gray-400 hover:text-blue-400 transition-colors group"
                    >
                        <div className="p-1.5 rounded-md bg-gray-800 group-hover:bg-blue-900/30 transition-colors">
                            <BriefcaseIcon className="w-4 h-4" />
                        </div>
                        Find Translation Work
                        <span className="relative flex h-2 w-2">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                        </span>
                    </button>
                </div>
            </div>
        </footer>
    );
};
