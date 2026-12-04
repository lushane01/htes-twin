// src/app/page.tsx
'use client';

import { useState, useEffect, useMemo } from 'react';
import { Line } from 'react-chartjs-2';
import { 
  Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend 
} from 'chart.js';
import { Thermometer, Zap, Wind, Battery, Play, Pause } from 'lucide-react';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend);

// --- ТИПЫ ДАННЫХ ---
interface SystemState {
  time: number;
  mode: 'charging' | 'discharging';
  tsMean: number;
  tsMax: number;
  es: number;
  g0: number;
  t12: number;
  t3: number;
  pel: number;
  qhx: number;
  nv: number;
  dpFan: number;
}

// --- ГЕНЕРАТОР ДАННЫХ (Эмуляция работы модели SimInTech) ---
const generateMockData = (): SystemState[] => {
  const data: SystemState[] = [];
  const steps = 1440; // 12 часов * 60 минут (шаг 30с)
  const dt = 30; 
  
  for (let i = 0; i < steps; i++) {
    const t = i * dt;
    const hours = t / 3600;
    const isCharging = hours < 8;
    
    // Физика нагрева и остывания
    const tempBase = isCharging 
      ? 300 + Math.pow(hours / 8, 0.9) * 700 // Нелинейный нагрев до ~1000К
      : 1000 - Math.pow((hours - 8) / 4, 0.8) * 350; // Остывание
      
    const noise = Math.sin(i * 0.1) * 2;
    
    data.push({
      time: t,
      mode: isCharging ? 'charging' : 'discharging',
      tsMean: tempBase + noise,
      tsMax: tempBase + 15 + noise,
      es: isCharging 
        ? (tempBase - 300) * 250000 
        : (tempBase - 300) * 250000 * 0.85,
      g0: isCharging ? 0 : 0.06,
      t12: isCharging ? 300 : tempBase - 40,
      t3: isCharging ? 300 : Math.max(313, tempBase - 180), // Не ниже температуры воды
      pel: isCharging ? 12000 : 0,
      qhx: isCharging ? 0 : 6000,
      nv: isCharging ? 0 : 28,
      dpFan: isCharging ? 0 : 65,
    });
  }
  return data;
};

