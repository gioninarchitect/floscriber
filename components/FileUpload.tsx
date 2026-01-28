
import React, { useRef, useState, DragEvent } from 'react';
import { UploadIcon } from './icons/UploadIcon';
import { DocumentTextIcon } from './icons/DocumentTextIcon';

interface FileUploadProps {
    selectedFiles: File[];
    onFileSelect: (files: File[]) => void;
    onTranscribe: () => void;
    isLoading: boolean;
    isRecording: boolean;
}

export const FileUpload: React.FC<FileUploadProps> = ({ selectedFiles, onFileSelect, onTranscribe, isLoading, isRecording }) => {
    const isDisabled = isLoading || isRecording;
    const inputRef = useRef<HTMLInputElement>(null);
    const [isDragging, setIsDragging] = useState(false);

    const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const files = event.target.files;
        if (files) {
            onFileSelect(Array.from(files));
        }
    };

    const handleSelectClick = () => {
        if (!isDisabled) {
            inputRef.current?.click();
        }
    };

    const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        if (!isDisabled) {
            setIsDragging(true);
        }
    };
    
    const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);
    };

    const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault(); // Necessary to allow dropping
        e.stopPropagation();
    };

    const handleDrop = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);
        
        if (isDisabled) return;

        const files = e.dataTransfer.files;
        if (files && files.length > 0) {
            const validFiles = Array.from(files).filter((file: File) => {
                const type = file.type;
                const name = file.name.toLowerCase();
                return type.startsWith('audio/') || 
                       type.startsWith('text/') || 
                       name.endsWith('.md') || 
                       name.endsWith('.markdown') || 
                       name.endsWith('.txt');
            });
            
            if (validFiles.length < files.length) {
                alert("Some files were not supported (only Audio, Text, and Markdown are allowed) and have been ignored.");
            }

            if (validFiles.length > 0) {
                onFileSelect(validFiles);
            }
        }
    };
    
    return (
        <div
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            className={`w-full max-w-sm flex flex-col items-center space-y-3 p-4 sm:p-6 border-2 border-dashed rounded-xl transition-all duration-300
                ${isDisabled ? 'border-gray-700/50' : 'border-gray-600 hover:border-blue-500'}
                ${isDragging ? 'border-blue-500 bg-gray-800/50 scale-105 shadow-lg' : ''}
            `}
        >
            <div className="flex flex-col items-center text-center pointer-events-none mb-2">
                <UploadIcon className={`w-10 h-10 mb-2 transition-colors ${isDragging ? 'text-blue-400' : 'text-gray-500'}`} />
                <p className={`text-base font-semibold transition-colors ${isDragging ? 'text-blue-300' : 'text-gray-400'}`}>
                    {isDragging ? 'Drop to Upload' : 'Drag & drop Audio or Text files'}
                </p>
                <p className="text-gray-500 text-sm mt-1">.mp3, .wav, .txt, .md</p>
            </div>
            
            <input 
                id="audio-upload" 
                ref={inputRef} 
                type="file" 
                accept="audio/*,text/plain,text/markdown,.md,.txt" 
                className="sr-only" 
                onChange={handleInputChange} 
                disabled={isDisabled} 
                multiple 
            />

            <button
                onClick={handleSelectClick}
                disabled={isDisabled}
                className={`w-full max-w-xs py-2 px-4 rounded-lg font-semibold text-white transition-colors
                    ${isDisabled ? 'bg-gray-600 cursor-not-allowed' : 'bg-gray-700'}
                    focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 focus:ring-gray-500`}
            >
                {selectedFiles.length > 0 ? 'Change Selection' : 'Browse Files'}
            </button>
            
            {selectedFiles.length > 0 && (
                <div className="w-full max-w-xs text-center pt-2 space-y-4">
                    <p className="text-sm text-gray-400">
                        {selectedFiles.length} file{selectedFiles.length > 1 ? 's' : ''} selected.
                    </p>
                    <button
                        onClick={onTranscribe}
                        disabled={isDisabled}
                        className="relative group flex items-center justify-center w-full h-14 px-6 text-lg font-bold text-white rounded-full transition-all duration-300 ease-in-out overflow-hidden bg-green-600 hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 focus:ring-green-500"
                    >
                        <span className="absolute left-0 w-full h-full transform scale-x-0 bg-white opacity-20 group-hover:scale-x-100 transition-transform duration-300"></span>
                        <div className="flex items-center space-x-3">
                            <DocumentTextIcon className="w-6 h-6" />
                            <span>{isLoading ? 'Processing...' : `Process ${selectedFiles.length} File${selectedFiles.length > 1 ? 's' : ''}`}</span>
                        </div>
                    </button>
                </div>
            )}
        </div>
    );
};
