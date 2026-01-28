
import { GoogleGenAI, Type } from '@google/genai';
import { ScriptureOptions, TranslationResult } from '../types';

export const LANGUAGES = [
    'Auto-Detect',
    'Afrikaans',
    'English',
    'Ndebele (isiNdebele)',
    'Pedi (Sepedi)',
    'Sotho (Sesotho)',
    'Swati (SiSwati)',
    'Tsonga (Xitsonga)',
    'Tswana (Setswana)',
    'Venda (Tshivenda)',
    'Xhosa (isiXhosa)',
    'Zulu (isiZulu)'
];

const LINGUIST_ROLES: Record<string, string> = {
    'Afrikaans': 'You are a distinguished Afrikaans linguist and writer, deeply well-read in classic and modern Afrikaans literature. Your goal is to produce a translation that flows naturally to a native speaker while maintaining the exact meaning of the original.',
    'English': 'You are an expert English editor and linguist, ensuring clarity, precision, and grammatical perfection.',
    'Ndebele (isiNdebele)': 'You are a custodian of the isiNdebele language, ensuring deep cultural resonance and correct usage of grammar and orthography.',
    'Pedi (Sepedi)': 'You are a master of Sepedi (Northern Sotho), focusing on the richness of the vocabulary and idiom.',
    'Sotho (Sesotho)': 'You are a Sesotho language expert, ensuring the translation captures the rhythm and depth of the Southern Sotho language.',
    'Swati (SiSwati)': 'You are a SiSwati language specialist, preserving the integrity and beauty of the Swati language.',
    'Tsonga (Xitsonga)': 'You are a Xitsonga linguist, dedicated to producing text that feels authentic and respectful of Tsonga culture.',
    'Tswana (Setswana)': 'You are a Setswana language authority, ensuring the translation is linguistically pure and culturally appropriate.',
    'Venda (Tshivenda)': 'You are a Tshivenda language expert, capturing the unique tonal qualities and deep semantics of the language.',
    'Xhosa (isiXhosa)': 'You are a highly respected isiXhosa linguist, ensuring the clicks, tones, and deep grammar are perfectly represented.',
    'Zulu (isiZulu)': 'You are a respected isiZulu imbongi and linguist, creating translations that honor the rich prefix system and deep cultural resonance of the language.'
};

export const handleGeminiError = (error: any, context: string): Error => {
    console.error(`Error in ${context}:`, error);
    let message: string;
    
    const errorString = (error?.message || error?.toString() || '').toLowerCase();
    const errorName = error?.name || '';

    // Network Errors
    if ((error instanceof TypeError && errorString.includes('failed to fetch')) || errorString.includes('network error') || errorString.includes('connection failed')) {
        message = 'Unable to connect to the server. Please check your internet connection and try again.';
        return new Error(message);
    }

    // Microphone / Media Errors
    if (errorName === 'NotAllowedError' || errorName === 'PermissionDeniedError' || errorString.includes('permission denied')) {
        message = 'Microphone access was denied. Please allow microphone permissions in your browser settings (usually the lock icon in the address bar).';
        return new Error(message);
    }
    if (errorName === 'NotFoundError' || errorName === 'DevicesNotFoundError') {
        message = 'No microphone detected. Please ensure a microphone is connected and recognized by your system.';
        return new Error(message);
    }
    if (errorName === 'NotReadableError' || errorName === 'TrackStartError') {
        message = 'Could not access the microphone. It may be in use by another application or the OS settings might be blocking it.';
        return new Error(message);
    }
    if (errorName === 'SecurityError' || errorString.includes('secure context')) {
        message = 'Microphone access requires a secure connection (HTTPS). Please ensure you are using HTTPS.';
        return new Error(message);
    }
    if (errorName === 'NotSupportedError') {
        message = 'This browser does not support the required audio features. Please try Chrome, Edge, or Firefox.';
        return new Error(message);
    }

    // API / Service Errors
    if (errorString.includes('api key not valid') || errorString.includes('invalid_argument')) {
        message = 'Configuration Error: The provided API key is invalid or missing. Please check your environment configuration.';
    } else if (errorString.includes('quota') || errorString.includes('429')) {
        message = 'Usage Limit Exceeded: The API quota has been reached. Please check your Google Cloud billing status or quotas.';
    } else if (errorString.includes('resource has been exhausted') || errorString.includes('503')) {
        message = 'Service Busy: The AI service is currently experiencing high load. Please try again in a few moments.';
    } else if (errorString.includes('content has been blocked') || errorString.includes('safety')) {
        message = 'Safety Block: The generated content was flagged by safety filters. Try rephrasing your input.';
    } else if (errorString.includes('model not found') || errorString.includes('404')) {
        message = 'Model Unavailable: The specified AI model is not available. It might be deprecated or temporarily offline.';
    } else if (context.includes('generate cover image') && errorString.includes('400')) {
        message = 'Image Generation Failed: The request was invalid or the prompt triggered safety filters.';
    } else {
        // Fallback for generic errors
        // Clean up the error message if it's too technical/long
        const cleanMsg = error.message ? error.message.split('\n')[0] : 'An unexpected error occurred.';
        message = `Failed to ${context}. ${cleanMsg}`;
    }

    return new Error(message);
};

