import React, { useState, useEffect, useRef } from 'react';

interface DiffItem {
    word: string;
    status: 'correct' | 'poor' | 'missing';
    score: number;
    spoken?: string;
}

interface AnalysisResult {
    score: number;
    diff: DiffItem[];
}

const SUGGESTED_PHRASES = [
    "G'day mate, how's it going?",
    "The quick brown fox jumps over the lazy dog.",
    "I reckon it's going to rain this arvo.",
    "No worries, she'll be right.",
    "Can you tell me the way to the nearest station?",
    "I'd like to order a flat white, please."
];

export default function TrainingSession() {
    const [referenceText, setReferenceText] = useState(SUGGESTED_PHRASES[0]);
    const [isListening, setIsListening] = useState(false);
    const [spokenText, setSpokenText] = useState("");
    const [result, setResult] = useState<AnalysisResult | null>(null);
    const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
    const [selectedVoice, setSelectedVoice] = useState<SpeechSynthesisVoice | null>(null);

    // Web Speech API interfaces
    const recognitionRef = useRef<any>(null);

    useEffect(() => {
        // Initialize TTS voices
        const loadVoices = () => {
            const v = window.speechSynthesis.getVoices();
            setVoices(v);
            // Prefer Australian voice
            const auVoice = v.find(voice => voice.lang === 'en-AU' || voice.name.includes('Australian'));
            if (auVoice) setSelectedVoice(auVoice);
            else setSelectedVoice(v[0]);
        };

        loadVoices();
        window.speechSynthesis.onvoiceschanged = loadVoices;

        // Initialize STT
        if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
            const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
            recognitionRef.current = new SpeechRecognition();
            recognitionRef.current.continuous = false;
            recognitionRef.current.lang = 'en-AU'; // Prefer Australian English recognition
            recognitionRef.current.interimResults = false;

            recognitionRef.current.onstart = () => setIsListening(true);
            recognitionRef.current.onend = () => setIsListening(false);

            recognitionRef.current.onresult = (event: any) => {
                const transcript = event.results[0][0].transcript;
                setSpokenText(transcript);
                analyzePronunciation(transcript);
            };

            recognitionRef.current.onerror = (event: any) => {
                console.error("Speech recognition error", event.error);
                setIsListening(false);
            };
        } else {
            alert("Your browser does not support Speech Recognition. Please use Chrome.");
        }
    }, []);

    const analyzePronunciation = async (spoken: string) => {
        try {
            const response = await fetch('http://localhost:8000/api/analyze', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    spoken_text: spoken,
                    reference_text: referenceText
                })
            });
            const data = await response.json();
            setResult(data);

            // Save to local storage
            const history = JSON.parse(localStorage.getItem('pronunciation_history') || '[]');
            history.push({
                date: new Date().toISOString(),
                score: data.score,
                text: referenceText
            });
            // Keep last 10
            if (history.length > 10) history.shift();
            localStorage.setItem('pronunciation_history', JSON.stringify(history));
            // Dispatch custom event to notify chart update
            window.dispatchEvent(new Event('historyUpdated'));

        } catch (error) {
            console.error("Analysis failed", error);
        }
    };

    const toggleListening = () => {
        if (isListening) {
            recognitionRef.current?.stop();
        } else {
            setSpokenText("");
            setResult(null);
            recognitionRef.current?.start();
        }
    };

    const speakReference = () => {
        if (!selectedVoice) return;
        const utterance = new SpeechSynthesisUtterance(referenceText);
        utterance.voice = selectedVoice;
        window.speechSynthesis.speak(utterance);
    };

    return (
        <div className="max-w-2xl mx-auto bg-white rounded-2xl shadow-xl overflow-hidden border border-gray-100">
            <div className="p-8 space-y-8">

                {/* Input Section */}
                <div className="space-y-4">
                    <label className="block text-sm font-medium text-gray-500 uppercase tracking-widest">
                        Phrase to Practice
                    </label>
                    <div className="relative">
                        <textarea
                            className="w-full text-2xl font-medium text-gray-800 border-b-2 border-gray-200 focus:border-emerald-500 outline-none py-2 bg-transparent resize-none transition-colors"
                            rows={2}
                            value={referenceText}
                            onChange={(e) => setReferenceText(e.target.value)}
                        />
                        <button
                            onClick={speakReference}
                            className="absolute right-2 top-2 p-2 rounded-full hover:bg-gray-100 text-emerald-600 transition-colors"
                            title="Listen to phrase (Australian)"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M19.114 5.636a9 9 0 010 12.728M16.463 8.288a5.25 5.25 0 010 7.424M6.75 8.25l4.72-4.72a.75.75 0 011.28.53v15.88a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z" />
                            </svg>
                        </button>
                    </div>

                    <div className="flex gap-2 overflow-x-auto pb-2">
                        {SUGGESTED_PHRASES.map((phrase, i) => (
                            <button
                                key={i}
                                onClick={() => setReferenceText(phrase)}
                                className="whitespace-nowrap px-3 py-1 rounded-full bg-gray-100 text-sm text-gray-600 hover:bg-emerald-50 hover:text-emerald-700 transition"
                            >
                                {phrase.substring(0, 20)}...
                            </button>
                        ))}
                    </div>
                </div>

                {/* Controls */}
                <div className="flex justify-center">
                    <button
                        onClick={toggleListening}
                        className={`
              relative w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300 shadow-lg
              ${isListening ? 'bg-red-500 scale-110' : 'bg-emerald-500 hover:bg-emerald-600'}
            `}
                    >
                        {isListening ? (
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-8 h-8 text-white">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 7.5A2.25 2.25 0 017.5 5.25h9a2.25 2.25 0 012.25 2.25v9a2.25 2.25 0 01-2.25 2.25h-9a2.25 2.25 0 01-2.25-2.25v-9z" />
                            </svg>
                        ) : (
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-8 h-8 text-white ml-1">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z" />
                            </svg>
                        )}

                        {/* Visualizer Ring */}
                        {isListening && (
                            <>
                                <div className="absolute inset-0 rounded-full border-4 border-red-200 opacity-75 animate-ping"></div>
                                <div className="absolute -inset-3 rounded-full border border-red-100 opacity-50 animate-pulse"></div>
                            </>
                        )}
                    </button>
                </div>

                {/* Visual Feedback Text */}
                <div className="h-8 text-center">
                    {isListening && <span className="text-red-500 font-medium tracking-wide animate-pulse">Listening...</span>}
                </div>

                {/* Result Area */}
                {result && (
                    <div className="bg-gray-50 rounded-xl p-6 border border-gray-100 animate-in fade-in slide-in-from-bottom-4">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-semibold text-gray-800">Feedback</h3>
                            <div className={`
                        px-4 py-1 rounded-full text-sm font-bold
                        ${result.score >= 80 ? 'bg-green-100 text-green-700' :
                                    result.score >= 50 ? 'bg-yellow-100 text-yellow-700' :
                                        'bg-red-100 text-red-700'}
                    `}>
                                {result.score}% Match
                            </div>
                        </div>

                        <div className="flex flex-wrap gap-2 text-xl leading-relaxed">
                            {result.diff.map((item, idx) => (
                                <span key={idx} className={`
                            px-1 rounded
                            ${item.status === 'correct' ? 'text-gray-800' :
                                        item.status === 'poor' ? 'bg-red-100 text-red-600 decoration-red-400 underline decoration-wavy' :
                                            'bg-gray-200 text-gray-400 line-through'}
                        `}>
                                    {item.word}
                                </span>
                            ))}
                        </div>
                        {spokenText && (
                            <div className="mt-4 text-sm text-gray-500">
                                You said: "{spokenText}"
                            </div>
                        )}
                    </div>
                )}

            </div>
        </div>
    );
}
