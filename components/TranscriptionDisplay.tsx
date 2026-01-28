
import React, { useRef, useEffect, useState } from 'react';
import { ExportControls } from './ExportControls';
import { ScriptureOptions } from '../types';
import { parseMarkdownInline } from '../services/geminiService';
import { PencilIcon } from './icons/PencilIcon';
import { CheckIcon } from './icons/CheckIcon';

interface TranscriptionDisplayProps {
    liveTranscript: string;
    formattedTranscript: string;
    isRecording: boolean;
    isLoading: boolean;
    theme: string;
    coverImageData: string | null;
    scriptureOptions?: ScriptureOptions;
    onTranscriptChange?: (newText: string) => void;
    language?: string;
}

const Placeholder: React.FC<{ text: string }> = ({ text }) => (
    <div className="flex items-center justify-center h-full text-gray-500 text-center px-4">
        <p>{text}</p>
    </div>
);

const LoadingSpinner: React.FC = () => (
    <div className="flex items-center justify-center h-full" role="status">
        <div className="flex flex-col items-center gap-4">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
            <span className="text-gray-400 animate-pulse">Processing document...</span>
        </div>
    </div>
);

export const TranscriptionDisplay: React.FC<TranscriptionDisplayProps> = ({ 
    liveTranscript, 
    formattedTranscript, 
    isRecording, 
    isLoading, 
    theme, 
    coverImageData, 
    scriptureOptions,
    onTranscriptChange,
    language
}) => {
    const liveTranscriptContainerRef = useRef<HTMLDivElement>(null);
    const [isEditing, setIsEditing] = useState(false);
    const [editText, setEditText] = useState(formattedTranscript);

    // Sync editText if prop changes externally (e.g. new generation), but only if not editing
    useEffect(() => {
        if (!isEditing) {
            setEditText(formattedTranscript);
        }
    }, [formattedTranscript, isEditing]);

    // Robust auto-scroll: Runs whenever the text length changes
    useEffect(() => {
        if (liveTranscriptContainerRef.current) {
            const { scrollHeight, clientHeight } = liveTranscriptContainerRef.current;
            // Only auto-scroll if we are near the bottom or if it's a new recording
            liveTranscriptContainerRef.current.scrollTop = scrollHeight - clientHeight;
        }
    }, [liveTranscript.length, isRecording]);

    const handleSaveEdit = () => {
        if (onTranscriptChange) {
            onTranscriptChange(editText);
        }
        setIsEditing(false);
    };

    const renderFormattedContent = () => {
        if (!formattedTranscript) return null;

        const isScriptureTheme = theme === 'Scripture';
        
        // Apply user-selected styles if in Scripture theme, otherwise defaults
        const containerStyle: React.CSSProperties = isScriptureTheme && scriptureOptions ? {
            fontFamily: scriptureOptions.fontFamily,
            fontSize: `${scriptureOptions.fontSize}pt`,
            lineHeight: scriptureOptions.lineSpacing,
        } : {};

        const lines = formattedTranscript.split('\n');

        return (
            <div style={containerStyle} className="text-gray-200 pb-20">
                {lines.map((line, idx) => {
                    const trimmed = line.trim();
                    if (!trimmed) return <br key={idx} />;

                    // Handle Markdown Headers
                    if (trimmed.startsWith('# ')) {
                        return (
                            <h1 key={idx} style={{ 
                                fontSize: '1.6em', 
                                fontWeight: 'bold', 
                                textAlign: 'center', 
                                marginTop: '0.6em', 
                                marginBottom: '0.6em',
                                color: isScriptureTheme ? 'inherit' : '#93c5fd' // blue-300 default
                            }}>
                                {trimmed.substring(2)}
                            </h1>
                        );
                    }
                    if (trimmed.startsWith('### ')) {
                         return (
                            <h3 key={idx} style={{ 
                                fontSize: '1.2em', 
                                fontWeight: 'bold', 
                                fontStyle: 'italic', 
                                marginTop: '0.5em', 
                                marginBottom: '0.5em',
                                color: isScriptureTheme ? 'inherit' : '#bfdbfe' // blue-200 default
                            }}>
                                {trimmed.substring(4)}
                            </h3>
                        );
                    }
                    if (trimmed.startsWith('> ')) {
                        return (
                            <blockquote key={idx} style={{ 
                                fontStyle: 'italic', 
                                margin: '0.5em 0 1em 2em', 
                                paddingLeft: '1em', 
                                borderLeft: '4px solid #4B5563',
                                color: isScriptureTheme ? 'inherit' : '#9ca3af' // gray-400
                            }}>
                                {trimmed.substring(2)}
                            </blockquote>
                        );
                    }

                    // Standard Paragraphs with Inline Formatting
                    const segments = parseMarkdownInline(line);
                    return (
                        <p key={idx} style={{ marginBottom: '0.8em' }}>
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

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 w-full h-[75vh]">
            
            {/* Live Transcript Column */}
            <div className="bg-gray-800/50 backdrop-blur-sm rounded-xl flex flex-col shadow-lg border border-gray-700 h-full overflow-hidden">
                <div className="p-4 border-b border-gray-700 bg-gray-800/80 sticky top-0 z-10">
                    <h2 className="text-xl font-bold text-blue-300 flex items-center gap-2" id="live-transcript-heading">
                        <span className={`w-3 h-3 rounded-full ${isRecording ? 'bg-red-500 animate-pulse' : 'bg-gray-600'}`}></span>
                        Live Transcript
                    </h2>
                </div>
                
                <div 
                    ref={liveTranscriptContainerRef}
                    className="flex-grow overflow-y-auto p-6 text-gray-300 whitespace-pre-wrap leading-relaxed text-lg scroll-smooth"
                    aria-labelledby="live-transcript-heading"
                    aria-live="polite"
                >
                    {isRecording || liveTranscript ? (
                         <div className="pb-20">
                            {liveTranscript}
                            {isRecording && (
                                <span className="inline-block w-2 h-5 ml-1 align-middle bg-blue-400 animate-pulse"></span>
                            )}
                        </div>
                    ) : (
                        <Placeholder text="Microphone is ready. Click 'Start Recording' to begin..." />
                    )}
                </div>
            </div>

            {/* Formatted Document Column */}
            <div className="bg-gray-800/50 backdrop-blur-sm rounded-xl flex flex-col shadow-lg border border-gray-700 h-full overflow-hidden relative">
                <div className="p-4 border-b border-gray-700 bg-gray-800/80 sticky top-0 z-10 flex justify-between items-center h-[72px]">
                    <div className="flex items-center gap-3">
                         <h2 className="text-xl font-bold text-teal-300" id="formatted-doc-heading">Formatted Document</h2>
                         {formattedTranscript && !isLoading && (
                             <button
                                onClick={isEditing ? handleSaveEdit : () => setIsEditing(true)}
                                className={`p-1.5 rounded-full transition-colors ${isEditing ? 'bg-green-600 hover:bg-green-500 text-white' : 'bg-gray-700 hover:bg-gray-600 text-gray-300'}`}
                                title={isEditing ? "Save Edits" : "Edit Text"}
                             >
                                 {isEditing ? <CheckIcon className="w-4 h-4" /> : <PencilIcon className="w-4 h-4" />}
                             </button>
                         )}
                    </div>

                    {formattedTranscript && !isLoading && !isEditing && (
                        <ExportControls 
                            transcript={formattedTranscript} 
                            theme={theme} 
                            coverImageData={coverImageData} 
                            scriptureOptions={scriptureOptions}
                            language={language}
                        />
                    )}
                </div>
                
                <div 
                    className="flex-grow overflow-y-auto p-6 text-gray-200"
                    aria-labelledby="formatted-doc-heading"
                    aria-live="polite"
                    aria-busy={isLoading}
                >
                    {isLoading ? (
                         <LoadingSpinner />
                    ) : isEditing ? (
                        <textarea
                            value={editText}
                            onChange={(e) => setEditText(e.target.value)}
                            className="w-full h-full bg-gray-900/50 text-gray-200 border border-gray-600 rounded p-4 font-mono text-sm focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-none resize-none"
                            placeholder="Edit transcript markdown here..."
                        />
                    ) : formattedTranscript ? (
                        renderFormattedContent()
                    ) : (
                        <Placeholder text="Your formatted, translated document will appear here automatically when you stop recording." />
                    )}
                </div>
                
                {isEditing && (
                     <div className="absolute bottom-4 right-4 bg-gray-800 border border-gray-600 p-2 rounded-lg shadow-xl text-xs text-gray-400">
                        Editing Mode Active
                    </div>
                )}
            </div>
        </div>
    );
};