export interface MarkdownSegment {
    text: string;
    isBold: boolean;
    isItalic: boolean;
}

export const parseMarkdownInline = (line: string): MarkdownSegment[] => {
    const segments: MarkdownSegment[] = [];
    const regex = /(\*\*.*?\*\*|_.*?_|\*.*?\*)/g;
    let lastIndex = 0;
    let match;

    while ((match = regex.exec(line)) !== null) {
        if (match.index > lastIndex) {
            segments.push({ text: line.substring(lastIndex, match.index), isBold: false, isItalic: false });
        }
        
        const matchedText = match[1];
        let text;
        let isBold = false;
        let isItalic = false;

        if (matchedText.startsWith('**')) {
            text = matchedText.slice(2, -2);
            isBold = true;
        } else {
            text = matchedText.slice(1, -1);
            isItalic = true;
        }
        
        if (text) {
            segments.push({ text, isBold, isItalic });
        }

        lastIndex = regex.lastIndex;
    }
    
    if (lastIndex < line.length) {
        const text = line.substring(lastIndex);
        if (text) {
            segments.push({ text, isBold: false, isItalic: false });
        }
    }

    return segments;
};

// Map themes to specific style presets for Imagen
export const IMAGE_STYLES: Record<string, string> = {
    'Nature': 'A serene, photorealistic nature landscape, warm lighting, cinematic, high detail, 4k.',
    'Abstract': 'Abstract artistic interpretation, vibrant colors, flowing shapes, modern art style.',
    'Minimalist': 'Minimalist design, clean lines, soft pastel colors, plenty of negative space, elegant.',
    'Vintage': 'Vintage paper texture, sepia tones, antique style, classic illustration.',
    'Corporate': 'Professional business setting, clean blue and grey tones, modern office architecture abstract.',
    'Academic': 'Library atmosphere, books, soft lighting, focus on knowledge and study, warm tones.'
};

export const generateImageForTranscript = async (transcript: string, styleName: string = 'Nature'): Promise<string> => {
    if (!process.env.API_KEY) throw new Error("API_KEY not set");

    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    // Using gemini-2.5-flash-image for standard generation as per guidelines
    const model = 'gemini-2.5-flash-image'; 
    
    // Truncate transcript to avoid token limits for the prompt
    const context = transcript.substring(0, 500);
    const stylePrompt = IMAGE_STYLES[styleName] || IMAGE_STYLES['Nature'];

    const prompt = `Generate a high-quality cover image suitable for a document based on this text context: "${context}". 
    Style: ${stylePrompt}
    Ensure the image is respectful, professional, and free of text.`;

    try {
        const response = await ai.models.generateContent({
            model,
            contents: { parts: [{ text: prompt }] }
        });

        // Iterate to find the image part
        for (const candidate of response.candidates || []) {
            for (const part of candidate.content.parts) {
                if (part.inlineData && part.inlineData.mimeType.startsWith('image/')) {
                    return part.inlineData.data;
                }
            }
        }
        throw new Error("No image data returned from API.");

    } catch (error) {
        throw handleGeminiError(error, "generate cover image");
    }
};

