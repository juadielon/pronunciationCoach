# Australian Pronunciation Coach

A professional English pronunciation training application focused on the Australian accent.

## Features
- 🎙️ **Real-time Speech Analysis**: Instant phonetic feedback on your pronunciation.
- 🇦🇺 **Australian Accent Support**: Optimised for Australian English recognition and TTS.
- 📊 **Progress Tracking**: Visual history of your last 10 attempts.
- 🎨 **Modern Design**: Clean, responsive UI with sound-wave visualizations.

## Tech Stack
- **Frontend**: React, TypeScript, Tailwind CSS, Vite
- **Backend**: Python, FastAPI, Jellyfish (Phonetic matching)
- **Infrastructure**: Docker & Docker Compose

## Setup & Running

This project runs entirely in Docker. No local Node/Python installation required.

### Development Configuration: IDE vs Cleanliness

There are two ways to run the frontend, depending on your preference for keeping your host machine clean versus having IDE support (IntelliSense).

**Option 1: Strict Isolation (Default)**
- **Pros**: Keeps your host computer completely clean (no `node_modules` folder).
- **Cons**: Your host IDE (VS Code) will show red usage errors because it cannot see the libraries.
- **How to use**: Keep the following line UNCOMMENTED in `docker-compose.yml`:
  ```yaml
  - /app/node_modules # Isolate node_modules in container (Option B)
  ```

**Option 2: IDE Support**
- **Pros**: VS Code IntelliSense works perfectly.
- **Cons**: Adds a `node_modules` folder to your project directory.
- **How to use**:
  1. Comment out the isolation line in `docker-compose.yml`:
     ```yaml
     # - /app/node_modules
     ```
  2. Run the following command to populate the folder on your host:
     ```bash
     docker-compose run --rm frontend npm install
     ```
  3. Restart the containers:
     ```bash
     docker-compose up -d --build
     ```

### Prerequisites
- Docker
- Docker Compose

### Start the Application
Run the following command in the project root:

```bash
docker-compose up --build
```

The application will be available at:
- **Frontend**: [http://localhost](http://localhost) (Port 80)
- **Backend API Docs**: [http://localhost:8000/docs](http://localhost:8000/docs)

## Usage
1. Open [http://localhost](http://localhost).
2. Allow microphone access when prompted.
3. Select a phrase or type your own.
4. Click the **Microphone** button to start listening.
5. Speak the phrase clearly.
6. View your score and phonetic breakdowns!

## Troubleshooting
- **No Sound?**: Ensure your system volume is up and your browser allows audio autoplay.
- **Accents**: The speech recognition relies on `en-AU` (Australian English). Results may vary depending on your browser's speech engine support.
