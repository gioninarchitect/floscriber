
import React, { useState, useRef, useCallback, useEffect } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, Blob } from '@google/genai';
import { Header } from './components/Header';
import { Controls } from './components/Controls';
import { TranscriptionDisplay } from './components/TranscriptionDisplay';
import { formatTranscription, transcribeAndFormatAudioFile, processTextAndFormat, processContentAndFormat, handleGeminiError, generateImageForTranscript, generateBatchTranslations, LANGUAGES } from './services/geminiService';
import { fetchUrlContent, fetchSitemapUrls } from './services/webScraperService';
import { parseJobFromText } from './services/marketplaceService';
import { createBlob } from './utils/audioUtils';
import { LanguageSelector } from './components/LanguageSelector';
import { FileUpload } from './components/FileUpload';
import { UrlInput } from './components/UrlInput';
import { ThemeSelector } from './components/ThemeSelector';
import { ClearIcon } from './components/icons/ClearIcon';
import { SessionManager } from './components/SessionManager';
import { ScriptureThemeOptions } from './components/ScriptureThemeOptions';
import { useVoiceControl } from './hooks/useVoiceControl';
import { MicIcon } from './components/icons/MicIcon';
import { MicrophoneSelector } from './components/MicrophoneSelector';
import { TurboTranslationGrid } from './components/TurboTranslationGrid';
import { ScriptureOptions, Session, TranslationResult } from './types';
import { SparklesIcon } from './components/icons/SparklesIcon';
import { DocumentTextIcon } from './components/icons/DocumentTextIcon';
import { GlobeIcon } from './components/icons/GlobeIcon';
import { Footer } from './components/Footer';
import { JobBoard } from './components/JobBoard';
import { ProofreaderPortal } from './components/ProofreaderPortal';
import { AdminDashboard } from './components/AdminDashboard';

// This is a placeholder for the LiveSession type definition since it's not directly exported
// from the @google/genai library. We define the methods we will use.
interface LiveSession {
    sendRealtimeInput: (params: { media: Blob }) => void;
    close: () => void;
}

const SESSIONS_STORAGE_KEY = 'audio_transcriber_sessions';
const DRAFT_STORAGE_KEY = 'audio_transcriber_current_draft';

const DEFAULT_SCRIPTURE_OPTIONS: ScriptureOptions = {
    boldWords: '',
    italicWords: '',
    scriptureFormat: '### {book} {chapter}:{verse}',
    fontFamily: 'Times New Roman',
    fontSize: 12,
    lineSpacing: 1.5,
    imageStyle: 'Nature',
    includeCoverImage: true,
};


