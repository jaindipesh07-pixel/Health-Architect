import React, { useState, useEffect } from 'react';
import { 
  Activity, Utensils, Flame, Plus, Trash2, ChefHat, ArrowRight, 
  User, Dumbbell, Cloud, Loader2, CalendarDays, 
  Sparkles, LayoutDashboard, ChevronRight, Droplets, Scale,
  Trophy, Minus, Info
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { 
  getAuth, signInAnonymously, onAuthStateChanged 
} from 'firebase/auth';
import { 
  getFirestore, collection, doc, setDoc, addDoc, deleteDoc, onSnapshot, query, orderBy, limit 
} from 'firebase/firestore';

// --- CONFIGURATION ZONE ---

const firebaseConfig = {
  apiKey: "AIzaSyCWKSH3c-hhLzaof-Xd7MXM3-kJVWiJcYM",
  authDomain: "healtharchitect-a5942.firebaseapp.com",
  projectId: "healtharchitect-a5942",
  storageBucket: "healtharchitect-a5942.firebasestorage.app",
  messagingSenderId: "888007691552",
  appId: "1:888007691552:web:febd29a5e4b254f50a9b45"
};

const GEMINI_API_KEY = "AIzaSyAmlg4GkhLN5m_tWS8GL_XmdTDYBLU6uxo"; 

// --------------------------------------------------------

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = "health-architect-live-v3"; 

const generateContent = async (prompt, systemInstruction) => {
  if (!GEMINI_API_KEY) return null;
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          systemInstruction: { parts: [{ text: systemInstruction }] },
          generationConfig: { responseMimeType: "application/json" }
        }),
      }
    );
    if (!response.ok) throw new Error(`API Error: ${response.status}`);
    const data = await response.json();
    return JSON.parse(data.candidates[0].content.parts[0].text);
  } catch (error) {
    console.error("Gemini API Error:", error);
    return null;
  }
};

const getDayId = (timestamp) => new Date(timestamp).toISOString().split('T')[0];

// --- Visual Components ---

const GlassCard = ({ children, className = "" }) => (
  <div className={`bg-white/80 backdrop-blur-md border border-white/20 shadow-xl rounded-3xl p-5 ${className}`}>
    {children}
  </div>
);

const WaterTracker = ({ count, onAdd, onRemove }) => (
  <GlassCard className="relative overflow-hidden bg-blue-50/50 border-blue-100">
    <div className="flex justify-between items-center mb-4">
      <div className="flex items-center gap-2">
        <div className="bg-blue-100 p-2 rounded-xl text-blue-600"><Droplets size={20}/></div>
        <h3 className="font-bold text-slate-700">Hydration</h3>
      </div>
      <span className="text-xl font-black text-blue-600">{count * 250}<span className="text-xs font-medium text-slate-400 ml-1">ml</span></span>
    </div>
    <div className="flex justify-between items-center gap-4">
      <button onClick={onRemove} className="w-10 h-10 rounded-full bg-white border border-blue-100 text-blue-400 flex items-center justify-center hover:bg-blue-50"><Minus size={18}/></button>
      <div className="flex-1 h-12 bg-blue-100/50 rounded-2xl relative overflow-hidden flex items-center justify-center">
        <div className="absolute left-0 bottom-0 h-full bg-blue-400 transition-all duration-500 opacity-20" style={{ width: `${Math.min(count * 10, 100)}%` }}></div>
        <div className="flex gap-1">
          {[...Array(Math.min(count, 8))].map((_, i) => (
             <Droplets key={i} size={14} className="text-blue-500 fill-blue-500 animate-in fade-in zoom-in duration-300"/> 
          ))}
        </div>
      </div>
      <button onClick={onAdd} className="w-10 h-10 rounded-full bg-blue-500 text-white shadow-lg shadow-blue-200 flex items-center justify-center hover:bg-blue-600 active:scale-95 transition-all"><Plus size={18}/></button>
    </div>
  </GlassCard>
);

