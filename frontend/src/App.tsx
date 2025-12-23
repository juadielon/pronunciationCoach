import TrainingSession from './components/TrainingSession';
import HistoryChart from './components/HistoryChart';

function App() {
    return (
        <div className="min-h-screen bg-slate-50 py-12 px-4 sm:px-6 lg:px-8 font-sans">
            <div className="max-w-3xl mx-auto space-y-8">

                <header className="text-center space-y-2">
                    <h1 className="text-4xl font-extrabold text-slate-900 tracking-tight">
                        Australian Pronunciation Coach
                    </h1>
                    <p className="text-lg text-slate-600">
                        Master the accent with real-time phonetic feedback
                    </p>
                </header>

                <main>
                    <TrainingSession />
                    <HistoryChart />
                </main>
            </div>
        </div>
    )
}

export default App
