from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import jellyfish
import Levenshtein
import re

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class AnalyzeRequest(BaseModel):
    spoken_text: str
    reference_text: str

def clean_text(text: str) -> str:
    return re.sub(r'[^\w\s]', '', text).lower().strip()

def get_phonetic_code(word: str) -> str:
    # Metaphone is good for English pronunciation
    return jellyfish.metaphone(word)

@app.get("/")
def read_root():
    return {"message": "Australian Pronunciation Coach API"}

@app.post("/api/analyze")
def analyze_pronunciation(request: AnalyzeRequest):
    spoken_clean = clean_text(request.spoken_text)
    reference_clean = clean_text(request.reference_text)

    if not spoken_clean:
        return {"score": 0, "diff": []}

    spoken_words = spoken_clean.split()
    reference_words = reference_clean.split()

    # 1. Phonetic Similarity Score
    # We compare the phonetic representation of the whole sentence
    spoken_phonetic = " ".join([get_phonetic_code(w) for w in spoken_words])
    reference_phonetic = " ".join([get_phonetic_code(w) for w in reference_words])
    
    # Levenshtein ratio gives 0-1 similarity
    phonetic_similarity = Levenshtein.ratio(spoken_phonetic, reference_phonetic)
    score = int(phonetic_similarity * 100)

    # 2. Word-by-word diff for visualization
    # We align based on the phonetic words
    diff = []
    
    # Simple alignment (this can be improved with Needleman-Wunsch for better gaps, 
    # but for now we iterate to show matches)
    
    # We'll use Levenshtein.editops to find insertions/deletions/substitutions on the PHONETIC strings
    # But mapping that back to words is tricky. 
    # Let's do a naive word walk for the MVP feedback:
    
    import difflib
    matcher = difflib.SequenceMatcher(None, reference_words, spoken_words)
    
    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == 'equal':
            for i in range(i1, i2):
                diff.append({"word": reference_words[i], "status": "correct", "score": 100})
        elif tag == 'replace':
            for i in range(i1, i2):
                # Compare the replaced word phonetically
                ref_ph = get_phonetic_code(reference_words[i])
                # Find best match in the replaced chunk of spoken words
                # Just take the first one for 1:1 map, or average
                # MVP: Mark as red/poor
                diff.append({"word": reference_words[i], "status": "poor", "score": 0, "spoken": " ".join(spoken_words[j1:j2])})
        elif tag == 'delete': # Word in reference not spoken
            for i in range(i1, i2):
                diff.append({"word": reference_words[i], "status": "missing", "score": 0})
        elif tag == 'insert': # Extra words spoken
            # We don't display extra spoken words in the main specific reference view usually, 
            # or we can append them. For now, ignore extra words or handle later.
            pass

    return {
        "score": score,
        "phonetic_ref": reference_phonetic,
        "phonetic_spoken": spoken_phonetic,
        "diff": diff
    }
