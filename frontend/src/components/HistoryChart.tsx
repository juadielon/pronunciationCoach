import { useEffect, useState } from 'react';
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Legend,
} from 'chart.js';
import { Line } from 'react-chartjs-2';

ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Legend
);

const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
        legend: {
            display: false,
        },
        title: {
            display: true,
            text: 'Progress (Last 10 Attempts)',
            color: '#64748b',
            font: {
                family: 'system-ui',
                weight: 'normal' as const
            }
        },
    },
    scales: {
        y: {
            min: 0,
            max: 100,
            grid: {
                color: '#f1f5f9'
            }
        },
        x: {
            grid: {
                display: false
            }
        }
    }
};

export default function HistoryChart() {
    const [chartData, setChartData] = useState<any>({
        labels: [],
        datasets: [],
    });

    const updateChart = () => {
        const history = JSON.parse(localStorage.getItem('pronunciation_history') || '[]');
        const labels = history.map((_: any, i: number) => `Attempt ${i + 1}`);
        const dataPoints = history.map((item: any) => item.score);

        setChartData({
            labels,
            datasets: [
                {
                    label: 'Score',
                    data: dataPoints,
                    borderColor: '#10b981',
                    backgroundColor: 'rgba(16, 185, 129, 0.5)',
                    tension: 0.4,
                    pointRadius: 4,
                    pointBackgroundColor: '#fff',
                    pointBorderColor: '#10b981',
                    pointBorderWidth: 2,
                },
            ],
        });
    };

    useEffect(() => {
        updateChart();

        // Listen for updates from TrainingSession
        window.addEventListener('historyUpdated', updateChart);
        return () => window.removeEventListener('historyUpdated', updateChart);
    }, []);

    return (
        <div className="h-64 mt-8 bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
            <Line options={options} data={chartData} />
        </div>
    );
}