const WeightChart = ({ history, currentWeight }) => {
  if (!history || history.length < 2) return (
    <GlassCard className="text-center py-8">
      <Scale className="mx-auto text-slate-300 mb-2" size={32}/>
      <p className="text-slate-400 text-sm">Log weight daily to see trends</p>
    </GlassCard>
  );

  const weights = history.map(h => h.weight);
  const min = Math.min(...weights) - 1;
  const max = Math.max(...weights) + 1;
  const range = max - min;
  
  const points = history.map((h, i) => {
    const x = (i / (history.length - 1)) * 100;
    const y = 100 - ((h.weight - min) / range) * 100;
    return `${x},${y}`;
  }).join(' ');

  return (
    <GlassCard>
      <div className="flex justify-between items-center mb-4">
        <h3 className="font-bold text-slate-700 flex items-center gap-2"><Activity size={18} className="text-emerald-500"/> Weight Trend</h3>
        <span className="font-bold text-slate-800">{currentWeight} kg</span>
      </div>
      <div className="h-32 w-full relative">
        <svg viewBox="0 0 100 100" className="w-full h-full overflow-visible" preserveAspectRatio="none">
          <polyline
            fill="none"
            stroke="#10b981"
            strokeWidth="3"
            points={points}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {history.map((h, i) => {
             const x = (i / (history.length - 1)) * 100;
             const y = 100 - ((h.weight - min) / range) * 100;
             return <circle key={i} cx={x} cy={y} r="4" className="fill-white stroke-emerald-500 stroke-2" />
          })}
        </svg>
      </div>
    </GlassCard>
  );
};

const BMIIndicator = ({ weight, height }) => {
  const heightM = height / 100;
  const bmi = (weight / (heightM * heightM)).toFixed(1);
  let status = "Normal";
  let color = "text-emerald-500";
  
  if (bmi < 18.5) { status = "Underweight"; color = "text-blue-500"; }
  else if (bmi >= 25 && bmi < 29.9) { status = "Overweight"; color = "text-orange-500"; }
  else if (bmi >= 30) { status = "Obese"; color = "text-red-500"; }

  return (
    <div className="flex items-center justify-between bg-slate-50 p-3 rounded-2xl border border-slate-100">
      <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">BMI Score</div>
      <div className="flex items-center gap-2">
        <span className="text-xl font-black text-slate-700">{bmi}</span>
        <span className={`text-xs font-bold px-2 py-1 rounded-full bg-white shadow-sm ${color}`}>{status}</span>
      </div>
    </div>
  );
};