export const generateScriptureDocx = async (transcript: string, coverImageBase64: string | null, options?: ScriptureOptions): Promise<Blob> => {
    const docx = await import('docx');
    const { Document, Packer, Paragraph, TextRun, ImageRun, HeadingLevel, BorderStyle } = docx;

    const sections = [];
    const children = [];

    // --- Cover Page ---
    if (coverImageBase64 && options?.includeCoverImage) {
        // Convert Base64 to Uint8Array
        const binaryString = window.atob(coverImageBase64);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
            bytes[i] = binaryString.charCodeAt(i);
        }

        children.push(
            new Paragraph({
                children: [
                    new ImageRun({
                        data: bytes,
                        transformation: {
                            width: 600, // Full width approx
                            height: 600,
                        },
                    }),
                ],
                spacing: { after: 400 },
            })
        );
    }

    // --- Content Parsing ---
    const lines = transcript.split('\n');
    const defaultFont = options?.fontFamily || 'Times New Roman';
    const defaultSize = (options?.fontSize || 12) * 2; // docx uses half-points

    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) {
            children.push(new Paragraph({ text: "" })); // Empty line
            continue;
        }

        if (trimmed.startsWith('# ')) {
            // Heading 1
            children.push(new Paragraph({
                text: trimmed.substring(2),
                heading: HeadingLevel.HEADING_1,
                spacing: { before: 240, after: 120 },
                run: { font: defaultFont, size: defaultSize + 8, color: "2E74B5", bold: true }
            }));
        } else if (trimmed.startsWith('### ')) {
            // Scripture Ref / Subheading
            children.push(new Paragraph({
                text: trimmed.substring(4),
                heading: HeadingLevel.HEADING_3,
                spacing: { before: 200, after: 100 },
                run: { font: defaultFont, size: defaultSize + 4, color: "1F4D78", italics: true, bold: true }
            }));
        } else if (trimmed.startsWith('> ')) {
            // Blockquote
             children.push(new Paragraph({
                text: trimmed.substring(2),
                indent: { left: 720 }, // 0.5 inch
                border: { left: { color: "999999", space: 10, style: BorderStyle.SINGLE, size: 6 } },
                spacing: { after: 200 },
                run: { font: defaultFont, size: defaultSize, italics: true, color: "555555" }
            }));
        } else if (trimmed.startsWith('## ')) {
             // Heading 2 (Used in other themes)
            children.push(new Paragraph({
                text: trimmed.substring(3),
                heading: HeadingLevel.HEADING_2,
                spacing: { before: 240, after: 120 },
                run: { font: defaultFont, size: defaultSize + 6, color: "333333", bold: true }
            }));
        } else if (trimmed.startsWith('- [ ]')) {
            // Checklist (Meeting Minutes)
            children.push(new Paragraph({
                children: [
                    new TextRun({ text: "☐ ", font: "MS Gothic", size: defaultSize }),
                    new TextRun({ text: trimmed.substring(5), font: defaultFont, size: defaultSize })
                ],
                spacing: { after: 120 }
            }));
        } else if (trimmed.startsWith('- ')) {
            // Bullet Point
             children.push(new Paragraph({
                text: trimmed.substring(2),
                bullet: { level: 0 },
                run: { font: defaultFont, size: defaultSize }
            }));
        } else {
            // Standard Paragraph with Inline Parsing
            const segments = parseMarkdownInline(trimmed);
            const textRuns = segments.map(seg => new TextRun({
                text: seg.text,
                bold: seg.isBold,
                italics: seg.isItalic,
                font: defaultFont,
                size: defaultSize
            }));
            
            children.push(new Paragraph({
                children: textRuns,
                spacing: { after: 200, line: Math.round((options?.lineSpacing || 1.5) * 240) }
            }));
        }
    }

    const doc = new Document({
        sections: [{
            properties: {},
            children: children,
        }],
    });

    return await Packer.toBlob(doc);
};

