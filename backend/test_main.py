from fastapi.testclient import TestClient
from unittest.mock import patch, AsyncMock
from main import app, clean_text, normalise_slang, get_phonetic_code

client = TestClient(app)

def test_read_root():
    response = client.get("/")
    assert response.status_code == 200
    assert response.json() == {"message": "Australian Pronunciation Coach API"}

def test_get_voices():
    response = client.get("/api/voices")
    assert response.status_code == 200
    voices = response.json().get("voices", [])
    assert len(voices) >= 2
    voice_ids = [v["id"] for v in voices]
    assert "en-AU-NatashaNeural" in voice_ids
    assert "en-AU-WilliamNeural" in voice_ids

def test_clean_text():
    assert clean_text("G'day, mate! How's it going?") == "gday mate hows it going"
    assert clean_text("   She'll be right...  ") == "shell be right"

def test_normalise_slang():
    assert normalise_slang("g'day mate") == "gday mate"
    assert normalise_slang("good day mate") == "gday mate"
    assert normalise_slang("this afternoon") == "this arvo"
    assert normalise_slang("on the barbecue") == "on the barbie"
    assert normalise_slang("at the service station") == "at the servo"

def test_get_phonetic_code():
    assert get_phonetic_code("gday") == "KT"
    assert get_phonetic_code("arvo") == "ARF"
    assert get_phonetic_code("mate") == "MT"

def test_analyse_exact_match():
    payload = {
        "spoken_text": "G'day mate, how's it going?",
        "reference_text": "G'day mate, how's it going?"
    }
    response = client.post("/api/analyze", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["score"] == 100
    assert all(d["status"] == "correct" for d in data["diff"])

def test_analyse_slang_variant():
    # User says "good day mate" when reference is "g'day mate"
    payload = {
        "spoken_text": "good day mate",
        "reference_text": "g'day mate"
    }
    response = client.post("/api/analyze", json=payload)
    assert response.status_code == 200
    data = response.json()
    # Normalised slang gives a high match score
    assert data["score"] >= 80

def test_analyse_empty_input():
    payload = {
        "spoken_text": "",
        "reference_text": "G'day mate"
    }
    response = client.post("/api/analyze", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["score"] == 0
    assert data["diff"] == []

@patch("edge_tts.Communicate.stream")
def test_tts_endpoint(mock_stream):
    async def dummy_stream():
        yield {"type": "audio", "data": b"FAKE_MP3_DATA"}

    mock_stream.return_value = dummy_stream()

    response = client.get("/api/tts?text=G%27day%20mate&voice=en-AU-NatashaNeural&slow=false")
    assert response.status_code == 200
    assert response.headers["content-type"] == "audio/mpeg"
    assert response.content == b"FAKE_MP3_DATA"