// --- Main App ---
export default function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [entries, setEntries] = useState([]);
  const [waterLog, setWaterLog] = useState([]);
  const [weightHistory, setWeightHistory] = useState([]);
  
  const [view, setView] = useState('dashboard');
  const [loading, setLoading] = useState(true);
  const [input, setInput] = useState('');
  const [mode, setMode] = useState('food');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [isChefThinking, setIsChefThinking] = useState(false);
  const [showWeightInput, setShowWeightInput] = useState(false);
  const [newWeight, setNewWeight] = useState('');

  // 1. Auth & Data Sync
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (!currentUser) signInAnonymously(auth);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;
    
    // Profile Sync
    const unsubProfile = onSnapshot(doc(db, 'artifacts', appId, 'users', user.uid, 'data', 'profile'), (doc) => {
      setProfile(doc.exists() ? doc.data() : null);
      setLoading(false);
    });

    // Entries Sync (Food/Exercise)
    const qEntries = query(collection(db, 'artifacts', appId, 'users', user.uid, 'entries'), orderBy('timestamp', 'desc'), limit(50));
    const unsubEntries = onSnapshot(qEntries, (snap) => {
      setEntries(snap.docs.map(d => ({id: d.id, ...d.data()})));
    });

    // Water Sync
    const qWater = query(collection(db, 'artifacts', appId, 'users', user.uid, 'water'), orderBy('timestamp', 'desc'), limit(100));
    const unsubWater = onSnapshot(qWater, (snap) => {
      setWaterLog(snap.docs.map(d => ({id: d.id, ...d.data()})));
    });

    // Weight Sync
    const qWeight = query(collection(db, 'artifacts', appId, 'users', user.uid, 'weight'), orderBy('timestamp', 'asc'));
    const unsubWeight = onSnapshot(qWeight, (snap) => {
      setWeightHistory(snap.docs.map(d => d.data()));
    });

    return () => { unsubProfile(); unsubEntries(); unsubWater(); unsubWeight(); };
  }, [user]);

  // 2. Logic Handlers
  const saveProfile = async (formData) => {
    let bmr = 10 * formData.weight + 6.25 * formData.height - 5 * formData.age;
    bmr = formData.gender === 'male' ? bmr + 5 : bmr - 161;
    const multipliers = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725 };
    let tdee = bmr * multipliers[formData.activityLevel];
    if (formData.goal === 'lose') tdee -= 500;
    if (formData.goal === 'gain') tdee += 500;
    
    const plan = {
      calories: Math.round(tdee),
      protein: Math.round((tdee * 0.3) / 4),
      carbs: Math.round((tdee * 0.4) / 4),
      fats: Math.round((tdee * 0.3) / 9),
    };
    
    await setDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'data', 'profile'), { ...formData, plan });
    // Initial weight log
    await addDoc(collection(db, 'artifacts', appId, 'users', user.uid, 'weight'), { weight: formData.weight, timestamp: Date.now() });
  };

  const handleUpdateWeight = async () => {
    if(!newWeight) return;
    await setDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'data', 'profile'), { ...profile, weight: newWeight }, { merge: true });
    await addDoc(collection(db, 'artifacts', appId, 'users', user.uid, 'weight'), { weight: Number(newWeight), timestamp: Date.now() });
    setNewWeight('');
    setShowWeightInput(false);
  };

  const handleWater = async (action) => {
    if (action === 'add') {
      await addDoc(collection(db, 'artifacts', appId, 'users', user.uid, 'water'), { amount: 1, timestamp: Date.now() });
    } else {
      // Find today's last water entry
      const today = getDayId(Date.now());
      const lastEntry = waterLog.find(w => getDayId(w.timestamp) === today);
      if (lastEntry) {
        await deleteDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'water', lastEntry.id));
      }
    }
  };

  const handleLog = async (e) => {
    e.preventDefault();
    if (!input.trim() || isAnalyzing) return;
    setIsAnalyzing(true);
    const today = getDayId(Date.now());
    const consumed = entries.filter(e => getDayId(e.timestamp) === today && e.type === 'food').reduce((a, b) => a + b.calories, 0);

    let prompt = "";
    if (mode === 'food') {
      prompt = `User (${profile.dietType}) ate: "${input}". Consumed today: ${consumed}. Goal: ${profile.plan.calories}. 
      Task: Estimate nutrition. Assume Indian context (e.g. "Katori" = 150g). Return JSON: {name, calories, protein, carbs, fats, insight}`;
    } else {
      prompt = `User (${profile.weight}kg) did: "${input}". Task: Estimate calories burned. Return JSON: {name, calories, insight}`;
    }

    const res = await generateContent(prompt, "Output JSON only.");
    if (res) {
      await addDoc(collection(db, 'artifacts', appId, 'users', user.uid, 'entries'), { ...res, type: mode, timestamp: Date.now() });
      setInput('');
    }
    setIsAnalyzing(false);
  };

  const getChefSuggestions = async () => {
    setIsChefThinking(true);
    const today = getDayId(Date.now());
    const consumed = entries.filter(e => getDayId(e.timestamp) === today && e.type === 'food').reduce((a, b) => a + b.calories, 0);
    const remaining = profile.plan.calories - consumed;
    const prompt = `User: Vegetarian Indian. Goal: ${profile.goal}. Remaining Cal: ${remaining}. Suggest 3 simple home-cooked Indian Vegetarian meals. Format: JSON Array [{name, description, calories, protein, carbs, fats}]`;
    const res = await generateContent(prompt, "You are an Indian Mom/Chef. Output JSON only.");
    if (res && (res.suggestions || Array.isArray(res))) setSuggestions(res.suggestions || res);
    setIsChefThinking(false);
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-slate-50 text-emerald-600"><Loader2 className="animate-spin" size={40}/></div>;
  if (!profile) return <Onboarding onSave={saveProfile} />;

  // Derived Stats
  const today = getDayId(Date.now());
  const todayEntries = entries.filter(e => getDayId(e.timestamp) === today);
  const waterCount = waterLog.filter(w => getDayId(w.timestamp) === today).length;
  
  const totals = {
    consumed: todayEntries.filter(e => e.type === 'food').reduce((a, b) => a + b.calories, 0),
    burned: todayEntries.filter(e => e.type === 'exercise').reduce((a, b) => a + b.calories, 0),
    protein: todayEntries.filter(e => e.type === 'food').reduce((a, b) => a + b.protein, 0),
    carbs: todayEntries.filter(e => e.type === 'food').reduce((a, b) => a + b.carbs, 0),
    fats: todayEntries.filter(e => e.type === 'food').reduce((a, b) => a + b.fats, 0),
  };
  const net = totals.consumed - totals.burned;
  const remaining = profile.plan.calories - net;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-emerald-50 pb-24 font-sans text-slate-900">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-md px-5 py-3 sticky top-0 z-30 border-b border-slate-100 flex justify-between items-center shadow-sm">
        <div className="flex items-center gap-2">
          <div className="bg-gradient-to-br from-emerald-500 to-teal-600 text-white p-2 rounded-xl">
            <Activity size={18} />
          </div>
          <h1 className="font-bold text-slate-800">Health Architect</h1>
        </div>
        <div onClick={() => setShowWeightInput(!showWeightInput)} className="cursor-pointer bg-slate-100 hover:bg-slate-200 px-3 py-1 rounded-full text-xs font-bold text-slate-600 flex items-center gap-2">
          {profile.weight} kg <Scale size={12}/>
        </div>
      </header>

      {/* Weight Update Modal */}
      {showWeightInput && (
        <div className="fixed inset-0 bg-black/50 z-40 flex items-center justify-center p-4 animate-in fade-in">
          <GlassCard className="w-full max-w-xs">
            <h3 className="font-bold text-lg mb-4">Update Weight</h3>
            <input type="number" value={newWeight} onChange={e=>setNewWeight(e.target.value)} placeholder="New weight in kg" className="w-full p-3 bg-slate-50 rounded-xl mb-4 border border-slate-200"/>
            <button onClick={handleUpdateWeight} className="w-full bg-emerald-600 text-white py-3 rounded-xl font-bold">Save</button>
            <button onClick={()=>setShowWeightInput(false)} className="w-full mt-2 py-3 text-slate-400 font-bold">Cancel</button>
          </GlassCard>
        </div>
      )}

      <main className="max-w-md mx-auto p-4 space-y-6">
        {view === 'dashboard' && (
          <div className="animate-fadeIn space-y-6">
            
            {/* 1. Main Stats */}
            <GlassCard className="relative overflow-hidden">
               <div className="flex justify-between items-start mb-6">
                <div>
                  <h2 className="text-xl font-black text-slate-800">Today's Goal</h2>
                  <p className="text-slate-500 text-sm font-medium">{remaining >= 0 ? `${remaining} Left` : `${Math.abs(remaining)} Over`}</p>
                </div>
                <div className="bg-emerald-50 text-emerald-700 px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1">
                  <Flame size={12}/> Streak: 3 Days
                </div>
              </div>
              
              <div className="flex items-center gap-6">
                <div className="relative">
                  {/* Simple CSS Circular Progress */}
                  <svg className="w-24 h-24 transform -rotate-90">
                    <circle cx="48" cy="48" r="40" stroke="#e2e8f0" strokeWidth="8" fill="none"/>
                    <circle cx="48" cy="48" r="40" stroke={remaining>=0?"#10b981":"#ef4444"} strokeWidth="8" fill="none" strokeDasharray="251" strokeDashoffset={251 - (Math.min(net/profile.plan.calories, 1) * 251)} strokeLinecap="round"/>
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center font-black text-slate-700 text-xl">{net}</div>
                </div>
                
                <div className="flex-1 space-y-3">
                   <div className="flex justify-between text-sm"><span className="text-slate-500">Eaten</span><span className="font-bold">{totals.consumed}</span></div>
                   <div className="flex justify-between text-sm"><span className="text-slate-500">Burned</span><span className="font-bold text-orange-500">{totals.burned}</span></div>
                   <div className="h-px bg-slate-100 my-1"></div>
                   <div className="flex gap-1">
                      <div className="h-1.5 flex-1 bg-emerald-500 rounded-full opacity-80"></div>
                      <div className="h-1.5 flex-1 bg-blue-500 rounded-full opacity-80"></div>
                      <div className="h-1.5 flex-1 bg-amber-500 rounded-full opacity-80"></div>
                   </div>
                   <div className="flex justify-between text-[10px] text-slate-400 font-bold uppercase">
                      <span>P: {totals.protein}</span><span>C: {totals.carbs}</span><span>F: {totals.fats}</span>
                   </div>
                </div>
              </div>
            </GlassCard>

            {/* 2. Water Tracker (New) */}
            <WaterTracker count={waterCount} onAdd={() => handleWater('add')} onRemove={() => handleWater('remove')} />

            {/* 3. Smart Input */}
            <div className="bg-white p-2 rounded-[2rem] shadow-xl shadow-slate-200 border border-white sticky top-20 z-20">
              <div className="flex p-1 bg-slate-100 rounded-[1.5rem] mb-2">
                <button onClick={()=>setMode('food')} className={`flex-1 py-2 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 transition-all ${mode==='food'?'bg-white shadow-sm text-slate-800':'text-slate-400'}`}><Utensils size={14}/> Food</button>
                <button onClick={()=>setMode('exercise')} className={`flex-1 py-2 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 transition-all ${mode==='exercise'?'bg-white shadow-sm text-slate-800':'text-slate-400'}`}><Dumbbell size={14}/> Burn</button>
              </div>
              <form onSubmit={handleLog} className="flex gap-2 p-1 relative">
                <input value={input} onChange={e=>setInput(e.target.value)} placeholder={mode==='food' ? "e.g., 1 katori dal & rice" : "e.g., 30 mins walking"} className="flex-1 bg-transparent outline-none text-slate-700 px-2 font-medium placeholder:text-slate-400" disabled={isAnalyzing}/>
                <button disabled={!input || isAnalyzing} className="w-10 h-10 bg-slate-900 rounded-full flex items-center justify-center text-white shadow-lg">
                  {isAnalyzing ? <Loader2 className="animate-spin" size={18}/> : <ArrowRight size={18}/>}
                </button>
              </form>
            </div>

            {/* 4. Weight & BMI Chart (New) */}
            <div className="grid grid-cols-1 gap-6">
               <WeightChart history={weightHistory} currentWeight={profile.weight} />
               <BMIIndicator weight={profile.weight} height={profile.height} />
            </div>

            {/* 5. Recent Activity */}
            <div className="space-y-3">
              <h3 className="font-bold text-slate-800 px-2">Recent Logs</h3>
              {todayEntries.map(e => (
                <div key={e.id} className="bg-white p-4 rounded-2xl border border-slate-50 shadow-sm flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-xl ${e.type==='food'?'bg-emerald-50 text-emerald-600':'bg-orange-50 text-orange-600'}`}>
                      {e.type==='food'?<Utensils size={16}/>:<Dumbbell size={16}/>}
                    </div>
                    <div>
                      <div className="font-bold text-slate-800 text-sm capitalize">{e.name}</div>
                      <div className="text-xs text-slate-400">{e.calories} kcal</div>
                    </div>
                  </div>
                  <button onClick={()=>deleteDoc(doc(db,'artifacts',appId,'users',user.uid,'entries',e.id))} className="text-slate-300 hover:text-red-500"><Trash2 size={16}/></button>
                </div>
              ))}
            </div>
          </div>
        )}

        {view === 'chef' && (
          <div className="animate-fadeIn space-y-6">
            <div className="bg-indigo-600 text-white p-8 rounded-[2.5rem] shadow-xl relative overflow-hidden">
               <div className="relative z-10">
                <h2 className="text-2xl font-black mb-2 flex items-center gap-2"><ChefHat/> Desi Chef</h2>
                <p className="text-indigo-100 text-sm opacity-90 mb-6">I know Indian kitchens. Let me suggest a simple meal for your {remaining} remaining calories.</p>
                <button onClick={getChefSuggestions} disabled={isChefThinking} className="w-full py-3 bg-white text-indigo-600 rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-all">
                  {isChefThinking ? <Loader2 className="animate-spin"/> : "Suggest Meal"}
                </button>
               </div>
               <div className="absolute -right-10 -top-10 w-40 h-40 bg-white/10 rounded-full blur-3xl"></div>
            </div>
            <div className="space-y-4">
              {suggestions.map((s,i) => (
                <GlassCard key={i}>
                  <div className="flex justify-between items-start mb-2"><h3 className="font-bold text-slate-800">{s.name}</h3><span className="text-xs bg-indigo-50 text-indigo-700 px-2 py-1 rounded font-bold">{s.calories} kcal</span></div>
                  <p className="text-sm text-slate-500 mb-3">{s.description}</p>
                  <div className="flex gap-2 text-[10px] font-bold text-slate-400 uppercase"><span>P: {s.protein}</span><span>C: {s.carbs}</span><span>F: {s.fats}</span></div>
                </GlassCard>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Floating Navigation */}
      <nav className="fixed bottom-6 left-6 right-6 bg-slate-900/90 backdrop-blur-md text-white p-2 rounded-full shadow-2xl flex justify-around max-w-xs mx-auto z-50 border border-white/10">
        <NavBtn icon={LayoutDashboard} active={view==='dashboard'} onClick={()=>setView('dashboard')} />
        <NavBtn icon={ChefHat} active={view==='chef'} onClick={()=>setView('chef')} />
      </nav>
    </div>
  );
}

const NavBtn = ({ icon: Icon, active, onClick }) => (
  <button onClick={onClick} className={`p-4 rounded-full transition-all duration-300 ${active ? 'bg-emerald-500 text-white shadow-lg scale-110 -translate-y-2' : 'text-slate-400'}`}>
    <Icon size={24} strokeWidth={2.5} />
  </button>
);

const Onboarding = ({ onSave }) => {
  const [form, setForm] = useState({name:'',age:'',gender:'male',weight:'',height:'',activityLevel:'sedentary',goal:'lose',dietType:'vegetarian'});
  return (
    <div className="min-h-screen bg-white flex items-center justify-center p-6 font-sans">
      <div className="w-full max-w-md space-y-8">
        <div className="text-center">
          <div className="w-20 h-20 bg-emerald-500 rounded-3xl flex items-center justify-center mx-auto mb-6 text-white shadow-xl rotate-3"><Activity size={40} /></div>
          <h1 className="text-3xl font-black text-slate-800 mb-2">Setup Profile</h1>
          <p className="text-slate-500">Let's personalize your health journey</p>
        </div>
        <div className="space-y-4">
          <input placeholder="Name" className="w-full p-4 bg-slate-50 rounded-2xl outline-none font-medium" onChange={e=>setForm({...form,name:e.target.value})}/>
          <div className="grid grid-cols-2 gap-4">
            <input type="number" placeholder="Weight (kg)" className="p-4 bg-slate-50 rounded-2xl outline-none font-medium" onChange={e=>setForm({...form,weight:e.target.value})}/>
            <input type="number" placeholder="Height (cm)" className="p-4 bg-slate-50 rounded-2xl outline-none font-medium" onChange={e=>setForm({...form,height:e.target.value})}/>
            <input type="number" placeholder="Age" className="p-4 bg-slate-50 rounded-2xl outline-none font-medium" onChange={e=>setForm({...form,age:e.target.value})}/>
            <select className="p-4 bg-slate-50 rounded-2xl outline-none font-medium" onChange={e=>setForm({...form,gender:e.target.value})}><option value="male">Male</option><option value="female">Female</option></select>
          </div>
          <select className="w-full p-4 bg-slate-50 rounded-2xl outline-none font-medium" onChange={e=>setForm({...form,goal:e.target.value})}><option value="lose">Lose Weight</option><option value="maintain">Maintain</option><option value="gain">Gain Muscle</option></select>
          <button onClick={()=>onSave(form)} className="w-full py-4 bg-slate-900 text-white rounded-2xl font-bold shadow-xl">Start Tracking</button>
        </div>
      </div>
    </div>
  );
};