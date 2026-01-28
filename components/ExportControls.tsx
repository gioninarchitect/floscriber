
import React, { useState, useEffect } from 'react';
// Note: The 'docx' import has been removed from the top level.
// It will be dynamically imported to prevent it from crashing the app on load.
import { ClipboardIcon } from './icons/ClipboardIcon';
import { DownloadIcon } from './icons/DownloadIcon';
import { generateScriptureDocx, parseMarkdownInline, generateImageForTranscript, convertMarkdownToPlainText } from '../services/geminiService';
import { ScriptureOptions } from '../types';
import { EyeIcon } from './icons/EyeIcon';
import { EyeSlashIcon } from './icons/EyeSlashIcon';


interface ExportControlsProps {
    transcript: string;
    theme: string;
    coverImageData: string | null;
    scriptureOptions?: ScriptureOptions;
    language?: string;
}

const getTimestampedFilename = (extension: string, language?: string) => {
    const now = new Date();
    const date = now.toISOString().split('T')[0];
    const time = now.toTimeString().split(' ')[0].replace(/:/g, '-');
    
    // Sanitize language name for filename
    const langPart = language ? `_${language.replace(/[^a-zA-Z0-9]/g, '')}` : '';
    
    return `FloScriber${langPart}_${date}_${time}.${extension}`;
};

const downloadFile = (filename: string, blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
};


