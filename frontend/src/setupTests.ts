import '@testing-library/jest-dom';

// Mock Web Speech API and HTMLMediaElement for jsdom
if (typeof window !== 'undefined') {
    window.HTMLMediaElement.prototype.play = () => Promise.resolve();
    window.HTMLMediaElement.prototype.pause = () => {};

    // Mock SpeechSynthesis
    window.speechSynthesis = {
        getVoices: () => [],
        onvoiceschanged: null,
        speak: () => {},
        cancel: () => {},
        pause: () => {},
        resume: () => {},
        pending: false,
        speaking: false,
        paused: false,
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => true
    } as any;

    // Mock SpeechRecognition
    (window as any).webkitSpeechRecognition = class {
        continuous = false;
        lang = 'en-AU';
        interimResults = false;
        start = () => {};
        stop = () => {};
        abort = () => {};
        onstart = null;
        onend = null;
        onresult = null;
        onerror = null;
        constructor() {
            (window as any)._lastRecognitionInstance = this;
        }
    };
}