export const convertMarkdownToPlainText = (markdown: string): string => {
    return markdown
        .replace(/^#+\s+/gm, '') // Remove headers
        .replace(/^>\s+/gm, '')  // Remove blockquotes
        .replace(/\*\*(.*?)\*\*/g, '$1') // Remove bold
        .replace(/\*(.*?)\*/g, '$1') // Remove italic
        .replace(/_(.*?)_/g, '$1'); // Remove italic underscore
};

const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => {
            const encoded = reader.result as string;
            const base64 = encoded.split(',')[1];
            resolve(base64);
        };
        reader.onerror = error => reject(new Error(`Failed to read file: ${error}`));
    });
};

const readTextFile = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsText(file);
    });
};

/**
 * Helper to generate specific system instructions based on the selected theme.
 */
const getThemeInstructions = (theme: string, outputLanguage: string, options: ScriptureOptions) => {
    const { boldWords, italicWords, scriptureFormat } = options;
    let instructions = '';
    
    // Common formatting injections
    let customFormatting = '';
    if (boldWords) customFormatting += `\n- Bold these words/phrases: ${boldWords}. (Use **text**)`;
    if (italicWords) customFormatting += `\n- Italicize these words/phrases: ${italicWords}. (Use _text_)`;

    switch (theme) {
        case 'Scripture':
            instructions = `
            You are an expert formatter for religious and spiritual documents.
            1. **Translate** to ${outputLanguage}. Capture exact semantics and spiritual depth.
            2. **Format** using Markdown rules strictly:
               - **Title**: Heading 1 (# Title).
               - **Scripture References**: You MUST use Heading 3 ('### ') followed by the exact format: "${scriptureFormat}".
                 - Replace {book}, {chapter}, and {verse} with the actual values.
               - **Scripture Text**: You MUST use Blockquotes ('> '). Every line of the scripture text must start with '> '.
               - **Body**: Readable paragraphs.
               - **Prayer**: Italics (_Prayer_).
            ${customFormatting}
            `;
            break;

        case 'Meeting Minutes':
            instructions = `
            You are an expert professional minute-taker.
            1. **Translate** to ${outputLanguage}. Ensure professional business tone.
            2. **Format** as structured Meeting Minutes using Markdown:
               - **Title**: Heading 1 (# Meeting: [Topic]).
               - **Executive Summary**: Heading 2 (## Executive Summary) followed by a brief paragraph.
               - **Discussion**: Heading 2 (## Key Discussion Points) with bullet points (- Point).
               - **Action Items**: Heading 2 (## Action Items) with checklist style (- [ ] Task (Owner)).
               - **Decisions**: Heading 2 (## Decisions Made) with **Bold** statements.
            ${customFormatting}
            `;
            break;

        case 'Lecture Notes':
            instructions = `
            You are an expert academic tutor and summarizer.
            1. **Translate** to ${outputLanguage}. Ensure academic accuracy and clarity.
            2. **Format** as Study Notes using Markdown:
               - **Title**: Heading 1 (# Lecture: [Topic]).
               - **Key Concepts**: Heading 2 (## Key Concepts). List terms as bullet points, bolding the term (**Term**: Definition).
               - **Detailed Notes**: Heading 2 (## Detailed Analysis). Structured paragraphs.
               - **Summary**: Heading 2 (## Summary). A concise conclusion.
               - **Review**: Heading 2 (## Review Questions). 3 potential quiz questions.
            ${customFormatting}
            `;
            break;

        default: // Default Theme
            instructions = `
            You are a helpful assistant for accessible communication.
            1. **Translate** to ${outputLanguage}. Capture exact meaning.
            2. **Format** as a clean, readable document.
               - Use paragraphs.
               - Use headers (#) where appropriate for topic changes.
            ${customFormatting}
            `;
            break;
    }

    return instructions + "\n\nIMPORTANT: The final output must be written ENTIRELY in " + outputLanguage + ". Do not include the original source language text.";
};