const App: React.FC = () => {
    const [isRecording, setIsRecording] = useState<boolean>(false);
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [liveTranscript, setLiveTranscript] = useState<string>('');
    const [formattedTranscript, setFormattedTranscript] = useState<string>('');
    const [coverImageData, setCoverImageData] = useState<string | null>(null); // Cache for generated image
    
    // Language State
    const [outputLanguage, setOutputLanguage] = useState<string>('Afrikaans');
    const [inputLanguage, setInputLanguage] = useState<string>('Auto-Detect');

    const [theme, setTheme] = useState<string>('Default');
    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
    const [currentAction, setCurrentAction] = useState<'record' | 'transcribeFile' | 'processUrl' | null>(null);
    const [savedSessions, setSavedSessions] = useState<Session[]>([]);
    const [scriptureOptions, setScriptureOptions] = useState<ScriptureOptions>(DEFAULT_SCRIPTURE_OPTIONS);
    
    // Input Mode State
    const [inputMode, setInputMode] = useState<'file' | 'url'>('file');

    // Microphone Selection State
    const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
    const [permissionGranted, setPermissionGranted] = useState<boolean>(false);

    // Turbo Mode State
    const [isTurboMode, setIsTurboMode] = useState<boolean>(false);
    // Updated type to store TranslationResult objects
    const [turboTranslations, setTurboTranslations] = useState<Record<string, TranslationResult>>({});
    const [turboTargetLanguages, setTurboTargetLanguages] = useState<string[]>(LANGUAGES.filter(l => l !== 'Auto-Detect'));
    const [isTurboGenerating, setIsTurboGenerating] = useState<boolean>(false);
    const [turboProgress, setTurboProgress] = useState<{current: number, total: number}>({ current: 0, total: 0 });

    // Job Board State
    const [isJobBoardOpen, setIsJobBoardOpen] = useState(false);
    // Expert Portal State
    const [isExpertPortalOpen, setIsExpertPortalOpen] = useState(false);
    // Admin Dashboard State
    const [isAdminDashboardOpen, setIsAdminDashboardOpen] = useState(false);

    const sessionPromiseRef = useRef<Promise<LiveSession> | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const audioContextRef = useRef<AudioContext | null>(null);
    const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
    const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
    const gainNodeRef = useRef<GainNode | null>(null);
    const fullTranscriptRef = useRef<string>('');
    const isStoppingRef = useRef(false);

    // Ref to track current state for the auto-save interval to avoid stale closures
    const stateRef = useRef({ liveTranscript, formattedTranscript, outputLanguage, inputLanguage, theme, scriptureOptions });

    // Keep stateRef updated
    useEffect(() => {
        stateRef.current = { liveTranscript, formattedTranscript, outputLanguage, inputLanguage, theme, scriptureOptions };
    }, [liveTranscript, formattedTranscript, outputLanguage, inputLanguage, theme, scriptureOptions]);

    useEffect(() => {
        try {
            // Load saved sessions history
            const saved = localStorage.getItem(SESSIONS_STORAGE_KEY);
            if (saved) {
                setSavedSessions(JSON.parse(saved));
            }

            // Load current session draft (Auto-save restoration)
            const draftJson = localStorage.getItem(DRAFT_STORAGE_KEY);
            if (draftJson) {
                const draft = JSON.parse(draftJson);
                // Only restore if there is meaningful content to restore
                if (draft.liveTranscript || draft.formattedTranscript) {
                    if (draft.liveTranscript) {
                        setLiveTranscript(draft.liveTranscript);
                        // Important: Restore the ref so that if we format/stop, we have the context
                        fullTranscriptRef.current = draft.liveTranscript; 
                    }
                    if (draft.formattedTranscript) setFormattedTranscript(draft.formattedTranscript);
                    if (draft.outputLanguage) setOutputLanguage(draft.outputLanguage); // Legacy support
                    if (draft.language) setOutputLanguage(draft.language); // Restore old key if present
                    if (draft.inputLanguage) setInputLanguage(draft.inputLanguage);
                    if (draft.theme) setTheme(draft.theme);
                    if (draft.scriptureOptions) setScriptureOptions({ ...DEFAULT_SCRIPTURE_OPTIONS, ...draft.scriptureOptions });
                    console.log('Session restored from auto-save.');
                }
            }
        } catch (error) {
            console.error("Failed to load data from localStorage", error);
        }

        // Setup Auto-save Interval
        const intervalId = setInterval(() => {
            const current = stateRef.current;
            // Only save if there is content to save
            if (current.liveTranscript || current.formattedTranscript) {
                const draft = {
                    ...current,
                    lastUpdated: Date.now()
                };
                localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
            }
        }, 5000); // Save every 5 seconds

        return () => clearInterval(intervalId);
    }, []);
    
    // Smart Theme Changing: If switching to Scripture and we have text but no image, generate it.
    const handleThemeChange = (newTheme: string) => {
        setTheme(newTheme);
        if (newTheme === 'Scripture' && formattedTranscript && !coverImageData) {
            // Trigger background generation without full page loading
            generateImageForTranscript(formattedTranscript, scriptureOptions.imageStyle)
                .then(setCoverImageData)
                .catch(e => console.error("Auto-image gen on theme switch failed:", e));
        }
    };

    const stopRecording = useCallback(async (forceStop: boolean = false) => {
        if (isStoppingRef.current) return;
        isStoppingRef.current = true;

        try {
            setIsLoading(true);
            setCurrentAction('record');

            if (sessionPromiseRef.current) {
                try {
                    const session = await sessionPromiseRef.current;
                    session.close();
                } catch (e) {
                    console.error("Error closing session:", e);
                } finally {
                    sessionPromiseRef.current = null;
                }
            }
        
             // Disconnect all audio nodes to prevent resource leaks.
            if (scriptProcessorRef.current) {
                scriptProcessorRef.current.disconnect();
                scriptProcessorRef.current = null;
            }
            if (sourceNodeRef.current) {
                sourceNodeRef.current.disconnect();
                sourceNodeRef.current = null;
            }
            if (gainNodeRef.current) {
                gainNodeRef.current.disconnect();
                gainNodeRef.current = null;
            }
        
            if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
                await audioContextRef.current.close();
                audioContextRef.current = null;
            }

            streamRef.current?.getTracks().forEach(track => track.stop());
            streamRef.current = null;
            
            setIsRecording(false);
            
            if (!forceStop && fullTranscriptRef.current.trim().length > 0) {
                try {
                    const formatted = await formatTranscription(fullTranscriptRef.current, outputLanguage, inputLanguage, theme, scriptureOptions);
                    setFormattedTranscript(formatted);

                    // Auto-generate and cache image for consistency if in Scripture theme
                    if (theme === 'Scripture') {
                         generateImageForTranscript(formatted, scriptureOptions.imageStyle).then(setCoverImageData).catch(e => console.error("Auto-image gen failed:", e));
                    }

                } catch (err) {
                    console.error("Error formatting transcription:", err);
                    const errorMessage = err instanceof Error ? err.message : "Could not format the final transcript.";
                    setError(errorMessage);
                    setFormattedTranscript("Formatting failed. Here is the raw transcript:\n\n" + fullTranscriptRef.current);
                }
            }
        } finally {
            setIsLoading(false);
            setCurrentAction(null);
            isStoppingRef.current = false;
        }
    }, [outputLanguage, inputLanguage, theme, scriptureOptions]);

    const handleToggleRecording = useCallback(async () => {
        if (isRecording) {
            await stopRecording();
        } else {
            await startRecording();
        }
    }, [isRecording, outputLanguage, inputLanguage, theme, scriptureOptions, stopRecording]);

    const startRecording = async () => {
        handleClear();
        setCurrentAction('record');
        setIsLoading(true);

        try {
            if (!process.env.API_KEY) {
                throw new Error("API_KEY environment variable not set.");
            }

            // Browser capability check
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                throw new Error("Your browser does not support audio recording. Please use a modern browser like Chrome, Edge, or Firefox, and ensure you are accessing the site via HTTPS.");
            }

            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
            
            // Request microphone access with specific device ID if selected
            const constraints = {
                audio: selectedDeviceId 
                    ? { deviceId: { exact: selectedDeviceId } } 
                    : true
            };

            streamRef.current = await navigator.mediaDevices.getUserMedia(constraints);
            
            // Permission successfully granted
            setPermissionGranted(true);

            audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
            
            // Explicitly resume the AudioContext, as some browsers start it in a suspended state.
            if (audioContextRef.current.state === 'suspended') {
                try {
                    await audioContextRef.current.resume();
                } catch (resumeError) {
                    console.error("AudioContext resume failed:", resumeError);
                    throw new Error("Could not start audio engine. Please try clicking the page to enable audio.");
                }
            }

            // Add context about language to Live API system instructions
            const languageContext = inputLanguage !== 'Auto-Detect' 
                ? `The user is speaking in ${inputLanguage}. Detect this language accurately.` 
                : 'Detect the spoken language automatically.';

            sessionPromiseRef.current = ai.live.connect({
                model: 'gemini-2.5-flash-native-audio-preview-12-2025',
                callbacks: {
                    onopen: () => {
                        console.log('Session opened.');
                        setIsLoading(false);
                        setIsRecording(true);
                        
                        if (!audioContextRef.current || !streamRef.current) return;

                        // Create and connect the audio graph.
                        sourceNodeRef.current = audioContextRef.current.createMediaStreamSource(streamRef.current);
                        scriptProcessorRef.current = audioContextRef.current.createScriptProcessor(4096, 1, 1);
                        gainNodeRef.current = audioContextRef.current.createGain();
                        
                        // Mute the microphone's output to prevent feedback.
                        gainNodeRef.current.gain.setValueAtTime(0, audioContextRef.current.currentTime);
                        
                        scriptProcessorRef.current.onaudioprocess = (audioProcessingEvent) => {
                            const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
                            const pcmBlob = createBlob(inputData);
                            sessionPromiseRef.current?.then((session) => {
                                session.sendRealtimeInput({ media: pcmBlob });
                            });
                        };

                        sourceNodeRef.current.connect(scriptProcessorRef.current);
                        scriptProcessorRef.current.connect(gainNodeRef.current);
                        gainNodeRef.current.connect(audioContextRef.current.destination);
                    },
                    onmessage: (message: LiveServerMessage) => {
                        if (message.serverContent?.inputTranscription) {
                            const text = message.serverContent.inputTranscription.text;
                            setLiveTranscript(prev => prev + text);
                            fullTranscriptRef.current += text;

                            // VOICE COMMAND: Stop Recording
                            const lowerText = text.toLowerCase();
                            if (lowerText.includes('stop recording') || lowerText.includes('end recording')) {
                                stopRecording();
                            }
                        }
                        if (message.serverContent?.turnComplete) {
                           setLiveTranscript(prev => prev + '\n');
                           fullTranscriptRef.current += '\n';
                        }
                    },
                    onerror: (e: ErrorEvent) => {
                        console.error('Session error:', e);
                        const err = e.error || new Error(e.message || "Connection error");
                        const friendlyError = handleGeminiError(err, "maintain live session");
                        setError(friendlyError.message);
                        stopRecording(true); // Force stop on error
                    },
                    onclose: (e: CloseEvent) => {
                        console.log('Session closed.');
                        stopRecording(false);
                    },
                },
                config: {
                    inputAudioTranscription: {},
                    responseModalities: [Modality.AUDIO],
                    systemInstruction: `You are a helpful assistant. ${languageContext}`
                },
            });
            
            await sessionPromiseRef.current;

        } catch (err) {
            console.error('Failed to start recording:', err);
            const friendlyError = handleGeminiError(err, 'start real-time transcription');
            setError(friendlyError.message);
            setIsLoading(false);
            setCurrentAction(null);
        }
    };
    
    const handleFileSelect = (files: File[]) => {
        if (files && files.length > 0) {
            handleClear();
            setSelectedFiles(files);
        }
    };

    const handleTranscribeFile = async () => {
        if (selectedFiles.length === 0) return;

        setIsLoading(true);
        setCurrentAction('transcribeFile');
        setError(null);
        setLiveTranscript('');
        setFormattedTranscript('');
        
        let combinedFormattedTranscript = '';

        setLiveTranscript(`Starting batch processing for ${selectedFiles.length} file(s)...\n\n`);

        for (let i = 0; i < selectedFiles.length; i++) {
            const file = selectedFiles[i];
            const isAudio = file.type.startsWith('audio/') || ['.mp3', '.wav', '.m4a', '.ogg'].some(ext => file.name.toLowerCase().endsWith(ext));
            const isText = file.type.startsWith('text/') || ['.txt', '.md', '.markdown'].some(ext => file.name.toLowerCase().endsWith(ext));

            try {
                setLiveTranscript(prev => prev + `[${i + 1}/${selectedFiles.length}] Processing ${file.name}...\n`);
                
                let currentFileTranscript = '';
                
                let generator;
                if (isAudio) {
                    generator = transcribeAndFormatAudioFile(file, outputLanguage, inputLanguage, theme, scriptureOptions);
                } else if (isText) {
                    generator = processTextAndFormat(file, outputLanguage, inputLanguage, theme, scriptureOptions);
                } else {
                    throw new Error("Unsupported file type");
                }

                // Stream the response to show progress immediately
                for await (const chunk of generator) {
                    currentFileTranscript += chunk;
                    setFormattedTranscript(combinedFormattedTranscript + currentFileTranscript);
                }
                
                combinedFormattedTranscript += currentFileTranscript + "\n\n";
                setFormattedTranscript(combinedFormattedTranscript);
                
                setLiveTranscript(prev => prev + `[${i + 1}/${selectedFiles.length}] Done with ${file.name}.\n\n`);

            } catch (err) {
                console.error(`Failed to process file ${file.name}:`, err);
                const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
                const errorText = `[ERROR processing ${file.name}]: ${errorMessage}`;
                
                combinedFormattedTranscript += errorText + "\n\n";
                setFormattedTranscript(combinedFormattedTranscript);

                setError(prevError => (prevError ? `${prevError}\n${errorText}` : errorText));
                setLiveTranscript(prev => prev + `${errorText}\n\n`);
            }
        }
        
        if (theme === 'Scripture' && combinedFormattedTranscript) {
            generateImageForTranscript(combinedFormattedTranscript, scriptureOptions.imageStyle).then(setCoverImageData).catch(e => console.error("Batch image gen failed", e));
        }

        setLiveTranscript(prev => prev + 'Batch processing complete.');
        setIsLoading(false);
        setCurrentAction(null);
    };

    const handleUrlSubmit = async (url: string, isJobListing: boolean) => {
        setIsLoading(true);
        setCurrentAction('processUrl');
        setError(null);
        setLiveTranscript('');
        setFormattedTranscript('');
        
        try {
            // Check if it's a sitemap
            const isSitemap = url.toLowerCase().endsWith('.xml') || url.includes('sitemap');
            
            let urlsToProcess = [url];
            if (isSitemap) {
                setLiveTranscript(`Detected Sitemap URL. Fetching page list...\n`);
                urlsToProcess = await fetchSitemapUrls(url);
                if (urlsToProcess.length === 0) {
                     throw new Error("Sitemap found but contained no valid URLs.");
                }
                setLiveTranscript(prev => prev + `Found ${urlsToProcess.length} pages. Starting batch translation...\n\n`);
            } else {
                setLiveTranscript(`Fetching content from ${url}...\n`);
            }

            let combinedFormattedTranscript = '';

            for (let i = 0; i < urlsToProcess.length; i++) {
                 const targetUrl = urlsToProcess[i];
                 try {
                     setLiveTranscript(prev => prev + `[${i + 1}/${urlsToProcess.length}] Fetching${isJobListing ? ' & Analyzing Job Data' : ' & Translating'}: ${targetUrl}\n`);
                     
                     // 1. Scrape content using new service
                     const pageContent = await fetchUrlContent(targetUrl);
                     
                     if (isJobListing) {
                         setLiveTranscript(prev => prev + `Content fetched. AI is now extracting job details...\n`);
                         const newJob = await parseJobFromText(pageContent.text, targetUrl);
                         setLiveTranscript(prev => prev + `\n✅ SUCCESS! Job Added to Marketplace.\n\nTitle: ${newJob.id}\nBudget: ${newJob.budgetEstimate}\nWords: ${newJob.wordCount}\n\nOpening Expert Portal in 2 seconds...`);
                         
                         setTimeout(() => {
                             setIsExpertPortalOpen(true);
                             handleClear();
                         }, 2500);
                         return; // Stop here for job mode
                     }

                     // 2. Translate/Format using new shared Gemini service
                     let currentFileTranscript = '';
                     for await (const chunk of processContentAndFormat(pageContent.text, outputLanguage, inputLanguage, theme, scriptureOptions)) {
                         currentFileTranscript += chunk;
                         setFormattedTranscript(combinedFormattedTranscript + currentFileTranscript);
                     }
                     
                     combinedFormattedTranscript += currentFileTranscript + "\n\n---\n\n";
                     setFormattedTranscript(combinedFormattedTranscript);

                     setLiveTranscript(prev => prev + `Done.\n\n`);

                 } catch (e: any) {
                     const errMsg = `[ERROR on ${targetUrl}]: ${e.message || 'Failed to fetch/process'}`;
                     setLiveTranscript(prev => prev + `${errMsg}\n\n`);
                     combinedFormattedTranscript += errMsg + "\n\n";
                     setFormattedTranscript(combinedFormattedTranscript);
                 }
            }
            
            if (theme === 'Scripture' && combinedFormattedTranscript) {
                generateImageForTranscript(combinedFormattedTranscript, scriptureOptions.imageStyle).then(setCoverImageData).catch(e => console.error("Web import image gen failed", e));
            }
            
            setLiveTranscript(prev => prev + 'Web Import Processing Complete.');

        } catch (err: any) {
            console.error("Web Import Failed:", err);
            setError(err.message || 'Failed to import content from URL.');
        } finally {
            setIsLoading(false);
            setCurrentAction(null);
        }
    };

    const handleTurboGenerate = async () => {
        const sourceText = fullTranscriptRef.current || formattedTranscript;
        if (!sourceText) return;

        setIsTurboGenerating(true);
        setError(null);

        try {
            const results = await generateBatchTranslations(
                sourceText,
                formattedTranscript,
                outputLanguage,
                inputLanguage,
                theme,
                scriptureOptions,
                turboTargetLanguages,
                (current, total) => setTurboProgress({ current, total })
            );
            // Merge results so we don't lose previous ones if user generates incrementally
            setTurboTranslations(prev => ({ ...prev, ...results }));
        } catch (err) {
             console.error("Turbo batch failed", err);
             setError("Failed to generate all translations. Please try again.");
        } finally {
            setIsTurboGenerating(false);
        }
    };

    const handleClear = () => {
        setLiveTranscript('');
        setFormattedTranscript('');
        setCoverImageData(null);
        setError(null);
        setSelectedFiles([]);
        fullTranscriptRef.current = '';
        setTurboTranslations({});
        localStorage.removeItem(DRAFT_STORAGE_KEY);
    };

    const handleSaveSession = useCallback(() => {
        const current = stateRef.current;
        if (!current.liveTranscript && !current.formattedTranscript) return;

        const newSession: Session = {
            id: Date.now().toString(),
            timestamp: Date.now(),
            liveTranscript: current.liveTranscript,
            formattedTranscript: current.formattedTranscript,
            language: current.outputLanguage,
            theme: current.theme,
            scriptureOptions: current.scriptureOptions,
        };

        setSavedSessions(prev => {
             const updated = [newSession, ...prev];
             localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(updated));
             return updated;
        });
        
        alert("Session saved via voice command!");
    }, []);

    const manualSaveSession = () => {
        const newSession: Session = {
            id: Date.now().toString(),
            timestamp: Date.now(),
            liveTranscript,
            formattedTranscript,
            language: outputLanguage,
            theme,
            scriptureOptions,
        };
        const updatedSessions = [newSession, ...savedSessions];
        setSavedSessions(updatedSessions);
        localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(updatedSessions));
    };

    const handleLoadSession = (sessionId: string) => {
        const sessionToLoad = savedSessions.find(s => s.id === sessionId);
        if (sessionToLoad) {
            setLiveTranscript(sessionToLoad.liveTranscript);
            setFormattedTranscript(sessionToLoad.formattedTranscript);
            setCoverImageData(null); 
            setOutputLanguage(sessionToLoad.language);
            setTheme(sessionToLoad.theme);
            setScriptureOptions(sessionToLoad.scriptureOptions ? { ...DEFAULT_SCRIPTURE_OPTIONS, ...sessionToLoad.scriptureOptions } : DEFAULT_SCRIPTURE_OPTIONS);
            setError(null);
            setSelectedFiles([]);
            setTurboTranslations({});
            fullTranscriptRef.current = sessionToLoad.liveTranscript;
        }
    };

    const handleDeleteSession = (sessionId: string) => {
        const updatedSessions = savedSessions.filter(s => s.id !== sessionId);
        setSavedSessions(updatedSessions);
        localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(updatedSessions));
    };
    
    const handleRegenerateImage = async () => {
        if (!formattedTranscript) return;
        setIsLoading(true);
        try {
            const base64 = await generateImageForTranscript(formattedTranscript, scriptureOptions.imageStyle);
            setCoverImageData(base64);
        } catch (err) {
            console.error("Failed to regenerate image:", err);
            const friendly = handleGeminiError(err, 'regenerate cover image');
            setError(friendly.message);
        } finally {
            setIsLoading(false);
        }
    };

    // --- EDITOR HANDLERS ---
    
    // Updates the main formatted transcript when edited by a human expert
    const handleUpdateTranscript = (newText: string) => {
        setFormattedTranscript(newText);
    };

    // Updates a specific language in Turbo Mode when edited by a human expert
    const handleUpdateTurboTranslation = (lang: string, newText: string) => {
        setTurboTranslations(prev => ({
            ...prev,
            [lang]: { ...prev[lang], text: newText }
        }));
    };

    // --- TURBO SELECTION HANDLERS ---
    const toggleTurboLanguage = (lang: string) => {
        setTurboTargetLanguages(prev => {
            if (prev.includes(lang)) return prev.filter(l => l !== lang);
            return [...prev, lang];
        });
    };

    const selectAllTurboLanguages = () => {
        setTurboTargetLanguages(LANGUAGES.filter(l => l !== 'Auto-Detect'));
    };

    const deselectAllTurboLanguages = () => {
        setTurboTargetLanguages([]);
    };


    const canClear = (liveTranscript || formattedTranscript || selectedFiles.length > 0 || error) && !isRecording && !isLoading;
    const canSave = (liveTranscript || formattedTranscript) && !isRecording && !isLoading;
    const hasSourceContent = (!!liveTranscript || !!formattedTranscript) && !isRecording;

    const { isListening: isVoiceCommandActive } = useVoiceControl({
        isRecording,
        onStartRecording: startRecording,
        onSaveSession: handleSaveSession
    });

    return (
        <div className="min-h-screen bg-gray-900 text-gray-100 flex flex-col items-center p-4 sm:p-6 md:p-8 font-sans">
             
            <JobBoard 
                isOpen={isJobBoardOpen} 
                onClose={() => setIsJobBoardOpen(false)} 
            />

            <ProofreaderPortal 
                isOpen={isExpertPortalOpen}
                onClose={() => setIsExpertPortalOpen(false)}
                onOpenJobBoard={() => setIsJobBoardOpen(true)}
            />

            <AdminDashboard
                isOpen={isAdminDashboardOpen}
                onClose={() => setIsAdminDashboardOpen(false)}
            />

             <div className="absolute top-4 right-4 flex items-center space-x-2 z-50">
                {isRecording ? (
                    <div className="flex items-center text-xs text-red-400 bg-red-900/30 px-2 py-1 rounded-full border border-red-800">
                         <span className="w-2 h-2 bg-red-500 rounded-full mr-2 animate-pulse"></span>
                         Listening for "Stop Recording"...
                    </div>
                ) : isVoiceCommandActive ? (
                    <div className="flex items-center text-xs text-green-400 bg-green-900/30 px-2 py-1 rounded-full border border-green-800" title="Say 'Start Recording' or 'Save Session'">
                        <MicIcon className="w-3 h-3 mr-1" />
                        Voice Commands Active
                    </div>
                ) : null}
            </div>

            <div className="w-full max-w-7xl mx-auto flex flex-col flex-grow">
                <Header />
                <main className="flex-grow flex flex-col mt-8">
                    <div className="w-full flex flex-col md:flex-row items-center justify-center gap-4 md:gap-6 mb-4 flex-wrap relative">
                        <MicrophoneSelector 
                            selectedDeviceId={selectedDeviceId}
                            onDeviceChange={setSelectedDeviceId}
                            disabled={isRecording || isLoading}
                            permissionGranted={permissionGranted}
                        />
                        <LanguageSelector 
                            inputLanguage={inputLanguage}
                            onInputLanguageChange={setInputLanguage}
                            outputLanguage={outputLanguage}
                            onOutputLanguageChange={setOutputLanguage}
                            disabled={isRecording || isLoading}
                        />
                        <ThemeSelector 
                            selectedTheme={theme} 
                            onThemeChange={handleThemeChange}
                            disabled={isRecording || isLoading}
                        />
                         {canSave && (
                            <SessionManager 
                                savedSessions={savedSessions} 
                                onSaveSession={manualSaveSession} 
                                onLoadSession={handleLoadSession} 
                                onDeleteSession={handleDeleteSession}
                                canSave={canSave}
                                isDisabled={isRecording || isLoading}
                            />
                        )}
                         {canClear && (
                            <button
                                onClick={handleClear}
                                className="p-2.5 text-sm font-medium text-gray-400 bg-gray-800/80 rounded-md hover:bg-red-900/40 hover:text-red-300 transition-colors duration-200 border border-gray-700"
                                title="Clear All"
                            >
                                <ClearIcon className="w-5 h-5" />
                                <span className="sr-only">Clear All</span>
                            </button>
                        )}
                    </div>
                    
                    <div className="w-full flex justify-center mt-2 mb-8">
                        <div className="bg-gray-800/50 p-1 rounded-lg flex border border-gray-700">
                            <button
                                onClick={() => setInputMode('file')}
                                className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${inputMode === 'file' ? 'bg-gray-700 text-white shadow-sm' : 'text-gray-400 hover:text-white'}`}
                            >
                                <span className="flex items-center gap-2">
                                    <DocumentTextIcon className="w-4 h-4" />
                                    Files & Mic
                                </span>
                            </button>
                             <button
                                onClick={() => setInputMode('url')}
                                className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${inputMode === 'url' ? 'bg-gray-700 text-white shadow-sm' : 'text-gray-400 hover:text-white'}`}
                            >
                                <span className="flex items-center gap-2">
                                    <GlobeIcon className="w-4 h-4" />
                                    Web Import
                                </span>
                            </button>
                        </div>
                    </div>

                    {!liveTranscript && !formattedTranscript && !isLoading && (
                        <div className="flex flex-col items-center justify-center gap-8 animate-in fade-in zoom-in duration-300 mb-8">
                            
                             {inputMode === 'file' ? (
                                <>
                                    <Controls 
                                        isRecording={isRecording} 
                                        isLoading={isLoading} 
                                        onToggleRecording={handleToggleRecording} 
                                    />
                                    <div className="w-full border-t border-gray-800 relative my-4 max-w-sm">
                                        <span className="absolute left-1/2 -top-3 -translate-x-1/2 bg-gray-900 px-3 text-xs text-gray-500 font-medium">OR</span>
                                    </div>
                                    <FileUpload 
                                        selectedFiles={selectedFiles} 
                                        onFileSelect={handleFileSelect} 
                                        onTranscribe={handleTranscribeFile}
                                        isLoading={isLoading}
                                        isRecording={isRecording}
                                    />
                                </>
                             ) : (
                                <UrlInput 
                                    onUrlSubmit={handleUrlSubmit}
                                    isLoading={isLoading}
                                    isRecording={isRecording}
                                />
                             )}
                        </div>
                    )}

                    {(liveTranscript || formattedTranscript || isLoading) && !isTurboMode && (
                        <TranscriptionDisplay 
                            liveTranscript={liveTranscript} 
                            formattedTranscript={formattedTranscript} 
                            isRecording={isRecording}
                            isLoading={isLoading}
                            theme={theme}
                            coverImageData={coverImageData}
                            scriptureOptions={scriptureOptions}
                            onTranscriptChange={handleUpdateTranscript}
                            language={outputLanguage}
                        />
                    )}

                    {isTurboMode && (
                        <TurboTranslationGrid 
                            translations={turboTranslations}
                            isLoading={isTurboGenerating}
                            progress={turboProgress}
                            theme={theme}
                            coverImageData={coverImageData}
                            scriptureOptions={scriptureOptions}
                            onGenerate={handleTurboGenerate}
                            hasSourceContent={!!(fullTranscriptRef.current || formattedTranscript)}
                            onUpdateTranslation={handleUpdateTurboTranslation}
                            selectedLanguages={turboTargetLanguages}
                            onToggleLanguage={toggleTurboLanguage}
                            onSelectAll={selectAllTurboLanguages}
                            onDeselectAll={deselectAllTurboLanguages}
                        />
                    )}
                    
                    {/* Turbo Mode Toggle - Only show if we have content or are in Turbo Mode */}
                    {(formattedTranscript || isTurboMode) && !isRecording && !isLoading && (
                        <div className="fixed bottom-24 right-8 z-40 animate-in slide-in-from-right duration-500">
                            <button
                                onClick={() => setIsTurboMode(!isTurboMode)}
                                className={`flex items-center gap-2 px-6 py-3 rounded-full font-bold shadow-2xl transition-all transform hover:scale-105 ${
                                    isTurboMode 
                                    ? 'bg-gray-800 text-white border border-purple-500/50' 
                                    : 'bg-gradient-to-r from-purple-600 to-pink-600 text-white'
                                }`}
                            >
                                {isTurboMode ? (
                                    <>
                                        <DocumentTextIcon className="w-5 h-5" />
                                        Single View
                                    </>
                                ) : (
                                    <>
                                        <SparklesIcon className="w-5 h-5" />
                                        Turbo Mode
                                    </>
                                )}
                            </button>
                        </div>
                    )}

                </main>
                <Footer 
                    onOpenJobBoard={() => setIsJobBoardOpen(true)}
                    onOpenExpertPortal={() => setIsExpertPortalOpen(true)}
                    onOpenAdminDashboard={() => setIsAdminDashboardOpen(true)}
                />
            </div>
        </div>
    );
};

export default App;