export default function DigitalTwinDashboard() {
  const [data] = useState<SystemState[]>(generateMockData());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const currentState = data[currentIndex];

  // Автопроигрывание симуляции
  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setCurrentIndex(prev => {
        if (prev >= data.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 50); // Скорость проигрывания (чем меньше число, тем быстрее)
    return () => clearInterval(interval);
  }, [isPlaying, data.length]);

  // Данные для графика
  const chartData = useMemo(() => {
    const slice = data.slice(0, currentIndex + 1);
    const labels = slice.map(d => (d.time / 3600).toFixed(1));
    
    return {
      labels,
      datasets: [
        {
          label: 'TsMean (К)',
          data: slice.map(d => d.tsMean),
          borderColor: '#f97316', // Orange-500
          backgroundColor: 'rgba(249, 115, 22, 0.1)',
          tension: 0.4,
          yAxisID: 'y'
        },
        {
          label: 'Qhx (кВт)',
          data: slice.map(d => d.qhx / 1000),
          borderColor: '#3b82f6', // Blue-500
          backgroundColor: 'rgba(59, 130, 246, 0.1)',
          tension: 0.4,
          yAxisID: 'y1'
        }
      ]
    };
  }, [currentIndex, data]);

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index' as const, intersect: false },
    scales: {
      y: { type: 'linear' as const, display: true, position: 'left' as const, title: {display: true, text: 'Температура (К)', color: '#94a3b8'} },
      y1: { type: 'linear' as const, display: true, position: 'right' as const, grid: {drawOnChartArea: false}, title: {display: true, text: 'Мощность (кВт)', color: '#94a3b8'} },
      x: { grid: {color: '#334155'}, ticks: {color: '#94a3b8'} }
    },
    plugins: { legend: { labels: { color: '#e2e8f0' } } }
  };

  // Цвет трубы в зависимости от температуры
  const getPipeColor = (temp: number) => {
    const min = 300; const max = 1000;
    const ratio = Math.min(Math.max((temp - min) / (max - min), 0), 1);
    if (ratio < 0.5) return `rgb(${ratio*2*255}, ${ratio*2*255}, ${255-ratio*2*255})`;
    return `rgb(255, ${(1-ratio)*2*255}, 0)`;
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8 font-sans selection:bg-orange-500/30">
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 border-b border-slate-800 pb-6 gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold bg-gradient-to-r from-orange-400 to-blue-400 bg-clip-text text-transparent">
            Цифровой двойник: ВТН 3×10 МВт
          </h1>
          <p className="text-slate-400 mt-1 text-sm">Интерактивная модель шамотного накопителя • Шаг 30с • 2D Пористая среда</p>
        </div>
        <button 
          onClick={() => setIsPlaying(!isPlaying)}
          className={`flex items-center gap-2 px-6 py-3 rounded-lg font-bold transition-all shadow-lg active:scale-95 ${
            isPlaying ? 'bg-red-500 hover:bg-red-600 shadow-red-500/20' : 'bg-emerald-500 hover:bg-emerald-600 shadow-emerald-500/20'
          }`}
        >
          {isPlaying ? <Pause size={20} /> : <Play size={20} />}
          {isPlaying ? 'Пауза' : 'Запуск симуляции'}
        </button>
      </header>

      {/* Верхний ряд: Схема и KPI */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
        
        {/* ИНТЕРАКТИВНАЯ СХЕМА */}
        <div className="lg:col-span-7 bg-slate-900 rounded-2xl border border-slate-800 p-1 shadow-2xl relative overflow-hidden group">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-slate-800/20 via-slate-950/50 to-slate-950 opacity-50 pointer-events-none"></div>
          
          <svg viewBox="0 0 800 500" className="w-full h-auto relative z-10 drop-shadow-xl">
            {/* Фоновая сетка */}
            <defs>
              <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#1e293b" strokeWidth="1"/>
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#grid)" />

            {/* ТРУБОПРОВОДЫ */}
            {/* От блока вверх к смесителю */}
            <path d="M 250 120 L 250 60 L 450 60" fill="none" stroke={getPipeColor(currentState.t12)} strokeWidth="16" strokeLinecap="round" className="transition-colors duration-500" />
            {/* От смесителя к Т/О */}
            <path d="M 450 60 L 650 60 L 650 180" fill="none" stroke={getPipeColor(currentState.t12)} strokeWidth="16" strokeLinecap="round" className="transition-colors duration-500" />
            {/* От Т/О к вентилятору и обратно вниз */}
            <path d="M 650 320 L 650 440 L 250 440 L 250 380" fill="none" stroke={getPipeColor(currentState.t3)} strokeWidth="16" strokeLinecap="round" className="transition-colors duration-500" />

            {/* НАКОПИТЕЛЬ (БЛОК) */}
            <g transform="translate(100, 120)">
              <rect width="300" height="260" rx="12" fill={`rgba(234, 88, 12, ${Math.min(currentState.tsMean/1000, 0.8)})`} stroke="#f97316" strokeWidth="2" className="transition-all duration-300" />
              <text x="150" y="120" textAnchor="middle" fill="white" fontSize="32" fontWeight="bold" className="drop-shadow-md">
                {currentState.tsMean.toFixed(0)} K
              </text>
              <text x="150" y="150" textAnchor="middle" fill="#fed7aa" fontSize="14" fontWeight="600">ШАМОТНЫЙ БЛОК</text>
              
              {/* Зоны ТЭНов */}
              {currentState.mode === 'charging' && (
                <>
                  <rect x="40" y="30" width="30" height="200" fill="#fbbf24" opacity="0.9" className="animate-pulse" />
                  <rect x="230" y="30" width="30" height="200" fill="#fbbf24" opacity="0.9" className="animate-pulse" />
                </>
              )}
            </g>

            {/* СМЕСИТЕЛЬ */}
            <circle cx="450" cy="60" r="20" fill="#334155" stroke="#fff" strokeWidth="2" />
            <text x="450" y="65" textAnchor="middle" fill="white" fontSize="10" fontWeight="bold">MIX</text>

            {/* ТЕПЛООБМЕННИК */}
            <g transform="translate(600, 180)">
              <rect width="100" height="140" rx="8" fill="#1e293b" stroke="#38bdf8" strokeWidth="2" />
              {[40, 70, 100].map(y => (
                <line key={y} x1="10" y1={y} x2="90" y2={y} stroke="#38bdf8" strokeWidth="6" strokeLinecap="round" opacity="0.8" />
              ))}
              <text x="50" y="130" textAnchor="middle" fill="white" fontSize="12" fontWeight="bold">Т/О</text>
              {currentState.qhx > 0 && (
                <text x="50" y="-15" textAnchor="middle" fill="#38bdf8" fontSize="14" fontWeight="bold">{(currentState.qhx/1000).toFixed(1)} кВт</text>
              )}
            </g>

            {/* ВЕНТИЛЯТОР */}
            <g transform="translate(250, 440)">
              <circle cx="0" cy="0" r="35" fill="#475569" stroke="#cbd5e1" strokeWidth="2" />
              <g style={{transformOrigin: 'center', animation: currentState.g0 > 0 ? 'spin 0.6s linear infinite' : 'none'}}>
                <path d="M -25 0 L 25 0 M 0 -25 L 0 25 M -18 -18 L 18 18 M -18 18 L 18 -18" stroke="#e2e8f0" strokeWidth="5" strokeLinecap="round" />
              </g>
            </g>
            <text x="250" y="495" textAnchor="middle" fill="white" fontSize="12" fontWeight="bold">ВЕНТИЛЯТОР</text>
            <text x="250" y="510" textAnchor="middle" fill="#94a3b8" fontSize="10">
              {currentState.nv.toFixed(0)} Вт | {currentState.dpFan.toFixed(0)} Па
            </text>

            {/* ДАТЧИКИ И ПОДПИСИ */}
            <circle cx="250" cy="410" r="12" fill="#0f172a" stroke="#fff" strokeWidth="2" />
            <text x="250" y="414" textAnchor="middle" fill="white" fontSize="10" fontWeight="bold">G0</text>
            <text x="210" y="414" textAnchor="end" fill="#fff" fontSize="12" fontWeight="500">{currentState.g0.toFixed(3)} кг/с</text>

            <circle cx="450" cy="35" r="12" fill="#0f172a" stroke="#fff" strokeWidth="2" />
            <text x="450" y="39" textAnchor="middle" fill="white" fontSize="10" fontWeight="bold">T12</text>
            <text x="480" y="39" textAnchor="start" fill="#fff" fontSize="12" fontWeight="500">{currentState.t12.toFixed(0)} К</text>

            <circle cx="650" cy="400" r="12" fill="#0f172a" stroke="#fff" strokeWidth="2" />
            <text x="650" y="404" textAnchor="middle" fill="white" fontSize="10" fontWeight="bold">T3</text>
            <text x="680" y="404" textAnchor="start" fill="#fff" fontSize="12" fontWeight="500">{currentState.t3.toFixed(0)} К</text>

            {/* Легенда режима */}
            <foreignObject x="650" y="20" width="140" height="40">
              <div className={`w-full h-full flex items-center justify-center rounded-lg font-bold text-white text-sm backdrop-blur-md border shadow-lg
                ${currentState.mode === 'charging' ? 'bg-orange-500/90 border-orange-400' : 'bg-blue-500/90 border-blue-400'}`}>
                {currentState.mode === 'charging' ? '⚡ НАКОПЛЕНИЕ' : '💨 РАЗРЯД'}
              </div>
            </foreignObject>
          </svg>
          
          <style jsx>{`
            @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
          `}</style>
        </div>

        {/* ПАНЕЛЬ KPI */}
        <div className="lg:col-span-5 grid grid-cols-2 gap-4 content-start">
          <KpiCard icon={<Thermometer />} label="Средняя T блока" value={`${currentState.tsMean.toFixed(1)} К`} color="orange" />
          <KpiCard icon={<Battery />} label="Запас энергии" value={`${(currentState.es / 1e6).toFixed(1)} МДж`} color="blue" />
          <KpiCard icon={<Zap />} label="Мощность ТЭН" value={`${(currentState.pel / 1000).toFixed(1)} кВт`} color="yellow" active={currentState.pel > 0} />
          <KpiCard icon={<Wind />} label="Расход воздуха" value={`${currentState.g0.toFixed(3)} кг/с`} color="cyan" active={currentState.g0 > 0} />
          
          <div className="col-span-2 bg-slate-900 p-5 rounded-2xl border border-slate-800 shadow-inner">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-3">Статус системы</h3>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                <span className="text-slate-400">Время модели:</span> 
                <span className="font-mono text-white bg-slate-800 px-2 py-1 rounded">{(currentState.time/3600).toFixed(2)} ч</span>
              </div>
              <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                <span className="text-slate-400">T после Т/О (t3):</span> 
                <span className="font-mono text-blue-400">{currentState.t3.toFixed(1)} К</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Мощность вентилятора:</span> 
                <span className="font-mono text-cyan-400">{currentState.nv.toFixed(1)} Вт</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* НИЖНИЙ РЯД: ГРАФИКИ */}
      <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 shadow-2xl h-[450px]">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold flex items-center gap-2">
            📈 Динамика процесса 
            <span className="text-xs font-normal text-slate-500 bg-slate-800 px-2 py-1 rounded-full border border-slate-700">
              Температура блока vs Тепловая мощность Т/О
            </span>
          </h2>
        </div>
        <div className="h-[360px] w-full">
          <Line options={chartOptions} data={chartData} />
        </div>
      </div>
    </div>
  );
}

function KpiCard({ icon, label, value, color, active = true }: any) {
  const colors: any = {
    orange: 'text-orange-400 bg-orange-400/10 border-orange-400/20',
    blue: 'text-blue-400 bg-blue-400/10 border-blue-400/20',
    yellow: 'text-yellow-400 bg-yellow-400/10 border-yellow-400/20',
    cyan: 'text-cyan-400 bg-cyan-400/10 border-cyan-400/20',
  };
  
  return (
    <div className={`p-5 rounded-2xl border transition-all duration-300 ${colors[color]} ${active ? 'opacity-100 shadow-lg' : 'opacity-40 grayscale'}`}>
      <div className="flex items-center gap-3 mb-3">
        <div className="p-2 rounded-lg bg-slate-950/50">{icon}</div>
        <span className="text-xs font-bold uppercase tracking-wider opacity-80">{label}</span>
      </div>
      <div className="text-3xl font-bold font-mono tracking-tight">{value}</div>
    </div>
  );
}