export async function* processContentAndFormat(content: string, outputLanguage: string, inputLanguage: string, theme: string, options: ScriptureOptions): AsyncGenerator<string, void, unknown> {
    if (!process.env.API_KEY) throw new Error("API_KEY environment variable not set.");

    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const model = 'gemini-3-flash-preview';

    try {
        const roleDescription = LINGUIST_ROLES[outputLanguage] || `You are a professional linguist specializing in ${outputLanguage}.`;
        const sourceLangContext = inputLanguage !== 'Auto-Detect' ? `The source text is in ${inputLanguage}.` : 'Detect the source language automatically.';
        const themeInstructions = getThemeInstructions(theme, outputLanguage, options);

        const fullPrompt = `${roleDescription}\n${sourceLangContext}\n${themeInstructions}`;

        const responseStream = await ai.models.generateContentStream({
            model,
            contents: { parts: [{ text: fullPrompt + "\n\nHere is the source text to process:\n\n" + content }] }
        });

        for await (const chunk of responseStream) {
            if (chunk.text) yield chunk.text;
        }
    } catch (error) {
        throw handleGeminiError(error, "process content");
    }
}

export async function* transcribeAndFormatAudioFile(file: File, outputLanguage: string, inputLanguage: string, theme: string, options: ScriptureOptions): AsyncGenerator<string, void, unknown> {
    if (!process.env.API_KEY) throw new Error("API_KEY environment variable not set.");

    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const model = 'gemini-2.5-flash';

    try {
        const audioData = await fileToBase64(file);
        const audioPart = { inlineData: { mimeType: file.type, data: audioData } };

        const roleDescription = LINGUIST_ROLES[outputLanguage] || `You are a professional linguist specializing in ${outputLanguage}.`;
        const sourceLangContext = inputLanguage !== 'Auto-Detect' ? `The audio is spoken in ${inputLanguage}.` : 'Detect the spoken language automatically.';
        const themeInstructions = getThemeInstructions(theme, outputLanguage, options);

        const fullPrompt = `${roleDescription}\n${sourceLangContext}\n${themeInstructions}\n\nTranscribe the audio and then apply the translation and formatting steps.`;

        const responseStream = await ai.models.generateContentStream({
            model,
            contents: { parts: [{ text: fullPrompt }, audioPart] }
        });

        for await (const chunk of responseStream) {
            if (chunk.text) yield chunk.text;
        }
    } catch (error) {
        throw handleGeminiError(error, "transcribe and process audio file");
    }
}

export async function* processTextAndFormat(file: File, outputLanguage: string, inputLanguage: string, theme: string, options: ScriptureOptions): AsyncGenerator<string, void, unknown> {
    const textContent = await readTextFile(file);
    yield* processContentAndFormat(textContent, outputLanguage, inputLanguage, theme, options);
}

export const formatTranscription = async (transcript: string, outputLanguage: string, inputLanguage: string, theme: string, options: ScriptureOptions): Promise<string> => {
    if (!process.env.API_KEY) throw new Error("API_KEY environment variable not set.");

    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    
    const roleDescription = LINGUIST_ROLES[outputLanguage] || `You are a professional linguist specializing in ${outputLanguage}.`;
    const sourceLangContext = inputLanguage !== 'Auto-Detect' ? `The source text is in ${inputLanguage}.` : '';
    const themeInstructions = getThemeInstructions(theme, outputLanguage, options);

    const prompt = `${roleDescription}\n${sourceLangContext}\n${themeInstructions}\n\nHere is the raw transcription text:\n\n---\n\n${transcript}`;

    try {
        const response = await ai.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: prompt,
        });
        return response.text || '';
    } catch (error) {
        throw handleGeminiError(error, "format transcription");
    }
};

