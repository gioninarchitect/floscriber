
import React, { useState } from 'react';
import { ExportControls } from './ExportControls';
import { ScriptureOptions, TranslationResult } from '../types';
import { parseMarkdownInline, generateScriptureDocx } from '../services/geminiService';
import { LANGUAGES } from '../services/geminiService';
import { postJob } from '../services/marketplaceService';
import { SparklesIcon } from './icons/SparklesIcon';
import { PencilIcon } from './icons/PencilIcon';
import { CheckIcon } from './icons/CheckIcon';
import { DownloadIcon } from './icons/DownloadIcon';

interface TurboTranslationGridProps {
    translations: Record<string, TranslationResult>;
    isLoading: boolean;
    progress?: { current: number; total: number };
    theme: string;
    coverImageData: string | null;
    scriptureOptions: ScriptureOptions;
    onGenerate: () => void;
    hasSourceContent: boolean;
    onUpdateTranslation?: (lang: string, newText: string) => void;
    selectedLanguages: string[];
    onToggleLanguage: (lang: string) => void;
    onSelectAll: () => void;
    onDeselectAll: () => void;
}

export const TurboTranslationGrid: React.FC<TurboTranslationGridProps> = ({
    translations,
    isLoading,
    progress,
    theme,
    coverImageData,
    scriptureOptions,
    onGenerate,
    hasSourceContent,
    onUpdateTranslation,
    selectedLanguages,
    onToggleLanguage,
    onSelectAll,
    onDeselectAll
}) => {
    const isScriptureTheme = theme === 'Scripture';
    
    // State to track which card is currently being edited
    // Key = Language Name, Value = Current Draft Text
    const [editingState, setEditingState] = useState<Record<string, string>>({});
    const [isZipping, setIsZipping] = useState(false);

    const handleStartEdit = (lang: string, currentText: string) => {
        setEditingState(prev => ({ ...prev, [lang]: currentText }));
    };

    const handleSaveEdit = (lang: string) => {
        if (onUpdateTranslation && editingState[lang] !== undefined) {
            onUpdateTranslation(lang, editingState[lang]);
        }
        // Remove from editing state to close editor
        const newState = { ...editingState };
        delete newState[lang];
        setEditingState(newState);
    };

    const handleChange = (lang: string, val: string) => {
        setEditingState(prev => ({ ...prev, [lang]: val }));
    };

    // Helper for Zip Download
    const handleDownloadZip = async () => {
        setIsZipping(true);
        try {
            // Dynamically import JSZip
            // @ts-ignore
            const JSZip = (await import('jszip')).default;
            const zip = new JSZip();

            // Iterate through all translations
            for (const [lang, val] of Object.entries(translations)) {
                // Explicitly cast to TranslationResult to avoid 'unknown' inference error
                const result = val as TranslationResult;

                if (!result.text || result.text.startsWith('[Error')) continue;
                
                // Skip if not selected
                if (!selectedLanguages.includes(lang)) continue;

                let blob: Blob;
                if (theme === 'Scripture') {
                    blob = await generateScriptureDocx(result.text, coverImageData, scriptureOptions);
                    zip.file(`FloScriber_${lang}.docx`, blob);
                } else {
                    blob = await generateScriptureDocx(result.text, null, scriptureOptions);
                    zip.file(`FloScriber_${lang}.docx`, blob);
                }
            }

            const content = await zip.generateAsync({ type: "blob" });
            
            // Download the Zip
            const url = URL.createObjectURL(content);
            const a = document.createElement('a');
            const now = new Date();
            const date = now.toISOString().split('T')[0];
            a.href = url;
            a.download = `FloScriber_Bundle_${date}.zip`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);

        } catch (error) {
            console.error("Zip generation failed:", error);
            alert("Failed to create ZIP bundle. Please try individual downloads.");
        } finally {
            setIsZipping(false);
        }
    };

    const handleRequestReview = (lang: string, text: string) => {
        postJob(lang, text);
        alert(`Request sent! Freelancers in the Expert Portal can now bid to proofread this ${lang} document.`);
    };

    // Helper to render formatted text with professional styling consistent with TranscriptionDisplay
    const renderFormattedText = (text: string) => {
        if (!text) return null;
        
        const containerStyle: React.CSSProperties = isScriptureTheme ? {
            fontFamily: scriptureOptions.fontFamily,
            fontSize: `${Math.max(10, scriptureOptions.fontSize - 2)}pt`, // Slightly smaller for cards
            lineHeight: scriptureOptions.lineSpacing,
        } : { fontSize: '0.9rem' };

        const lines = text.split('\n');

        return (
            <div style={containerStyle} className="text-gray-200">
                {lines.map((line, idx) => {
                    const trimmed = line.trim();
                    if (!trimmed) return <br key={idx} />;

                    if (trimmed.startsWith('# ')) {
                        return (
                             <h1 key={idx} style={{ 
                                fontSize: '1.4em', 
                                fontWeight: 'bold', 
                                textAlign: 'center', 
                                marginTop: '0.5em', 
                                marginBottom: '0.5em',
                                color: isScriptureTheme ? 'inherit' : '#93c5fd'
                            }}>
                                {trimmed.substring(2)}
                            </h1>
                        );
                    }
                    if (trimmed.startsWith('### ')) {
                         return (
                            <h3 key={idx} style={{ 
                                fontSize: '1.1em', 
                                fontWeight: 'bold', 
                                fontStyle: 'italic', 
                                marginTop: '0.4em', 
                                marginBottom: '0.4em',
                                color: isScriptureTheme ? 'inherit' : '#bfdbfe'
                            }}>
                                {trimmed.substring(4)}
                            </h3>
                        );
                    }
                    if (trimmed.startsWith('> ')) {
                        return (
                            <blockquote key={idx} style={{ 
                                fontStyle: 'italic', 
                                margin: '0.4em 0 0.8em 1em', 
                                paddingLeft: '0.8em', 
                                borderLeft: '3px solid #4B5563',
                                color: isScriptureTheme ? 'inherit' : '#9ca3af'
                            }}>
                                {trimmed.substring(2)}
                            </blockquote>
                        );
                    }

                    const segments = parseMarkdownInline(line);
                    return (
                        <p key={idx} className="mb-2">
                            {segments.map((seg, i) => (
                                <span key={i} style={{ 
                                    fontWeight: seg.isBold ? 'bold' : 'normal', 
                                    fontStyle: seg.isItalic ? 'italic' : 'normal'
                                }}>
                                    {seg.text}
                                </span>
                            ))}
                        </p>
                    );
                })}
            </div>
        );
    };

    const getConfidenceBadge = (score: number) => {
        if (score >= 8) {
            return {
                style: 'bg-green-500/10 text-green-400 border-green-500/20',
                dot: 'bg-green-400',
                label: 'High'
            };
        }
        if (score >= 6) {
            return {
                style: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
                dot: 'bg-yellow-400',
                label: 'Medium'
            };
        }
        return {
            style: 'bg-red-500/10 text-red-400 border-red-500/20',
            dot: 'bg-red-400',
            label: 'Low'
        };
    };

    // Calculate effective translations: only count those that are selected AND present in the map
    const activeTranslationsCount = Object.keys(translations).filter(lang => selectedLanguages.includes(lang)).length;
    const hasTranslations = activeTranslationsCount > 0;

    return (
        <div className="w-full mt-8 animate-in fade-in duration-500">
            
            {/* Header Area */}
            <div className="flex flex-col md:flex-row items-center justify-between mb-6 gap-4">
                <div className="flex items-center gap-3 self-start">
                    <div className="bg-gradient-to-r from-purple-600 to-pink-600 p-2 rounded-lg shadow-lg shadow-purple-900/50">
                         <SparklesIcon className="w-6 h-6 text-white" />
                    </div>
                    <div>
                         <h2 className="text-2xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-pink-300">
                            Turbo Mode
                        </h2>
                        <p className="text-gray-400 text-sm">Target specific South African languages.</p>
                    </div>
                </div>
                
                <div className="flex gap-3 self-end md:self-auto">
                    {/* Download ZIP Button */}
                    {hasTranslations && !isLoading && (
                        <button
                            onClick={handleDownloadZip}
                            disabled={isZipping}
                            className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white font-bold rounded-full transition-all border border-gray-600 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                            title="Download selected translations as DOCX files in a ZIP archive"
                        >
                            <DownloadIcon className="w-5 h-5 text-teal-400" />
                            {isZipping ? 'Bundling...' : 'Download Bundle (ZIP)'}
                        </button>
                    )}

                    {hasSourceContent && !isLoading && (
                        <button
                            onClick={onGenerate}
                            className="px-6 py-2 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white font-bold rounded-full transition-all shadow-lg hover:shadow-purple-500/25 flex items-center gap-2 transform hover:-translate-y-0.5"
                        >
                            <SparklesIcon className="w-5 h-5" />
                            {hasTranslations ? `Regenerate Selected (${selectedLanguages.length})` : `Generate Selected (${selectedLanguages.length})`}
                        </button>
                    )}
                </div>
            </div>

            {/* Language Selection Bar */}
            <div className="mb-8 p-4 bg-gray-800/50 rounded-xl border border-gray-700">
                <div className="flex justify-between items-center mb-3">
                    <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Select Target Languages</h4>
                    <div className="flex gap-2">
                        <button onClick={onSelectAll} className="text-xs text-blue-400 hover:text-blue-300 transition-colors">Select All</button>
                        <span className="text-gray-600">|</span>
                        <button onClick={onDeselectAll} className="text-xs text-gray-500 hover:text-gray-400 transition-colors">Deselect All</button>
                    </div>
                </div>
                <div className="flex flex-wrap gap-2">
                    {LANGUAGES.filter(l => l !== 'Auto-Detect').map(lang => (
                        <button
                            key={lang}
                            onClick={() => onToggleLanguage(lang)}
                            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all border ${
                                selectedLanguages.includes(lang)
                                ? 'bg-purple-600 text-white border-purple-500 shadow-md shadow-purple-900/20'
                                : 'bg-gray-800 text-gray-400 border-gray-700 hover:bg-gray-700 hover:text-gray-300'
                            }`}
                        >
                            {lang}
                        </button>
                    ))}
                </div>
            </div>

            {isLoading && (
                <div className="w-full bg-gray-800 rounded-xl p-8 text-center border border-gray-700 mb-8">
                    <div className="flex flex-col items-center justify-center">
                        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-purple-500 mb-4"></div>
                        <h3 className="text-xl font-bold text-white mb-2">Translating...</h3>
                        {progress && (
                            <div className="w-full max-w-md">
                                <div className="flex justify-between text-xs text-gray-400 mb-1">
                                    <span>Progress</span>
                                    <span>{Math.round((progress.current / progress.total) * 100)}%</span>
                                </div>
                                <div className="w-full bg-gray-700 rounded-full h-2.5">
                                    <div 
                                        className="bg-purple-600 h-2.5 rounded-full transition-all duration-300" 
                                        style={{ width: `${(progress.current / progress.total) * 100}%` }}
                                    ></div>
                                </div>
                                <p className="text-gray-500 text-sm mt-2">{progress.current} of {progress.total} languages processed</p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {selectedLanguages.map((lang) => {
                    const result = translations[lang];
                    const text = result?.text;
                    const confidence = result?.confidence || 0;
                    const isEditing = editingState[lang] !== undefined;
                    const badge = getConfidenceBadge(confidence);

                    return (
                        <div key={lang} className="bg-gray-800/80 rounded-xl border border-gray-700 shadow-lg hover:border-gray-600 transition-colors overflow-hidden flex flex-col h-[520px] min-w-[300px] relative group">
                            
                            {/* Card Header */}
                            <div className="bg-gray-900/95 backdrop-blur-sm p-3 border-b border-gray-700 flex justify-between items-center sticky top-0 z-10">
                                <div className="flex items-center gap-2 overflow-hidden">
                                     <h3 className="font-bold text-purple-300 truncate" title={lang}>{lang}</h3>
                                     
                                     {text && !text.startsWith('[Error') && confidence > 0 && (
                                         <div className={`flex items-center gap-1.5 px-2 py-1 rounded-full border text-[10px] font-medium flex-shrink-0 ${badge.style}`} title={`AI Confidence: ${confidence}/10`}>
                                             <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`}></span>
                                             {confidence}/10
                                         </div>
                                     )}
                                </div>

                                <div className="flex items-center">
                                    {text && !text.startsWith('[Error') && !isEditing && (
                                        <>
                                            <button 
                                                onClick={() => handleRequestReview(lang, text)}
                                                className="p-1.5 rounded-md hover:bg-gray-700 text-gray-400 hover:text-teal-400 transition-colors mr-1"
                                                title="Request Human Review (Send to Marketplace)"
                                            >
                                                <CheckIcon className="w-4 h-4" />
                                            </button>
                                            <button 
                                                onClick={() => handleStartEdit(lang, text)}
                                                className="p-1.5 rounded-md hover:bg-gray-700 text-gray-400 hover:text-white transition-colors"
                                                title="Edit Translation"
                                            >
                                                <PencilIcon className="w-4 h-4" />
                                            </button>
                                        </>
                                     )}
                                     {isEditing && (
                                         <button 
                                            onClick={() => handleSaveEdit(lang)}
                                            className="p-1.5 rounded-md hover:bg-gray-700 text-green-500 hover:text-green-400 transition-colors"
                                            title="Save Changes"
                                         >
                                             <CheckIcon className="w-4 h-4" />
                                         </button>
                                     )}
                                </div>
                            </div>
                            
                            {/* Card Body */}
                            <div className="flex-grow p-4 overflow-y-auto bg-gray-900/30 relative scrollbar-thin scrollbar-thumb-gray-700 scrollbar-track-transparent">
                                {isEditing ? (
                                    <textarea
                                        value={editingState[lang]}
                                        onChange={(e) => handleChange(lang, e.target.value)}
                                        className="w-full h-full bg-gray-900/50 text-gray-200 border border-gray-600 rounded p-2 font-mono text-sm focus:ring-2 focus:ring-purple-500 outline-none resize-none"
                                        autoFocus
                                    />
                                ) : text ? (
                                    renderFormattedText(text)
                                ) : (
                                    <div className="h-full flex flex-col items-center justify-center text-gray-600 text-sm italic gap-2">
                                        <div className="w-8 h-8 rounded-full border-2 border-gray-700 border-dashed animate-spin-slow"></div>
                                        <span>Ready to generate</span>
                                    </div>
                                )}
                            </div>

                            {/* Card Footer */}
                            {!isEditing && text && !text.startsWith('[Error') && (
                                <div className="bg-gray-900/90 backdrop-blur-md p-3 border-t border-gray-700">
                                    <ExportControls 
                                        transcript={text}
                                        theme={theme}
                                        coverImageData={coverImageData}
                                        scriptureOptions={scriptureOptions}
                                        language={lang}
                                    />
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
};
