
import React, { useMemo, useState } from 'react';
import { ScriptureOptions } from '../types';
import { SparklesIcon } from './icons/SparklesIcon';
import { EyeIcon } from './icons/EyeIcon';
import { parseMarkdownInline, MarkdownSegment, IMAGE_STYLES } from '../services/geminiService';
import { CoverImageModal } from './CoverImageModal';

interface ScriptureThemeOptionsProps {
    options: ScriptureOptions;
    onOptionsChange: (options: ScriptureOptions) => void;
    disabled: boolean;
    transcript?: string;
    coverImageData?: string | null;
    onRegenerateImage?: () => void;
    isGeneratingImage?: boolean;
}

const FONT_FAMILIES = [
    'Times New Roman',
    'Georgia',
    'Garamond',
    'Arial',
    'Calibri',
    'Helvetica'
];

export const ScriptureThemeOptions: React.FC<ScriptureThemeOptionsProps> = ({ 
    options, 
    onOptionsChange, 
    disabled, 
    transcript, 
    coverImageData, 
    onRegenerateImage,
    isGeneratingImage = false
}) => {
    
    const [isModalOpen, setIsModalOpen] = useState(false);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value, type } = e.target;
        onOptionsChange({
            ...options,
            [name]: type === 'number' ? parseFloat(value) : value
        });
    };
    
    const handleToggleInclude = (value: boolean) => {
        onOptionsChange({
            ...options,
            includeCoverImage: value
        });
    };

    // Helper to subdivide a segment based on regex matches for additional highlighting
    const applyHighlighting = (segments: MarkdownSegment[], words: string, type: 'bold' | 'italic'): MarkdownSegment[] => {
        if (!words.trim()) return segments;
        
        const terms = words.split(',').map(s => s.trim()).filter(s => s.length > 0);
        if (terms.length === 0) return segments;

        // Create a single regex for all terms, ensuring word boundaries are respected
        const pattern = terms.map(term => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
        const regex = new RegExp(`\\b(${pattern})\\b`, 'gi');

        const newSegments: MarkdownSegment[] = [];

        segments.forEach(segment => {
            // If already formatted with this type (from existing markdown), keep it
            if ((type === 'bold' && segment.isBold) || (type === 'italic' && segment.isItalic)) {
                newSegments.push(segment);
                return;
            }

            const text = segment.text;
            let lastIndex = 0;
            let match;
            
            // Loop through matches in this specific text segment
            while ((match = regex.exec(text)) !== null) {
                // Text before match
                if (match.index > lastIndex) {
                    newSegments.push({
                        text: text.substring(lastIndex, match.index),
                        isBold: segment.isBold,
                        isItalic: segment.isItalic
                    });
                }
                
                // The match itself
                newSegments.push({
                    text: match[0],
                    isBold: type === 'bold' ? true : segment.isBold,
                    isItalic: type === 'italic' ? true : segment.isItalic
                });
                
                lastIndex = regex.lastIndex;
            }
            
            // Remaining text after last match
            if (lastIndex < text.length) {
                newSegments.push({
                    text: text.substring(lastIndex),
                    isBold: segment.isBold,
                    isItalic: segment.isItalic
                });
            }
        });

        return newSegments;
    };

    const parseReference = (refText: string) => {
        // Regex attempts to capture:
        // Group 1: Book (e.g., "1 John", "Song of Solomon", "Genesis")
        // Group 2: Chapter
        // Group 3: Verse (optional)
        const regex = /^((?:[1-3]\s)?[A-Za-z\s]+?)\s+(\d+)(?:[:.](\d+(?:[–-]\d+)?))?.*$/;
        const match = refText.match(regex);
        if (match) {
            return {
                book: match[1].trim(),
                chapter: match[2],
                verse: match[3] || ''
            };
        }
        return null;
    };

    // Calculate preview data based on current options and transcript
    const previewData = useMemo(() => {
        let titleText = "";
        let referenceText = "";
        let bodySegments: MarkdownSegment[] = [];
        let isUsingRealTranscript = false;

        if (transcript && transcript.trim().length > 0) {
            isUsingRealTranscript = true;
            
            // 1. Extract Title (# Title)
            const h1Match = transcript.match(/^#\s+(.+)$/m);
            if (h1Match) {
                titleText = h1Match[1];
            }

            // 2. Extract and Reformat Reference (### Ref)
            const refMatch = transcript.match(/^###\s+(.+)$/m);
            if (refMatch) {
                const rawRef = refMatch[1].trim();
                const parts = parseReference(rawRef);
                
                if (parts) {
                    // Fill the user's template with the parsed components
                    referenceText = options.scriptureFormat
                        .replace('{book}', parts.book)
                        .replace('{chapter}', parts.chapter)
                        .replace('{verse}', parts.verse)
                        // Clean up trailing separators if verse is missing but template has it
                        .replace(/:$/, '') 
                        .trim();
                } else {
                    // Fallback if we can't parse components
                    referenceText = rawRef;
                }
            }

            // 3. Extract Body Text
            const lines = transcript.split('\n');
            const contentLines = lines.filter(line => {
                const trimmed = line.trim();
                // Ignore headers we've already handled
                return trimmed.length > 0 && !trimmed.startsWith('#');
            });

            if (contentLines.length > 0) {
                // Take a sample chunk
                let rawBody = contentLines.join(' ').substring(0, 350);
                if (contentLines.join(' ').length > 350) rawBody += "...";
                
                // Parse existing Markdown
                let segments = parseMarkdownInline(rawBody);
                
                // Apply "Words to Bold" highlighting
                segments = applyHighlighting(segments, options.boldWords, 'bold');
                
                // Apply "Words to Italicize" highlighting
                segments = applyHighlighting(segments, options.italicWords, 'italic');
                
                bodySegments = segments;
            } else {
                 bodySegments = [{ text: "(No body text found in transcript)", isBold: false, isItalic: false }];
            }
        } 

        return { titleText, referenceText, bodySegments, isUsingRealTranscript };

    }, [options, transcript]);

    const renderSegments = (segments: MarkdownSegment[]) => (
        segments.map((node, i) => (
            <span 
                key={i}
                className={`
                    ${node.isBold ? 'font-bold' : ''} 
                    ${node.isItalic ? 'italic' : ''}
                    transition-all duration-300
                `}
                style={{
                    color: node.isBold && node.isItalic ? '#fca5a5' : // red-300 for both
                           node.isBold ? 'white' : 
                           node.isItalic ? '#fef08a' : // yellow-200
                           'inherit'
                }}
            >
                {node.text}
            </span>
        ))
    );

    // Apply markdown parsing to reference text as well (e.g. if user template has **{book}**)
    const referenceSegments = useMemo(() => {
        if (!previewData.referenceText) return [];
        return parseMarkdownInline(previewData.referenceText);
    }, [previewData.referenceText]);

    return (
        <div className="bg-gray-800/50 backdrop-blur-sm rounded-xl p-4 sm:p-6 shadow-lg border border-gray-700">
            <CoverImageModal 
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                imageData={coverImageData || null}
                onRegenerate={() => onRegenerateImage?.()}
                isGenerating={isGeneratingImage}
                imageStyle={options.imageStyle}
                includeCoverImage={options.includeCoverImage}
                onToggleInclude={handleToggleInclude}
            />

            <div className="flex items-center gap-3 mb-4">
                 <SparklesIcon className="w-6 h-6 text-yellow-300" />
                 <h3 className="text-lg font-bold text-yellow-300">Advanced Formatting Options</h3>
            </div>
           
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
                <div className="space-y-1">
                    <label htmlFor="boldWords" className="text-sm font-medium text-gray-300">Words to Bold</label>
                    <input
                        type="text"
                        id="boldWords"
                        name="boldWords"
                        value={options.boldWords}
                        onChange={handleChange}
                        disabled={disabled}
                        placeholder="e.g., God, faith"
                        className="bg-gray-700 border border-gray-600 text-white text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5"
                    />
                </div>
                <div className="space-y-1">
                    <label htmlFor="italicWords" className="text-sm font-medium text-gray-300">Words to Italicize</label>
                    <input
                        type="text"
                        id="italicWords"
                        name="italicWords"
                        value={options.italicWords}
                        onChange={handleChange}
                        disabled={disabled}
                        placeholder="e.g., Amen"
                        className="bg-gray-700 border border-gray-600 text-white text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5"
                    />
                </div>
                 <div className="space-y-1">
                    <label htmlFor="scriptureFormat" className="text-sm font-medium text-gray-300">Reference Format</label>
                    <input
                        type="text"
                        id="scriptureFormat"
                        name="scriptureFormat"
                        value={options.scriptureFormat}
                        onChange={handleChange}
                        disabled={disabled}
                        className="bg-gray-700 border border-gray-600 text-white text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5 font-mono"
                    />
                </div>
                 <div className="space-y-1">
                    <label htmlFor="fontFamily" className="text-sm font-medium text-gray-300">Font Family</label>
                    <select
                        id="fontFamily"
                        name="fontFamily"
                        value={options.fontFamily || 'Times New Roman'}
                        onChange={handleChange}
                        disabled={disabled}
                        className="bg-gray-700 border border-gray-600 text-white text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5"
                    >
                        {FONT_FAMILIES.map(font => <option key={font} value={font}>{font}</option>)}
                    </select>
                </div>
                <div className="space-y-1">
                    <label htmlFor="fontSize" className="text-sm font-medium text-gray-300">Font Size (pt)</label>
                    <input
                        type="number"
                        id="fontSize"
                        name="fontSize"
                        value={options.fontSize || 12}
                        onChange={handleChange}
                        disabled={disabled}
                        min="8"
                        max="72"
                        className="bg-gray-700 border border-gray-600 text-white text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5"
                    />
                </div>
                <div className="space-y-1">
                    <label htmlFor="lineSpacing" className="text-sm font-medium text-gray-300">Line Spacing</label>
                    <input
                        type="number"
                        id="lineSpacing"
                        name="lineSpacing"
                        value={options.lineSpacing || 1.5}
                        onChange={handleChange}
                        disabled={disabled}
                        min="1"
                        max="3"
                        step="0.1"
                        className="bg-gray-700 border border-gray-600 text-white text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5"
                    />
                </div>
                 <div className="space-y-1">
                    <label htmlFor="imageStyle" className="text-sm font-medium text-gray-300">Cover Image Style</label>
                    <div className="flex gap-2">
                        <select
                            id="imageStyle"
                            name="imageStyle"
                            value={options.imageStyle || 'Nature'}
                            onChange={handleChange}
                            disabled={disabled}
                            className="bg-gray-700 border border-gray-600 text-white text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5 flex-grow"
                        >
                            {Object.keys(IMAGE_STYLES).map(style => <option key={style} value={style}>{style}</option>)}
                        </select>
                    </div>
                </div>
                <div className="space-y-1 flex items-end">
                     <label className="flex items-center gap-3 cursor-pointer select-none group w-full bg-gray-700 border border-gray-600 rounded-lg p-2.5 hover:bg-gray-600 transition-colors">
                        <input 
                            type="checkbox" 
                            checked={options.includeCoverImage}
                            onChange={(e) => handleToggleInclude(e.target.checked)}
                            disabled={disabled}
                            className="w-5 h-5 rounded bg-gray-600 border-gray-500 text-blue-600 focus:ring-blue-600"
                        />
                        <span className="text-sm font-medium text-gray-200 group-hover:text-white">Include Cover in Export</span>
                    </label>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-4 border-t border-gray-700/50">
                {/* Text Preview */}
                <div className="lg:col-span-2">
                    <div className="flex items-center gap-2 mb-3 text-gray-400">
                        <EyeIcon className="w-4 h-4" />
                        <span className="text-xs font-bold uppercase tracking-wider">Live Text Preview</span>
                    </div>
                    
                    <div className="bg-gray-900 rounded-lg p-6 border border-gray-700 shadow-inner overflow-hidden min-h-[250px] flex flex-col justify-center">
                        {previewData.isUsingRealTranscript ? (
                            <div style={{ fontFamily: options.fontFamily || 'Times New Roman' }}>
                                {previewData.titleText && (
                                    <h1 
                                        className="text-center font-bold text-blue-200 mb-2"
                                        style={{ fontSize: `${(options.fontSize || 12) * 1.5}px` }}
                                    >
                                        {previewData.titleText}
                                    </h1>
                                )}
                                {previewData.referenceText && (
                                    <h3 
                                        className="font-bold text-blue-100 mb-4"
                                        style={{ fontSize: `${(options.fontSize || 12) * 1.2}px` }}
                                    >
                                        {renderSegments(referenceSegments)}
                                    </h3>
                                )}
                                <p 
                                    className="text-gray-300"
                                    style={{ 
                                        fontSize: `${options.fontSize || 12}px`,
                                        lineHeight: options.lineSpacing || 1.5
                                     }}
                                >
                                    {renderSegments(previewData.bodySegments)}
                                </p>
                            </div>
                        ) : (
                            <div className="text-center text-gray-500 text-sm py-4">
                                <p className="mb-2 font-medium">Waiting for content...</p>
                                <p className="text-xs opacity-70 max-w-md mx-auto">
                                    Upload a file or start recording. Once a transcript is available, this preview will 
                                    update in real-time.
                                </p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Cover Image Preview */}
                <div className="lg:col-span-1">
                     <div className="flex items-center justify-between mb-3 text-gray-400">
                        <div className="flex items-center gap-2">
                            <EyeIcon className="w-4 h-4" />
                            <span className="text-xs font-bold uppercase tracking-wider">Cover Image</span>
                        </div>
                    </div>
                    
                    {/* Clickable Container triggering Modal */}
                    <div 
                        onClick={() => setIsModalOpen(true)}
                        className="bg-gray-900 rounded-lg border border-gray-700 shadow-inner overflow-hidden aspect-[3/4] flex items-center justify-center relative cursor-pointer hover:border-blue-500/50 transition-colors group mb-3"
                    >
                         {/* Hover Overlay */}
                         <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors z-10 flex items-center justify-center">
                         </div>

                        {coverImageData ? (
                            <>
                                <img 
                                    src={`data:image/jpeg;base64,${coverImageData}`} 
                                    alt="Generated Cover" 
                                    className={`w-full h-full object-cover ${options.includeCoverImage ? '' : 'opacity-40 grayscale'}`}
                                />
                                {isGeneratingImage && (
                                    <div className="absolute inset-0 bg-black/60 flex items-center justify-center z-20">
                                        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-white"></div>
                                    </div>
                                )}
                            </>
                        ) : (
                            <div className="text-center text-gray-500 text-sm p-4 z-0">
                                {isGeneratingImage ? (
                                    <div className="flex flex-col items-center">
                                         <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-gray-500 mb-2"></div>
                                         <p>Generating...</p>
                                    </div>
                                ) : (
                                    <>
                                        <p className="mb-2 font-medium">No Image</p>
                                        <p className="text-xs opacity-70">
                                            A cover image will be generated automatically. Click here to manage options.
                                        </p>
                                    </>
                                )}
                            </div>
                        )}
                        
                        {/* Status Badge (Small) */}
                        {!isGeneratingImage && coverImageData && (
                             <div className={`absolute bottom-2 right-2 px-1.5 py-0.5 rounded text-[10px] font-bold z-20 shadow-sm ${options.includeCoverImage ? 'bg-green-600/90 text-white' : 'bg-red-600/90 text-white'}`}>
                                {options.includeCoverImage ? 'ON' : 'OFF'}
                            </div>
                        )}
                    </div>
                    
                    <button
                        onClick={() => setIsModalOpen(true)}
                        className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-blue-700 hover:bg-blue-600 text-white text-sm font-bold rounded-lg transition-colors border border-blue-600 shadow-sm"
                    >
                        <EyeIcon className="w-4 h-4" />
                        Preview & Edit Cover
                    </button>
                </div>
            </div>
        </div>
    );
};
