import React, { useState, useEffect, useRef } from 'react';
import { auth, googleProvider, githubProvider, db, storage } from './firebase'; 
import { signInWithPopup, signOut, onAuthStateChanged, updateProfile } from 'firebase/auth';
import { collection, addDoc, query, where, onSnapshot, deleteDoc, updateDoc, doc, serverTimestamp } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import ReCAPTCHA from "react-google-recaptcha";

import { getTaskBreakdown } from './services/aiService'; 

import './App.css';

const Icons = {
  Google: () => <svg width="18" height="18" viewBox="0 0 24 24"><path fill="currentColor" d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .533 5.333.533 12S5.867 24 12.48 24c3.44 0 6.013-1.147 8.027-3.24 2.053-2.053 2.68-4.947 2.68-7.333 0-.72-.053-1.413-.147-2.053h-10.56z"/></svg>,
  Github: () => <svg width="18" height="18" viewBox="0 0 24 24"><path fill="currentColor" d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/></svg>,
  Magic: () => <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"/></svg>
};

function App() {
  const [user, setUser] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [newTask, setNewTask] = useState("");
  const [loadingAI, setLoadingAI] = useState(null);
  const [currentView, setCurrentView] = useState('dashboard');
  
  const [captchaToken, setCaptchaToken] = useState(null);
  const captchaRef = useRef(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setTasks([]);
        setCaptchaToken(null);
        if(captchaRef.current) captchaRef.current.reset();
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (user) {
      const q = query(collection(db, "tasks"), where("userId", "==", user.uid));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        setTasks(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })));
      });
      return () => unsubscribe();
    }
  }, [user]);

  const loginGoogle = () => {
    if(!captchaToken) { alert("Veuillez cocher la case 'Je ne suis pas un robot'"); return; }
    signInWithPopup(auth, googleProvider);
  };
  
  const loginGithub = () => {
    if(!captchaToken) { alert("Veuillez cocher la case 'Je ne suis pas un robot'"); return; }
    signInWithPopup(auth, githubProvider);
  };

  const onCaptchaChange = (token) => {
    setCaptchaToken(token);
  };

  const handleAddTask = async (e) => {
    e.preventDefault();
    if (!newTask.trim()) return;
    try {
      await addDoc(collection(db, "tasks"), {
        text: newTask, userId: user.uid, createdAt: serverTimestamp(), subtasks: [], proofUrl: null, completed: false
      });
      setNewTask("");
    } catch (err) { console.error(err); }
  };

  const toggleComplete = async (task) => { try { await updateDoc(doc(db, "tasks", task.id), { completed: !task.completed }); } catch(e){console.error(e)} };
  const deleteTask = async (id) => { try { await deleteDoc(doc(db, "tasks", id)); } catch(e){console.error(e)} };
  
  const uploadProof = async (taskId, file) => {
    if (!file) return;
    try {
      const storageRef = ref(storage, `proofs/${user.uid}/${taskId}_${file.name}`);
      await uploadBytes(storageRef, file);
      const url = await getDownloadURL(storageRef);
      await updateDoc(doc(db, "tasks", taskId), { proofUrl: url, completed: true });
    } catch (e) { console.error(e); alert("Erreur upload"); }
  };

  const askAI = async (taskId, taskText) => {
    setLoadingAI(taskId);
    try {
      const subtasks = await getTaskBreakdown(taskText);
      
      await updateDoc(doc(db, "tasks", taskId), { subtasks: subtasks });
    } catch (error) { 
        console.error("Erreur IA dans App.jsx:", error); 
        alert("Erreur lors de la génération des sous-tâches."); 
    }
    setLoadingAI(null);
  };

  const updateAvatar = async (file) => {
    if (!file) return;
    try {
      const storageRef = ref(storage, `avatars/${user.uid}`);
      await uploadBytes(storageRef, file);
      const url = await getDownloadURL(storageRef);
      await updateProfile(user, { photoURL: url });
      setUser({ ...user, photoURL: url }); 
    } catch(e) { console.error(e); }
  };

  const completedCount = tasks.filter(t => t.completed).length;
  const progress = tasks.length === 0 ? 0 : Math.round((completedCount / tasks.length) * 100);

  if (!user) {
    return (
      <div className="login-container">
        <div className="login-card">
          <div className="logo-emoji">🧠</div>
          <h1 style={{fontSize:'1.5rem', marginBottom:'0.5rem'}}>SmartDo</h1>
          <p style={{color:'#64748b', marginBottom:'1.5rem'}}>Connectez-vous pour commencer.</p>
          
          <div style={{display:'flex', justifyContent:'center', marginBottom:'1.5rem'}}>
            <ReCAPTCHA
                ref={captchaRef}
                sitekey="6LcKvC4sAAAAAFAR0e0vrVpfpXMA6mwPYWgM_J4D" 
                onChange={onCaptchaChange}
            />
          </div>

          <button 
            className="login-btn google" 
            onClick={loginGoogle}
            disabled={!captchaToken}
            style={{opacity: captchaToken ? 1 : 0.5, cursor: captchaToken ? 'pointer' : 'not-allowed'}}
          >
            <Icons.Google /> Continuer avec Google
          </button>
          
          <button 
            className="login-btn github" 
            onClick={loginGithub}
            disabled={!captchaToken}
            style={{opacity: captchaToken ? 1 : 0.5, cursor: captchaToken ? 'pointer' : 'not-allowed'}}
          >
            <Icons.Github /> Continuer avec GitHub
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-header"><span>🧠 SmartDo AI</span></div>
        
        <div className="user-mini">
          <img src={user.photoURL || "https://ui-avatars.com/api/?name="+user.email} alt="Avatar" style={{width:32, height:32, borderRadius:'50%'}} />
          <div style={{overflow:'hidden', fontSize:'0.85rem'}}>
            <div style={{fontWeight:'bold', whiteSpace:'nowrap', textOverflow:'ellipsis'}}>{user.displayName || "User"}</div>
          </div>
        </div>

        <nav style={{flex:1}}>
          <button className={`nav-link ${currentView === 'dashboard' ? 'active' : ''}`} onClick={() => setCurrentView('dashboard')}>📊 Tableau de bord</button>
          <button className={`nav-link ${currentView === 'profile' ? 'active' : ''}`} onClick={() => setCurrentView('profile')}>👤 Mon Profil</button>
        </nav>
        <button onClick={() => signOut(auth)} className="logout-btn">Déconnexion</button>
      </aside>

      <main className="main-content">
        {currentView === 'dashboard' ? (
          <>
            <div className="header-welcome">
              <h1 style={{margin:0}}>Bonjour, {user.displayName?.split(' ')[0]} 👋</h1>
              <p style={{color:'#64748b'}}>Prêt à accomplir tes objectifs ?</p>
            </div>
            <div className="stats-container">
              <div className="stat-box"><div className="stat-number">{tasks.length}</div><div className="stat-title">Objectifs Total</div></div>
              <div className="stat-box"><div className="stat-number" style={{color:'#10b981'}}>{completedCount}</div><div className="stat-title">Terminés</div></div>
              <div className="stat-box"><div className="stat-number" style={{color:'#2563eb'}}>{progress}%</div><div className="stat-title">Taux de succès</div></div>
            </div>
            <form onSubmit={handleAddTask} className="input-area">
              <input value={newTask} onChange={(e) => setNewTask(e.target.value)} className="main-input" placeholder="Nouvel objectif..." />
              <button type="submit" className="btn-primary">Ajouter</button>
            </form>
            <div className="tasks-list">
              {tasks.length === 0 && (<div style={{textAlign:'center', marginTop:'3rem', color:'#94a3b8'}}><p>Aucune tâche pour le moment.</p></div>)}
              {tasks.map(task => (
                <div key={task.id} className="task-row">
                  <div className="task-top-line">
                    <div className="task-content">
                      <input type="checkbox" checked={task.completed} onChange={() => toggleComplete(task)} className="checkbox-custom"/>
                      <span style={{textDecoration: task.completed ? 'line-through' : 'none', color: task.completed ? '#94a3b8' : 'inherit'}}>{task.text}</span>
                      {task.proofUrl && (<span style={{fontSize:'0.7rem', background:'#dcfce7', color:'#166534', padding:'2px 6px', borderRadius:'4px'}}>Preuve ✓</span>)}
                    </div>
                    <div className="action-btn-group">
                      {!task.completed && !task.subtasks?.length && (
                        <button className="small-btn" onClick={() => askAI(task.id, task.text)} disabled={loadingAI === task.id}>
                          <Icons.Magic /> {loadingAI === task.id ? "..." : "IA"}
                        </button>
                      )}
                      <label className="small-btn">📎 <input type="file" hidden onChange={(e) => uploadProof(task.id, e.target.files[0])} /></label>
                      <button className="small-btn btn-delete" onClick={() => deleteTask(task.id)}>🗑</button>
                    </div>
                  </div>
                  {task.proofUrl && (<img src={task.proofUrl} alt="Preuve" style={{height:80, width:80, objectFit:'cover', borderRadius:8, marginTop:5}} />)}
                  {task.subtasks && task.subtasks.length > 0 && (
                    <div className="ai-section"><strong>✨ Plan d'action :</strong><ul style={{margin:'5px 0', paddingLeft:'20px'}}>{task.subtasks.map((sub, i) => <li key={i}>{sub}</li>)}</ul></div>
                  )}
                </div>
              ))}
            </div>
          </>
        ) : (
          <div style={{maxWidth: '800px', margin: '0 auto'}}>
            <div className="profile-header">
              <h1 style={{margin:0}}>Mon Profil</h1>
              <p style={{color:'#64748b'}}>Gérez vos informations personnelles.</p>
            </div>
            
            <div style={{borderRadius: '16px', overflow: 'hidden', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)'}}>
              <div className="profile-banner"></div>
              <div className="profile-content">
                <div className="profile-avatar-section">
                  <img src={user.photoURL || `https://ui-avatars.com/api/?name=${user.email}`} alt="Profil" className="profile-avatar" />
                  <label className="upload-btn">
                    📷 <input type="file" hidden onChange={(e) => updateAvatar(e.target.files[0])} />
                  </label>
                </div>
                
                <div className="profile-details">
                  <h2 className="profile-name">{user.displayName || "Utilisateur sans nom"}</h2>
                  <p className="profile-email">{user.email}</p>
                  
                  <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginTop: '2rem'}}>
                    <div className="profile-info-item">
                      <span className="profile-info-label">ID Utilisateur</span>
                      <span className="profile-info-value">{user.uid}</span>
                    </div>
                    <div className="profile-info-item">
                      <span className="profile-info-label">Compte créé le</span>
                      <span className="profile-info-value">{new Date(user.metadata.creationTime).toLocaleDateString()}</span>
                    </div>
                    <div className="profile-info-item">
                      <span className="profile-info-label">Dernière connexion</span>
                      <span className="profile-info-value">{new Date(user.metadata.lastSignInTime).toLocaleDateString()}</span>
                    </div>
                    <div className="profile-info-item">
                      <span className="profile-info-label">Fournisseur</span>
                      <span className="profile-info-value" style={{textTransform: 'capitalize'}}>
                        {user.providerData[0]?.providerId.split('.')[0] || 'Email'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;