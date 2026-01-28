import { useState, useEffect, useRef } from 'react';

// Extend the Window interface for Web Speech API
declare global {
    interface Window {
        SpeechRecognition: any;
        webkitSpeechRecognition: any;
    }
}

interface UseVoiceControlProps {
    isRecording: boolean;
    onStartRecording: () => void;
    onSaveSession: () => void;
}

export const useVoiceControl = ({ isRecording, onStartRecording, onSaveSession }: UseVoiceControlProps) => {
    const [isListening, setIsListening] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const recognitionRef = useRef<any>(null);

    useEffect(() => {
        // Check browser support
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            setError("Voice commands not supported in this browser.");
            return;
        }

        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = false;
        recognition.lang = 'en-US'; // Commands are in English

        recognition.onstart = () => {
            setIsListening(true);
            setError(null);
        };

        recognition.onend = () => {
            setIsListening(false);
            // Auto-restart if it wasn't stopped manually and we aren't recording
            if (!isRecording && recognitionRef.current) {
                try {
                    recognition.start();
                } catch (e) {
                    // Ignore start errors (e.g. if already started)
                }
            }
        };

        recognition.onerror = (event: any) => {
            const err = event.error;
            // Ignore common non-critical errors to prevent console spam
            // 'no-speech' happens frequently when the user pauses
            // 'aborted' happens when we stop/start programmatically
            if (err === 'no-speech' || err === 'aborted' || err === 'network') return;

            console.warn("Voice command error:", err);
            if (err === 'not-allowed') {
                setError("Microphone permission denied for voice commands.");
            }
        };

        recognition.onresult = (event: any) => {
            const last = event.results.length - 1;
            const command = event.results[last][0].transcript.trim().toLowerCase();
            
            console.log("Voice Command Detected:", command);

            // Simple command matching
            if (command.includes('start recording') || command.includes('begin recording')) {
                onStartRecording();
            } else if (command.includes('save session') || command.includes('save transcript')) {
                onSaveSession();
            }
        };

        recognitionRef.current = recognition;

        return () => {
            if (recognitionRef.current) {
                recognitionRef.current.stop();
                recognitionRef.current = null;
            }
        };
    }, []); // Only setup once on mount

    // Manage start/stop based on isRecording state
    useEffect(() => {
        const recognition = recognitionRef.current;
        if (!recognition) return;

        if (isRecording) {
            // Stop command listening when main recording is active to avoid conflict
            recognition.stop();
            setIsListening(false);
        } else {
            // Start command listening when idle
            try {
                recognition.start();
            } catch (e) {
                // Ignore if already started
            }
        }
    }, [isRecording]);

    return { isListening, error };
};
