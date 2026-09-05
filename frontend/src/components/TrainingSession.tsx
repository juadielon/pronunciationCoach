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

interface SuggestedPhrase {
    category: string;
    text: string;
    ipa: string;
    tip: string;
}

interface BackendVoice {
    id: string;
    name: string;
    gender: string;
    description: string;
}

const CATEGORISED_PHRASES: SuggestedPhrase[] = [
    {
        category: "Slang & Greetings",
        text: "G'day mate, how's it going?",
        ipa: "/ɡəˈdeɪ mæɪt haʊz ɪt ˈɡəʉɪŋ/",
        tip: "Blend 'G' softly into 'day' like /ɡəˈdeɪ/. Elongate 'mate' into /mæɪt/."
    },
    {
        category: "Slang & Greetings",
        text: "No worries, she'll be right.",
        ipa: "/nəʉ ˈwʌɹiz ʃiːl biː ɹɑɪt/",
        tip: "Vowels are wider. 'Right' diphthong opens towards /ɑɪ/."
    },
    {
        category: "Daily Life & Routine",
        text: "I reckon it's going to rain this arvo.",
        ipa: "/ɑɪ ˈɹekən ɪts ˈɡəʉɪŋ tə ɹæɪn ðɪs ˈaːvəʉ/",
        tip: "'Arvo' means afternoon. End with a relaxed /əʉ/."
    },
    {
        category: "Daily Life & Routine",
        text: "I'd like to order a flat white, please.",
        ipa: "/ɑɪd lɑɪk tə ˈoːdə ə flæt wɑɪt pliːz/",
        tip: "Non-rhotic accent: drop the 'r' in 'order' -> /oːdə/."
    },
    {
        category: "Colloquial Aussie",
        text: "Throw some snags on the barbie this weekend.",
        ipa: "/θɹəʉ sʌm snæɡz ɒn ðə ˈbaːbi ðɪs ˈwiːkend/",
        tip: "Non-rhotic 'barbie' -> /ˈbaːbi/. 'Snags' = sausages."
    },
    {
        category: "Everyday Phrasing",
        text: "Can you tell me the way to the nearest station?",
        ipa: "/kæn jʉː tel miː ðə wæɪ tə ðə ˈnɪəɹəst ˈstæɪʃən/",
        tip: "Australian /æɪ/ diphthong in 'way' and 'station'."
    }
];

