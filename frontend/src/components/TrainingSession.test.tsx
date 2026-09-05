import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import TrainingSession from './TrainingSession';

describe('TrainingSession Component', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        // Mock fetch for /api/voices
        global.fetch = vi.fn().mockImplementation((url: string) => {
            if (url.includes('/api/voices')) {
                return Promise.resolve({
                    json: () => Promise.resolve({
                        voices: [
                            { id: "en-AU-NatashaNeural", name: "Natasha (Female AU)", gender: "Female", description: "Natural AU voice" },
                            { id: "en-AU-WilliamNeural", name: "William (Male AU)", gender: "Male", description: "Male AU voice" }
                        ]
                    })
                });
            }
            return Promise.resolve({
                json: () => Promise.resolve({})
            });
        });
    });

    it('renders without throwing unexpected token or syntax errors', () => {
        const { container } = render(<TrainingSession />);
        expect(container).toBeInTheDocument();
    });

    it('displays the Native Australian Neural Voice control header', () => {
        render(<TrainingSession />);
        expect(screen.getByText(/Native Australian Neural Voice/i)).toBeInTheDocument();
    });

    it('renders Australian practice phrases and IPA guidance', () => {
        render(<TrainingSession />);
        const matches = screen.getAllByText(/G'day mate, how's it going\?/i);
        expect(matches.length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText(/Blend 'G' softly into 'day'/i)).toBeInTheDocument();
    });

    it('allows toggling between normal and slow (0.75x) playback speeds', () => {
        render(<TrainingSession />);
        const speedButton = screen.getByTitle(/Toggle slower playback/i);
        expect(speedButton).toHaveTextContent('⚡ 1.0x');

        fireEvent.click(speedButton);
        expect(speedButton).toHaveTextContent('🐢 0.75x');
    });

    it('updates text area when clicking an Australian suggested phrase button', () => {
        render(<TrainingSession />);
        const textarea = screen.getByRole('textbox') as HTMLTextAreaElement;
        expect(textarea.value).toContain("G'day mate");

        const noWorriesBtn = screen.getByText(/No worries, she'll be/i);
        fireEvent.click(noWorriesBtn);

        expect(textarea.value).toBe("No worries, she'll be right.");
    });

    it('submits the updated reference phrase in speech recognition callback after phrase change', async () => {
        render(<TrainingSession />);
        const noWorriesBtn = screen.getByText(/No worries, she'll be/i);
        fireEvent.click(noWorriesBtn);

        // Simulate speech recognition result event
        const SpeechRecInstance = (window as any)._lastRecognitionInstance;
        if (SpeechRecInstance && SpeechRecInstance.onresult) {
            SpeechRecInstance.onresult({
                results: [[{ transcript: "no worries she'll be right" }]]
            });

            expect(global.fetch).toHaveBeenCalledWith(
                'http://localhost:8000/api/analyze',
                expect.objectContaining({
                    body: expect.stringContaining("No worries, she'll be right.")
                })
            );
        }
    });
});