export const ExportControls: React.FC<ExportControlsProps> = ({ transcript, theme, coverImageData, scriptureOptions, language }) => {
    const [copyButtonText, setCopyButtonText] = useState('Copy');
    const [docxButtonText, setDocxButtonText] = useState('DOCX');
    const [pdfButtonText, setPdfButtonText] = useState('PDF');
    const [isDownloadingDocx, setIsDownloadingDocx] = useState(false);
    const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
    
    // Local state to toggle cover image for THIS specific export card
    // Defaults to the global setting passed via props
    const [includeCoverLocally, setIncludeCoverLocally] = useState(scriptureOptions?.includeCoverImage || false);

    // Sync local state if global prop changes (optional, but good for UX if user flips global switch)
    useEffect(() => {
        if (scriptureOptions?.includeCoverImage !== undefined) {
            setIncludeCoverLocally(scriptureOptions.includeCoverImage);
        }
    }, [scriptureOptions?.includeCoverImage]);

    const isScriptureTheme = theme === 'Scripture';
    const hasImageAvailable = !!coverImageData;

    const handleCopyToClipboard = () => {
        navigator.clipboard.writeText(transcript).then(() => {
            setCopyButtonText('Copied!');
            setTimeout(() => setCopyButtonText('Copy'), 2000);
        }).catch(err => {
            console.error('Failed to copy text: ', err);
            setCopyButtonText('Failed');
             setTimeout(() => setCopyButtonText('Copy'), 2000);
        });
    };

    const handleDownloadTxt = () => {
        let plainText = convertMarkdownToPlainText(transcript);
        
        // Add language header to text file
        if (language) {
            plainText = `LANGUAGE: ${language.toUpperCase()}\n------------------------------\n\n${plainText}`;
        }

        const blob = new Blob([plainText], { type: 'text/plain;charset=utf-8' });
        downloadFile(getTimestampedFilename('txt', language), blob);
    };

    const handleDownloadDocx = async () => {
        setIsDownloadingDocx(true);
        // If we need to generate an image or check existing one
        const needsImageGen = isScriptureTheme && includeCoverLocally && !coverImageData;
        setDocxButtonText(needsImageGen ? 'Generating...' : '...');
        
        try {
            if (isScriptureTheme) {
                // Use local toggle state options
                const exportOptions = { 
                    ...scriptureOptions, 
                    includeCoverImage: includeCoverLocally 
                } as ScriptureOptions;

                const blob = await generateScriptureDocx(transcript, coverImageData, exportOptions);
                downloadFile(getTimestampedFilename('docx', language), blob);
            } else {
                // Default theme: simple text export
                const docx = await import('docx');
                const children = [];
                
                // Add Language Header
                if (language) {
                    children.push(new docx.Paragraph({
                        children: [new docx.TextRun({ text: `Language: ${language}`, bold: true, color: "888888" })],
                        spacing: { after: 200 }
                    }));
                }

                transcript.split('\n').forEach(line => {
                    if (line.trim() !== '') {
                        children.push(new docx.Paragraph({
                            children: [new docx.TextRun(line)],
                        }));
                    }
                });

                 const doc = new docx.Document({
                    sections: [{
                        properties: {},
                        children: children,
                    }],
                });
                const blob = await docx.Packer.toBlob(doc);
                downloadFile(getTimestampedFilename('docx', language), blob);
            }
            setDocxButtonText('DOCX');
        } catch (err) {
            console.error('Failed to create .docx file:', err);
            const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
            alert(`Sorry, the .docx export failed. ${errorMessage}`);
            setDocxButtonText('Error');
        } finally {
            setIsDownloadingDocx(false);
            setTimeout(() => setDocxButtonText('DOCX'), 2000);
        }
    };
    
    const handleDownloadPdf = async () => {
        setIsDownloadingPdf(true);
        const needsImageGen = isScriptureTheme && includeCoverLocally && !coverImageData;
        setPdfButtonText(needsImageGen ? 'Generating...' : '...');
        try {
            const { jsPDF } = await import('jspdf');
            
            const doc = new jsPDF({
                orientation: 'p',
                unit: 'pt',
                format: 'a4'
            });

            const margin = 50; 
            const pageWidth = doc.internal.pageSize.getWidth();
            const pageHeight = doc.internal.pageSize.getHeight();
            const contentWidth = pageWidth - (margin * 2);
            let cursorY = margin;

            const checkPageBreak = (heightNeeded: number) => {
                if (cursorY + heightNeeded > pageHeight - margin) {
                    doc.addPage();
                    cursorY = margin;
                }
            };

            // --- 1. COVER PAGE (Based on Local Toggle) ---
            if (isScriptureTheme && includeCoverLocally) {
                let imageBase64 = coverImageData;
                if (!imageBase64) {
                     imageBase64 = await generateImageForTranscript(transcript, scriptureOptions?.imageStyle);
                }
                
                if (imageBase64) {
                    const imgData = 'data:image/jpeg;base64,' + imageBase64;
                    doc.addImage(imgData, 'JPEG', 0, 0, pageWidth, pageHeight, undefined, 'FAST');
                    doc.addPage();
                    cursorY = margin;
                }
            } else if (language) {
                doc.setFontSize(10);
                doc.setTextColor(100, 100, 100);
                doc.text(`Language: ${language}`, margin, cursorY);
                cursorY += 20;
            }
            
            const lines = transcript.split('\n');
            const defaultFontSize = scriptureOptions?.fontSize || 12;
            const lineHeightFactor = scriptureOptions?.lineSpacing || 1.5;
            const lineHeight = defaultFontSize * lineHeightFactor;

            const fontFamilyInput = (scriptureOptions?.fontFamily || 'Times').toLowerCase();
            let pdfFont = 'times';
            if (fontFamilyInput.includes('arial') || fontFamilyInput.includes('helvetica') || fontFamilyInput.includes('sans')) {
                pdfFont = 'helvetica';
            } else if (fontFamilyInput.includes('courier') || fontFamilyInput.includes('mono')) {
                pdfFont = 'courier';
            }

            for (let i = 0; i < lines.length; i++) {
                const line = lines[i];
                const trimmedLine = line.trim();

                if (!trimmedLine) {
                    cursorY += lineHeight;
                    checkPageBreak(0);
                    continue;
                }

                if (isScriptureTheme && trimmedLine.startsWith('# ')) {
                    const fontSize = defaultFontSize + 14; 
                    doc.setFontSize(fontSize);
                    doc.setFont(pdfFont, 'bold');
                    doc.setTextColor(46, 116, 181);

                    const text = trimmedLine.substring(2);
                    const textLines = doc.splitTextToSize(text, contentWidth);
                    
                    checkPageBreak(textLines.length * fontSize * 1.2 + 20);
                    
                    textLines.forEach((l: string) => {
                         const w = doc.getStringUnitWidth(l) * fontSize;
                         const x = (pageWidth - w) / 2;
                         doc.text(l, x, cursorY);
                         cursorY += fontSize * 1.2;
                    });
                    
                    cursorY += 10;
                    doc.setTextColor(0, 0, 0);
                } 
                else if (isScriptureTheme && trimmedLine.startsWith('### ')) {
                    const fontSize = defaultFontSize + 4;
                    doc.setFontSize(fontSize);
                    doc.setFont(pdfFont, 'bolditalic');
                    doc.setTextColor(31, 77, 120);

                    const text = trimmedLine.substring(4);
                    const textLines = doc.splitTextToSize(text, contentWidth);

                    checkPageBreak(textLines.length * fontSize * 1.2 + 10);

                    textLines.forEach((l: string) => {
                        doc.text(l, margin, cursorY);
                        cursorY += fontSize * 1.2;
                    });
                    cursorY += 5;
                    doc.setTextColor(0, 0, 0);
                } 
                else if (isScriptureTheme && trimmedLine.startsWith('> ')) {
                    const fontSize = defaultFontSize;
                    doc.setFontSize(fontSize);
                    doc.setFont(pdfFont, 'italic');
                    doc.setTextColor(85, 85, 85);

                    const text = trimmedLine.substring(2);
                    const indent = 20;
                    
                    const textLines = doc.splitTextToSize(text, contentWidth - indent);
                    const blockHeight = textLines.length * lineHeight;
                    
                    checkPageBreak(blockHeight + 10);

                    doc.setDrawColor(150, 150, 150);
                    doc.setLineWidth(2);
                    doc.line(margin, cursorY - 2, margin, cursorY + blockHeight - lineHeight + 4); 

                    textLines.forEach((l: string) => {
                        doc.text(l, margin + indent, cursorY);
                        cursorY += lineHeight;
                    });
                    
                    cursorY += 10;
                    doc.setTextColor(0, 0, 0);
                }
                else {
                    doc.setFontSize(defaultFontSize);
                    doc.setTextColor(0, 0, 0);
                    
                    const segments = isScriptureTheme ? parseMarkdownInline(trimmedLine) : [{ text: trimmedLine, isBold: false, isItalic: false }];
                    
                    let cursorX = margin;

                    interface StyledWord {
                        text: string;
                        bold: boolean;
                        italic: boolean;
                        width: number;
                    }
                    
                    const styledWords: StyledWord[] = [];
                    
                    segments.forEach(seg => {
                        const fontStyle = seg.isBold && seg.isItalic ? 'bolditalic' : seg.isBold ? 'bold' : seg.isItalic ? 'italic' : 'normal';
                        doc.setFont(pdfFont, fontStyle);
                        
                        const words = seg.text.split(/(\s+)/);
                        words.forEach(w => {
                            if (w.length === 0) return;
                            const wWidth = doc.getStringUnitWidth(w) * defaultFontSize;
                            styledWords.push({
                                text: w,
                                bold: seg.isBold,
                                italic: seg.isItalic,
                                width: wWidth
                            });
                        });
                    });

                    checkPageBreak(lineHeight);

                    for (let j = 0; j < styledWords.length; j++) {
                        const word = styledWords[j];
                        
                        if (cursorX + word.width > pageWidth - margin) {
                            if (/^\s+$/.test(word.text)) {
                                continue;
                            }
                            cursorX = margin;
                            cursorY += lineHeight;
                            checkPageBreak(lineHeight);
                        }

                        const style = word.bold && word.italic ? 'bolditalic' : word.bold ? 'bold' : word.italic ? 'italic' : 'normal';
                        doc.setFont(pdfFont, style);

                        doc.text(word.text, cursorX, cursorY);
                        cursorX += word.width;
                    }

                    cursorY += lineHeight * 1.5;
                }
            }
            
            doc.save(getTimestampedFilename('pdf', language));

        } catch (err) {
            console.error('Failed to create .pdf file:', err);
            const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
            alert(`Sorry, the .pdf export failed. ${errorMessage}`);
            setPdfButtonText('Error');
        } finally {
            setIsDownloadingPdf(false);
            setPdfButtonText('PDF');
        }
    };

    return (
        <div className="flex flex-wrap items-center justify-end gap-2 w-full">
            
            {/* Cover Toggle Button (Only for Scripture Theme with Image) */}
            {isScriptureTheme && hasImageAvailable && (
                <button
                    onClick={() => setIncludeCoverLocally(!includeCoverLocally)}
                    className={`flex-none p-1.5 rounded-md transition-colors duration-200 border focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 focus:ring-gray-500
                        ${includeCoverLocally 
                            ? 'bg-green-600/20 text-green-400 border-green-600/50 hover:bg-green-600/30' 
                            : 'bg-gray-700/50 text-gray-400 border-gray-600 hover:bg-gray-600/50'
                        }`}
                    title={includeCoverLocally ? "Include Cover Image in Download" : "Exclude Cover Image from Download"}
                >
                    {includeCoverLocally ? <EyeIcon className="w-5 h-5" /> : <EyeSlashIcon className="w-5 h-5" />}
                </button>
            )}

             <button
                onClick={handleCopyToClipboard}
                className="flex-1 sm:flex-none flex items-center justify-center space-x-2 px-3 py-1.5 text-sm font-medium text-gray-300 bg-gray-700/50 rounded-md hover:bg-gray-600/50 transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 focus:ring-gray-500 whitespace-nowrap"
                title="Copy to Clipboard"
            >
                <ClipboardIcon className="w-4 h-4" />
                <span>{copyButtonText}</span>
            </button>
            <button
                onClick={handleDownloadTxt}
                className="flex-1 sm:flex-none flex items-center justify-center space-x-2 px-3 py-1.5 text-sm font-medium text-gray-300 bg-gray-700/50 rounded-md hover:bg-gray-600/50 transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 focus:ring-gray-500 whitespace-nowrap"
                title="Download as .txt"
            >
                <DownloadIcon className="w-4 h-4" />
                <span>TXT</span>
            </button>
            <button
                onClick={handleDownloadDocx}
                disabled={isDownloadingDocx}
                className="flex-1 sm:flex-none flex items-center justify-center space-x-2 px-3 py-1.5 text-sm font-medium text-gray-300 bg-gray-700/50 rounded-md hover:bg-gray-600/50 transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 focus:ring-gray-500 whitespace-nowrap"
                title="Download as .docx"
            >
                <DownloadIcon className="w-4 h-4" />
                <span>{docxButtonText}</span>
            </button>
            <button
                onClick={handleDownloadPdf}
                disabled={isDownloadingPdf}
                className="flex-1 sm:flex-none flex items-center justify-center space-x-2 px-3 py-1.5 text-sm font-medium text-gray-300 bg-gray-700/50 rounded-md hover:bg-gray-600/50 transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 focus:ring-gray-500 whitespace-nowrap"
                title="Download as .pdf"
            >
                <DownloadIcon className="w-4 h-4" />
                <span>{pdfButtonText}</span>
            </button>
        </div>
    );
};
