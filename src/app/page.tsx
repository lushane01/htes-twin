'use client';

import { useState, useEffect, useMemo } from 'react';
import { Line } from 'react-chartjs-2';
import { 
  Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend 
} from 'chart.js';
import { Thermometer, Zap, Wind, Battery, Play, Pause, Rewind, Power } from 'lucide-react';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend);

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

const generateMockData = (): SystemState[] => {
  const data: SystemState[] = [];
  const steps = 1440; 
  const dt = 30; 
  
  for (let i = 0; i < steps; i++) {
    const t = i * dt;
    const hours = t / 3600;
    const isCharging = hours < 8;
    
    const tempBase = isCharging 
      ? 300 + Math.pow(hours / 8, 0.9) * 700 
      : 1000 - Math.pow((hours - 8) / 4, 0.8) * 350; 
      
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
      t3: isCharging ? 300 : Math.max(313, tempBase - 180),
      pel: isCharging ? 12000 : 0,
      qhx: isCharging ? 0 : 6000,
      nv: isCharging ? 0 : 28,
      dpFan: isCharging ? 0 : 65,
    });
  }
  return data;
};

export default function DigitalTwinDashboard() {
  const [rawData] = useState<SystemState[]>(generateMockData());
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  
  const [params, setParams] = useState({
    heaterPowerScale: 1.0,
    airflowScale: 1.0,
  });

  const currentState = useMemo(() => {
    const base = rawData[currentIndex];
    if (!base) return rawData[0];

    return {
      ...base,
      pel: base.mode === 'charging' ? base.pel * params.heaterPowerScale : 0,
      g0: base.mode === 'discharging' ? base.g0 * params.airflowScale : 0,
      nv: base.mode === 'discharging' ? base.nv * params.airflowScale : 0,
      dpFan: base.mode === 'discharging' ? base.dpFan * Math.pow(params.airflowScale, 2) : 0,
    };
  }, [rawData, currentIndex, params]);

  useEffect(() => {
    if (!isPlaying) return;
    const intervalTime = 50 / speed; 
    const interval = setInterval(() => {
      setCurrentIndex(prev => {
        if (prev >= rawData.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalTime);
    return () => clearInterval(interval);
  }, [isPlaying, speed, rawData.length]);

  const chartData = useMemo(() => {
    const slice = rawData.slice(0, currentIndex + 1);
    const labels = slice.map(d => (d.time / 3600).toFixed(1));
    
    return {
      labels,
      datasets: [
        {
          label: 'TsMean (К)',
          data: slice.map(d => d.tsMean),
          borderColor: '#f97316',
          backgroundColor: 'rgba(249, 115, 22, 0.1)',
          tension: 0.4,
          yAxisID: 'y'
        },
        {
          label: 'Qhx (кВт)',
          data: slice.map(d => d.qhx / 1000),
          borderColor: '#3b82f6',
          backgroundColor: 'rgba(59, 130, 246, 0.1)',
          tension: 0.4,
          yAxisID: 'y1'
        }
      ]
    };
  }, [currentIndex, rawData]);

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

  const getPipeColor = (temp: number) => {
    const min = 300; const max = 1000;
    const ratio = Math.min(Math.max((temp - min) / (max - min), 0), 1);
    if (ratio < 0.5) return `rgb(${ratio*2*255}, ${ratio*2*255}, ${255-ratio*2*255})`;
    return `rgb(255, ${(1-ratio)*2*255}, 0)`;
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-6 font-sans selection:bg-orange-500/30">
      
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 gap-4 border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold bg-gradient-to-r from-orange-400 to-blue-400 bg-clip-text text-transparent">
            Цифровой двойник: ВТН 3×10 МВт
          </h1>
          <p className="text-slate-400 text-xs mt-1">Интерактивная модель • Шаг 30с • 2D Пористая среда</p>
        </div>

        <div className="flex items-center gap-3 bg-slate-900 p-2 rounded-xl border border-slate-800 shadow-lg">
          <button 
            onClick={() => setCurrentIndex(0)}
            className="p-2 hover:bg-slate-800 rounded-lg transition-colors text-slate-400 hover:text-white"
          >
            <Rewind size={20} />
          </button>
          
          <button 
            onClick={() => setIsPlaying(!isPlaying)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-bold transition-all shadow-md active:scale-95 min-w-[140px] justify-center ${
              isPlaying ? 'bg-red-500 hover:bg-red-600 text-white' : 'bg-emerald-500 hover:bg-emerald-600 text-white'
            }`}
          >
            {isPlaying ? <Pause size={18} /> : <Play size={18} />}
            {isPlaying ? 'Пауза' : 'Старт'}
          </button>

          <div className="h-8 w-px bg-slate-700 mx-1"></div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-500 uppercase">Скорость:</span>
            {[1, 2, 5, 10].map(s => (
              <button
                key={s}
                onClick={() => setSpeed(s)}
                className={`px-2 py-1 text-xs font-mono rounded transition-colors ${
                  speed === s ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                }`}
              >
                {s}x
              </button>
            ))}
          </div>
          
          <div className="h-8 w-px bg-slate-700 mx-1"></div>
          
          <div className="text-xs font-mono text-slate-300 min-w-[60px] text-right">
            {(currentState.time / 3600).toFixed(2)} ч
          </div>
        </div>
      </header>

      <div className="mb-6 grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-900/50 p-4 rounded-xl border border-slate-800/50">
        <div className="flex items-center gap-4">
          <div className="p-2 bg-orange-500/10 rounded-lg text-orange-500"><Zap size={20} /></div>
          <div className="flex-1">
            <div className="flex justify-between mb-1">
              <label className="text-xs font-bold text-slate-400 uppercase">Мощность ТЭН</label>
              <span className="text-xs font-mono text-orange-400">{(params.heaterPowerScale * 100).toFixed(0)}%</span>
            </div>
            <input 
              type="range" min="0.5" max="2.0" step="0.1" 
              value={params.heaterPowerScale}
              onChange={(e) => setParams(p => ({...p, heaterPowerScale: Number(e.target.value)}))}
              className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-orange-500"
            />
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="p-2 bg-cyan-500/10 rounded-lg text-cyan-500"><Wind size={20} /></div>
          <div className="flex-1">
            <div className="flex justify-between mb-1">
              <label className="text-xs font-bold text-slate-400 uppercase">Расход воздуха</label>
              <span className="text-xs font-mono text-cyan-400">{(params.airflowScale * 100).toFixed(0)}%</span>
            </div>
            <input 
              type="range" min="0.5" max="2.0" step="0.1" 
              value={params.airflowScale}
              onChange={(e) => setParams(p => ({...p, airflowScale: Number(e.target.value)}))}
              className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-cyan-500"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
        
        <div className="lg:col-span-7 bg-slate-900 rounded-2xl border border-slate-800 p-1 shadow-2xl relative overflow-hidden">
          <svg viewBox="0 0 800 400" className="w-full h-auto relative z-10 drop-shadow-xl">
            <defs>
              <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#1e293b" strokeWidth="1"/>
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#grid)" />

            <g transform="translate(50, 100)">
              <rect width="200" height="200" rx="12" fill={`rgba(234, 88, 12, ${Math.min(currentState.tsMean/1000, 0.8)})`} stroke="#f97316" strokeWidth="2" className="transition-all duration-300" />
              <text x="100" y="90" textAnchor="middle" fill="white" fontSize="32" fontWeight="bold" className="drop-shadow-md">
                {currentState.tsMean.toFixed(0)} K
              </text>
              <text x="100" y="120" textAnchor="middle" fill="#fed7aa" fontSize="14" fontWeight="600">ШАМОТНЫЙ БЛОК</text>
              
              {currentState.mode === 'charging' && (
                <>
                  <rect x="30" y="20" width="20" height="160" fill="#fbbf24" opacity={0.5 + params.heaterPowerScale * 0.4} className="animate-pulse" />
                  <rect x="150" y="20" width="20" height="160" fill="#fbbf24" opacity={0.5 + params.heaterPowerScale * 0.4} className="animate-pulse" />
                </>
              )}
            </g>

            <path d="M 250 150 L 320 150" fill="none" stroke={getPipeColor(currentState.t12)} strokeWidth="16" strokeLinecap="round" className="transition-colors duration-500" />
            
            <g transform="translate(320, 110)">
              <rect width="80" height="80" rx="8" fill="#1e293b" stroke="#38bdf8" strokeWidth="2" />
              {[20, 40, 60].map(y => (
                <line key={y} x1="10" y1={y} x2="70" y2={y} stroke="#38bdf8" strokeWidth="6" strokeLinecap="round" opacity="0.8" />
              ))}
              <text x="40" y="75" textAnchor="middle" fill="white" fontSize="12" fontWeight="bold">Т/О</text>
              {currentState.qhx > 0 && (
                <text x="40" y="-10" textAnchor="middle" fill="#38bdf8" fontSize="12" fontWeight="bold">{(currentState.qhx/1000).toFixed(1)} кВт</text>
              )}
            </g>

            <path d="M 400 150 L 450 150" fill="none" stroke={getPipeColor(currentState.t3)} strokeWidth="16" strokeLinecap="round" className="transition-colors duration-500" />

            <g transform="translate(450, 110)">
              <circle cx="40" cy="40" r="40" fill="#475569" stroke="#cbd5e1" strokeWidth="2" />
              <path d="M 15 40 L 65 40 M 40 15 L 40 65 M 22 22 L 58 58 M 22 58 L 58 22" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
              
              <g transform="translate(40, -25)">
                <rect width="60" height="20" rx="4" fill={currentState.g0 > 0 ? "#10b981" : "#ef4444"} className="transition-colors duration-300" />
                <text x="30" y="14" textAnchor="middle" fill="white" fontSize="10" fontWeight="bold">
                  {currentState.g0 > 0 ? "ON" : "OFF"}
                </text>
              </g>
            </g>

            <path d="M 490 190 L 490 280 L 150 280 L 150 300" fill="none" stroke={getPipeColor(currentState.t3)} strokeWidth="16" strokeLinecap="round" className="transition-colors duration-500" />
            <polygon points="140,290 160,290 150,310" fill={getPipeColor(currentState.t3)} className="transition-colors duration-500" />

            <circle cx="285" cy="135" r="10" fill="#0f172a" stroke="#fff" strokeWidth="2" />
            <text x="285" y="139" textAnchor="middle" fill="white" fontSize="8" fontWeight="bold">T12</text>
            <text x="285" y="120" textAnchor="middle" fill="#fff" fontSize="10" fontWeight="500">{currentState.t12.toFixed(0)} К</text>

            <circle cx="425" cy="135" r="10" fill="#0f172a" stroke="#fff" strokeWidth="2" />
            <text x="425" y="139" textAnchor="middle" fill="white" fontSize="8" fontWeight="bold">T3</text>
            <text x="425" y="120" textAnchor="middle" fill="#fff" fontSize="10" fontWeight="500">{currentState.t3.toFixed(0)} К</text>

            <foreignObject x="20" y="20" width="120" height="30">
              <div className={`w-full h-full flex items-center justify-center rounded-lg font-bold text-white text-xs backdrop-blur-md border shadow-lg
                ${currentState.mode === 'charging' ? 'bg-orange-500/90 border-orange-400' : 'bg-blue-500/90 border-blue-400'}`}>
                {currentState.mode === 'charging' ? '⚡ НАКОПЛЕНИЕ' : '💨 РАЗРЯД'}
              </div>
            </foreignObject>
          </svg>
        </div>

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

      <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 shadow-2xl h-[400px]">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold flex items-center gap-2">
            📈 Динамика процесса 
            <span className="text-xs font-normal text-slate-500 bg-slate-800 px-2 py-1 rounded-full border border-slate-700">
              Температура блока vs Тепловая мощность Т/О
            </span>
          </h2>
        </div>
        <div className="h-[320px] w-full">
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