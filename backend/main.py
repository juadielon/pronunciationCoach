from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import jellyfish
import Levenshtein
import re
import io
import edge_tts
import difflib

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Supported Australian Neural Voices
AU_VOICES = [
    {
        "id": "en-AU-NatashaNeural",
        "name": "Natasha (Female AU)",
        "gender": "Female",
        "description": "Natural Australian female voice with authentic inflection."
    },
    {
        "id": "en-AU-WilliamNeural",
        "name": "William (Male AU)",
        "gender": "Male",
        "description": "Natural Australian male voice with classic Australian accent."
    }
]

# Slang and colloquial pronunciation mapping for normalisation
# Maps alternative spoken transcripts / spellings to canonical reference tokens
SLANG_CANONICAL_MAP = {
    "good day": "gday",
    "g day": "gday",
    "g'day": "gday",
    "gday": "gday",
    "afternoon": "arvo",
    "barbecue": "barbie",
    "barbeque": "barbie",
    "bbq": "barbie",
    "service station": "servo",
    "gas station": "servo",
    "breakfast": "brekkie",
    "she will": "shell",
    "she'll": "shell",
    "how is": "hows",
    "how's": "hows",
    "it is": "its",
    "it's": "its",
}

class AnalyseRequest(BaseModel):
    spoken_text: str
    reference_text: str

def clean_text(text: str) -> str:
    # Preserve words whilst stripping punctuation (handles g'day -> gday seamlessly)
    cleaned = re.sub(r"[^\w\s]", "", text).lower().strip()
    return cleaned

def normalise_slang(text: str) -> str:
    normalised = text.lower()
    for phrase, canonical in SLANG_CANONICAL_MAP.items():
        pattern = r"\b" + re.escape(phrase) + r"\b"
        normalised = re.sub(pattern, canonical, normalised)
    return normalised

def get_phonetic_code(word: str) -> str:
    # Special Australian slang handling for Metaphone
    # "gday" often gets parsed awkwardly; canonical Australian phonetic is /ɡəˈdeɪ/ -> KD / GT
    if word == "gday":
        return "KT"
    if word == "arvo":
        return "ARF"
    return jellyfish.metaphone(word)

@app.get("/")
def read_root():
    return {"message": "Australian Pronunciation Coach API"}

@app.get("/api/voices")
def get_voices():
    return {"voices": AU_VOICES}

@app.get("/api/tts")
async def generate_tts(
    text: str = Query(..., min_length=1, max_length=500),
    voice: str = Query("en-AU-NatashaNeural"),
    slow: bool = Query(False)
):
    valid_voice_ids = [v["id"] for v in AU_VOICES]
    if voice not in valid_voice_ids:
        voice = "en-AU-NatashaNeural"

    rate = "-20%" if slow else "+0%"

    try:
        communicate = edge_tts.Communicate(text=text, voice=voice, rate=rate)
        audio_stream = io.BytesIO()

        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                audio_stream.write(chunk["data"])

        audio_stream.seek(0)
        return StreamingResponse(
            audio_stream,
            media_type="audio/mpeg",
            headers={
                "Content-Disposition": f'inline; filename="pronunciation.mp3"',
                "Cache-Control": "public, max-age=3600"
            }
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"TTS generation failed: {str(e)}")

@app.post("/api/analyze")
def analyse_pronunciation(request: AnalyseRequest):
    # Normalise slang & colloquial forms before alignment
    spoken_normalised = normalise_slang(clean_text(request.spoken_text))
    reference_normalised = normalise_slang(clean_text(request.reference_text))

    if not spoken_normalised:
        return {"score": 0, "diff": []}

    spoken_words = spoken_normalised.split()
    reference_words = reference_normalised.split()

    # Raw reference words for user display
    display_reference_words = clean_text(request.reference_text).split()

    # 1. Phonetic Similarity Score
    spoken_phonetic = " ".join([get_phonetic_code(w) for w in spoken_words])
    reference_phonetic = " ".join([get_phonetic_code(w) for w in reference_words])

    phonetic_similarity = Levenshtein.ratio(spoken_phonetic, reference_phonetic)
    score = int(phonetic_similarity * 100)

    # 2. Word-by-word diff for visualising feedback
    diff = []
    matcher = difflib.SequenceMatcher(None, reference_words, spoken_words)

    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal":
            for i in range(i1, i2):
                word_label = display_reference_words[i] if i < len(display_reference_words) else reference_words[i]
                diff.append({"word": word_label, "status": "correct", "score": 100})
        elif tag == "replace":
            for i in range(i1, i2):
                word_label = display_reference_words[i] if i < len(display_reference_words) else reference_words[i]
                spoken_chunk = " ".join(spoken_words[j1:j2])

                # Check phonetic match even if strings differ slightly
                ref_ph = get_phonetic_code(reference_words[i])
                matched_ph = False
                for sw in spoken_words[j1:j2]:
                    if get_phonetic_code(sw) == ref_ph:
                        matched_ph = True
                        break

                if matched_ph:
                    diff.append({"word": word_label, "status": "correct", "score": 90, "spoken": spoken_chunk})
                else:
                    diff.append({"word": word_label, "status": "poor", "score": 0, "spoken": spoken_chunk})
        elif tag == "delete":
            for i in range(i1, i2):
                word_label = display_reference_words[i] if i < len(display_reference_words) else reference_words[i]
                diff.append({"word": word_label, "status": "missing", "score": 0})
        elif tag == "insert":
            pass

    return {
        "score": score,
        "phonetic_ref": reference_phonetic,
        "phonetic_spoken": spoken_phonetic,
        "diff": diff
    }