export default function TrainingSession() {
    const [referenceText, setReferenceText] = useState(CATEGORISED_PHRASES[0].text);
    const [activePhraseInfo, setActivePhraseInfo] = useState<SuggestedPhrase | null>(CATEGORISED_PHRASES[0]);
    const [isListening, setIsListening] = useState(false);
    const [spokenText, setSpokenText] = useState("");
    const [result, setResult] = useState<AnalysisResult | null>(null);

    // Audio states: Teacher (Neural TTS) & User Recording
    const [voices, setVoices] = useState<BackendVoice[]>([
        { id: "en-AU-NatashaNeural", name: "Natasha (Female AU)", gender: "Female", description: "Natural Australian female voice" },
        { id: "en-AU-WilliamNeural", name: "William (Male AU)", gender: "Male", description: "Natural Australian male voice" }
    ]);
    const [selectedVoiceId, setSelectedVoiceId] = useState("en-AU-NatashaNeural");
    const [isSlowMode, setIsSlowMode] = useState(false);
    const [isTeacherPlaying, setIsTeacherPlaying] = useState(false);

    // User mic audio recording
    const [userAudioUrl, setUserAudioUrl] = useState<string | null>(null);
    const [isUserPlaying, setIsUserPlaying] = useState(false);

    const referenceTextRef = useRef(referenceText);
    referenceTextRef.current = referenceText;

    const recognitionRef = useRef<any>(null);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<Blob[]>([]);
    const teacherAudioRef = useRef<HTMLAudioElement | null>(null);
    const userAudioRef = useRef<HTMLAudioElement | null>(null);

    useEffect(() => {
        // Fetch voices from backend
        fetch('http://localhost:8000/api/voices')
            .then(res => res.json())
            .then(data => {
                if (data.voices && data.voices.length > 0) {
                    setVoices(data.voices);
                    setSelectedVoiceId(data.voices[0].id);
                }
            })
            .catch(() => {
                // Fallback already pre-populated
            });

        // Initialise Speech Recognition
        if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
            const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
            recognitionRef.current = new SpeechRecognition();
            recognitionRef.current.continuous = false;
            recognitionRef.current.lang = 'en-AU';
            recognitionRef.current.interimResults = false;

            recognitionRef.current.onstart = () => {
                setIsListening(true);
            };

            recognitionRef.current.onend = () => {
                setIsListening(false);
                stopMediaRecording();
            };

            recognitionRef.current.onresult = (event: any) => {
                const transcript = event.results[0][0].transcript;
                setSpokenText(transcript);
                analysePronunciation(transcript);
            };

            recognitionRef.current.onerror = (event: any) => {
                console.error("Speech recognition error", event.error);
                setIsListening(false);
                stopMediaRecording();
            };
        } else {
            alert("Your browser does not support Speech Recognition. Please use Chrome or Edge.");
        }

        return () => {
            if (teacherAudioRef.current) {
                teacherAudioRef.current.pause();
            }
            if (userAudioRef.current) {
                userAudioRef.current.pause();
            }
        };
    }, []);

    // Start audio recording with MediaRecorder
    const startMediaRecording = async () => {
        audioChunksRef.current = [];
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const mediaRecorder = new MediaRecorder(stream);
            mediaRecorderRef.current = mediaRecorder;

            mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    audioChunksRef.current.push(event.data);
                }
            };

            mediaRecorder.onstop = () => {
                const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
                const audioUrl = URL.createObjectURL(audioBlob);
                setUserAudioUrl(audioUrl);
                // Stop all tracks to release mic
                stream.getTracks().forEach(track => track.stop());
            };

            mediaRecorder.start();
        } catch (err) {
            console.warn("Could not start MediaRecorder for playback", err);
        }
    };

    const stopMediaRecording = () => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
        }
    };

    const analysePronunciation = async (spoken: string) => {
        const currentRef = referenceTextRef.current;
        try {
            const response = await fetch('http://localhost:8000/api/analyze', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    spoken_text: spoken,
                    reference_text: currentRef
                })
            });
            const data = await response.json();
            setResult(data);

            // Save to local storage history
            const history = JSON.parse(localStorage.getItem('pronunciation_history') || '[]');
            history.push({
                date: new Date().toISOString(),
                score: data.score,
                text: currentRef
            });
            if (history.length > 10) history.shift();
            localStorage.setItem('pronunciation_history', JSON.stringify(history));
            window.dispatchEvent(new Event('historyUpdated'));
        } catch (error) {
            console.error("Analysis failed", error);
        }
    };

    const toggleListening = () => {
        if (isListening) {
            recognitionRef.current?.stop();
            stopMediaRecording();
        } else {
            setSpokenText("");
            setResult(null);
            setUserAudioUrl(null);
            startMediaRecording();
            try {
                recognitionRef.current?.start();
            } catch (e) {
                console.error("Error starting recognition:", e);
            }
        }
    };

    const playTeacherAudio = () => {
        if (isTeacherPlaying && teacherAudioRef.current) {
            teacherAudioRef.current.pause();
            setIsTeacherPlaying(false);
            return;
        }

        const url = `http://localhost:8000/api/tts?text=${encodeURIComponent(referenceText)}&voice=${encodeURIComponent(selectedVoiceId)}&slow=${isSlowMode}`;
        const audio = new Audio(url);
        teacherAudioRef.current = audio;
        setIsTeacherPlaying(true);

        audio.onended = () => setIsTeacherPlaying(false);
        audio.onerror = (e) => {
            console.error("Teacher audio failed to load:", e);
            setIsTeacherPlaying(false);
        };

        audio.play().catch(err => {
            console.error("Audio playback prevented:", err);
            setIsTeacherPlaying(false);
        });
    };

    const playUserAudio = () => {
        if (!userAudioUrl) return;
        if (isUserPlaying && userAudioRef.current) {
            userAudioRef.current.pause();
            setIsUserPlaying(false);
            return;
        }

        const audio = new Audio(userAudioUrl);
        userAudioRef.current = audio;
        setIsUserPlaying(true);

        audio.onended = () => setIsUserPlaying(false);
        audio.onerror = () => setIsUserPlaying(false);

        audio.play().catch(err => {
            console.error("User playback error:", err);
            setIsUserPlaying(false);
        });
    };

    const selectPhrase = (phrase: SuggestedPhrase) => {
        setReferenceText(phrase.text);
        setActivePhraseInfo(phrase);
        setResult(null);
        setSpokenText("");
        setUserAudioUrl(null);
    };

    return (
        <div className="max-w-3xl mx-auto bg-white rounded-2xl shadow-xl overflow-hidden border border-gray-100">
            <div className="p-8 space-y-8">

                {/* Teacher Voice & Accent Controls */}
                <div className="bg-emerald-50/70 rounded-xl p-4 border border-emerald-100 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <span className="text-2xl">🇦🇺</span>
                        <div>
                            <div className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                                Native Australian Neural Voice
                            </div>
                            <div className="text-xs text-emerald-600">
                                Powered by Microsoft Azure Neural TTS (Authentic G'day / slang pronunciation)
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        {/* Voice Selector */}
                        <select
                            value={selectedVoiceId}
                            onChange={(e) => setSelectedVoiceId(e.target.value)}
                            className="text-xs font-semibold bg-white border border-emerald-200 rounded-lg px-2.5 py-1.5 text-gray-700 outline-none focus:ring-2 focus:ring-emerald-400"
                        >
                            {voices.map(v => (
                                <option key={v.id} value={v.id}>{v.name}</option>
                            ))}
                        </select>

                        {/* Speed Toggle */}
                        <button
                            onClick={() => setIsSlowMode(!isSlowMode)}
                            className={`text-xs font-semibold px-2.5 py-1.5 rounded-lg border transition-colors ${
                                isSlowMode
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-100/50'
                            }`}
                            title="Toggle slower playback (0.75x) for ear training"
                        >
                            {isSlowMode ? '🐢 0.75x' : '⚡ 1.0x'}
                        </button>
                    </div>
                </div>

                {/* Input Section */}
                <div className="space-y-4">
                    <div className="flex justify-between items-center">
                        <label className="block text-sm font-medium text-gray-500 uppercase tracking-widest">
                            Phrase to Practise
                        </label>
                        <span className="text-xs text-gray-400 font-mono">
                            Type any custom sentence or pick below
                        </span>
                    </div>

                    <div className="relative">
                        <textarea
                            className="w-full text-2xl font-medium text-gray-800 border-b-2 border-gray-200 focus:border-emerald-500 outline-none py-2 pr-12 bg-transparent resize-none transition-colors"
                            rows={2}
                            value={referenceText}
                            onChange={(e) => {
                                setReferenceText(e.target.value);
                                setActivePhraseInfo(null);
                            }}
                        />
                        <button
                            onClick={playTeacherAudio}
                            className={`absolute right-2 top-2 p-2.5 rounded-full transition-all ${
                                isTeacherPlaying
                                    ? 'bg-emerald-500 text-white animate-pulse'
                                    : 'hover:bg-emerald-50 text-emerald-600'
                            }`}
                            title="Listen to native Australian teacher"
                        >
                            {isTeacherPlaying ? (
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25v13.5m-7.5-13.5v13.5" />
                                </svg>
                            ) : (
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" className="w-6 h-6">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M19.114 5.636a9 9 0 010 12.728M16.463 8.288a5.25 5.25 0 010 7.424M6.75 8.25l4.72-4.72a.75.75 0 011.28.53v15.88a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z" />
                                </svg>
                            )}
                        </button>
                    </div>

                    {/* Pronunciation & IPA guidance card */}
                    {activePhraseInfo && (
                        <div className="bg-amber-50/70 border border-amber-200/60 rounded-xl p-3.5 text-xs space-y-1">
                            <div className="flex items-center gap-2">
                                <span className="font-semibold text-amber-900">IPA:</span>
                                <span className="font-mono text-amber-800 bg-amber-100/60 px-2 py-0.5 rounded">
                                    {activePhraseInfo.ipa}
                                </span>
                            </div>
                            <div className="text-amber-800">
                                <span className="font-semibold">Accent Tip:</span> {activePhraseInfo.tip}
                            </div>
                        </div>
                    )}

                    {/* Curated Australian Slang & Phrases */}
                    <div>
                        <div className="text-xs text-gray-400 font-semibold uppercase mb-2 tracking-wider">
                            Suggested Australian Expressions:
                        </div>
                        <div className="flex gap-2 overflow-x-auto pb-2">
                            {CATEGORISED_PHRASES.map((phrase, i) => (
                                <button
                                    key={i}
                                    onClick={() => selectPhrase(phrase)}
                                    className={`whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-medium transition ${
                                        referenceText === phrase.text
                                            ? 'bg-emerald-600 text-white shadow-sm'
                                            : 'bg-gray-100 text-gray-600 hover:bg-emerald-50 hover:text-emerald-700'
                                    }`}
                                >
                                    {phrase.text.length > 28 ? phrase.text.substring(0, 26) + "..." : phrase.text}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Microphone Recording Button */}
                <div className="flex flex-col items-center justify-center space-y-3">
                    <button
                        onClick={toggleListening}
                        className={`
              relative w-20 h-20 rounded-full flex items-center justify-center transition-all duration-300 shadow-lg
              ${isListening ? 'bg-red-500 scale-110 shadow-red-200' : 'bg-emerald-500 hover:bg-emerald-600 shadow-emerald-200'}
            `}
                    >
                        {isListening ? (
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-8 h-8 text-white">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 7.5A2.25 2.25 0 017.5 5.25h9a2.25 2.25 0 012.25 2.25v9a2.25 2.25 0 01-2.25 2.25h-9a2.25 2.25 0 01-2.25-2.25v-9z" />
                            </svg>
                        ) : (
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-8 h-8 text-white ml-0.5">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z" />
                            </svg>
                        )}

                        {/* Visualiser Ring */}
                        {isListening && (
                            <>
                                <div className="absolute inset-0 rounded-full border-4 border-red-200 opacity-75 animate-ping"></div>
                                <div className="absolute -inset-3 rounded-full border border-red-100 opacity-50 animate-pulse"></div>
                            </>
                        )}
                    </button>

                    <div className="h-5 text-center">
                        {isListening ? (
                            <span className="text-red-500 text-sm font-semibold tracking-wide animate-pulse">
                                Recording & Listening (en-AU)...
                            </span>
                        ) : (
                            <span className="text-gray-400 text-xs">
                                Click microphone to record your voice
                            </span>
                        )}
                    </div>
                </div>

                {/* Result Area & Comparison */}
                {result && (
                    <div className="bg-gray-50 rounded-2xl p-6 border border-gray-100 space-y-5 animate-in fade-in slide-in-from-bottom-4">
                        <div className="flex justify-between items-center">
                            <h3 className="text-lg font-semibold text-gray-800">Pronunciation Feedback</h3>
                            <div className={`
                                px-4 py-1 rounded-full text-sm font-bold
                                ${result.score >= 80 ? 'bg-green-100 text-green-700' :
                                    result.score >= 50 ? 'bg-yellow-100 text-yellow-700' :
                                        'bg-red-100 text-red-700'}
                            `}>
                                {result.score}% Match
                            </div>
                        </div>

                        {/* Alignment display */}
                        <div className="bg-white p-4 rounded-xl border border-gray-100">
                            <div className="text-xs uppercase text-gray-400 font-semibold mb-2 tracking-wider">Word Alignment:</div>
                            <div className="flex flex-wrap gap-2 text-xl leading-relaxed">
                                {result.diff.map((item, idx) => (
                                    <span key={idx} className={`
                                        px-2 py-0.5 rounded font-medium
                                        ${item.status === 'correct' ? 'text-gray-800 bg-gray-50' :
                                            item.status === 'poor' ? 'bg-red-100 text-red-600 underline decoration-wavy decoration-red-400' :
                                                'bg-gray-200 text-gray-400 line-through'}
                                    `}>
                                        {item.word}
                                    </span>
                                ))}
                            </div>
                        </div>

                        {/* Spoken Text transcript */}
                        {spokenText && (
                            <div className="text-sm text-gray-600 bg-white p-3 rounded-lg border border-gray-100">
                                <span className="font-semibold text-gray-700">Speech Recognised: </span>
                                "{spokenText}"
                            </div>
                        )}

                        {/* Dual Audio Comparison Bar */}
                        <div className="pt-2 border-t border-gray-200/60 flex flex-wrap items-center justify-between gap-3">
                            <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                                Ear Training Comparison:
                            </span>

                            <div className="flex items-center gap-3">
                                {/* Listen to Teacher */}
                                <button
                                    onClick={playTeacherAudio}
                                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                                        isTeacherPlaying
                                            ? 'bg-emerald-600 text-white'
                                            : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                    }`}
                                >
                                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                                        <path d="M10 3.75a.75.75 0 00-1.264-.546L4.703 7H3.167C2.467 7 2 7.467 2 8.167v3.666C2 12.533 2.467 13 3.167 13h1.536l4.033 3.796A.75.75 0 0010 16.25V3.75zM15.95 5.05a.75.75 0 00-1.06 1.06 7 7 0 010 9.9.75.75 0 001.06 1.06 8.5 8.5 0 000-12.02z" />
                                    </svg>
                                    {isTeacherPlaying ? "Playing Teacher..." : "Listen to Teacher"}
                                </button>

                                {/* Listen to Yourself */}
                                {userAudioUrl && (
                                    <button
                                        onClick={playUserAudio}
                                        className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                                            isUserPlaying
                                                ? 'bg-blue-600 text-white'
                                                : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                                        }`}
                                    >
                                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                                            <path d="M7 4a3 3 0 016 0v6a3 3 0 11-6 0V4z" />
                                            <path d="M5.5 9.64A.75.75 0 016.25 9a.75.75 0 01.75.75 3 3 0 006 0 .75.75 0 011.5 0 4.5 4.5 0 01-3.75 4.44V16.5h1.75a.75.75 0 010 1.5h-5a.75.75 0 010-1.5h1.75v-2.31A4.5 4.5 0 015.5 9.64z" />
                                        </svg>
                                        {isUserPlaying ? "Playing Recording..." : "Listen to Yourself"}
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                )}

            </div>
        </div>
    );
}
