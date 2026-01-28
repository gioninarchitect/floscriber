
import React, { useEffect } from 'react';
import { XMarkIcon } from './icons/XMarkIcon';
import { SparklesIcon } from './icons/SparklesIcon';

interface CoverImageModalProps {
    isOpen: boolean;
    onClose: () => void;
    imageData: string | null;
    onRegenerate: () => void;
    isGenerating: boolean;
    imageStyle: string;
    includeCoverImage: boolean;
    onToggleInclude: (value: boolean) => void;
}

export const CoverImageModal: React.FC<CoverImageModalProps> = ({
    isOpen,
    onClose,
    imageData,
    onRegenerate,
    isGenerating,
    imageStyle,
    includeCoverImage,
    onToggleInclude
}) => {
    
    // Close on Escape key
    useEffect(() => {
        const handleEsc = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        if (isOpen) {
            window.addEventListener('keydown', handleEsc);
        }
        return () => window.removeEventListener('keydown', handleEsc);
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-gray-800 rounded-xl shadow-2xl max-w-2xl w-full flex flex-col overflow-hidden border border-gray-700 max-h-[90vh]">
                {/* Header */}
                <div className="flex items-center justify-between p-4 border-b border-gray-700">
                    <h3 className="text-lg font-bold text-white flex items-center gap-2">
                        <SparklesIcon className="w-5 h-5 text-yellow-300" />
                        Cover Image Preview
                    </h3>
                    <button 
                        onClick={onClose}
                        className="text-gray-400 hover:text-white transition-colors"
                        aria-label="Close modal"
                    >
                        <XMarkIcon className="w-6 h-6" />
                    </button>
                </div>

                {/* Body */}
                <div className="flex-grow p-6 overflow-y-auto flex flex-col items-center justify-center bg-gray-900/50">
                    <div className="w-full max-w-md aspect-[3/4] bg-gray-900 rounded-lg border border-gray-700 shadow-xl overflow-hidden relative">
                         {imageData ? (
                            <>
                                <img 
                                    src={`data:image/jpeg;base64,${imageData}`} 
                                    alt="Generated Cover" 
                                    className={`w-full h-full object-cover transition-opacity duration-300 ${includeCoverImage ? 'opacity-100' : 'opacity-40 grayscale'}`}
                                />
                                {isGenerating && (
                                    <div className="absolute inset-0 bg-black/60 flex items-center justify-center z-10">
                                        <div className="flex flex-col items-center">
                                            <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-white mb-2"></div>
                                            <span className="text-white font-medium">Generating...</span>
                                        </div>
                                    </div>
                                )}
                            </>
                        ) : (
                             <div className="w-full h-full flex items-center justify-center text-gray-500">
                                {isGenerating ? (
                                     <div className="flex flex-col items-center">
                                         <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-gray-500 mb-2"></div>
                                         <p>Generating...</p>
                                    </div>
                                ) : (
                                    <p>No image generated yet.</p>
                                )}
                            </div>
                        )}
                        
                        {/* Status Badge */}
                        {!isGenerating && imageData && (
                            <div className={`absolute top-4 right-4 px-3 py-1 rounded-full text-xs font-bold shadow-lg ${includeCoverImage ? 'bg-green-600 text-white' : 'bg-red-600/80 text-white'}`}>
                                {includeCoverImage ? 'Included' : 'Excluded'}
                            </div>
                        )}
                    </div>
                </div>

                {/* Footer Controls */}
                <div className="p-4 border-t border-gray-700 bg-gray-800 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-3 w-full sm:w-auto">
                         <label className="flex items-center gap-2 cursor-pointer select-none group">
                            <input 
                                type="checkbox" 
                                checked={includeCoverImage}
                                onChange={(e) => onToggleInclude(e.target.checked)}
                                className="w-5 h-5 rounded bg-gray-700 border-gray-600 text-blue-600 focus:ring-blue-600 focus:ring-offset-gray-800"
                            />
                            <span className="text-gray-300 group-hover:text-white transition-colors">Include in Page 1</span>
                        </label>
                    </div>

                    <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
                        <div className="text-xs text-gray-500 hidden sm:block">
                            Style: <span className="text-gray-300">{imageStyle}</span>
                        </div>
                        <button
                            onClick={onRegenerate}
                            disabled={isGenerating}
                            className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-gray-900"
                        >
                            {isGenerating ? 'Generating...' : 'Regenerate'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};
