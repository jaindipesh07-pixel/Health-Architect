import React, { useState, useEffect } from 'react';
import { 
  Activity, Utensils, Flame, Plus, Trash2, ChefHat, ArrowRight, 
  User, Dumbbell, Cloud, Loader2, CalendarDays, 
  Sparkles, LayoutDashboard, ChevronRight, Droplets, Scale,
  Trophy, Minus, Info, LogOut, Coffee, Sun, Moon, Sunrise, Sunset
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { 
  getAuth, signInAnonymously, onAuthStateChanged 
} from 'firebase/auth';
import { 
  getFirestore, collection, doc, setDoc, addDoc, deleteDoc, onSnapshot, query, orderBy, limit, where 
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
const appId = "health-architect-live-v4"; 

// --- Helper: Generate consistent content ---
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

const MEAL_TYPES = [
  { id: 'early_morning', label: 'Early Morning', icon: Sunrise },
  { id: 'breakfast', label: 'Breakfast', icon: Coffee },
  { id: 'lunch', label: 'Lunch', icon: Sun },
  { id: 'evening_snack', label: 'Evening Tea/Snack', icon: Sunset },
  { id: 'dinner', label: 'Dinner', icon: Moon },
  { id: 'other', label: 'Other', icon: Utensils },
];

// --- Components ---

const GlassCard = ({ children, className = "" }) => (
  <div className={`bg-white/80 backdrop-blur-md border border-white/20 shadow-xl rounded-3xl p-5 ${className}`}>
    {children}
  </div>
);

const UserLogin = ({ onLogin }) => {
  const [name, setName] = useState('');
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-sm bg-white p-8 rounded-3xl shadow-xl text-center">
        <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-6">
          <User size={40} />
        </div>
        <h1 className="text-2xl font-black text-slate-800 mb-2">Who is this?</h1>
        <p className="text-slate-500 mb-6">Enter your name to access your personal dashboard.</p>
        <input 
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Rahul or Priya"
          className="w-full p-4 bg-slate-50 rounded-2xl border border-slate-200 outline-none focus:ring-2 focus:ring-emerald-500 mb-4 font-bold text-center capitalize"
        />
        <button 
          onClick={() => name.trim() && onLogin(name.trim().toLowerCase())}
          className="w-full py-4 bg-slate-900 text-white rounded-2xl font-bold hover:scale-[1.02] transition-transform"
        >
          Login
        </button>
      </div>
    </div>
  );
};

const HistoryCard = ({ date, entries }) => {
  const food = entries.filter(e => e.type === 'food');
  const cals = food.reduce((a,b) => a + b.calories, 0);
  return (
    <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex justify-between items-center">
      <div>
        <h4 className="font-bold text-slate-800">{new Date(date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</h4>
        <p className="text-xs text-slate-400">{food.length} items logged</p>
      </div>
      <div className="text-right">
        <div className="font-black text-slate-700">{cals} kcal</div>
        <div className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-full">Completed</div>
      </div>
    </div>
  );
};

// --- Main App ---
export default function App() {
  const [authUid, setAuthUid] = useState(null); // Firebase Auth UID
  const [username, setUsername] = useState(null); // "Rahul" or "Priya"
  
  const [profile, setProfile] = useState(null);
  const [entries, setEntries] = useState([]);
  const [historyEntries, setHistoryEntries] = useState([]); // For History Tab
  
  const [view, setView] = useState('dashboard'); // dashboard, history, chef
  const [loading, setLoading] = useState(false);
  const [input, setInput] = useState('');
  const [mode, setMode] = useState('food');
  const [mealType, setMealType] = useState('breakfast');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [isChefThinking, setIsChefThinking] = useState(false);

  // 1. Initial Auth
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) setAuthUid(user.uid);
      else signInAnonymously(auth);
    });
    const savedName = localStorage.getItem('ha_username');
    if (savedName) setUsername(savedName);
    return () => unsubscribe();
  }, []);

  // 2. Data Sync (Depends on Username)
  useEffect(() => {
    if (!authUid || !username) return;
    setLoading(true);

    // Profile
    const unsubProfile = onSnapshot(doc(db, 'artifacts', appId, 'users', username, 'data', 'profile'), (doc) => {
      setProfile(doc.exists() ? doc.data() : null);
      setLoading(false);
    });

    // Today's Entries
    const todayStr = getDayId(Date.now());
    // Note: In a real app we'd use 'where' clause, but for simple architecture we fetch recent and filter
    const qEntries = query(collection(db, 'artifacts', appId, 'users', username, 'entries'), orderBy('timestamp', 'desc'), limit(100));
    const unsubEntries = onSnapshot(qEntries, (snap) => {
      setEntries(snap.docs.map(d => ({id: d.id, ...d.data()})));
    });

    // Full History (For History Tab)
    const qHistory = query(collection(db, 'artifacts', appId, 'users', username, 'entries'), orderBy('timestamp', 'desc'), limit(300));
    const unsubHistory = onSnapshot(qHistory, (snap) => {
      setHistoryEntries(snap.docs.map(d => ({id: d.id, ...d.data()})));
    });

    return () => { unsubProfile(); unsubEntries(); unsubHistory(); };
  }, [authUid, username]);

  const handleLogin = (name) => {
    setUsername(name);
    localStorage.setItem('ha_username', name);
  };

  const handleLogout = () => {
    setUsername(null);
    localStorage.removeItem('ha_username');
    setProfile(null);
    setEntries([]);
  };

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
    
    await setDoc(doc(db, 'artifacts', appId, 'users', username, 'data', 'profile'), { ...formData, plan });
  };

  const handleLog = async (e) => {
    e.preventDefault();
    if (!input.trim() || isAnalyzing) return;
    setIsAnalyzing(true);
    
    const today = getDayId(Date.now());
    const consumed = entries.filter(e => getDayId(e.timestamp) === today && e.type === 'food').reduce((a, b) => a + b.calories, 0);
    const mealLabel = MEAL_TYPES.find(m => m.id === mealType)?.label || 'Meal';

    let prompt = "";
    if (mode === 'food') {
      prompt = `
        User: ${profile.dietType}. Log Item: "${input}". 
        Meal Type: ${mealLabel}. 
        Goal: ${profile.plan.calories}. Consumed: ${consumed}.
        
        STRICT INSTRUCTIONS:
        1. Use STANDARD Indian Calorie Counts. Do not hallucinate random values.
           - 1 Cup Adrak Tea (Milk+Sugar) = ~75-80 kcal.
           - 1 Roti (Medium) = ~100-110 kcal.
           - 1 Katori Dal (Tadka) = ~130-150 kcal.
        2. If user enters same item again, output consistent values.
        
        Return JSON: {name, calories, protein, carbs, fats, insight}
      `;
    } else {
      prompt = `User (${profile.weight}kg) did: "${input}". Task: Estimate calories burned. Return JSON: {name, calories, insight}`;
    }

    const res = await generateContent(prompt, "Output JSON only. Be consistent with Indian nutrition standards.");
    if (res) {
      await addDoc(collection(db, 'artifacts', appId, 'users', username, 'entries'), { 
        ...res, 
        type: mode, 
        meal: mode === 'food' ? mealType : null,
        timestamp: Date.now() 
      });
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

  if (!username) return <UserLogin onLogin={handleLogin} />;
  if (loading) return <div className="min-h-screen flex items-center justify-center bg-slate-50 text-emerald-600"><Loader2 className="animate-spin" size={40}/></div>;
  if (!profile) return <Onboarding onSave={saveProfile} />;

  // Derived Stats (Today)
  const today = getDayId(Date.now());
  const todayEntries = entries.filter(e => getDayId(e.timestamp) === today);
  
  const totals = {
    consumed: todayEntries.filter(e => e.type === 'food').reduce((a, b) => a + b.calories, 0),
    burned: todayEntries.filter(e => e.type === 'exercise').reduce((a, b) => a + b.calories, 0),
    protein: todayEntries.filter(e => e.type === 'food').reduce((a, b) => a + b.protein, 0),
    carbs: todayEntries.filter(e => e.type === 'food').reduce((a, b) => a + b.carbs, 0),
    fats: todayEntries.filter(e => e.type === 'food').reduce((a, b) => a + b.fats, 0),
  };
  const net = totals.consumed - totals.burned;
  const remaining = profile.plan.calories - net;

  // History Grouping
  const historyGrouped = historyEntries.reduce((acc, curr) => {
    const day = getDayId(curr.timestamp);
    if (!acc[day]) acc[day] = [];
    acc[day].push(curr);
    return acc;
  }, {});
  const sortedDates = Object.keys(historyGrouped).sort((a,b) => new Date(b) - new Date(a));

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-emerald-50 pb-24 font-sans text-slate-900">
      
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-md px-5 py-3 sticky top-0 z-30 border-b border-slate-100 flex justify-between items-center shadow-sm">
        <div className="flex items-center gap-2">
          <div className="bg-gradient-to-br from-emerald-500 to-teal-600 text-white p-2 rounded-xl">
            <Activity size={18} />
          </div>
          <div>
            <h1 className="font-bold text-slate-800 leading-none">Health Architect</h1>
            <span className="text-[10px] text-slate-400 font-medium capitalize">Hi, {username}</span>
          </div>
        </div>
        <button onClick={handleLogout} className="bg-slate-100 hover:bg-red-50 hover:text-red-500 p-2 rounded-full transition-colors">
          <LogOut size={16} />
        </button>
      </header>

      <main className="max-w-md mx-auto p-4 space-y-6">
        
        {/* DASHBOARD VIEW */}
        {view === 'dashboard' && (
          <div className="animate-fadeIn space-y-6">
            
            {/* Main Stats */}
            <GlassCard className="relative overflow-hidden">
               <div className="flex justify-between items-start mb-6">
                <div>
                  <h2 className="text-xl font-black text-slate-800">Today's Goal</h2>
                  <p className="text-slate-500 text-sm font-medium">{remaining >= 0 ? `${remaining} Left` : `${Math.abs(remaining)} Over`}</p>
                </div>
              </div>
              
              <div className="flex items-center gap-6">
                <div className="relative">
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
                   <div className="flex justify-between text-[10px] text-slate-400 font-bold uppercase">
                      <span>P: {totals.protein}</span><span>C: {totals.carbs}</span><span>F: {totals.fats}</span>
                   </div>
                </div>
              </div>
            </GlassCard>

            {/* Smart Input with Meal Type */}
            <div className="bg-white p-3 rounded-[2rem] shadow-xl shadow-slate-200 border border-white sticky top-20 z-20">
              
              {/* Type Switcher */}
              <div className="flex p-1 bg-slate-100 rounded-[1.5rem] mb-3">
                <button onClick={()=>setMode('food')} className={`flex-1 py-2 rounded-2xl text-xs font-bold flex items-center justify-center gap-1 transition-all ${mode==='food'?'bg-white shadow-sm text-slate-800':'text-slate-400'}`}><Utensils size={14}/> Food</button>
                <button onClick={()=>setMode('exercise')} className={`flex-1 py-2 rounded-2xl text-xs font-bold flex items-center justify-center gap-1 transition-all ${mode==='exercise'?'bg-white shadow-sm text-slate-800':'text-slate-400'}`}><Dumbbell size={14}/> Burn</button>
              </div>

              {/* Meal Selector (Only for Food) */}
              {mode === 'food' && (
                <div className="flex gap-2 overflow-x-auto pb-2 mb-2 no-scrollbar px-1">
                  {MEAL_TYPES.map(m => {
                    const Icon = m.icon;
                    return (
                      <button 
                        key={m.id} 
                        onClick={() => setMealType(m.id)}
                        className={`flex items-center gap-1 px-3 py-1.5 rounded-full text-[10px] font-bold whitespace-nowrap border transition-all ${mealType === m.id ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-slate-50 border-slate-100 text-slate-400'}`}
                      >
                        <Icon size={12}/> {m.label}
                      </button>
                    )
                  })}
                </div>
              )}

              {/* Input Box */}
              <form onSubmit={handleLog} className="flex gap-2 p-1 relative">
                <input 
                  value={input} 
                  onChange={e=>setInput(e.target.value)} 
                  placeholder={mode==='food' ? `Log ${MEAL_TYPES.find(m=>m.id===mealType).label}...` : "e.g., 30 mins walking"} 
                  className="flex-1 bg-transparent outline-none text-slate-700 px-2 font-medium placeholder:text-slate-400 text-sm" 
                  disabled={isAnalyzing}
                />
                <button disabled={!input || isAnalyzing} className="w-10 h-10 bg-slate-900 rounded-full flex items-center justify-center text-white shadow-lg">
                  {isAnalyzing ? <Loader2 className="animate-spin" size={18}/> : <ArrowRight size={18}/>}
                </button>
              </form>
            </div>

            {/* Recent Activity Grouped by Meal */}
            <div className="space-y-4">
              <h3 className="font-bold text-slate-800 px-2">Today's Logs</h3>
              {todayEntries.length === 0 && <div className="text-center text-slate-400 py-8 text-sm">No logs today.</div>}
              {todayEntries.map(e => (
                <div key={e.id} className="bg-white p-4 rounded-2xl border border-slate-50 shadow-sm flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-xl ${e.type==='food'?'bg-emerald-50 text-emerald-600':'bg-orange-50 text-orange-600'}`}>
                      {e.type==='food' ? (MEAL_TYPES.find(m => m.id === e.meal)?.icon ? React.createElement(MEAL_TYPES.find(m => m.id === e.meal).icon, {size: 16}) : <Utensils size={16}/>) : <Dumbbell size={16}/>}
                    </div>
                    <div>
                      <div className="font-bold text-slate-800 text-sm capitalize">{e.name}</div>
                      <div className="text-xs text-slate-400 flex gap-2">
                        <span>{e.calories} kcal</span>
                        {e.meal && <span className="bg-slate-100 px-1.5 rounded text-slate-500 capitalize">{MEAL_TYPES.find(m=>m.id===e.meal)?.label}</span>}
                      </div>
                    </div>
                  </div>
                  <button onClick={()=>deleteDoc(doc(db,'artifacts',appId,'users',username,'entries',e.id))} className="text-slate-300 hover:text-red-500"><Trash2 size={16}/></button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* HISTORY VIEW */}
        {view === 'history' && (
          <div className="animate-fadeIn space-y-4">
             <div className="bg-slate-900 text-white p-6 rounded-3xl mb-4">
                <h2 className="text-2xl font-black mb-1">Your Journey</h2>
                <p className="text-slate-400 text-sm">Track your progress day by day</p>
             </div>
             {sortedDates.map(date => (
               <HistoryCard key={date} date={date} entries={historyGrouped[date]} />
             ))}
             {sortedDates.length === 0 && <div className="text-center text-slate-400 py-10">Start tracking to see history here!</div>}
          </div>
        )}

        {/* CHEF VIEW */}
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
                </GlassCard>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Navigation */}
      <nav className="fixed bottom-6 left-6 right-6 bg-slate-900/90 backdrop-blur-md text-white p-2 rounded-full shadow-2xl flex justify-around max-w-xs mx-auto z-50 border border-white/10">
        <NavBtn icon={LayoutDashboard} active={view==='dashboard'} onClick={()=>setView('dashboard')} />
        <NavBtn icon={CalendarDays} active={view==='history'} onClick={()=>setView('history')} />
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