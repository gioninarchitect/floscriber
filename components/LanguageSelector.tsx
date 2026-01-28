
import React from 'react';
import { LANGUAGES } from '../services/geminiService';
import { MicIcon } from './icons/MicIcon';

interface LanguageSelectorProps {
    inputLanguage: string;
    onInputLanguageChange: (language: string) => void;
    outputLanguage: string;
    onOutputLanguageChange: (language: string) => void;
    disabled: boolean;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({ 
    inputLanguage, 
    onInputLanguageChange, 
    outputLanguage, 
    onOutputLanguageChange, 
    disabled 
}) => {
    // Filter out 'Auto-Detect' for output, as we must translate TO a specific language
    const outputOptions = LANGUAGES.filter(l => l !== 'Auto-Detect');

    return (
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full max-w-lg md:w-auto">
            {/* Input Language (Source) */}
            <div className="flex items-center space-x-2 w-full md:w-auto">
                <label htmlFor="input-language-select" className="text-gray-400 font-medium text-sm whitespace-nowrap">
                    Input:
                </label>
                <select
                    id="input-language-select"
                    value={inputLanguage}
                    onChange={(e) => onInputLanguageChange(e.target.value)}
                    disabled={disabled}
                    className="bg-gray-700 border border-gray-600 text-white text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5 transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed min-w-[130px]"
                >
                    {LANGUAGES.map(lang => (
                        <option key={`in-${lang}`} value={lang}>{lang}</option>
                    ))}
                </select>
            </div>

            <div className="hidden sm:block text-gray-500">→</div>

            {/* Output Language (Target) */}
            <div className="flex items-center space-x-2 w-full md:w-auto">
                <label htmlFor="output-language-select" className="text-gray-400 font-medium text-sm whitespace-nowrap">
                    Output:
                </label>
                <select
                    id="output-language-select"
                    value={outputLanguage}
                    onChange={(e) => onOutputLanguageChange(e.target.value)}
                    disabled={disabled}
                    className="bg-gray-700 border border-gray-600 text-white text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5 transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed min-w-[130px]"
                >
                    {outputOptions.map(lang => (
                        <option key={`out-${lang}`} value={lang}>{lang}</option>
                    ))}
                </select>
            </div>
        </div>
    );
};