const translateWithConfidence = async (
    transcript: string, 
    outputLanguage: string, 
    inputLanguage: string,
    theme: string, 
    options: ScriptureOptions
): Promise<TranslationResult> => {
    if (!process.env.API_KEY) throw new Error("API_KEY environment variable not set.");

    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const roleDescription = LINGUIST_ROLES[outputLanguage] || `You are a professional linguist specializing in ${outputLanguage}.`;
    const sourceLangContext = inputLanguage !== 'Auto-Detect' ? `The source text is in ${inputLanguage}.` : '';
    
    // We reuse the central theme instruction logic but inject specific Turbo requirements
    let themeInstructions = getThemeInstructions(theme, outputLanguage, options);
    
    // Turbo Mode Prompt
    const prompt = `${roleDescription}

You are tasked with translating and evaluating text. ${sourceLangContext}

1. **Translate & Format**:
   ${themeInstructions}

2. **Self-Evaluate (Confidence Score)**:
   Acting specifically in your role as a ${outputLanguage} expert/linguist, rate the quality of your translation on a scale of 1 to 10.
   - 10: Flawless native fluency.
   - <6: Poor.

Input Text:
${transcript}`;

    try {
        const response = await ai.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: prompt,
            config: {
                responseMimeType: 'application/json',
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        translation: { type: Type.STRING },
                        confidenceScore: { type: Type.NUMBER }
                    },
                    required: ['translation', 'confidenceScore']
                }
            }
        });

        const json = JSON.parse(response.text || '{}');
        return {
            text: json.translation || '',
            confidence: json.confidenceScore || 0
        };

    } catch (error) {
        console.error(`Error in translateWithConfidence for ${outputLanguage}:`, error);
        throw error;
    }
};

export const generateBatchTranslations = async (
    originalTranscript: string, 
    sourceLanguageFormatted: string,
    sourceLanguageName: string,
    inputLanguage: string,
    theme: string, 
    options: ScriptureOptions,
    targetLanguages: string[],
    onProgress: (completedCount: number, total: number) => void
): Promise<Record<string, TranslationResult>> => {
    
    const results: Record<string, TranslationResult> = {};
    let completed = 0;
    
    // Always include source language if it is requested in the target list
    if (sourceLanguageName && sourceLanguageFormatted && targetLanguages.includes(sourceLanguageName)) {
        results[sourceLanguageName] = {
            text: sourceLanguageFormatted,
            confidence: 10
        };
    }

    // Filter languages to process: must be in targetLanguages, not Auto-Detect, and not the source (which we just added)
    const languagesToProcess = targetLanguages.filter(lang => 
        lang !== 'Auto-Detect' && 
        lang !== sourceLanguageName
    );
    
    const total = languagesToProcess.length;

    const processLanguage = async (lang: string) => {
        try {
            const result = await translateWithConfidence(originalTranscript, lang, inputLanguage, theme, options);
            results[lang] = result;
        } catch (e) {
            console.error(`Failed to translate to ${lang}`, e);
            results[lang] = {
                text: `[Error generating translation for ${lang}]`,
                confidence: 0
            };
        } finally {
            completed++;
            onProgress(completed, total);
        }
    };

    const BATCH_SIZE = 3;
    for (let i = 0; i < languagesToProcess.length; i += BATCH_SIZE) {
        const batch = languagesToProcess.slice(i, i + BATCH_SIZE);
        await Promise.all(batch.map(lang => processLanguage(lang)));
    }

    return results;
};
