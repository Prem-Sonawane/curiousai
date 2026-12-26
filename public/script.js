/**
 * CURIOUS AI — the career engine is in public/engine/
 * Firebase Integration: Phone OTP Auth + Firestore Session Management
 * Modified to use serverless API endpoints for API keys security.
 * FIXED: Career cards and stream recommendation now truly personalised.
 * ADDED: Auto‑Approve toggle in admin dashboard.
 * ADDED: Retry button for report generation (no fallback defaults).
 */
"use strict";

/* ═══════════════════════════════════════════════════════════
   FIREBASE — Initialize App, Auth, Firestore
   CDN scripts are loaded in index.html before this file.
   Firebase config is public – it's okay to keep here.
═══════════════════════════════════════════════════════════ */
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCbG9R40uVUhXbSodWGSrgriMd7vT6ep7Y",
  authDomain: "curiousai-2bc47.firebaseapp.com",
  projectId: "curiousai-2bc47",
  storageBucket: "curiousai-2bc47.firebasestorage.app",
  messagingSenderId: "261946209072",
  appId: "1:261946209072:web:3a87e3b7e09c70c0384ef5"
};

firebase.initializeApp(FIREBASE_CONFIG);
const fbAuth = firebase.auth();
const fbDb   = firebase.firestore();

let fbConfirmationResult = null;
let fbWaitingUnsubscribe = null;

const CONFIG = {
  STT_URL:        "/api/stt",
  TTS_URL:        "/api/tts",
};

/* LOCAL DEVELOPMENT ONLY — see DEVELOPMENT.md.
   Exact hostname match. Never widen this to suffixes, patterns, query
   parameters or stored flags: it must stay false on every deployed host. */
const IS_LOCAL_DEV = ["localhost", "127.0.0.1"].includes(window.location.hostname);

/* ═══ STATE ═══════════════════════════════════════════════ */
const S = {
  name:"", age:"", phone:"", email:"", city:"", theme:"dark",
  registrationId:null, // the sessionRequests document of the student using the page now
  convDone:false, careerProfile:null, ruledOut:null, rankedCareerIds:null, savedCareerIds:[],
  scores:{ numerical:0, logical:0, verbal:0, abstract:0, dataInt:0 },
  pool:[], ranked:[],
  reportData:null, charts:{},
};

/* ═══ SAFE RENDERING ═════════════════════════════════════════
   Never build HTML from strings in this file or use APIs that parse HTML.
   Student, AI and database values reach the page only as text nodes.
   tests/frontend enforces this. */

// Creates an element. String children become text, never markup.
function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

// As el(), with inline CSS. Pass only CSS written in this file, never data.
function styledEl(tag, className, css, ...children) {
  const node = el(tag, className, ...children);
  node.style.cssText = css;
  return node;
}

// Text for display. Anything that is not text or a number (for example a database
// map or list) becomes "", so one malformed record cannot break a whole screen.
function plain(value) {
  return typeof value === "string" || Number.isFinite(value) ? String(value) : "";
}

// A score that is safe to use in a style: always a number from 0 to 100.
function percent(value) {
  const n = typeof value === "string" ? Number(value) : value;
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0;
}

function initialsOf(name) {
  return (plain(name) || "?").split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
}

function textWithBreaks(text) {
  return text.split("\n").flatMap((line, i) => i ? [el("br"), line] : [line]);
}

function chatErrorBubble(message) {
  return el("div", "msg msg-ai", styledEl("div", "msg-bub", "color:var(--red)", "Error: " + message));
}

/* ═══ VOICE — Google Cloud STT + TTS via serverless ═════════ */
// A problem with voice. `message` is the server's own short text for the student, never a
// provider's error. Anything else gets one general message.
class VoiceError extends Error {
  constructor(message) { super(typeof message === "string" && message.length < 200 ? message : ""); this.name = "VoiceError"; }
}
const VOICE_PROBLEM = "Voice is not available right now. You can type your answer instead.";
function showVoiceProblem(err) {
  const status = document.getElementById("micStatus");
  if (status) status.textContent = (err instanceof VoiceError && err.message) || VOICE_PROBLEM;
}
const VOICE = {

  _mediaRecorder:    null,
  _audioChunks:      [],
  _onResultCallback: null,
  _onEndCallback:    null,
  _stream:           null,
  _actualMime:       null,
  _silenceTimer:     null,
  _audioCtx:         null,
  _analyser:         null,
  SILENCE_THRESHOLD: 12,
  SILENCE_DURATION:  2200,
  MAX_RECORDING_MS:  55000,
  _maxTimer:         null,

  start(onResult, onEnd) {
    if (!navigator.mediaDevices || !window.MediaRecorder) {
      alert('Audio recording not supported. Please use Chrome or Edge.');
      return false;
    }
    this._onResultCallback = onResult;
    this._onEndCallback    = onEnd;
    this._audioChunks      = [];

    navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation:true, noiseSuppression:true, autoGainControl:true, channelCount:1 }
    })
    .then(stream => {
      this._stream = stream;

      let mime = 'audio/webm';
      if      (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) mime = 'audio/webm;codecs=opus';
      else if (MediaRecorder.isTypeSupported('audio/ogg;codecs=opus'))  mime = 'audio/ogg;codecs=opus';
      else if (MediaRecorder.isTypeSupported('audio/mp4'))              mime = 'audio/mp4';
      this._actualMime = mime;

      const mr = new MediaRecorder(stream, { mimeType: mime });
      this._mediaRecorder = mr;
      mr.ondataavailable = (e) => { if (e.data && e.data.size > 0) this._audioChunks.push(e.data); };
      mr.start(100);
      // Each answer is sent as one recording, which Google accepts up to about a minute long.
      this._maxTimer = setTimeout(() => this.stop(), this.MAX_RECORDING_MS);
      console.log('✅ Recording — mime:', mime);

      try {
        this._audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const source   = this._audioCtx.createMediaStreamSource(stream);
        this._analyser = this._audioCtx.createAnalyser();
        this._analyser.fftSize = 512;
        source.connect(this._analyser);
        const buf = new Uint8Array(this._analyser.fftSize);
        const checkSilence = () => {
          if (!this._mediaRecorder) return;
          this._analyser.getByteTimeDomainData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i++) { const d = buf[i] - 128; sum += d * d; }
          const rms = Math.sqrt(sum / buf.length);
          if (rms < this.SILENCE_THRESHOLD) {
            if (!this._silenceTimer) {
              this._silenceTimer = setTimeout(() => {
                console.log('🔇 Silence → auto-stop');
                const ms = document.getElementById('micStatus');
                if (ms) ms.textContent = 'Processing…';
                this.stop();
              }, this.SILENCE_DURATION);
            }
          } else {
            if (this._silenceTimer) { clearTimeout(this._silenceTimer); this._silenceTimer = null; }
          }
          requestAnimationFrame(checkSilence);
        };
        requestAnimationFrame(checkSilence);
      } catch(e) { console.warn('Silence detection unavailable:', e); }
    })
    .catch(err => {
      console.error('Mic error:', err);
      alert('Could not access microphone. Please grant permission and try again.');
    });
    return true;
  },

  stop() {
    if (!this._mediaRecorder) return;
    const mr = this._mediaRecorder;
    this._mediaRecorder = null;
    if (this._silenceTimer) { clearTimeout(this._silenceTimer); this._silenceTimer = null; }
    if (this._maxTimer)     { clearTimeout(this._maxTimer); this._maxTimer = null; }
    if (this._audioCtx)     { this._audioCtx.close().catch(()=>{}); this._audioCtx = null; }
    this._analyser = null;

    mr.onstop = async () => {
      const mime = this._actualMime || 'audio/webm;codecs=opus';
      const blob = new Blob(this._audioChunks, { type: mime });
      this._audioChunks = [];
      if (this._stream) { this._stream.getTracks().forEach(t => t.stop()); this._stream = null; }
      try {
        const transcript = await this._stt(blob, mime);
        if (transcript && this._onResultCallback) this._onResultCallback(transcript, true);
      } catch(err) {
        console.error('STT error:', err?.name ?? 'error');
        showVoiceProblem(err);
      }
      if (this._onEndCallback) this._onEndCallback();
    };
    mr.stop();
  },

  async _stt(blob, mime) {
    const arrayBuffer = await blob.arrayBuffer();
    const uint8       = new Uint8Array(arrayBuffer);
    let binary = '';
    uint8.forEach(b => binary += String.fromCharCode(b));
    const base64Audio = btoa(binary);

    let encoding = "WEBM_OPUS";
    if      (mime.includes('ogg'))  encoding = "OGG_OPUS";
    else if (mime.includes('mp4'))  encoding = "MP4";
    else                            encoding = "WEBM_OPUS";

    // Only the recording and its format. The server sets the language, model and word hints.
    const res = await fetch(CONFIG.STT_URL, {
      method:  "POST",
      headers: await authHeaders(),
      body: JSON.stringify({ encoding, audio: base64Audio }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new VoiceError(data?.message);

    // The student checks and corrects the text before sending it. It never goes to an AI,
    // and it is not logged.
    return String(data.transcript ?? "").trim();
  },

  _ttsQueue:   [],
  _ttsPlaying: false,
  _ttsAudio:   null,

  stopSpeaking() {
    if (this._ttsAudio) { this._ttsAudio.pause(); this._ttsAudio.src=''; this._ttsAudio=null; }
    this._ttsQueue=[]; this._ttsPlaying=false;
  },

  stopTTS() {
    this.stopSpeaking();
    setInputState(false);
  },

  speak(text) {
    if (S.convMode === 'chat') return;

    let clean = cleanForTTS(text.replace(/<[^>]+>/g, '')); // do not read tags aloud
    if (!clean) return;

    // The server reads aloud at most 1,200 characters at a time.
    if (clean.length > 1200) {
      clean = clean.substring(0, 1200);
      const lastStop = Math.max(clean.lastIndexOf('. '), clean.lastIndexOf('? '));
      clean = clean.substring(0, lastStop > 600 ? lastStop + 1 : clean.lastIndexOf(' '));
    }

    setInputState(true);
    this._ttsQueue.push(clean);
    if (!this._ttsPlaying) this._drainQueue();
  },

  async _drainQueue() {
    if (this._ttsPlaying || this._ttsQueue.length === 0) return;
    this._ttsPlaying = true;
    const text = this._ttsQueue.shift();

    const enableMic = () => {
      this._ttsPlaying = false; this._ttsAudio = null;
      if (this._ttsQueue.length > 0) { this._drainQueue(); return; }
      if (S.convDone) return;
      if (S.convMode !== 'chat') setInputState(false);
    };

    try {
      // Only the text. The server sets the voice and audio settings.
      const res = await fetch(CONFIG.TTS_URL, {
        method:  "POST",
        headers: await authHeaders(),
        body: JSON.stringify({ text }),
      });

      if (!res.ok) throw new VoiceError((await res.json().catch(() => ({})))?.message);

      const data  = await res.json();
      const bytes = atob(data.audioContent);
      const arr   = new Uint8Array(bytes.length);
      for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
      const audioBlob = new Blob([arr], { type: 'audio/mp3' });
      const audioUrl  = URL.createObjectURL(audioBlob);
      const audio     = new Audio(audioUrl);
      this._ttsAudio  = audio;
      audio.volume    = 1.0;

      let _done = false;
      const safeEnableMic = () => {
        if (_done) return; _done = true;
        URL.revokeObjectURL(audioUrl); enableMic();
      };
      audio.addEventListener('loadedmetadata', () => {
        setTimeout(safeEnableMic, (isFinite(audio.duration) ? audio.duration * 1000 : 15000) + 3000);
      });
      setTimeout(safeEnableMic, 35000);
      audio.onended = safeEnableMic;
      audio.onerror = () => { console.error('Audio error'); safeEnableMic(); };
      audio.play().catch(err => { console.warn('Autoplay blocked:', err); safeEnableMic(); });

    } catch(err) {
      console.error('TTS error:', err?.name ?? 'error');
      enableMic();
    }
  },
};

// Labels for older stored reports, which only admins can open.
const CAT_LABEL = { numerical:"Numerical Aptitude", logical:"Logical Reasoning", verbal:"Verbal Ability", abstract:"Abstract Reasoning", dataInt:"Data Interpretation" };

/* ═══ THEME ══════════════════════════════════════════════ */
function initTheme() {
  const t = localStorage.getItem("cai_theme")||"dark";
  applyTheme(t);
  document.getElementById("themeToggle").addEventListener("click",()=>applyTheme(S.theme==="dark"?"light":"dark"));
  const obToggle = document.getElementById("themeToggleOnboarding");
  if (obToggle) obToggle.addEventListener("click",()=>applyTheme(S.theme==="dark"?"light":"dark"));
}
function applyTheme(t) {
  const root = document.documentElement;
  root.classList.add("theme-transitioning");
  S.theme = t;
  root.setAttribute("data-theme", t);
  localStorage.setItem("cai_theme", t);
  setTimeout(() => root.classList.remove("theme-transitioning"), 400);
  if (S.reportData) setTimeout(()=>{renderStreamChart(S.reportData.streamScores);renderRadarChart();},150);
}

/* ═══ SIDEBAR ════════════════════════════════════════════ */
function setSidebarStep(step, state) {
  const el = document.getElementById(`nav-${step}`); if(!el)return;
  el.className=`sb-step ${state}`;
  const st=document.getElementById(`status-${step}`); if(!st)return;
  st.textContent = state==="done"?"Complete":state==="active"?"In Progress":"Locked";
}
function markDone(s){setSidebarStep(s,"done");}
function markActive(s){setSidebarStep(s,"active");}

/* ═══ REVEAL SECTION ════════════════════════════════════ */
function revealSection(id) {
  const el=document.getElementById(id);
  el.classList.remove("hidden-section");
  el.classList.add("visible-section");
  setTimeout(()=>el.scrollIntoView({behavior:"smooth",block:"start"}),80);
}

/* ═══ ONBOARDING ═════════════════════════════════════════ */
function initOnboarding() {
  const nameEl  = document.getElementById("nameInput");
  const ageEl   = document.getElementById("ageInput");
  const phoneEl = document.getElementById("phoneInput");
  const emailEl = document.getElementById("emailInput");
  const cityEl  = document.getElementById("cityInput");
  const errEl   = document.getElementById("obErr");

  // Validates the form and copies it into S. Returns false if anything is invalid.
  function readForm() {
    const n = nameEl.value.trim();
    const a = ageEl.value.trim();
    const p = phoneEl.value.trim();
    const e = emailEl.value.trim();
    const c = cityEl.value.trim();

    if (!n) { errEl.textContent = "Name is required."; nameEl.focus(); return false; }
    if (!/^(1\d|20)$/.test(a)) { errEl.textContent = "Please enter a valid age (10–20)."; ageEl.focus(); return false; }
    if (!p) { errEl.textContent = "Phone number is required."; phoneEl.focus(); return false; }
    if (!/^\d{10}$/.test(p)) { errEl.textContent = "Enter a valid 10-digit phone number."; phoneEl.focus(); return false; }
    if (!e) { errEl.textContent = "Email ID is required."; emailEl.focus(); return false; }
    if (!/^\S+@\S+\.\S+$/.test(e)) { errEl.textContent = "Enter a valid email address."; emailEl.focus(); return false; }
    if (!c) { errEl.textContent = "City / School is required."; cityEl.focus(); return false; }

    errEl.textContent = "";
    S.name  = n;
    S.age   = a;
    S.phone = p;
    S.email = e;
    S.city  = c;
    return true;
  }

  function begin() {
    if (readForm()) sendOTP(S.phone);
  }

  if (IS_LOCAL_DEV) addTestStudentButton(readForm);

  document.getElementById("btnBegin").addEventListener("click", begin);
  nameEl.addEventListener ("keydown", e => { if (e.key==="Enter") ageEl.focus(); });
  ageEl.addEventListener  ("keydown", e => { if (e.key==="Enter") phoneEl.focus(); });
  phoneEl.addEventListener("keydown", e => { if (e.key==="Enter") emailEl.focus(); });
  emailEl.addEventListener("keydown", e => { if (e.key==="Enter") cityEl.focus(); });
  cityEl.addEventListener ("keydown", e => { if (e.key==="Enter") begin(); });
}

/* ═══ LOCAL DEVELOPMENT ONLY: OTP BYPASS ═════════════════════ */
function addTestStudentButton(readForm) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.id = "btnTestStudent";
  btn.className = "ob-admin-btn dev-btn";
  btn.textContent = "Continue as test student";
  btn.addEventListener("click", () => {
    if (readForm()) enterAsTestStudent();
  });
  document.getElementById("obErr").after(btn);
}

// No Firebase sign-in, no session request, no Firestore reads or writes.
function enterAsTestStudent() {
  if (!IS_LOCAL_DEV) return;

  // Fake identity replaces what was typed (age is kept), so no personal
  // details reach the AI endpoints or the PDF.
  S.isTestStudent = true;
  S.firebaseUid = "local-test-student";
  S.name  = "Test Student";
  S.phone = "0000000000";
  S.email = "test-student@example.invalid";
  S.city  = "Test City";

  const banner = document.createElement("div");
  banner.className = "dev-banner";
  banner.textContent = "Local development mode — OTP bypassed";
  document.body.appendChild(banner);

  document.getElementById("onboarding").style.display = "none";
  document.getElementById("app").classList.remove("hidden");
  document.getElementById("sbStudent").textContent = S.name;
  markActive("conversation");
  setSidebarStep("aptitude","locked");
  setSidebarStep("professions","locked");
  setSidebarStep("report","locked");
  startConversation();
}

/* ═══════════════════════════════════════════════════════════
   FIREBASE — PART 2: PHONE OTP VERIFICATION
═══════════════════════════════════════════════════════════ */
async function sendOTP(phoneNumber) {
  const errEl  = document.getElementById("obErr");
  const btnEl  = document.getElementById("btnBegin");
  const formattedPhone = "+91" + phoneNumber.replace(/\D/g, "").slice(-10);

  btnEl.disabled = true;
  btnEl.querySelector("span").textContent = "Sending OTP…";
  errEl.textContent = "";

  try {
    if (window._recaptchaVerifier) {
      try { window._recaptchaVerifier.clear(); } catch(e) {}
      window._recaptchaVerifier = null;
    }
    const oldContainer = document.getElementById("recaptcha-container");
    if (oldContainer) {
      const newContainer = document.createElement("div");
      newContainer.id = "recaptcha-container";
      oldContainer.parentNode.replaceChild(newContainer, oldContainer);
    }

    window._recaptchaVerifier = new firebase.auth.RecaptchaVerifier("recaptcha-container", {
      size: "invisible",
      callback: () => {},
    });

    fbConfirmationResult = await fbAuth.signInWithPhoneNumber(formattedPhone, window._recaptchaVerifier);

    document.getElementById("otpSentMsg").textContent =
      `We sent a 6-digit OTP to ${formattedPhone}`;
    document.getElementById("otpInput").value = "";
    document.getElementById("otpErr").textContent = "";
    document.getElementById("otpScreen").classList.remove("hidden");

    startResendTimer();

  } catch(err) {
    console.error("OTP send error:", err?.code ?? "unknown");
    errEl.textContent = otpProblem("send", err);
    if (window._recaptchaVerifier) {
      window._recaptchaVerifier.clear();
      window._recaptchaVerifier = null;
    }
  } finally {
    btnEl.disabled = false;
    btnEl.querySelector("span").textContent = "Initialise Session";
  }
}

// What to tell the student when sending or checking the OTP fails. Firebase's own error text is
// never shown: it can include internal details. Codes are from the Firebase Auth web SDK.
const OTP_PROBLEMS = {
  invalidPhone: "That phone number does not look right. Please check the 10-digit number and try again.",
  wrongCode: "That OTP is not correct. Please check the code and try again.",
  expired: "This OTP has expired. Please tap \"Resend OTP\" to get a new one.",
  tooMany: "Too many attempts. Please wait a few minutes before trying again.",
  quota: "We cannot send more OTPs right now. Please try again later.",
  network: "We could not reach the server. Please check your internet connection and try again.",
  recaptcha: "We could not confirm this browser. Please reload the page and try again.",
  unavailable: "Phone sign-in is not available right now. Please try again later.",
  missingCode: "Please enter the 6-digit OTP.",
};
const OTP_CODES = {
  "auth/invalid-phone-number": "invalidPhone", "auth/missing-phone-number": "invalidPhone",
  "auth/invalid-verification-code": "wrongCode", "auth/missing-verification-code": "missingCode",
  "auth/code-expired": "expired", "auth/session-expired": "expired", "auth/invalid-verification-id": "expired", "auth/missing-verification-id": "expired",
  "auth/too-many-requests": "tooMany",
  "auth/quota-exceeded": "quota",
  "auth/network-request-failed": "network", "auth/timeout": "network",
  "auth/captcha-check-failed": "recaptcha", "auth/invalid-app-credential": "recaptcha", "auth/missing-app-credential": "recaptcha", "auth/web-storage-unsupported": "recaptcha",
  "auth/operation-not-allowed": "unavailable", "auth/unauthorized-domain": "unavailable", "auth/app-not-authorized": "unavailable", "auth/invalid-api-key": "unavailable", "auth/internal-error": "unavailable",
};
function otpProblem(stage, err) {
  const kind = OTP_CODES[err?.code];
  if (kind) return OTP_PROBLEMS[kind];
  return stage === "send" ? "We could not send the OTP. Please check your number and try again." : "We could not check the OTP. Please try again.";
}

let _resendInterval = null;
function startResendTimer() {
  const resendBtn   = document.getElementById("btnResendOTP");
  const timerSpan   = document.getElementById("resendTimer");
  resendBtn.disabled = true;
  let seconds = 30;
  timerSpan.textContent = `(${seconds}s)`;
  if (_resendInterval) clearInterval(_resendInterval);
  _resendInterval = setInterval(() => {
    seconds--;
    timerSpan.textContent = seconds > 0 ? `(${seconds}s)` : "";
    if (seconds <= 0) {
      clearInterval(_resendInterval);
      resendBtn.disabled = false;
    }
  }, 1000);
}

async function verifyOTP() {
  const otp     = (document.getElementById("otpInput").value || "").trim();
  const errEl   = document.getElementById("otpErr");
  const btnEl   = document.getElementById("btnVerifyOTP");

  if (!otp || otp.length < 6) { errEl.textContent = "Please enter the 6-digit OTP."; return; }
  errEl.textContent = "";
  btnEl.disabled = true;
  btnEl.querySelector("span").textContent = "Verifying…";

  try {
    if (!fbConfirmationResult) throw Object.assign(new Error("no code requested"), { code: "app/no-otp" });

    const result = await fbConfirmationResult.confirm(otp);
    S.firebaseUid = result.user.uid;
    // Signed in: the reCAPTCHA check is no longer needed, so its badge goes too.
    if (window._recaptchaVerifier) { try { window._recaptchaVerifier.clear(); } catch(e) {} window._recaptchaVerifier = null; }

    document.getElementById("otpScreen").classList.add("hidden");
    await afterPhoneVerified(result.user.uid);

  } catch(err) {
    console.error("OTP verify error:", err?.code ?? "unknown");
    errEl.textContent = fbConfirmationResult ? otpProblem("verify", err) : "Please go back and request a new OTP.";
    btnEl.disabled = false;
    btnEl.querySelector("span").textContent = "Verify OTP";
  }
}

/* ═══════════════════════════════════════════════════════════
   FIREBASE — PART 3: STUDENT REGISTRATIONS
   One registration (a sessionRequests document) per student. Several students may share one
   verified phone number, and Firebase gives that phone one account (uid), so the uid never
   decides who the student is. Every OTP verification creates a new registration, with the
   details typed on this page; earlier registrations are never shown or reused. firestore.rules
   enforces ownership, the verified phone number and admin-only decisions, not this file.
═══════════════════════════════════════════════════════════ */
const MAX_REGISTRATIONS_PER_PHONE = 50; // the same limit is in firestore.rules

// 20 random letters and digits: the format firestore.rules requires for a new registration.
function newRegistrationId() {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let id = "";
  while (id.length < 20) {
    for (const b of crypto.getRandomValues(new Uint8Array(32))) {
      if (b < 248 && id.length < 20) id += letters[b % 62]; // 248 = 4 × 62, so every letter is equally likely
    }
  }
  return id;
}

// After OTP: always a new registration, with the details typed on this page. Several students
// may share one phone, and so one Firebase account; an earlier registration is never shown,
// chosen or reused.
async function afterPhoneVerified(uid) {
  S.registrationId = null;
  return createSessionRequest(uid);
}

// Always a new registration, with the details typed on this page. Resolves to true once saved.
async function createSessionRequest(uid) {
  const id = newRegistrationId();
  const ref = fbDb.collection("sessionRequests").doc(id);
  const counterRef = fbDb.collection("registrationCounts").doc(uid);
  const request = {
    uid:             uid,
    registrationId:  id,
    name:            S.name,
    age:             S.age,
    phone:           S.phone,
    email:           S.email,
    city:            S.city,
    status:          "pending",
    createdAt:       firebase.firestore.FieldValue.serverTimestamp(),
    rejectionReason: "",
  };

  // The registration and the phone's registration count are saved together, or not at all.
  const save = (data) => fbDb.runTransaction(async (t) => {
    const counter = await t.get(counterRef);
    const count = counter.exists ? Number(counter.data().count) || 0 : 0;
    if (count >= MAX_REGISTRATIONS_PER_PHONE) throw Object.assign(new Error("limit"), { code: "app/registration-limit" });
    t.set(counterRef, { count: count + 1 });
    t.set(ref, data);
  });

  try {
    // "Allow all students" (settings/access). When it is on, the request is marked as admitted,
    // and stays "pending" for the admin to see. Firestore accepts the mark only if the setting is
    // really on, and the server checks the stored request on every protected call. If the setting
    // cannot be read, or was turned off a moment ago, the student simply waits for approval.
    let allowAll = false;
    try {
      const setting = await fbDb.collection("settings").doc("access").get();
      allowAll = setting.exists && setting.data().allowAll === true;
    } catch (e) {
      allowAll = false;
    }
    let saved = false;
    if (allowAll) {
      try {
        await save({ ...request, autoAdmitted: true });
        saved = true;
      } catch (e) {
        if (e?.code !== "permission-denied") throw e;
      }
    }
    if (!saved) await save(request);
  } catch (err) {
    console.error("Firestore write error:", err?.code ?? "unknown");
    alert(err?.code === "app/registration-limit"
      ? "This phone number has already been used for the most registrations allowed. Please contact us for help."
      : "Could not submit your session request. Please check your internet connection and try again.");
    return false;
  }
  S.registrationId = id;
  showWaitingScreen(id);
  return true;
}

// Watches one registration, by its ID, and lets the student in only on its own decision.
function showWaitingScreen(registrationId) {
  const screen = document.getElementById("waitingScreen");
  screen.classList.remove("hidden");

  document.getElementById("onboarding").style.display = "none";
  document.getElementById("otpScreen").classList.add("hidden");

  const detailsEl = document.getElementById("waitDetails");
  detailsEl.replaceChildren(...[
    ["NAME", S.name], ["PHONE", "+91" + S.phone], ["CITY", S.city],
  ].map(([label, value]) => el("div", "wait-detail-item",
    el("span", "wait-detail-label", label),
    el("span", "wait-detail-val", value))));

  document.getElementById("waitRejected").classList.add("hidden");
  document.getElementById("waitStatusLabel").textContent = "Pending review…";

  if (fbWaitingUnsubscribe) fbWaitingUnsubscribe();

  fbWaitingUnsubscribe = fbDb.collection("sessionRequests").doc(registrationId)
    .onSnapshot((docSnap) => {
      if (!docSnap.exists) return;
      const data   = docSnap.data();
      const status = data.status;
      // Approved by an admin, or admitted while "Allow all students" was on. A rejection always wins.
      const admitted = status === "approved" || (status === "pending" && data.autoAdmitted === true);

      if (admitted) {
        if (fbWaitingUnsubscribe) { fbWaitingUnsubscribe(); fbWaitingUnsubscribe = null; }
        screen.classList.add("hidden");

        document.getElementById("app").classList.remove("hidden");
        document.getElementById("sbStudent").textContent = S.name;
        markActive("conversation");
        setSidebarStep("aptitude","locked");
        setSidebarStep("professions","locked");
        setSidebarStep("report","locked");
        startConversation();

      } else if (status === "rejected") {
        if (fbWaitingUnsubscribe) { fbWaitingUnsubscribe(); fbWaitingUnsubscribe = null; }
        document.getElementById("waitStatusLabel").textContent = "Request not approved";
        document.getElementById("waitRejected").classList.remove("hidden");
      }
    }, (err) => {
      console.error("Snapshot error:", err);
    });

  document.getElementById("btnTryAgain").onclick = () => {
    screen.classList.add("hidden");
    S.registrationId = null;
    const ob = document.getElementById("onboarding");
    ob.style.display = "";
    ob.style.opacity = "1";
  };
}

/* ═══ CONVERSATION ═══════════════════════════════════════
   public/engine/ decides every question, option, signal and when to stop.
   This section only draws the interview and collects answers.
═══════════════════════════════════════════════════════════ */
let interviewEngine = null;   // the loaded modules
let interview = null;         // the current interview
let conversationAdapter = null;
let interviewBusy = false;    // true while the next question is being prepared

// Dynamic import, because this file is a classic script and the engine is modules.
async function loadInterviewEngine() {
  const modules = await Promise.all([
    import("./engine/interview.mjs"), import("./engine/conversation.mjs"), import("./engine/safety.mjs"), import("./engine/aptitude.mjs"),
    import("./engine/library-cards.mjs"), import("./engine/ranking.mjs"), import("./engine/pathways.mjs"),
    import("./engine/report.mjs"), import("./engine/pdf.mjs"),
  ]);
  // The journey content and the pictures stay in their own namespaces.
  const [journey, visuals] = await Promise.all([import("./engine/journey.mjs"), import("./visuals/manifest.mjs")]);
  return Object.assign({}, ...modules, { journey, visuals });
}

// Random, so the profile cannot be linked to an account, phone number or name.
function randomId() {
  return [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, "0")).join("");
}

async function startConversation() {
  setLock(true);
  try {
    interviewEngine = interviewEngine || await loadInterviewEngine();
  } catch (err) {
    console.error("Interview failed to load:", err);
    showConversationRetry();
    return;
  }
  document.querySelector("#chatFeed .load-error")?.remove();
  interview = interviewEngine.createInterview({ sessionId: randomId() });
  // Signed-in students use the server endpoint. The local test student uses the offline mock,
  // unless the page was opened with ?ai=on on this computer (DEVELOPMENT.md).
  const localAI = IS_LOCAL_DEV && new URLSearchParams(window.location.search).get("ai") === "on";
  conversationAdapter = S.isTestStudent && !localAI ? interviewEngine.createMockAdapter() : interviewEngine.createServerAdapter({ send: sendToConversationServer });
  addAIMsg(`Hi ${S.name}! This is a relaxed chat, not a test. There are no right or wrong answers. Tap the cards or answer in your own words, and it is always fine to say you are not sure. Please do not share phone numbers or addresses here.`);
  await askNextQuestion();
}

// One message, however often it fails. After a second failure it offers a reload, because a browser
// remembers a broken module until the page is loaded again.
// The only request to the AI conversation. The server holds the key and calls the AI; this page
// never does. The student's name is removed first, and their sign-in proves who is asking.
// The signed-in student's Firebase ID token, for the protected endpoints. The server checks it,
// and checks with Firestore that an admin approved the student. Nothing else here is trusted.
async function authHeaders() {
  const headers = { "Content-Type": "application/json" };
  const token = await fbAuth.currentUser?.getIdToken?.();
  if (token) headers.Authorization = `Bearer ${token}`;
  // Which student, of those that may share this phone. The server checks it belongs to the
  // signed-in phone and reads its approval.
  if (S.registrationId) headers["X-Registration-Id"] = S.registrationId;
  return headers;
}

async function sendToConversationServer(body, { signal } = {}) {
  const withoutName = (text) => (typeof text === "string" && S.name.trim().length > 1
    ? text.split(S.name.trim()).join("[name]") : text);
  const request = { ...body.request };
  for (const key of ["answer", "studentAnswer"]) if (key in request) request[key] = withoutName(request[key]);
  const response = await fetch("/api/conversation", { method: "POST", headers: await authHeaders(), body: JSON.stringify({ ...body, request }), signal });
  if (!response.ok) throw new Error(`conversation server: ${response.status}`); // never shown to the student
  return response.json();
}

function showConversationRetry() {
  const feed = document.getElementById("chatFeed");
  const again = feed.querySelector(".load-error");
  again?.remove();
  const button = (text, className, run) => { const b = el("button", className, text); b.addEventListener("click", run); return b; };
  const retry = button("Try again", "chip chip-send", () => { document.getElementById("chatOptions").replaceChildren(); startConversation(); });
  const bubble = chatErrorBubble(again
    ? "The conversation still could not load. Check your connection, then reload the page. You will need to enter your details again."
    : "The conversation could not load. Please check your connection.");
  bubble.classList.add("load-error");
  feed.appendChild(bubble);
  document.getElementById("chatOptions").replaceChildren(...(again ? [button("Reload the page", "chip", () => window.location.reload())] : []), retry);
}

async function askNextQuestion() {
  const question = interview.current();
  if (!question) { showInterviewSummary(); return; }
  interviewBusy = true;
  setLock(true); setTyping(true);
  const wording = await interviewEngine.phraseQuestion(conversationAdapter, question, interview.conversationContext());
  setTyping(false);
  interviewBusy = false;

  const progress = interview.progress();
  showSectionProgress(progress);
  if (progress.section && progress.section !== lastSection) addSectionIntro(progress.section);
  lastSection = progress.section;
  const text = [wording.acknowledgement, wording.questionText].filter(Boolean).join(" ");
  setLock(false);
  addAIMsg(text);
  showJourneyStep(question);
}

/* ═══ DISCOVERY JOURNEY ═════════════════════════════════
   Six connected sections (public/engine/journey.mjs). Each question can be answered by tapping
   cards, in the student's own words (typed or spoken), or both. The cards stand for the engine's
   own answer-key options, so a tap counts exactly as the engine says, and pictures come from
   public/visuals/manifest.mjs: no picture can change an answer or a score.
   Everything is built with createElement and textContent.
═══════════════════════════════════════════════════════════ */
let journeyStep = null;   // { question, st, panel }; panel is null when the step is answered only in words
const INPUT_PLACEHOLDER = "Tell us a little more in your own words...";
let lastSection = null;

const J = () => interviewEngine.journey;
const V = () => interviewEngine.visuals;

function showSectionProgress({ number, about, sectionIndex }) {
  const box = document.getElementById("convProgress");
  const steps = J().SECTIONS.map((s, i) => {
    const state = i < sectionIndex ? "done" : i === sectionIndex ? "current" : "todo";
    const step = el("li", `jr-step jr-step--${state}`, el("span", "jr-step__dot", i < sectionIndex ? "✓" : String(i + 1)), el("span", "jr-step__name", s.title));
    if (state === "current") step.setAttribute("aria-current", "step");
    return step;
  });
  const list = el("ol", "jr-steps", ...steps);
  list.setAttribute("aria-label", "Conversation sections");
  const current = J().SECTIONS[sectionIndex];
  box.replaceChildren(list, el("p", "jr-steps__text",
    current ? `Part ${sectionIndex + 1} of 6: ${current.title} · question ${number} of about ${about}` : "Discovery conversation complete"));
}

function addSectionIntro(sectionId) {
  const index = J().SECTION_IDS.indexOf(sectionId);
  const s = J().SECTIONS[index];
  const card = el("div", "jr-intro",
    artImage(`section-${sectionId}`, ""),
    el("div", "jr-intro__text", el("p", "jr-intro__kicker", `Part ${index + 1} of 6`), el("h4", "", `${s.title}: ${s.tagline}`), el("p", "", s.intro)));
  document.getElementById("chatFeed").appendChild(card);
  scrollFeed();
}

// A picture for a card. Its box keeps its shape while loading, and shows a plain colour if the
// file is slow or missing, so the card always works without it.
function artImage(key, alt = "", className = "jr-art") {
  const box = el("div", className);
  const src = V().cardArt(key);
  if (!src) { box.classList.add("jr-art--missing"); return box; }
  const img = el("img", "");
  img.alt = alt;
  img.loading = "lazy";
  img.decoding = "async";
  img.addEventListener("load", () => box.classList.add("jr-art--ready"), { once: true });
  img.addEventListener("error", () => { box.classList.add("jr-art--missing"); img.remove(); }, { once: true });
  img.src = src;
  box.appendChild(img);
  return box;
}

function portrait(person) {
  const info = V().PEOPLE[person.id] ?? { photo: null, credit: "" };
  const initials = () => el("div", "jr-portrait__initials", initialsOf(person.name.replace(/^Dr\.\s*/, "")));
  const box = el("div", "jr-portrait");
  if (!info.photo) { box.appendChild(initials()); return box; }
  const img = el("img", "");
  img.alt = `Photograph of ${person.name}`;
  img.loading = "lazy";
  img.decoding = "async";
  img.addEventListener("error", () => { img.replaceWith(initials()); }, { once: true });
  img.src = info.photo;
  box.appendChild(img);
  return box;
}

// ---- Small controls ----

function toggleIn(list, id, max, exclusive = []) {
  const at = list.indexOf(id);
  if (at >= 0) { list.splice(at, 1); return true; }
  if (exclusive.includes(id)) { list.splice(0, list.length, id); return true; }
  for (const x of exclusive) { const i = list.indexOf(x); if (i >= 0) list.splice(i, 1); }
  if (list.length >= max) return false;
  list.push(id);
  return true;
}

function pressButton(className, k, pressed, run, ...children) {
  const b = el("button", className, ...children);
  b.type = "button";
  b.dataset.k = k;
  b.setAttribute("aria-pressed", String(pressed));
  b.addEventListener("click", () => {
    if (journeyStep) { journeyStep.lastKey = k; if (k !== "unsure") journeyStep.st.unsure = false; }
    run();
  });
  return b;
}

const chip = (k, label, pressed, run, extra = "") => pressButton(`jr-chip ${extra}`, k, pressed, run, el("span", "", label));

function group(title, className, ...children) {
  const box = el("div", `jr-group ${className}`, ...(title ? [el("h5", "jr-group__title", title)] : []), ...children);
  box.setAttribute("role", "group");
  if (title) box.setAttribute("aria-label", title);
  return box;
}

// A card the student can pick. `art` is an illustration key; `top` replaces it (a portrait).
function pickCard({ k, label, hint, art, top, pressed, run, more = [], className = "" }) {
  return pressButton(`jr-card ${className}`, k, pressed, run,
    ...(top ? [top] : art ? [artImage(art)] : []),
    el("span", "jr-card__body", el("span", "jr-card__label", label), ...(hint ? [el("span", "jr-card__hint", hint)] : []), ...more),
    el("span", "jr-card__tick", "✓"));
}

// A card with two answers, such as "I'd try" and "Skip". Only one of them can be on.
function twoWayCard({ k, label, hint, art, choices }) {
  const card = el("div", `jr-card jr-card--two${choices.some((c) => c.pressed) ? " is-chosen" : ""}`,
    ...(art ? [artImage(art)] : []),
    el("span", "jr-card__body", el("span", "jr-card__label", label), ...(hint ? [el("span", "jr-card__hint", hint)] : [])),
    el("span", "jr-card__pair", ...choices.map((c) => chip(`${k}-${c.id}`, c.label, c.pressed, c.run, c.id === choices[0].id ? "jr-chip--yes" : "jr-chip--no"))));
  card.setAttribute("role", "group");
  card.setAttribute("aria-label", label);
  return card;
}

// ---- The panel for one question ----

function showJourneyStep(question) {
  const st = { parts: {}, journey: {}, open: {} };
  const placeholder = INPUT_PLACEHOLDER;
  for (const id of ["chatTA", "hybridTA"]) { const box = document.getElementById(id); if (box) box.placeholder = placeholder; }
  if (!stepContent(question, st, { refresh() {}, over() {} })) { journeyStep = { question, st, panel: null, wrap: null }; return; }
  const panel = el("div", "jr-panel");
  panel.setAttribute("role", "group");
  panel.setAttribute("aria-label", "Your answer");
  const wrap = el("div", "msg msg-ai jr-msg", panel);
  document.getElementById("chatFeed").appendChild(wrap);
  journeyStep = { question, st, panel, wrap };
  renderJourneyStep();
  scrollFeed();
}

// Redraws the panel after a change. Focus returns to the control the student just used, so
// keyboard and screen-reader users keep their place.
function renderJourneyStep() {
  const { question, st, panel } = journeyStep;
  const focusKey = journeyStep.lastKey;
  const limit = el("p", "jr-limit", journeyStep.message ?? "");
  limit.setAttribute("aria-live", "polite");
  journeyStep.message = "";
  const ctx = {
    refresh: () => renderJourneyStep(),
    over: (max) => { journeyStep.message = `You can choose up to ${max} here. Tap one again to remove it.`; },
  };
  const next = el("button", "jr-next", "Continue");
  next.type = "button";
  next.dataset.k = "continue";
  next.addEventListener("click", () => submitStep(currentTyped()));
  panel.replaceChildren(...stepContent(question, st, ctx), limit,
    el("div", "jr-actions", el("p", "jr-hint", "Tap the cards, tell us in your own words below, or both."), next));
  if (focusKey) panel.querySelector(`[data-k="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: true });
}

// What is in the text box now, without sending it.
function currentTyped() {
  const box = document.getElementById(S.convMode === "chat" ? "chatTA" : "hybridTA");
  const text = box?.value?.trim() ?? "";
  if (box) { box.value = ""; box.style.height = "auto"; }
  return text;
}

const optionsOf = (question, key) => question.parts.find((p) => p.key === key)?.options ?? [];
const partOf = (question, key) => question.parts.find((p) => p.key === key);
const listFor = (st, key) => (st.parts[key] ??= []);
const exclusiveIds = (part) => part.options.filter((o) => o.exclusive).map((o) => o.id);

// Which steps get cards. Cards are used only where picking is itself part of the discovery
// (pictures, people, fields, challenges, subjects, streams). Open questions get no answer
// chips at all: the student answers in their own words, and the engine reads them as before.
function stepContent(question, st, ctx) {
  const id = question.id;
  const base = question.answersAs ?? question.id;
  const steps = {
    Q01: hobbyStep, Q02: tryStep, Q03: subjectStep, Q04: comfortStep,
    Q06: (q, s, c) => [sceneBanner("scenario-school-fair", null, null), ...partsStep(q, s, c, { style: "approach", withNotSure: true })],
    Q08: (q, s, c) => partsStep(q, s, c, { art: (o) => `worth-${o.id}`, withNotSure: true }),
    Q09: (q, s, c) => partsStep(q, s, c, { art: (o, part) => (part.key === "area" ? `area-${o.id}` : null), withNotSure: true }),
    Q11: avoidStep,
  };
  if (id === "Q12") return peopleStep(question, st, ctx);
  if (id === "FU-ASPIRE") return inspireStep(question, st, ctx);
  if (id === "JX-FIELDS") return fieldsStep(question, st, ctx);
  if (id === "JX-SCENARIO") return scenarioStep(question, st, ctx);
  if (id === "Q14") return combinationStep(question, st, ctx);
  if (id === "Q13") return streamStep(question, st, ctx);
  // A clarification of a card question (Q02, Q03) keeps that question's cards. Q05 is open.
  return steps[base]?.(question, st, ctx) ?? null;
}

// "Not sure yet", as a choice inside the cards rather than a separate chip.
function notSureCard(st, ctx, label = "Not sure yet") {
  return pressButton("jr-card jr-card--plain", "unsure", st.unsure === true, () => { st.unsure = !st.unsure; ctx.refresh(); },
    el("span", "jr-card__body", el("span", "jr-card__label", label)), el("span", "jr-card__tick", "✓"));
}

// Any question with an answer key: one block of choices for each part.
function partsStep(question, st, ctx, { style = "chips", art = () => null, withNotSure = false } = {}) {
  return question.parts.map((part, n) => {
    const notSure = withNotSure && n === 0 ? [notSureCard(st, ctx)] : [];
    const chosen = listFor(st, part.key);
    const pick = (o) => () => { if (!toggleIn(chosen, o.id, part.max, exclusiveIds(part))) ctx.over(part.max); ctx.refresh(); };
    const withArt = part.options.some((o) => art(o, part));
    const title = part.label ?? (style === "segments" ? null : part.max > 1 ? `Choose up to ${part.max}` : "Choose one");
    if (withArt) {
      return group(title, "jr-grid", ...part.options.map((o) => (art(o, part)
        ? pickCard({ k: `${part.key}-${o.id}`, label: o.label, art: art(o, part), pressed: chosen.includes(o.id), run: pick(o) })
        : pickCard({ k: `${part.key}-${o.id}`, label: o.label, pressed: chosen.includes(o.id), run: pick(o), className: "jr-card--plain" }))), ...notSure);
    }
    const className = style === "segments" ? "jr-seg" : style === "approach" ? "jr-list" : "jr-chips";
    return group(title, className, ...part.options.map((o) => chip(`${part.key}-${o.id}`, o.label, chosen.includes(o.id), pick(o), style === "approach" ? "jr-chip--wide" : "")),
      ...(notSure.length ? [chip("unsure", "Not sure yet", st.unsure === true, () => { st.unsure = !st.unsure; ctx.refresh(); }, "jr-chip--wide jr-chip--quiet")] : []));
  });
}

function hobbyStep(question, st, ctx) {
  const j = J();
  const chosen = (st.journey.hobbies ??= []);
  const pick = (h) => () => { if (!toggleIn(chosen, h, j.MAX_HOBBIES, ["rest"])) ctx.over(j.MAX_HOBBIES); ctx.refresh(); };
  return [
    group(`Choose up to ${j.MAX_HOBBIES}`, "jr-grid", ...j.HOBBIES.map((h) => pickCard({ k: `hobby-${h.id}`, label: h.label, hint: h.hint, art: h.art, pressed: chosen.includes(h.id), run: pick(h.id) })),
      pickCard({ k: "hobby-rest", label: j.HOBBY_NONE.label, art: "hobby-rest", pressed: chosen.includes("rest"), run: pick("rest") }), notSureCard(st, ctx)),
    el("p", "jr-note", "Something else? Tell us below."),
  ];
}

function tryStep(question, st, ctx) {
  const tries = listFor(st, "try"), skips = listFor(st, "skip");
  const [tryMax, skipMax] = [partOf(question, "try").max, partOf(question, "skip").max];
  const flip = (id, into, other, max) => () => {
    const i = other.indexOf(id);
    if (i >= 0) other.splice(i, 1);
    if (!toggleIn(into, id, max)) ctx.over(max);
    ctx.refresh();
  };
  return [group(`Up to ${tryMax} you would try, and up to ${skipMax} you would skip`, "jr-grid",
    ...optionsOf(question, "try").map((o) => twoWayCard({ k: `act-${o.id}`, label: o.label, art: J().ACTIVITY_ART[o.id], choices: [
      { id: "try", label: "I'd try", pressed: tries.includes(o.id), run: flip(o.id, tries, skips, tryMax) },
      { id: "skip", label: "Skip", pressed: skips.includes(o.id), run: flip(o.id, skips, tries, skipMax) },
    ] })), notSureCard(st, ctx))];
}

function peopleStep(question, st, ctx) {
  const j = J();
  const people = listFor(st, "people"), who = listFor(st, "who");
  const pickPerson = (id) => () => {
    if (who.includes("nobody")) who.splice(who.indexOf("nobody"), 1);
    if (!toggleIn(people, id, j.MAX_PERSONALITIES, ["dont_know"])) ctx.over(j.MAX_PERSONALITIES);
    ctx.refresh();
  };
  const cards = j.PERSONALITIES.map((p) => pickCard({
    k: `person-${p.id}`, label: p.name, hint: p.role, top: portrait(p), pressed: people.includes(p.id), run: pickPerson(p.id), className: "jr-card--person",
    more: [el("span", "jr-card__text", p.bio), el("span", "jr-card__text", el("strong", "", "Known for: "), p.knownFor),
      ...(V().PEOPLE[p.id]?.credit ? [el("span", "jr-card__credit", V().PEOPLE[p.id].credit)] : [])],
  }));
  const nobody = pickCard({ k: "who-nobody", label: "No one in particular", pressed: who.includes("nobody"), className: "jr-card--plain",
    run: () => { toggleIn(who, "nobody", 2, ["nobody"]); if (who.includes("nobody")) people.splice(0, people.length); ctx.refresh(); } });
  const unknown = pickCard({ k: "people-dont_know", label: "I don't know these people", pressed: people.includes("dont_know"), className: "jr-card--plain", run: pickPerson("dont_know") });
  return [
    group(`Choose up to ${j.MAX_PERSONALITIES} people, or none`, "jr-grid jr-grid--people", ...cards, unknown, nobody),
    el("p", "jr-note", "Someone else, or a profession you imagine? Tell us below. Choosing someone says what inspires you, not what you should study."),
  ];
}

// Cards only for the people on the cards: seven fixed reasons and "something similar?". For anyone
// the student typed, the follow-up is answered in words.
function inspireStep(question, st, ctx) {
  const art = Object.fromEntries(J().MOTIVATION_CARDS.map((m) => [m.quality, m]));
  const admire = partOf(question, "admire");
  if (!admire || !admire.options.length || !admire.options.every((o) => art[o.id])) return null;
  return ["admire", "similar"].map((key) => partOf(question, key)).filter(Boolean).map((part) => {
    const chosen = listFor(st, part.key);
    const pick = (o) => () => { if (!toggleIn(chosen, o.id, part.max, exclusiveIds(part))) ctx.over(part.max); ctx.refresh(); };
    if (part.key === "admire") return group(part.label, "jr-grid jr-grid--small", ...part.options.map((o) => pickCard({ k: `admire-${o.id}`, label: art[o.id].label, art: art[o.id].art, pressed: chosen.includes(o.id), run: pick(o) })));
    return group("Would you like to do something similar one day?", "jr-grid jr-grid--small",
      ...part.options.map((o) => pickCard({ k: `${part.key}-${o.id}`, label: o.label, pressed: chosen.includes(o.id), run: pick(o), className: "jr-card--plain" })));
  }).concat(el("p", "jr-note", "Something else about their journey? Tell us below."));
}

// Areas to avoid as the same picture cards as Q09. Conditions (blood, public speaking, travel)
// are read from the student's words, as before.
function avoidStep(question, st, ctx) {
  const part = partOf(question, "area");
  const chosen = listFor(st, "area");
  const pick = (o) => () => { if (!toggleIn(chosen, o.id, part.max, exclusiveIds(part))) ctx.over(part.max); ctx.refresh(); };
  return [
    group(`Areas you would rather avoid (up to ${part.max})`, "jr-grid", ...part.options.map((o) => (o.exclusive
      ? pickCard({ k: `area-${o.id}`, label: o.label, pressed: chosen.includes(o.id), run: pick(o), className: "jr-card--plain" })
      : pickCard({ k: `area-${o.id}`, label: o.label, art: `area-${o.id}`, pressed: chosen.includes(o.id), run: pick(o) }))), notSureCard(st, ctx)),
    el("p", "jr-note", "Anything about the work itself, such as blood, travel or speaking in public? Tell us below."),
  ];
}

function fieldsStep(question, st, ctx) {
  const j = J();
  const fields = (st.journey.fields ??= []);
  const lenses = (st.journey.lenses ??= {});
  const depth = (st.journey.depth ??= {});
  const pick = (id) => () => { if (!toggleIn(fields, id, j.MAX_FIELDS)) ctx.over(j.MAX_FIELDS); if (!fields.includes(id)) { delete lenses[id]; delete depth[id]; } ctx.refresh(); };
  const groups = j.FIELD_GROUPS.map((g) => group(g.title, "jr-grid jr-grid--fields",
    ...j.FIELDS.filter((f) => f.group === g.id).map((f) => pickCard({ k: `field-${f.id}`, label: f.label, hint: f.about, art: f.art, pressed: fields.includes(f.id), run: pick(f.id) }))));
  // The bridge: for each chosen field, what draws the student to it.
  const details = fields.map((id) => {
    const f = j.FIELD_BY_ID.get(id);
    const lensChips = j.LENS_IDS.map((l) => chip(`lens-${id}-${l}`, f.lenses[l].label, lenses[id] === l, () => { lenses[id] = lenses[id] === l ? undefined : l; if (lenses[id] !== "technology") delete depth[id]; ctx.refresh(); }));
    const depthChips = lenses[id] === "technology" ? [group("Which part of it?", "jr-chips jr-chips--inner",
      ...Object.entries(j.TECH_DEPTH).map(([d, x]) => chip(`depth-${id}-${d}`, x.label, depth[id] === d, () => { depth[id] = depth[id] === d ? undefined : d; ctx.refresh(); })))] : [];
    return el("div", "jr-detail",
      el("h5", "jr-detail__title", `${f.label}: what draws you to it?`),
      el("p", "jr-detail__facts", el("strong", "", "For example: "), f.example, " ", el("strong", "", "People work on: "), f.problems),
      group(null, "jr-chips", ...lensChips), ...depthChips);
  });
  return [el("p", "jr-note", `Choose up to ${j.MAX_FIELDS}. It is fine if some are new to you.`), ...groups,
    group(null, "jr-grid", notSureCard(st, ctx, "None of these, or not sure yet")), ...details];
}

function sceneBanner(art, title, story) {
  return el("figure", "jr-scene", artImage(art, V().SCENE_ALT[art] ?? "", "jr-art jr-art--wide"),
    ...(title ? [el("figcaption", "", el("strong", "", title), story ? el("span", "", story) : "")] : []));
}

function scenarioStep(question, st, ctx) {
  const j = J();
  const choices = (st.journey.choices ??= []);
  const ids = [question.scenarioId, ...(st.open.second && question.secondScenarioId ? [question.secondScenarioId] : [])];
  const blocks = ids.map((sid, n) => {
    const s = j.SCENARIO_BY_ID.get(sid);
    const mine = choices.find((c) => c.scenarioId === sid);
    const choose = (a) => () => {
      if (mine?.approach === a.id) choices.splice(choices.indexOf(mine), 1);
      else if (mine) Object.assign(mine, { approach: a.id, reason: null });
      else choices.push({ scenarioId: sid, approach: a.id, reason: null });
      ctx.refresh();
    };
    const why = mine ? [group("What made you choose this approach?", "jr-chips",
      ...Object.entries(j.APPROACH_REASONS).map(([r, label]) => chip(`why-${sid}-${r}`, label, mine.reason === r, () => { mine.reason = mine.reason === r ? null : r; ctx.refresh(); })))] : [];
    return el("div", "jr-challenge",
      sceneBanner(s.art, n === 0 ? s.title : `Another challenge: ${s.title}`, n === 0 ? null : s.story),
      group("Choose the approach you would enjoy most", "jr-list", ...s.approaches.map((a) => chip(`way-${sid}-${a.id}`, a.label, mine?.approach === a.id, choose(a), "jr-chip--wide"))),
      ...why);
  });
  const more = question.secondScenarioId && !st.open.second && choices.length
    ? [chip("second", "Try another challenge (optional)", false, () => { st.open.second = true; ctx.refresh(); }, "jr-chip--quiet")] : [];
  const notSure = choices.length ? [] : [chip("unsure", "Not sure yet", st.unsure === true, () => { st.unsure = !st.unsure; ctx.refresh(); }, "jr-chip--wide jr-chip--quiet")];
  return [...blocks, ...notSure, ...more];
}

function subjectStep(question, st, ctx) {
  const j = J();
  const like = listFor(st, "like"), dislike = listFor(st, "dislike");
  const [likeMax, dislikeMax] = [partOf(question, "like").max, partOf(question, "dislike").max];
  const learning = (st.journey.learning ??= []);
  const flip = (id, into, other, max) => () => { const i = other.indexOf(id); if (i >= 0) other.splice(i, 1); if (!toggleIn(into, id, max)) ctx.over(max); ctx.refresh(); };
  return [
    group(`Up to ${likeMax} you enjoy, and up to ${dislikeMax} that are not for you`, "jr-grid",
      ...optionsOf(question, "like").map((o) => twoWayCard({ k: `subj-${o.id}`, label: o.label, hint: j.SUBJECT_CARDS[o.id]?.topics.join(" · "), art: j.SUBJECT_CARDS[o.id]?.art, choices: [
        { id: "like", label: "I enjoy", pressed: like.includes(o.id), run: flip(o.id, like, dislike, likeMax) },
        { id: "dislike", label: "Not for me", pressed: dislike.includes(o.id), run: flip(o.id, dislike, like, dislikeMax) },
      ] }))),
    group(`How do you most like to learn? Choose up to ${j.MAX_LEARNING_WAYS}`, "jr-chips",
      ...Object.entries(j.LEARNING_WAYS).map(([w, label]) => chip(`learn-${w}`, label, learning.includes(w), () => { if (!toggleIn(learning, w, j.MAX_LEARNING_WAYS)) ctx.over(j.MAX_LEARNING_WAYS); ctx.refresh(); }))),
  ];
}

function comfortStep(question, st, ctx) {
  const j = J();
  const easy = listFor(st, "comfortable"), effort = listFor(st, "effort");
  const [easyMax, effortMax] = [partOf(question, "comfortable").max, partOf(question, "effort").max];
  const flip = (id, into, other, max) => () => { const i = other.indexOf(id); if (i >= 0) other.splice(i, 1); if (!toggleIn(into, id, max)) ctx.over(max); ctx.refresh(); };
  return [
    group(`Up to ${easyMax} that feel comfortable, and up to ${effortMax} that take effort`, "jr-rows",
      ...optionsOf(question, "comfortable").map((o) => el("div", "jr-row", el("span", "jr-row__label", o.label),
        chip(`easy-${o.id}`, "Comfortable", easy.includes(o.id), flip(o.id, easy, effort, easyMax), "jr-chip--yes"),
        chip(`effort-${o.id}`, "Takes effort", effort.includes(o.id), flip(o.id, effort, easy, effortMax), "jr-chip--no")))),
    group("When a subject gets hard, what do you usually do?", "jr-chips",
      ...Object.entries(j.DIFFICULTY_RESPONSES).map(([d, label]) => chip(`hard-${d}`, label, st.journey.difficulty === d, () => { st.journey.difficulty = st.journey.difficulty === d ? null : d; ctx.refresh(); }))),
    el("p", "jr-note", "Finding a subject hard now is normal. It does not rule anything out."),
  ];
}

const SUBJECT_VIEW_CYCLE = [null, "like", "curious", "dislike"];
const SUBJECT_VIEW_LABEL = { like: "Enjoy", curious: "Curious", dislike: "Rather not" };

function combinationStep(question, st, ctx) {
  const j = J();
  const combos = (st.journey.combinations ??= {});
  const views = (st.parts.views ??= {});
  const setCombo = (id, v) => () => { combos[id] = combos[id] === v ? undefined : v; ctx.refresh(); };
  const { STREAM_COMBINATIONS: groups, CLASS12_SUBJECTS: names, STREAM_LABELS: labels, COMBINATION_NOTE: note } = interviewEngine;
  const seen = new Set();
  const subjectGroups = Object.entries(groups).map(([stream, c]) => {
    const ids = [...c.core, ...(c.chooseFrom ?? []), ...c.optional].filter((x) => !seen.has(x) && seen.add(x));
    return group(labels[stream], "jr-chips jr-chips--subjects", ...ids.map((x) => {
      const view = views[x] ?? null;
      const label = view ? `${names[x]}: ${SUBJECT_VIEW_LABEL[view]}` : names[x];
      return chip(`view-${x}`, label, !!view, () => {
        const next = SUBJECT_VIEW_CYCLE[(SUBJECT_VIEW_CYCLE.indexOf(view) + 1) % SUBJECT_VIEW_CYCLE.length];
        if (next) views[x] = next; else delete views[x];
        ctx.refresh();
      }, view ? `jr-chip--${view}` : "");
    }));
  });
  return [
    group("Subject combinations you could take after Class 10", "jr-grid jr-grid--combos",
      ...j.COMBINATION_CARDS.map((c) => twoWayCard({ k: `combo-${c.id}`, label: c.label, hint: `${c.subjects}. ${c.note}`, art: c.art, choices: [
        { id: "explore", label: "I'd explore this", pressed: combos[c.id] === "explore", run: setCombo(c.id, "explore") },
        { id: "not_for_me", label: "Not for me", pressed: combos[c.id] === "not_for_me", run: setCombo(c.id, "not_for_me") },
      ] }))),
    el("p", "jr-note", "Tap a subject once if you would enjoy it, twice if you are curious, three times if you would rather not take it."),
    ...subjectGroups,
    el("p", "jr-note", note),
  ];
}

const STREAM_ART = { PCM: "combo-pcm", PCB: "combo-pcb", SCIENCE: "combo-pcmb", COMMERCE: "combo-commerce", ARTS: "combo-arts" };
function streamStep(question, st, ctx) {
  const j = J();
  const want = listFor(st, "want"), family = listFor(st, "family");
  return [
    group("Which stream are you leaning towards? Choose up to 2", "jr-grid jr-grid--small",
      ...Object.entries(j.STREAM_CHOICES).map(([id, label]) => pickCard({ k: `want-${id}`, label, art: STREAM_ART[id], pressed: want.includes(id), className: STREAM_ART[id] ? "" : "jr-card--plain",
        run: () => { if (!toggleIn(want, id, 2, ["UNDECIDED"])) ctx.over(2); ctx.refresh(); } }))),
    group("Is anyone at home hoping you choose a particular stream?", "jr-seg",
      ...Object.entries(j.FAMILY_CHOICES).map(([id, label]) => chip(`family-${id}`, label, family.includes(id), () => { if (!toggleIn(family, id, 2, ["NONE"])) ctx.over(2); ctx.refresh(); }))),
    el("p", "jr-note", "What your family hopes for is kept apart from what you want yourself. Tell us why below, if you like."),
  ];
}

// ---- Sending an answer ----

// What the panel holds, as the engine expects it, and the words to show in the student's bubble.
function answerFrom(question, st) {
  const j = J();
  const base = question.answersAs ?? question.id;
  const said = [];
  const labelOf = (key, id) => optionsOf(question, key).find((o) => o.id === id)?.label ?? id;
  if (base === "Q01") {
    const a = j.hobbyAnswer(st.journey.hobbies ?? []);
    for (const h of st.journey.hobbies ?? []) said.push(h === "rest" ? j.HOBBY_NONE.label : j.HOBBIES.find((x) => x.id === h).label);
    return { any: said.length > 0, selected: a.pick.length ? { pick: a.pick } : undefined, words: a.words, journey: { hobbies: a.hobbies }, said };
  }
  if (question.isJourney) {
    if (question.cards === "fields") {
      for (const f of st.journey.fields ?? []) {
        const field = j.FIELD_BY_ID.get(f);
        const lens = st.journey.lenses?.[f];
        said.push(lens ? `${field.label} (${field.lenses[lens].label.toLowerCase()})` : field.label);
      }
      return { any: said.length > 0, journey: { fields: st.journey.fields ?? [], lenses: st.journey.lenses ?? {}, depth: st.journey.depth ?? {} }, said };
    }
    for (const c of st.journey.choices ?? []) {
      const s = j.SCENARIO_BY_ID.get(c.scenarioId);
      said.push(`${s.approaches.find((a) => a.id === c.approach).label}${c.reason ? ` (${j.APPROACH_REASONS[c.reason].toLowerCase()})` : ""}`);
    }
    return { any: said.length > 0, journey: { choices: st.journey.choices ?? [] }, said };
  }
  const selected = {};
  if (question.id === "Q13") {
    if (st.parts.want?.length) { selected.want = st.parts.want; said.push(...st.parts.want.map((x) => j.STREAM_CHOICES[x])); }
    if (st.parts.family?.length) { selected.family = st.parts.family; said.push(...st.parts.family.map((x) => (x === "NONE" ? j.FAMILY_CHOICES.NONE : `Family hopes: ${j.FAMILY_CHOICES[x]}`))); }
  } else if (question.id === "Q14") {
    const views = Object.entries(st.parts.views ?? {});
    if (views.length) { selected.views = Object.fromEntries(views); said.push(...views.map(([x, v]) => `${interviewEngine.CLASS12_SUBJECTS[x]}: ${SUBJECT_VIEW_LABEL[v].toLowerCase()}`)); }
    for (const [c, v] of Object.entries(st.journey.combinations ?? {})) if (v) said.push(`${j.COMBINATION_CARDS.find((x) => x.id === c).label}: ${j.COMBINATION_VIEWS[v].toLowerCase()}`);
  } else {
    for (const part of question.parts ?? []) {
      const chosen = st.parts[part.key] ?? [];
      if (!chosen.length) continue;
      selected[part.key] = [...chosen];
      const prefix = { skip: "Skip: ", dislike: "Not for me: ", effort: "Takes effort: ", comfortable: "Comfortable: " }[part.key] ?? "";
      said.push(...chosen.map((x) => `${prefix}${labelOf(part.key, x)}`));
    }
  }
  for (const w of st.journey.learning ?? []) said.push(`Learning by ${j.LEARNING_WAYS[w].toLowerCase()}`);
  if (st.journey.difficulty) said.push(j.DIFFICULTY_RESPONSES[st.journey.difficulty]);
  const extrasOnly = !Object.keys(selected).length;
  return {
    any: said.length > 0, selected: extrasOnly ? undefined : selected, words: "",
    journey: { learning: st.journey.learning, difficulty: st.journey.difficulty, combinations: st.journey.combinations },
    said, extrasOnly,
  };
}

// The only way an answer enters the interview: what the student tapped and what they chose to
// send in their own words, typed or spoken.
async function submitStep(typed = "") {
  const question = interview?.current();
  if (!question || !journeyStep || journeyStep.question !== question || interviewBusy || S.convDone) return;
  const built = journeyStep.panel ? answerFrom(question, journeyStep.st) : { any: false, said: [] };
  // "Not sure yet" counts only when nothing else was chosen or typed.
  const unsure = journeyStep.st.unsure === true && !built.any && !typed.trim();
  const text = [typed.trim(), built.words].filter(Boolean).join(" and ");
  if (!unsure && !built.any && !text) {
    journeyStep.panel?.querySelector(".jr-limit")?.replaceChildren("Choose a card, tell us in your own words, or choose \"Not sure yet\".");
    return;
  }
  addUserMsg(unsure ? "I'm not sure" : [built.said.join(", "), typed.trim()].filter(Boolean).join(". "));

  // An AI reading of their own words, only when they did not tap: a tap already says what it means.
  // Without one, or if it fails, the rules read the answer. An answer that may show distress is never sent.
  let interpretation;
  const readsWords = text && (!built.any || built.extrasOnly) && !question.isJourney;
  if (readsWords && conversationAdapter?.interpret && !interviewEngine.needsSupport(text)) {
    interviewBusy = true;
    setLock(true); setTyping(true);
    ({ interpretation } = await interviewEngine.interpretAnswer(conversationAdapter, question, text));
    setTyping(false);
    interviewBusy = false;
  }
  const selected = unsure ? { unsure: true } : built.extrasOnly ? undefined : built.selected;
  let result = interview.answer({ selected, text: unsure ? "" : text, interpretation, journey: built.journey });
  // Only the extra parts were tapped (how they learn, say): keep those, and say the rest was not sure.
  if (result.type === "empty") result = interview.answer({ selected: { unsure: true }, journey: built.journey });
  if (result.type === "support") { // fixed message; the answer is not kept
    setLock(false);
    addAIMsg(interviewEngine.SUPPORT_MESSAGE);
    return;
  }
  journeyStep.wrap?.remove();
  journeyStep = null;
  document.getElementById("chatOptions").replaceChildren();
  await askNextQuestion();
}

// Typed or spoken words sent from the text box. Whatever is tapped on the cards goes with them.
async function submitInterviewAnswer({ text = "" }) {
  if (!text.trim()) return;
  await submitStep(text);
}

function showInterviewSummary() {
  const result = interview.result();
  S.careerProfile = result.profile;   // the reasoning activity adds to this; cards will use it later
  S.ruledOut = result.ruledOut;
  setLock(true);
  showSectionProgress({ number: 0, about: 0, sectionIndex: J().SECTIONS.length });
  lastSection = null;

  const next = el("button", "chip chip-send", "Continue to the next activity");
  next.id = "btnInterviewContinue";
  next.addEventListener("click", () => {
    document.getElementById("chatOptions").replaceChildren();
    finishConversation();
  }, { once: true });

  // Only the answer about role models can be changed here. It is kept apart from the scored answers.
  const change = el("button", "chip chip-quiet", "Change who or what inspires me");
  change.id = "btnChangeInspiration";
  change.addEventListener("click", () => {
    if (!interview.reviseAspirations()) return;
    document.querySelector(".interview-summary")?.remove();
    document.getElementById("chatOptions").replaceChildren();
    askNextQuestion();
  }, { once: true });

  const list = (items) => el("ul", "", ...items.map((item) => el("li", "", item)));
  const feed = document.getElementById("chatFeed");
  const card = feed.appendChild(el("div", "interview-summary",
    el("h3", "", "What you shared with me"),
    ...result.summary.shared.flatMap(({ title, items }) => [el("h4", "", title), list(items)]),
    // What the six sections showed together (public/engine/journey-evidence.mjs). Never scored.
    ...connectionsBlock(result.journey),
    el("h4", "", "What is still open"),
    list(result.summary.unclear),
    el("p", "", "This is a summary, not a result or a recommendation. People change, and so can this.")));
  document.getElementById("chatOptions").replaceChildren(el("div", "chip-row chip-actions", change, next));
  feed.scrollTop = card.offsetTop - feed.offsetTop; // start reading from the top
}

function connectionsBlock(layer) {
  if (!layer) return [];
  const lines = [...layer.connections.map((c) => c.text), ...layer.bridges.map((b) => b.text)];
  if (!lines.length && layer.note) lines.push(layer.note);
  return lines.length ? [el("h4", "", "Connections across the conversation"), el("ul", "", ...lines.map((line) => el("li", "", line)))] : [];
}

function setInputState(locked) {
  const mode = S.convMode || 'hybrid';

  if (mode === 'chat') {
    const ta      = document.getElementById('chatTA');
    const sendBtn = document.getElementById('sendBtn');
    if (ta)      { ta.disabled = false; if (!locked) ta.placeholder = INPUT_PLACEHOLDER; }
    if (sendBtn) sendBtn.disabled = false;
    return;
  }

  const micBtn    = document.getElementById('micBtn');
  const micStatus = document.getElementById('micStatus');
  const hybTA     = document.getElementById('hybridTA');
  const hybSend   = document.getElementById('hybridSendBtn');

  if (locked) {
    if (micBtn)    micBtn.disabled    = true;
    if (hybTA)   { hybTA.disabled     = true;  hybTA.placeholder   = 'AI is speaking\u2026'; }
    if (hybSend)   hybSend.disabled   = true;
    if (micStatus) { micStatus.textContent = 'AI is speaking\u2026'; micStatus.classList.add('is-speaking'); }
  } else {
    if (micBtn)    micBtn.disabled    = false;
    if (hybTA)   { hybTA.disabled     = false; hybTA.placeholder   = INPUT_PLACEHOLDER; }
    if (hybSend)   hybSend.disabled   = false;
    if (micStatus) { micStatus.textContent = 'Tap mic to answer'; micStatus.classList.remove('is-speaking'); }
  }
}

function cleanForTTS(text) {
  return text
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^[\s]*[-•·]\s+/gm, '')
    .replace(/^\d+\.\s+/gm, '')
    .replace(/^Option\s+[A-Z]:\s*/gm, '')
    .replace(/^\*\*Option\s+[A-Z]:\*\*\s*/gm, '')
    .replace(/^[A-Z]\)\s+/gm, '')
    .replace(/\*\*OR\*\*/g, 'or')
    .replace(/\*\*AND\*\*/g, 'and')
    .replace(/—/g, ', ')
    .replace(/–/g, ', ')
    .replace(/→|←|↑|↓|↗|↘|✓|✗|✕|☾|☀/g, '')
    .replace(/\[DONE\]/g, '')
    .replace(/\[.*?\]/g, '')
    .replace(/[*#]/g, '')
    .replace(/["""]/g, '"')
    .replace(/['']/g, "'")
    .replace(/[^\x00-\x7F]/g, c => /[\u0900-\u097F]/.test(c) ? c : ' ')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function addAIMsg(text) {
  const feed=document.getElementById("chatFeed");
  const avatar = el("img", "msg-av");
  avatar.src = "https://i.postimg.cc/pdx6CC83/Gemini-Generated-Image-rooaqqrooaqqrooa-removebg-preview.png";
  avatar.alt = "Curious AI";
  feed.appendChild(el("div", "msg msg-ai", avatar, el("div", "msg-bub", ...textWithBreaks(cleanForTTS(text)))));
  scrollFeed();
  if (S.convMode !== 'chat') {
    VOICE.speak(text);
  }
  if (S.convMode === 'chat') {
    const ta = document.getElementById('chatTA');
    const sb = document.getElementById('sendBtn');
    if (ta) { ta.disabled = false; ta.placeholder = INPUT_PLACEHOLDER; }
    if (sb) sb.disabled = false;
  }
}
function addUserMsg(text) {
  const feed=document.getElementById("chatFeed");
  feed.appendChild(el("div", "msg msg-user", el("div", "msg-bub", ...textWithBreaks(text))));
  scrollFeed();
}
function scrollFeed(){const el=document.getElementById("chatFeed");el.scrollTop=el.scrollHeight;}
function setTyping(v){document.getElementById("chatTyping").classList.toggle("hidden",!v);}

function setLock(v) {
  if (S.convMode === 'chat') {
    const ta  = document.getElementById("chatTA");
    const btn = document.getElementById("sendBtn");
    if (ta)  { ta.disabled  = v; if (!v) ta.placeholder = INPUT_PLACEHOLDER; }
    if (btn) btn.disabled   = v;
  } else {
    const hta  = document.getElementById("hybridTA");
    const hbtn = document.getElementById("hybridSendBtn");
    const mb   = document.getElementById("micBtn");
    if (hta)  { hta.disabled  = v; if (!v) hta.placeholder = INPUT_PLACEHOLDER; }
    if (hbtn) hbtn.disabled   = v;
    if (mb)   mb.disabled     = v;
  }
}

function sendMessage() {
  const ta=document.getElementById("chatTA");
  const text=ta.value.trim();
  if (interviewBusy) return;
  document.getElementById("voiceHint").classList.add("hidden");
  if (!text) return;
  ta.value=""; ta.style.height="auto";
  submitInterviewAnswer({ text });
}

function finishConversation() {
  S.convDone=true; setLock(true);
  markDone("conversation"); markActive("aptitude");
  document.getElementById("convDoneBanner").classList.remove("hidden");
  setTimeout(()=>{ revealSection("sec-aptitude"); initAptitude(); },600);
}

/* ═══ CAREER REASONING ACTIVITY ══════════════════════════
   public/engine/aptitude.mjs holds the questions, answers and scoring.
   No timer, no total score, and nothing here names a career or stream.
═══════════════════════════════════════════════════════════ */
let activity = null;

function initAptitude() {
  activity = interviewEngine.createActivity();
  document.getElementById("aptFeedback").classList.add("hidden");
  for (const id of ["aptProgress", "questionBlock", "aptNav"]) document.getElementById(id).classList.remove("hidden");
  renderActivityQuestion();
}

function renderActivityQuestion() {
  const view = activity.view();
  if (!view) { finishActivity(); return; }
  const { item, number, total, chosen, isFirst, isLast } = view;

  document.getElementById("qbCat").textContent = interviewEngine.DOMAIN_LABELS[item.domain];
  document.getElementById("qbNum").textContent = `Question ${number} of ${total}`;
  document.getElementById("qbText").textContent = item.question;
  document.getElementById("qbFigure").replaceChildren(...(item.figure ? [figureGrid(item.figure.rows, item.figure.label)] : []));

  document.getElementById("qbOptions").replaceChildren(...item.options.map((option) => {
    const button = el("button", chosen === option.id ? "q-opt selected" : "q-opt",
      ...(option.figure ? [figureGrid(option.figure)] : []), el("span", "", option.label));
    button.type = "button";
    button.setAttribute("aria-pressed", String(chosen === option.id));
    button.dataset.option = option.id;
    button.addEventListener("click", () => {
      activity.choose(option.id);
      renderActivityQuestion();
      document.querySelector(`#qbOptions [data-option="${option.id}"]`).focus({ preventScroll: true });
    });
    return button;
  }));

  document.getElementById("aptPrev").disabled = isFirst;
  document.getElementById("aptNext").textContent = chosen ? (isLast ? "Finish" : "Next →") : (isLast ? "Skip and finish" : "Skip →");
  document.getElementById("aptDotsRow").replaceChildren(...activity.progress().map((state, i) =>
    el("div", `apt-dot apt-dot--${state}${i === number - 1 ? " current" : ""}`)));
}

// Draws a small grid. With a label it is read aloud; inside an option the option's text does that.
function figureGrid(rows, label = "") {
  const grid = el("div", "fig-grid", ...rows.flatMap((row) => [...row].map((c) => el("span", c === "X" ? "fig-cell fig-cell--on" : "fig-cell"))));
  if (label) { grid.setAttribute("role", "img"); grid.setAttribute("aria-label", label); }
  else grid.setAttribute("aria-hidden", "true");
  return grid;
}

function moveActivity(step) {
  if (!activity?.view()) return;
  activity[step]();
  renderActivityQuestion();
  if (activity.view()) document.getElementById("qbText").focus({ preventScroll: true });
}

function finishActivity() {
  const results = activity.results();
  S.careerProfile = interviewEngine.addAptitude(S.careerProfile, results);
  markDone("aptitude");
  for (const id of ["aptProgress", "questionBlock", "aptNav"]) document.getElementById(id).classList.add("hidden");
  const next = el("button", "btn-next", "See careers to explore →");
  next.id = "btnExplore";
  next.addEventListener("click", () => { next.remove(); startExploration(); });
  const box = document.getElementById("aptFeedback");
  box.replaceChildren(
    el("h3", "", "Thank you for working through this"),
    ...interviewEngine.feedbackFor(results).map((line) => el("p", "", line)),
    next);
  box.classList.remove("hidden");
  box.focus();
}

/* ═══ CAREER LIBRARY ═══════════════════════════════════
   public/engine/library-cards.mjs writes every card from local content. The student explores all
   20 careers, five filed under each stream, and chooses their own top five. The cards themselves
   are neutral: how a career connects with their answers is only in the detailed view, so the
   cards never steer which careers a student picks. Choices last only until the page is closed.
═══════════════════════════════════════════════════════════ */
let library = null;   // { intro, shelves, cards }
let ranking = null;
let saved = null;

function startExploration() {
  revealSection("sec-professions");
  markActive("professions");
  try {
    library = interviewEngine.buildLibraryCards(S.careerProfile, { ruledOut: S.ruledOut ?? {} });
    const ids = library.cards.map((c) => c.id);
    ranking = interviewEngine.createRanking(ids);
    saved = interviewEngine.createSaved(ids, S.savedCareerIds);
  } catch (err) {
    console.error("Career cards failed:", err);
    showExplorationProblem();
    return;
  }
  showExplorePanel("exploreChoose");
  document.getElementById("exploreIntro").replaceChildren(...library.intro.map((line) => el("p", "", line)));
  document.getElementById("exploreGrid").replaceChildren(...library.shelves.map((shelf) => {
    const heading = el("h3", "shelf-title", shelf.label);
    heading.id = `shelf-${shelf.stream}`;
    const group = el("section", "explore-shelf", heading, el("div", "explore-shelf-grid", ...shelf.cards.map(careerCard)));
    group.setAttribute("aria-labelledby", heading.id);
    return group;
  }));
  document.getElementById("btnMoreCareers").classList.add("hidden");
  renderRanking("");
  renderSaved();
}

const allCareers = () => library.cards;

function showExplorePanel(id) {
  for (const panel of ["exploreProblem", "exploreChoose", "exploreDone"]) {
    document.getElementById(panel).classList.toggle("hidden", panel !== id);
  }
}

function showExplorationProblem() {
  const button = el("button", "btn-next", "Try again");
  button.addEventListener("click", () => startExploration());
  document.getElementById("exploreProblem").replaceChildren(
    el("h3", "", "We could not prepare your cards"),
    el("p", "", "Something went wrong on our side. Your answers are still here, so please try again."),
    button);
  showExplorePanel("exploreProblem");
}

// The picture and colour for each career area. The colours are in style.css.
const AREA_ICONS = {
  engineering: "⚙️", tech_data: "💻", natural_sci: "🌿", health: "🩺", design: "🎨", media: "🎬",
  business: "🏪", finance: "📊", humanities: "🤝", law_policy: "⚖️", skilled: "🛠️", sport: "🏅",
};
const areaClass = (career) => (Object.hasOwn(AREA_ICONS, career.areaId) ? `area--${career.areaId}` : "area--other");
const areaTag = (career) => {
  const icon = el("span", "explore-icon", AREA_ICONS[career.areaId] ?? "✦");
  icon.setAttribute("aria-hidden", "true");
  return el("div", "explore-area", icon, el("span", "", career.area));
};

function careerButton(className, text, run) {
  const button = el("button", className, text);
  button.type = "button";
  button.addEventListener("click", run);
  return button;
}
const saveButton = (career) => careerButton("explore-save", "♡", () => saveCareer(career.id));
const pickButton = (career) => careerButton("explore-pick", "", () => pickCareer(career.id));

// A short, neutral card. Everything else is in the detailed view.
function careerCard(career) {
  const heading = el("h3", "", career.title);
  heading.id = `career-${career.id}`;
  const open = careerButton("explore-open", "Explore Career", () => openCareer(career.id));
  open.setAttribute("aria-label", `Explore Career: ${career.title}`);
  open.setAttribute("aria-haspopup", "dialog");
  const card = el("article", `explore-card ${areaClass(career)}`,
    el("div", "explore-top", areaTag(career), saveButton(career)),
    heading,
    el("p", "explore-summary", career.summary),
    el("p", "explore-reason", el("strong", "", "A normal day: "), career.day[0]),
    el("div", "explore-actions", open, pickButton(career)));
  card.dataset.career = career.id;
  card.setAttribute("aria-labelledby", heading.id);
  return card;
}

// The detailed view. A native dialog, so the keyboard stays inside it and Escape closes it.
function openCareer(id) {
  const dialog = document.getElementById("careerDialog");
  dialog.replaceChildren(careerDetail(allCareers().find((c) => c.id === id)));
  dialog.dataset.career = id;
  renderRanking("");
  renderSaved();
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  document.getElementById("careerDialogTitle").focus({ preventScroll: true });
}
const closeCareer = () => document.getElementById("careerDialog").close();

function careerDetail(career) {
  const list = (items, tag = "ul", className = "") => el(tag, className, ...items.map((item) => el("li", "", item)));
  const part = (title, ...content) => el("section", "detail-part", el("h4", "", title), ...content);
  const title = el("h3", "", career.title);
  title.id = "careerDialogTitle";
  title.tabIndex = -1;
  const close = careerButton("detail-close", "✕", closeCareer);
  close.setAttribute("aria-label", "Close");
  const { match } = career;
  return el("div", `career-detail ${areaClass(career)}`,
    el("div", "explore-top", areaTag(career), close),
    title,
    part("What people in this career do", el("p", "", career.summary), list(career.day)),
    part(`How this connects with your answers: ${match.label}`, list(match.reasons.map((r) => r.text)),
      ...(match.mismatches.length ? [el("p", "explore-note", "Worth knowing:"), list(match.mismatches.map((m) => m.text))] : [])),
    el("div", "detail-columns",
      part("Main tasks", list(career.tasks, "ul", "detail-tags")),
      part("Skills involved", list(career.skills, "ul", "detail-tags"))),
    part("Class 12 subjects that connect", list(career.subjects, "ul", "detail-tags")),
    part("Degree pathways", list(career.degrees.map((d) => `${d.name}. Entrance: ${d.exams.join(", ")}.`)), ...(career.routes.length ? [list(career.routes)] : [])),
    part("Which streams can lead here", list(career.streams.map((s) => `${s.label}: ${s.text}${s.missing.length ? ` (needs ${s.missing.join(", ")})` : ""}`))),
    el("p", "detail-note", "This is general information to help you explore. Degree rules change every year: check the current official bulletin and your school's subject list."),
    el("div", "detail-actions", saveButton(career), pickButton(career), careerButton("explore-open", "Back to careers", closeCareer)));
}

function saveCareer(id) {
  const result = saved.toggle(id);
  S.savedCareerIds = saved.ids();
  renderSaved();
  document.getElementById("rankStatus").textContent = result === "saved" ? `${careerTitle(id)} saved.` : `${careerTitle(id)} is no longer saved.`;
}

function renderSaved() {
  document.querySelectorAll(".explore-save").forEach((button) => {
    const id = button.closest("[data-career]").dataset.career;
    const on = saved.has(id);
    button.textContent = on ? "♥" : "♡";
    button.setAttribute("aria-pressed", String(on));
    button.setAttribute("aria-label", `${on ? "Saved" : "Save"}: ${careerTitle(id)}`);
  });
  const ids = saved.ids();
  document.getElementById("savedEmpty").classList.toggle("hidden", ids.length > 0);
  document.getElementById("savedList").replaceChildren(...ids.map((id) => el("li", "", careerButton("saved-item", careerTitle(id), () => openCareer(id)))));
}

const careerTitle = (id) => allCareers().find((c) => c.id === id).title;

function pickCareer(id) {
  const result = ranking.toggle(id);
  const place = ranking.ids().indexOf(id) + 1;
  renderRanking({
    added: `${careerTitle(id)} added as number ${place}.`,
    removed: `${careerTitle(id)} removed.`,
    full: "You already have five. Remove one to add another.",
  }[result] ?? "");
}

function renderRanking(message) {
  const ids = ranking.ids();
  const total = interviewEngine.RANK_COUNT;
  // The cards, and the detailed view if it is open.
  document.querySelectorAll(".explore-pick").forEach((button) => {
    const card = button.closest("[data-career]");
    const place = ids.indexOf(card.dataset.career) + 1;
    card.classList.toggle("selected", place > 0);
    button.textContent = place ? `Number ${place} ✓` : ids.length >= total ? "List is full" : "+ My top five";
    button.setAttribute("aria-label", `${place ? `Number ${place} in your top five. Remove`
      : ids.length >= total ? "You have five. Remove one to add this" : "Add to my top five"}: ${careerTitle(card.dataset.career)}`);
    button.setAttribute("aria-pressed", String(place > 0));
    button.classList.toggle("is-full", !place && ids.length >= total);
  });

  const rows = Array.from({ length: total }, (_, i) => {
    const id = ids[i];
    if (!id) return el("li", "rank-row rank-row--empty", el("span", "rank-number", String(i + 1)), el("span", "rank-title", "Choose a card"));
    const control = (text, action, run, disabled = false) => {
      const button = el("button", "rank-button", text);
      button.type = "button";
      button.disabled = disabled;
      button.dataset.action = action;
      button.setAttribute("aria-label", `${{ up: "Move up", down: "Move down", remove: "Remove" }[action]}: ${careerTitle(id)}`);
      button.addEventListener("click", run);
      return button;
    };
    const row = el("li", "rank-row",
      el("span", "rank-number", String(i + 1)), el("span", "rank-title", careerTitle(id)),
      control("↑", "up", () => moveCareer(id, -1), i === 0),
      control("↓", "down", () => moveCareer(id, 1), i === ids.length - 1),
      control("✕", "remove", () => { pickCareer(id); document.getElementById("rankHeading").focus({ preventScroll: true }); }));
    row.dataset.career = id;
    return row;
  });
  document.getElementById("rankList").replaceChildren(...rows);
  const left = total - ids.length;
  document.getElementById("rankCount").textContent = ids.length ? `${ids.length} of ${total} chosen` : "Explore freely. When you are ready, choose your five favourite careers.";
  document.getElementById("rankStatus").textContent = message;
  document.getElementById("btnRankReset").disabled = ids.length === 0;
  const next = document.getElementById("btnRankContinue");
  next.disabled = left > 0;
  next.textContent = left > 0 ? `Choose ${left} more to see your report` : "See my report";
}

function moveCareer(id, step) {
  if (!ranking.move(id, step)) return;
  renderRanking(`${careerTitle(id)} is now number ${ranking.ids().indexOf(id) + 1}.`);
  // Keep keyboard focus on the career that moved, even if it reached the end of the list.
  const row = document.querySelector(`#rankList [data-career="${id}"]`);
  const button = row.querySelector(`[data-action="${step < 0 ? "up" : "down"}"]`);
  (button.disabled ? row.querySelector(`[data-action="${step < 0 ? "down" : "up"}"]`) : button).focus({ preventScroll: true });
}

function finishExploration() {
  if (!ranking.isComplete()) return; // the button stays disabled until five are chosen
  S.rankedCareerIds = ranking.ids();
  markDone("professions");
  const change = el("button", "btn-prev", "← Change my choices");
  change.addEventListener("click", changeChoices);
  const box = document.getElementById("exploreDone");
  box.replaceChildren(
    el("h3", "", "Your top five careers"),
    el("ol", "", ...S.rankedCareerIds.map((id) => el("li", "", careerTitle(id)))),
    el("p", "", "Your report is below. It compares these choices with what you told us in the chat, and keeps them separate from the careers the engine found."),
    change);
  showExplorePanel("exploreDone");
  showReport();
}

function changeChoices() {
  S.rankedCareerIds = null;
  document.getElementById("sec-report").classList.replace("visible-section", "hidden-section");
  setSidebarStep("report", "locked");
  markActive("professions");
  showExplorePanel("exploreChoose");
  document.getElementById("sec-professions").scrollIntoView({ block: "start" });
  document.getElementById("rankHeading").focus({ preventScroll: true });
}

/* ═══ REPORT ═════════════════════════════════════════════
   public/engine/report.mjs writes the report from the student's structured answers, and
   pdf.mjs turns the same object into a PDF. Both run on this device. Nothing is uploaded.
═══════════════════════════════════════════════════════════ */
let careerReport = null;

// The outlook for each chosen career comes from the server (which alone calls the AI) and is
// checked again here. Only career IDs are sent, never anything about the student. Without a reply in
// time, the checked local text is used, so the report is never blocked.
const OUTLOOK_WAIT_MS = 15000;
async function fetchOutlook(careerIds) {
  if (!careerIds?.length || conversationAdapter?.name !== "server") return {};
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OUTLOOK_WAIT_MS);
  try {
    const reply = await sendToConversationServer({ action: "outlook", request: { careerIds } }, { signal: controller.signal });
    const list = Array.isArray(reply?.outlook) ? reply.outlook : [];
    return Object.fromEntries(list.filter((o) => careerIds.includes(o?.careerId) && o.outlook && typeof o.outlook === "object").map((o) => [o.careerId, o.outlook]));
  } catch {
    return {}; // the local outlook is used instead
  } finally {
    clearTimeout(timer);
  }
}

let reportRequest = 0;
async function showReport() {
  revealSection("sec-report");
  markActive("report");
  const body = document.getElementById("reportBody");
  const actions = document.getElementById("reportActions");
  const status = document.getElementById("reportStatus");
  const request = ++reportRequest; // a newer report request makes an older one give up
  actions.classList.add("hidden");
  status.textContent = "";
  body.replaceChildren(el("p", "report-soft report-loading", "Writing your career outlook…"));
  const outlook = S.careerProfile ? await fetchOutlook(S.rankedCareerIds) : {};
  if (request !== reportRequest) return;
  try {
    careerReport = interviewEngine.buildReport({
      profile: S.careerProfile, ruledOut: S.ruledOut, picks: S.rankedCareerIds, outlook,
    });
    body.replaceChildren(...reportNodes(careerReport));
  } catch (err) {
    console.error("Report failed:", err);
    careerReport = null;
    actions.classList.add("hidden");
    body.replaceChildren(reportProblem(err.code === "INVALID_REPORT_DATA"));
    return;
  }
  actions.classList.remove("hidden");
  markDone("report");
  saveReport(careerReport);
  loadReportCovers().catch(() => {}); // ready before the student taps Download
}

/* ═══ SAVING THE REPORT FOR ADMINS ═════════════════════════
   Sends the finished report to /api/report, which checks the sign-in and the registration and
   stores it for admins as studentReports/{registrationId}. Nothing on the page changes. Saves
   run one after another, so the last report shown is the one kept, and a repeat updates the
   same record. A failed save is retried twice, then dropped quietly.
   The report page tells the student it is saved (FIRESTORE_MIGRATION.md §9). The local test
   student is never saved. */
const REPORT_SAVING = { enabled: true };
let reportSaves = Promise.resolve();
function saveReport(report) {
  if (!REPORT_SAVING.enabled || S.isTestStudent || !S.registrationId || !report) return reportSaves;
  const body = JSON.stringify({ report });
  reportSaves = reportSaves.then(() => postReport(body)).catch(() => false);
  return reportSaves;
}

async function postReport(body) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch("/api/report", { method: "POST", headers: await authHeaders(), body });
      if (response.ok) return true;
      // For whoever is checking the browser console: why the report was not stored. Nothing about the student.
      const reply = await response.json().catch(() => ({}));
      console.warn("Report not saved:", response.status, typeof reply?.error === "string" ? reply.error : "");
      if (response.status >= 400 && response.status < 500 && response.status !== 429) return false; // retrying will not help
    } catch { /* offline for a moment: try again */ }
    if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
  }
  return false;
}

function reportProblem(incomplete) {
  const retry = el("button", "btn-next", "Try again");
  retry.addEventListener("click", showReport);
  const change = el("button", "btn-prev", "Go back to the careers");
  change.addEventListener("click", changeChoices);
  const box = el("div", "explore-message",
    el("h3", "", "We could not prepare your report"),
    el("p", "", incomplete
      ? "Some of the information for your report is missing. Going back to the careers usually fixes this."
      : "Something went wrong on our side. Your answers are still here, so please try again."),
    el("div", "report-buttons", ...(incomplete ? [change, retry] : [retry, change])));
  box.setAttribute("role", "alert");
  return box;
}

const listOf = (className, items) => el("ul", className, ...items.map((item) => {
  const li = el("li", "", item.text);
  li.dataset.reason = item.id; // which evidence this came from
  return li;
}));
const textIf = (tag, className, text) => (text ? [el(tag, className, text)] : []);

// One sheet on screen per report page. The PDF flows the same sections, in the same order.
function reportNodes(report) {
  const section = (id, title, className, ...content) => {
    const heading = el("h4", "report-heading", title);
    heading.id = `report-${id}`;
    const node = el("section", `report-section ${className}`, heading, ...content);
    node.setAttribute("aria-labelledby", heading.id);
    return node;
  };
  const groups = (list) => el("div", list.length ? "report-groups" : "hidden", ...list.map((g) => el("div", "report-group", el("h5", "", g.label), listOf("report-chips", g.items))));
  const draw = {
    groups: (s) => section(s.id, s.title, `report-${s.id}`, ...textIf("p", "report-soft", s.intro), groups(s.groups)),
    verdict: (v) => section(v.id, v.title, `report-verdict report-verdict--${v.confidence}`,
      el("div", "verdict-main",
        el("div", "",
          el("p", "verdict-direction", v.direction), el("p", "verdict-badge", v.badge),
          el("p", "verdict-summary", v.subjects), el("p", "report-soft", v.meaning), el("p", "", v.preference),
          ...textIf("p", "verdict-alt", v.also)),
        el("div", "", el("h5", "", v.reasonsTitle), listOf("verdict-reasons", v.reasons),
          ...(v.cautions.length ? [el("h5", "", v.cautionsTitle), listOf("verdict-reasons", v.cautions)] : [])))),
    charts: (c) => section(c.id, c.title, "report-section--plain", el("div", "report-charts", ...c.charts.map(chartNode))),
    aptitude: (a) => section(a.id, a.title, "", aptitudeChart(a), el("p", "report-soft", a.note)),
    outlook: (o) => section(o.id, o.title, "report-section--plain", el("p", "report-soft", o.intro),
      el("div", "report-outlook", ...o.cards.map(outlookCard),
        el("div", "report-outlook-note",
          ...(o.common.length ? [el("h5", "", o.commonTitle), listOf("verdict-reasons", o.common)] : []),
          ...(o.also.length ? [el("h5", "", o.alsoTitle), ...o.also.map((x) => labelled(interviewEngine.alsoLine(x)))] : []),
          el("p", "report-soft", o.note)))),
    careers: (c) => section(c.id, c.title, "report-section--plain",
      el("div", "report-chosen", el("h5", "", c.chosenTitle), el("p", "report-soft", c.chosenIntro),
        el("ul", "report-chosen-list", ...c.chosen.map((x) => { const li = el("li", "", el("strong", "", `${x.place}. ${x.title}`), el("span", "report-soft", x.statusLabel)); li.dataset.career = x.id; return li; }))),
      el("h5", "", c.alignedTitle), el("p", "report-soft", c.alignedIntro),
      el("div", "report-careers", ...c.aligned.map(reportCareer)),
      ...(c.explore.length ? [el("h5", "", c.exploreTitle), el("ul", "report-explore", ...c.explore.map((x) => { const li = el("li", "", el("strong", "", x.title), el("span", "report-soft", x.statusLabel), el("span", "", x.text)); li.dataset.career = x.id; return li; }))] : [])),
    steps: (s) => section(s.id, s.title, "", el("p", "report-soft", s.intro),
      el("ol", "report-steps", ...s.items.map((step) => el("li", "", el("h5", "", step.title), el("p", "", step.text))))),
  };
  return report.pages.map((page, i) => el("article", "report-sheet",
    ...(i === 0
      ? [el("header", "report-header", el("p", "report-brand", report.brand), el("h3", "report-title", report.title), el("p", "", report.intro), el("p", "report-page-title", page.title))]
      : textIf("h3", "report-title report-title--second", page.title)),
    ...page.sections.map((s) => draw[s.kind](s)),
    ...(i === report.pages.length - 1 ? [el("p", "report-soft", report.disclaimer)] : [])));
}

// "Label: text", with the label in bold, as in the PDF.
function labelled(line) {
  if (typeof line === "string") return el("p", "", line);
  const [label, rest] = interviewEngine.splitLabel(line);
  return el("p", "labelled", el("strong", "", label), el("span", "", rest));
}

// One of the five career cards on page 2: the same lines, in the same order, as the PDF.
function outlookCard(career) {
  const [choiceArea, title, fit, overview, ...rest] = interviewEngine.cardText(career);
  const card = el("article", `report-career report-outlook-card ${areaClass(career)}`,
    el("p", "report-soft outlook-choice", choiceArea), el("h5", "", title), el("p", "report-career-reason", fit),
    el("p", "", overview), ...rest.map(labelled));
  card.dataset.career = career.id;
  return card;
}

// A detailed career card: the same lines, in the same order, as the PDF.
function reportCareer(career) {
  const [, title, status, ...rest] = interviewEngine.careerText(career);
  const card = el("div", `report-career ${areaClass(career)}`, areaTag(career), el("h5", "", title),
    el("p", "report-career-reason", status), ...rest.map((line) => el("p", line.startsWith("Watch out") ? "report-soft" : "", line)));
  card.dataset.career = career.id;
  return card;
}

/* ═══ CHARTS: small local SVG drawings. Every value is also written out as text. ═══ */
const SVG_NS = "http://www.w3.org/2000/svg";
function svgEl(tag, attributes) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
}
const chartValue = (value) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);
const hidden = (node) => { node.setAttribute("aria-hidden", "true"); return node; };

// One block per question, so a skipped question never looks like a wrong answer.
function aptitudeChart(aptitude) {
  const kind = (row, i) => (i < row.correct ? "correct" : i < row.attempted ? "wrong" : "open");
  const block = (name) => el("span", `apt-block apt-block--${name}`);
  return el("div", "apt-chart",
    el("div", "apt-legend", ...aptitude.legend.map((label, i) => el("span", "apt-key", hidden(block(["correct", "wrong", "open"][i])), el("span", "", label)))),
    el("ul", "apt-rows", ...aptitude.rows.map((row) => {
      const item = el("li", `apt-row apt-row--${row.state}`, el("span", "apt-label", row.label),
        hidden(el("div", "apt-bar", ...Array.from({ length: Math.min(12, Number(row.total) || 0) }, (_, i) => block(kind(row, i))))),
        el("strong", "apt-score", row.valueText), ...textIf("span", "report-soft", row.note));
      item.dataset.row = row.id;
      return item;
    })));
}

function chartNode(chart) {
  const title = el("h4", "chart-title", chart.title);
  title.id = `chart-${chart.id}`;
  const draw = { donut: donutChart, radar: radarChart, bars: directionChart }[chart.kind];
  const figure = el("figure", `report-section chart chart--${chart.kind}`, title, el("p", "report-soft", chart.about),
    el("div", "chart-plot", ...draw(chart)), el("figcaption", "chart-reading", chart.reading));
  figure.setAttribute("role", "group");
  figure.setAttribute("aria-labelledby", title.id);
  figure.dataset.chart = chart.id;
  return figure;
}

function donutChart(chart) {
  const radius = 15.915; // a circumference of 100, so lengths are shares of the ring
  const svg = hidden(svgEl("svg", { viewBox: "0 0 42 42", class: "chart-donut", focusable: "false" })); // the list below says the same
  if (!chart.rows.length) svg.append(svgEl("circle", { cx: 21, cy: 21, r: radius, class: "donut-track" }));
  let start = 0;
  chart.rows.forEach((row, i) => {
    const length = chartValue(row.value) * 100, gap = chart.rows.length > 1 ? 0.8 : 0;
    const part = svgEl("circle", { cx: 21, cy: 21, r: radius, class: `donut-segment ramp--${i}`,
      "stroke-dasharray": `${Math.max(0.2, length - gap)} ${100 - Math.max(0.2, length - gap)}`, "stroke-dashoffset": 25 - start - gap / 2 });
    part.dataset.value = String(chartValue(row.value));
    svg.append(part);
    start += length;
  });
  return [svg, el("ul", "chart-legend", ...chart.rows.map((row, i) => {
    const item = el("li", `ramp--${i}`, hidden(el("span", "legend-swatch")), el("span", "", row.label), el("span", "report-soft", row.valueText));
    item.dataset.row = row.id;
    return item;
  }))];
}

function radarChart(chart) {
  const count = chart.rows.length, cx = 120, cy = 92, r = 62;
  const at = (i, value) => { const a = (i % count) * 2 * Math.PI / count; return [cx + value * r * Math.sin(a), cy - value * r * Math.cos(a)].map((n) => Number(n.toFixed(2))); };
  const points = (list) => list.map((p) => p.join(",")).join(" ");
  const known = (i) => chart.rows[i % count].value !== null;
  const svg = svgEl("svg", { viewBox: "0 0 240 184", class: "chart-radar", role: "group" });
  // Filled only between two neighbouring results, so a skipped kind of thinking is a gap and not a zero.
  chart.rows.forEach((row, i) => { if (known(i) && known(i + 1)) svg.append(svgEl("polygon", { points: points([[cx, cy], at(i, chartValue(row.value)), at(i + 1, chartValue(chart.rows[(i + 1) % count].value))]), class: "radar-fill" })); });
  for (const level of [0.5, 1]) svg.append(svgEl("polygon", { points: points(chart.rows.map((_, i) => at(i, level))), class: "radar-grid" }));
  chart.rows.forEach((_, i) => { const [x2, y2] = at(i, 1); svg.append(svgEl("line", { x1: cx, y1: cy, x2, y2, class: known(i) ? "radar-grid" : "radar-grid radar-grid--open" })); });
  chart.rows.forEach((row, i) => { if (known(i) && known(i + 1)) { const [x1, y1] = at(i, chartValue(row.value)), [x2, y2] = at(i + 1, chartValue(chart.rows[(i + 1) % count].value)); svg.append(svgEl("line", { x1, y1, x2, y2, class: "radar-edge" })); } });
  chart.rows.forEach((row, i) => {
    const [ex, ey] = at(i, 1), side = Math.sin(i * 2 * Math.PI / count);
    if (row.used) svg.append(svgEl("circle", { cx: ex, cy: ey, r: 6, class: "radar-used" }));
    if (known(i)) { const [x, y] = at(i, chartValue(row.value)); const dot = svgEl("circle", { cx: x, cy: y, r: 3.4, class: "radar-dot" }); dot.dataset.value = String(chartValue(row.value)); svg.append(dot); }
    const label = svgEl("text", { x: ex + (Math.abs(side) < 0.01 ? 0 : side > 0 ? 8 : -8), y: ey + (Math.cos(i * 2 * Math.PI / count) < 0 ? 18 : -10),
      "text-anchor": Math.abs(side) < 0.01 ? "middle" : side > 0 ? "start" : "end", class: "radar-label" });
    label.textContent = row.label;
    label.dataset.row = row.id;
    svg.append(label);
  });
  return [svg];
}

function directionChart(chart) {
  return [el("ul", "chart-bars", ...chart.rows.map((row) => {
    const fill = el("span", row.lead ? "bar-fill bar-fill--lead" : "bar-fill");
    fill.style.width = `${chartValue(row.value) * 100}%`;
    const item = el("li", "", el(row.lead ? "strong" : "span", "", row.label), hidden(el("span", "bar-track", ...(row.value > 0 ? [fill] : []))), el("span", "report-soft", row.valueText));
    item.dataset.row = row.id;
    item.dataset.value = String(chartValue(row.value));
    return item;
  }))];
}

// The downloaded PDF's first and last pages: two Curious Minds posters, used exactly as supplied.
// Fetched once from this site (when a report is shown), so a download usually needs no network.
// The on-screen report never shows them. The PDF engine itself stays synchronous and offline:
// the posters' bytes are handed to it.
const REPORT_COVERS = ["assets/curious-minds-front-cover.png", "assets/curious-minds-back-cover.png"];
let reportCovers = null;
function loadReportCovers() {
  if (!reportCovers) {
    reportCovers = Promise.all(REPORT_COVERS.map(async (path) => {
      const response = await fetch(path);
      if (!response.ok) throw new Error(`cover ${response.status}`);
      return new Uint8Array(await response.arrayBuffer());
    })).then(([front, back]) => ({ front, back }));
    reportCovers.catch(() => { reportCovers = null; }); // try again next time
  }
  return reportCovers;
}

// The PDF both download buttons give: front poster, the two report pages, back poster. It is
// never made without the posters: if one cannot be loaded or read, this throws (code
// COVERS_UNAVAILABLE or BAD_COVER) and the caller says so.
async function brandedReportPdf(report) {
  let covers;
  try {
    covers = await loadReportCovers();
  } catch (err) {
    throw Object.assign(new Error(`Report covers could not be loaded: ${err?.message ?? "unknown"}`), { code: "COVERS_UNAVAILABLE" });
  }
  return interviewEngine.createReportPdf(report, { covers });
}
const coverProblem = (err) => err?.code === "COVERS_UNAVAILABLE" || err?.code === "BAD_COVER";

// Hands the PDF to the browser as a download, always under the same file name.
function saveReportFile(bytes) {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  const link = el("a", "");
  link.href = url;
  link.download = interviewEngine.PDF_FILENAME;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function downloadReport() {
  const status = document.getElementById("reportStatus");
  try {
    saveReportFile(await brandedReportPdf(careerReport));
    status.textContent = "Your PDF has been downloaded successfully. A copy of your report is also securely stored in CuriousAI and accessible to authorised administrators.";
  } catch (err) {
    console.error("PDF failed:", err?.code ?? err);
    status.textContent = coverProblem(err)
      ? "The PDF could not be made because part of it could not be loaded. Please check your internet connection and try again. Your report is still on this page."
      : "The PDF could not be made. Your report is still on this page, so please try again.";
  }
}

// Career values from stored sessions come from the AI or the database. Never trust their type.
function careerText(p) {
  return {
    emoji:  plain(p?.e) || "📌",
    title:  plain(p?.t) || "Career",
    desc:   plain(p?.d),
    stream: plain(p?.s) || "Any",
  };
}

/* ═══ OLDER STORED REPORTS (admins only) ═════════════════
   Shows records saved by the previous version. New reports are not stored.
═══════════════════════════════════════════════════════════ */
function renderDashboard(data) {
  document.getElementById("dashLoading").style.display = "none";
  const content = document.getElementById("dashContent");
  content.classList.remove("hidden");

  const stream = (plain(data.streamRecommendation) || "Not recorded").trim();

  document.getElementById("dhStream").textContent = stream;
  document.getElementById("dhCombo").textContent = plain(data.subjectCombo) || "—";
  document.getElementById("dhStudent").textContent = S.name + (S.city ? ` · ${S.city}` : "");
  document.getElementById("dhDate").textContent = new Date().toLocaleDateString("en-IN", { year: "numeric", month: "long", day: "numeric" });

  const tagsEl = document.getElementById("dhTags");
  const strengths = Array.isArray(data.strengthsIdentified) ? data.strengthsIdentified : [];
  tagsEl.replaceChildren(...strengths.map(s => el("span", "dh-tag", plain(s))));

  document.getElementById("dbInterest").textContent = plain(data.interestProfile);

  const grid = document.getElementById("aptScoreGrid");
  grid.replaceChildren();
  const scores = [
    ["Numerical",  S.scores.numerical,  "🔢"],
    ["Logical",    S.scores.logical,    "🧩"],
    ["Verbal",     S.scores.verbal,     "📖"],
    ["Abstract",   S.scores.abstract,   "🔷"],
    ["Data Intel", S.scores.dataInt,    "📊"],
  ].map(([label, val, icon]) => [label, percent(val), icon]);
  const total = Math.round(scores.reduce((a, [, v]) => a + v, 0) / scores.length);
  grid.appendChild(el("div", "trio-overall",
    el("span", "trio-overall-score", `${total}%`),
    el("span", "trio-overall-label", `Overall · ${total >= 70 ? "Strong" : "Developing"}`)));
  scores.forEach(([label, val, icon]) => {
    const fill = el("div", "trio-apt-fill");
    fill.style.width = `${val}%`;
    fill.style.background = val >= 70 ? "var(--gold)" : val >= 50 ? "#f5a623" : "var(--red,#ef4444)";
    grid.appendChild(el("div", "trio-apt-item",
      el("span", "trio-apt-name", `${icon} ${label}`),
      el("div", "trio-apt-track", fill),
      el("span", "trio-apt-pct", `${val}%`)));
  });

  const cg = document.getElementById("careerGrid");
  cg.replaceChildren();
  S.ranked.forEach((idx, r) => {
    const c = careerText(S.pool[idx]);
    const item = el("div", "cg-item",
      el("div", "cg-rank", `#${r + 1}`),
      el("span", "cg-emoji", c.emoji),
      el("div", "cg-name", c.title),
      el("div", "cg-sub", c.desc));
    item.style.animationDelay = `${r * 0.07}s`;
    cg.appendChild(item);
  });

  const gEl = document.getElementById("guidanceText");
  const paras = plain(data.detailedGuidance).split(/\n\n+/).filter(p => p.trim()).map(p => el("p", "", p.trim()));

  gEl.replaceChildren(...paras);

  setTimeout(() => {
    renderStreamChart(data.streamScores);
    renderRadarChart();
  }, 300);
  setTimeout(() => document.getElementById("dash-hero").scrollIntoView({ behavior: "smooth" }), 100);
}

/* ═══ CHARTS ══════════════════════════════════════════════ */
function chartTheme() {
  return {
    border: S.theme === "dark" ? "rgba(255,255,255,.07)" : "rgba(0,0,0,.07)",
    text:   S.theme === "dark" ? "#8888a4" : "#555568",
    surf:   S.theme === "dark" ? "#13131a" : "#ffffff",
  };
}
function renderStreamChart(scores) {
  const ctx = document.getElementById("chartStream");
  if (!ctx) return;
  if (S.charts.stream) S.charts.stream.destroy();
  const cd = chartTheme();
  const s = scores || { science: 60, commerce: 50, arts: 40 };
  S.charts.stream = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: ["Science", "Commerce", "Arts"],
      datasets: [{
        data: [s.science, s.commerce, s.arts],
        backgroundColor: ["rgba(237,245,0,.92)", "rgba(250,250,247,.5)", "rgba(57,255,20,.65)"],
        borderColor: cd.surf,
        borderWidth: 4,
        hoverOffset: 6,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "72%",
      plugins: {
        legend: { position: "bottom", labels: { color: cd.text, font: { family: "'Space Mono'", size: 10 }, padding: 14, usePointStyle: true } },
      },
    },
  });
}
function renderRadarChart() {
  const ctx = document.getElementById("chartRadar");
  if (!ctx) return;
  if (S.charts.radar) S.charts.radar.destroy();
  const cd = chartTheme();
  S.charts.radar = new Chart(ctx, {
    type: "radar",
    data: {
      labels: ["Numerical", "Logical", "Verbal", "Abstract", "Data Int."],
      datasets: [{
        label: S.name,
        data: [S.scores.numerical, S.scores.logical, S.scores.verbal, S.scores.abstract, S.scores.dataInt],
        fill: true,
        backgroundColor: "rgba(237,245,0,.1)",
        borderColor: "rgba(237,245,0,.9)",
        pointBackgroundColor: "rgba(237,245,0,1)",
        pointBorderColor: cd.surf,
        pointHoverRadius: 5,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: cd.text, font: { family: "'Space Mono'", size: 10 } } } },
      scales: {
        r: {
          min: 0,
          max: 100,
          ticks: { stepSize: 25, color: cd.text, backdropColor: "transparent", font: { family: "'Space Mono'", size: 9 } },
          grid: { color: cd.border },
          pointLabels: { color: cd.text, font: { family: "'Space Grotesk'", size: 11 } },
          angleLines: { color: cd.border },
        },
      },
    },
  });
}

/* ═══ INIT ════════════════════════════════════════════════ */
document.addEventListener("DOMContentLoaded",()=>{
  initTheme();
  initOnboarding();

  document.getElementById("btnVerifyOTP").addEventListener("click", verifyOTP);
  document.getElementById("otpInput").addEventListener("keydown", e => {
    if (e.key === "Enter") verifyOTP();
  });
  document.getElementById("btnResendOTP").addEventListener("click", () => {
    if (S.phone) sendOTP(S.phone);
  });
  document.getElementById("btnBackToForm").addEventListener("click", () => {
    document.getElementById("otpScreen").classList.add("hidden");
    if (window._recaptchaVerifier) {
      try { window._recaptchaVerifier.clear(); } catch(e) {}
      window._recaptchaVerifier = null;
    }
    const rcContainer = document.getElementById("recaptcha-container");
    if (rcContainer) rcContainer.replaceChildren();
    fbConfirmationResult = null;
  });
  const otpThemeToggle = document.getElementById("themeToggleOTP");
  if (otpThemeToggle) otpThemeToggle.addEventListener("click", () => applyTheme(S.theme==="dark"?"light":"dark"));

  document.getElementById("sendBtn").addEventListener("click", sendMessage);
  document.getElementById("chatTA").addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  });
  document.getElementById("chatTA").addEventListener("input", function() {
    this.style.height = "auto";
    this.style.height = Math.min(this.scrollHeight, 120) + "px";
  });

  S.convMode    = 'chat'; // typed chat by default; voice only if the student chooses it
  S.hybridInput = 'mic';

  function applyConvMode(mode, opts = {}) {
    const prevMode = S.convMode;
    S.convMode = mode;

    const micZone     = document.getElementById('chatMicZone');
    const hybCompose  = document.getElementById('hybridCompose');
    const chatCompose = document.getElementById('chatCompose');
    const chatBox     = document.getElementById('chatBox');
    const btnChat     = document.getElementById('cmtChat');
    const btnHybrid   = document.getElementById('cmtHybrid');
    const modeBar     = document.getElementById('convModeBar');

    btnChat.classList.toggle('active', mode === 'chat');
    btnHybrid.classList.toggle('active', mode === 'hybrid');
    chatBox.setAttribute('data-conv', mode);
    if (modeBar) modeBar.setAttribute('data-mode', mode);

    if (mode === 'chat') {
      if (prevMode === 'hybrid' && listening) {
        VOICE.stop(); listening = false;
        const mb = document.getElementById('micBtn');
        if (mb) mb.classList.remove('listening');
      }
      VOICE.stopTTS();

      micZone.classList.add('hidden');
      hybCompose.classList.add('hidden');
      chatCompose.classList.remove('hidden');

      const ta = document.getElementById('chatTA');
      const sb = document.getElementById('sendBtn');
      if (ta) { ta.disabled = false; ta.placeholder = INPUT_PLACEHOLDER; }
      if (sb) sb.disabled = false;
      if (!opts.silent && ta) ta.focus();

    } else {
      chatCompose.classList.add('hidden');

      if (S.hybridInput === 'keyboard') {
        micZone.classList.add('hidden');
        hybCompose.classList.remove('hidden');
        if (!VOICE._ttsPlaying) setInputState(false);
        const hta = document.getElementById('hybridTA');
        if (hta && !opts.silent) hta.focus();
      } else {
        hybCompose.classList.add('hidden');
        micZone.classList.remove('hidden');
        if (!VOICE._ttsPlaying) setInputState(false);
      }
    }
  }

  function switchHybridToKeyboard() {
    S.hybridInput = 'keyboard';
    document.getElementById('chatMicZone').classList.add('hidden');
    document.getElementById('hybridCompose').classList.remove('hidden');
    const hta = document.getElementById('hybridTA');
    if (hta) { hta.disabled = VOICE._ttsPlaying; if (!VOICE._ttsPlaying) hta.focus(); }
    const hb = document.getElementById('hybridSendBtn');
    if (hb) hb.disabled = VOICE._ttsPlaying;
  }
  function switchHybridToMic() {
    S.hybridInput = 'mic';
    hideVoiceHint();
    document.getElementById('hybridCompose').classList.add('hidden');
    document.getElementById('chatMicZone').classList.remove('hidden');
    const ms = document.getElementById('micStatus');
    if (ms) ms.textContent = VOICE._ttsPlaying ? 'AI is speaking\u2026' : 'Tap mic to answer';
    const mb = document.getElementById('micBtn');
    if (mb) mb.disabled = VOICE._ttsPlaying;
  }

  document.getElementById('cmtChat').addEventListener('click', () => {
    if (S.convMode !== 'chat') applyConvMode('chat');
  });
  document.getElementById('cmtHybrid').addEventListener('click', () => {
    if (S.convMode !== 'hybrid') applyConvMode('hybrid');
  });
  document.getElementById('switchToKeyboard').addEventListener('click', switchHybridToKeyboard);
  document.getElementById('switchToMic').addEventListener('click', switchHybridToMic);

  // Puts what was heard into the text box. Nothing is sent until the student presses send.
  let reviewingVoice = false;
  function reviewTranscript(transcript) {
    if (S.convDone) return;
    if (S.convMode !== 'chat') switchHybridToKeyboard();
    const box = document.getElementById(S.convMode === 'chat' ? 'chatTA' : 'hybridTA');
    box.value = [box.value.trim(), transcript.trim()].filter(Boolean).join(' ');
    box.dispatchEvent(new Event('input')); // resizes the box
    reviewingVoice = S.convMode !== 'chat';
    document.getElementById('voiceHint').classList.remove('hidden');
    box.focus();
  }
  function hideVoiceHint() {
    reviewingVoice = false;
    document.getElementById('voiceHint').classList.add('hidden');
  }

  function sendHybridMessage() {
    const hta = document.getElementById('hybridTA');
    if (!hta) return;
    const text = hta.value.trim();
    if (interviewBusy || S.convDone || !text) return;
    hta.value = ''; hta.style.height = 'auto';
    if (reviewingVoice) switchHybridToMic(); // ready to speak the next answer
    submitInterviewAnswer({ text });
  }

  document.getElementById('hybridSendBtn').addEventListener('click', sendHybridMessage);
  document.getElementById('hybridTA').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendHybridMessage(); }
  });
  document.getElementById('hybridTA').addEventListener('input', function() {
    this.style.height = 'auto';
    this.style.height = Math.min(this.scrollHeight, 120) + 'px';
  });

  applyConvMode('chat', { silent: true });

  let listening = false;
  document.getElementById('micBtn').addEventListener('click', () => {
    if (S.convDone || VOICE._ttsPlaying) return;
    const btn       = document.getElementById('micBtn');
    const micStatus = document.getElementById('micStatus');
    const preview   = document.getElementById('micPreview');

    if (listening) {
      VOICE.stop(); listening = false; btn.classList.remove('listening');
      return;
    }

    const ok = VOICE.start(
      (transcript) => {
        if (!transcript.trim()) return;
        if (preview) preview.textContent = '';
        btn.classList.remove('listening'); listening = false;
        reviewTranscript(transcript);
      },
      () => { listening = false; btn.classList.remove('listening'); }
    );

    if (ok) {
      listening = true; btn.classList.add('listening');
      if (micStatus) micStatus.textContent = 'Listening… tap again to stop';
      if (preview)   preview.textContent   = '';
    }
  });

  document.getElementById("aptPrev").addEventListener("click", () => moveActivity("back"));
  document.getElementById("aptNext").addEventListener("click", () => moveActivity("next"));

  document.getElementById("btnRankContinue").addEventListener("click", finishExploration);
  // A click on the dark area around the detailed view closes it.
  document.getElementById("careerDialog").addEventListener("click", (e) => { if (e.target === e.currentTarget) closeCareer(); });
  // Left empty, so nothing from an earlier set of cards stays behind.
  document.getElementById("careerDialog").addEventListener("close", (e) => { if (!e.currentTarget.open) e.currentTarget.replaceChildren(); });
  document.getElementById("btnRankReset").addEventListener("click", () => {
    ranking.reset();
    renderRanking("Your list is empty again.");
    document.getElementById("rankHeading").focus({ preventScroll: true });
  });

  document.getElementById("btnReportPdf").addEventListener("click", downloadReport);
  document.getElementById("btnRestart").addEventListener("click",()=>window.location.reload());

  document.querySelectorAll(".dsn-link").forEach(a=>{
    a.addEventListener("click",e=>{
      e.preventDefault();
      const target=document.querySelector(a.getAttribute("href"));
      if(target)target.scrollIntoView({behavior:"smooth",block:"start"});
      document.querySelectorAll(".dsn-link").forEach(l=>l.classList.remove("active"));
      a.classList.add("active");
    });
  });
});

/* ═══════════════════════════════════════════════════════════
   FIREBASE — ADMIN LOGIN & DASHBOARD
═══════════════════════════════════════════════════════════ */
let fbPendingUnsubscribe = null;
let fbApprovedUnsubscribe = null;
let fbRejectedUnsubscribe = null;
let _approvedDocs = [];
let _rejectedDocs = [];
let fbCompletedUnsubscribe = null;
let _adminSessions = [];
let _pendingDocs = [];
let fbReportsUnsubscribe = null;
let _studentReports = new Map(); // registration ID -> saved report document
let _viewerReport = null;        // the report open in the viewer
let _adminUid = null; // set only after the allowlist check passes

/* Admins are the documents in admins/{uid}. This check only decides what the page
   shows. It is not security: firestore.rules is what protects the data. */
async function isAllowlistedAdmin(user) {
  if (!user) return false;
  try {
    return (await fbDb.collection("admins").doc(user.uid).get()).exists;
  } catch (err) {
    if (err.code === "permission-denied") return false;
    throw err; // for example offline: access is unknown, so the caller must not continue
  }
}

// The only way to show the dashboard. Returns false, and shows nothing, if not allowed.
// It opens on the pending requests, unless a view to return to is given.
async function openAdminDashboard(view = { name: "home" }) {
  const user = fbAuth.currentUser;
  const allowed = await isAllowlistedAdmin(user);
  if (!allowed || fbAuth.currentUser?.uid !== user.uid) {
    closeAdminDashboard();
    return false;
  }
  _adminUid = user.uid;
  document.getElementById("onboarding").style.display = "none";
  document.getElementById("adminDashboard").classList.remove("hidden");
  renderAdminDashboard();
  showAdminView(view.name, view);
  return true;
}

// Stops all listeners and removes student data from the page.
function closeAdminDashboard() {
  if (fbPendingUnsubscribe)   { fbPendingUnsubscribe();   fbPendingUnsubscribe   = null; }
  if (fbApprovedUnsubscribe)  { fbApprovedUnsubscribe();  fbApprovedUnsubscribe  = null; }
  if (fbRejectedUnsubscribe)  { fbRejectedUnsubscribe();  fbRejectedUnsubscribe  = null; }
  if (fbCompletedUnsubscribe) { fbCompletedUnsubscribe(); fbCompletedUnsubscribe = null; }
  if (fbAccessUnsubscribe)    { fbAccessUnsubscribe();    fbAccessUnsubscribe    = null; }
  if (fbReportsUnsubscribe)   { fbReportsUnsubscribe();   fbReportsUnsubscribe   = null; }
  _adminUid = null;
  _accessSetting = null;
  showAccessSetting();
  _adminSessions = [];
  _approvedDocs = [];
  _rejectedDocs = [];
  _pendingDocs = [];
  _studentReports = new Map();
  _historyTab = "all";
  _reportProblems = { storage: null, reports: null, older: null };
  renderReportProblems();
  // Every admin table is emptied, not only the visible one, so no student data stays on the page.
  for (const id of ["admHistoryBody", "admFolderBody", "admHomeFolders", "admReportFolders"]) document.getElementById(id).replaceChildren();
  renderPendingCards([]);
  showAdminView("home", { folder: null }); // also empties the report view
  updateHistoryCounts();

  // A student report opened from the dashboard must close too.
  const backBtn = document.getElementById("btnBackAdmin");
  if (!backBtn.classList.contains("hidden")) {
    backBtn.classList.add("hidden");
    backBtn.textContent = "← Admin Dashboard";
    ["btnLegacyRefresh", "btnLegacyLogout"].forEach(id => document.getElementById(id).classList.add("hidden"));
    document.getElementById("btnRestart").classList.remove("hidden");
    document.getElementById("dashboard").classList.add("hidden");
  }
  document.getElementById("adminDashboard").classList.add("hidden");
  document.getElementById("onboarding").style.display = "";
}

document.addEventListener("DOMContentLoaded", () => {
  const modal     = document.getElementById("adminModal");
  const btnLogin  = document.getElementById("btnAdminLogin");
  const btnClose  = document.getElementById("btnAdminClose");
  const btnSubmit = document.getElementById("btnAdminSubmit");
  const btnLogout = document.getElementById("btnAdminLogout");
  const adminErr  = document.getElementById("adminErr");

  if (!btnLogin) return;

  // Signing out, or switching account, in any tab closes the dashboard.
  fbAuth.onAuthStateChanged((user) => {
    if (_adminUid && user?.uid !== _adminUid) closeAdminDashboard();
  });

  btnLogin.addEventListener("click", () => {
    modal.classList.remove("hidden");
    document.getElementById("adminUser").focus();
  });

  btnClose.addEventListener("click", () => modal.classList.add("hidden"));
  modal.addEventListener("click", e => { if (e.target === modal) modal.classList.add("hidden"); });

  async function tryLogin() {
    const email    = document.getElementById("adminUser").value.trim();
    const password = document.getElementById("adminPass").value.trim();
    if (!email || !password) { adminErr.textContent = "Please enter email and password."; return; }

    const btn = document.getElementById("btnAdminSubmit");
    const resetButton = () => {
      btn.disabled = false;
      btn.querySelector("span").textContent = "Access Dashboard";
    };
    btn.disabled = true;
    btn.querySelector("span").textContent = "Logging in…";
    adminErr.textContent = "";

    try {
      await fbAuth.signInWithEmailAndPassword(email, password);
    } catch(err) {
      console.error("Admin login error:", err);
      adminErr.textContent = "Invalid credentials. Please try again.";
      document.getElementById("adminPass").value = "";
      resetButton();
      return;
    }

    try {
      if (await openAdminDashboard()) {
        modal.classList.add("hidden");
      } else {
        adminErr.textContent = "This account does not have admin access.";
        await fbAuth.signOut();
      }
    } catch(err) {
      console.error("Admin check failed:", err);
      adminErr.textContent = "Could not check admin access. Please check your connection and try again.";
      await fbAuth.signOut().catch(() => {});
    } finally {
      document.getElementById("adminPass").value = "";
      resetButton();
    }
  }

  btnSubmit.addEventListener("click", tryLogin);
  document.getElementById("allowAllToggle")?.addEventListener("change", (e) => changeAccessSetting(e.currentTarget));
  document.getElementById("adminPass").addEventListener("keydown", e => {
    if (e.key === "Enter") tryLogin();
  });

  btnLogout.addEventListener("click", async () => {
    closeAdminDashboard();
    document.getElementById("adminUser").value = "";
    document.getElementById("adminPass").value = "";
    try { await fbAuth.signOut(); } catch(e) { console.warn("Sign out error:", e); }
  });

  // Navigation: the two section buttons, folder tiles, and Back on every nested view.
  document.querySelectorAll("[data-admin-go]").forEach(b => b.addEventListener("click", () => showAdminView(b.dataset.adminGo)));
  document.querySelectorAll("[data-admin-back]").forEach(b => b.addEventListener("click", adminBack));
  document.querySelectorAll("[data-history-tab]").forEach(tab => tab.addEventListener("click", () => {
    _historyTab = tab.dataset.historyTab;
    renderHistoryTable();
  }));
  document.getElementById("admHistorySearch").addEventListener("input", renderHistoryTable);
  document.getElementById("admHistorySort").addEventListener("change", renderHistoryTable);
  document.getElementById("admFolderSearch").addEventListener("input", renderFolderTable);
  for (const id of ["admFolderStream", "admFolderStatus", "admFolderSort"]) document.getElementById(id).addEventListener("change", renderFolderTable);
  document.getElementById("admViewerPdf").addEventListener("click", downloadViewerReport);
  document.addEventListener("click", closeRowMenus);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeRowMenus(); });

  const btnRefresh = document.getElementById("btnAdminRefresh");
  if (btnRefresh) {
    btnRefresh.addEventListener("click", () => {
      btnRefresh.classList.add("refreshing");
      setTimeout(() => btnRefresh.classList.remove("refreshing"), 700);

      if (fbPendingUnsubscribe)   { fbPendingUnsubscribe();   fbPendingUnsubscribe   = null; }
      if (fbApprovedUnsubscribe)  { fbApprovedUnsubscribe();  fbApprovedUnsubscribe  = null; }
      if (fbRejectedUnsubscribe)  { fbRejectedUnsubscribe();  fbRejectedUnsubscribe  = null; }
      if (fbCompletedUnsubscribe) { fbCompletedUnsubscribe(); fbCompletedUnsubscribe = null; }
      if (fbReportsUnsubscribe)   { fbReportsUnsubscribe();   fbReportsUnsubscribe   = null; }
      renderAdminDashboard();
      // Same view, folder, tab, search and filters; an open report is read again.
      if (_adminView.name === "report" && _adminView.registrationId) openRegistrationReport(_adminView.registrationId);
      else renderAdminView();

      const toast = document.getElementById("adminToast");
      if (toast) {
        toast.classList.remove("hidden");
        setTimeout(() => toast.classList.add("hidden"), 2000);
      }
    });
  }
});

function streamOf(session) {
  return plain(session.reportData?.streamRecommendation);
}

/* ═══ ADMIN VIEWS AND NAVIGATION ═══════════════════════════
   One view is shown at a time, under the header. Back goes to the view's parent, as listed
   here. The browser's history is never used, so Back cannot leave the admin panel. Refresh
   reloads the data and keeps the view, folder, tab, search and filters.
═══════════════════════════════════════════════════════════ */
const ADMIN_PARENT = { home: null, history: "home", reports: "home", folder: "reports", report: "folder" };
const ADMIN_SECTIONS = { home: "admViewHome", history: "admViewHistory", reports: "admViewReports", folder: "admViewFolder", report: "admReportViewer" };
let _adminView = { name: "home", folder: null, registrationId: null };
let _historyTab = "all";

function showAdminView(name, { folder = _adminView.folder, registrationId = null } = {}) {
  if (!ADMIN_SECTIONS[name]) name = "home";
  _adminView = { name, folder, registrationId };
  for (const [view, id] of Object.entries(ADMIN_SECTIONS)) document.getElementById(id).classList.toggle("hidden", view !== name);
  const section = name === "home" ? null : name === "history" ? "history" : "reports";
  for (const btn of document.querySelectorAll(".adm-nav-btn")) {
    const on = btn.dataset.adminGo === section;
    btn.classList.toggle("active", on);
    if (on) btn.setAttribute("aria-current", "page"); else btn.removeAttribute("aria-current");
  }
  closeRowMenus();
  if (name !== "report") clearReportViewer();
  renderAdminView();
  window.scrollTo?.(0, 0);
}

function adminBack() {
  const parent = ADMIN_PARENT[_adminView.name];
  if (parent) showAdminView(parent);
}

// Draws the visible view from the data the listeners already hold. The pending cards are
// drawn only when the pending requests change (listenPendingRequests), as before.
function renderAdminView() {
  const name = _adminView.name;
  if (name === "home") renderFolderTiles("admHomeFolders");
  if (name === "history") renderHistoryTable();
  if (name === "reports") renderFolderTiles("admReportFolders");
  if (name === "folder") renderFolderTable();
}

/* ── Shared table helpers ── */
const pad = (n) => String(n).padStart(2, "0");
// A stored Firestore time, or null. Never "now": a missing date stays missing.
function timeOf(timestamp) {
  if (typeof timestamp?.toDate !== "function") return null;
  const d = timestamp.toDate();
  return d instanceof Date && !Number.isNaN(d.getTime()) ? d : null;
}
function fullDate(d) {
  return d ? `${d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}, ${pad(d.getHours())}:${pad(d.getMinutes())}` : "—";
}
const phoneText = (p) => { const v = plain(p); return /^\d{10}$/.test(v) ? `+91${v}` : v; };
// A table cell. The label is shown beside the value on narrow screens.
function cell(label, ...content) {
  const td = el("td", "", ...content);
  td.dataset.label = label;
  return td;
}
function sortRows(rows, how) {
  const byName = (a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" });
  // Records with no stored date go last, whichever way dates are sorted.
  const byDate = (a, b) => (!a.date || !b.date ? Number(!a.date) - Number(!b.date) : a.date - b.date);
  const newest = (a, b) => (!a.date || !b.date ? Number(!a.date) - Number(!b.date) : b.date - a.date);
  const order = { "date-asc": byDate, "date-desc": newest, "name-asc": byName, "name-desc": (a, b) => byName(b, a) }[how] ?? newest;
  return [...rows].sort(order);
}
function showEmpty(id, rows, total, none, filtered) {
  const empty = document.getElementById(id);
  empty.textContent = total ? filtered : none;
  empty.style.display = rows.length ? "none" : "block";
}

// A small "⋯" menu for actions that should not sit on every row, such as Delete.
function rowMenu(name, items) {
  const button = el("button", "adm-menu-btn", "⋯");
  button.type = "button";
  button.setAttribute("aria-label", `More actions for ${name || "this student"}`);
  button.setAttribute("aria-haspopup", "menu");
  button.setAttribute("aria-expanded", "false");
  const menu = el("div", "adm-menu hidden");
  menu.setAttribute("role", "menu");
  for (const item of items) {
    const b = el("button", `adm-menu-item ${item.className ?? ""}`, item.text);
    b.type = "button";
    b.setAttribute("role", "menuitem");
    b.addEventListener("click", (e) => { e.stopPropagation(); closeRowMenus(); item.run(); });
    menu.append(b);
  }
  button.addEventListener("click", (e) => {
    e.stopPropagation();
    const opening = menu.classList.contains("hidden");
    closeRowMenus();
    if (opening) { menu.classList.remove("hidden"); button.setAttribute("aria-expanded", "true"); menu.firstChild?.focus(); }
  });
  const wrap = el("div", "adm-menu-wrap", button, menu);
  wrap.addEventListener("click", (e) => e.stopPropagation());
  return wrap;
}
function closeRowMenus() {
  document.querySelectorAll(".adm-menu").forEach((m) => m.classList.add("hidden"));
  document.querySelectorAll(".adm-menu-btn").forEach((b) => b.setAttribute("aria-expanded", "false"));
}

/* ── Registrations: approve, reject, delete (unchanged Firestore calls) ── */
async function decideRequest(button, id, status) {
  const label = button.textContent;
  button.disabled = true;
  button.textContent = status === "approved" ? "Approving…" : "Rejecting…";
  try {
    await fbDb.collection("sessionRequests").doc(id).update({ status });
  } catch (err) {
    console.error(status === "approved" ? "Approve error:" : "Reject error:", err);
    button.disabled = false;
    button.textContent = label;
  }
}
async function deleteRequest(req) {
  if (!confirm(`Delete this record for ${plain(req.name) || "this student"}? This cannot be undone.`)) return;
  try {
    await fbDb.collection("sessionRequests").doc(req.id).delete();
  } catch (err) {
    console.error("Delete error:", err);
    alert("The record could not be deleted. Please try again.");
  }
}
function decisionButtons(req) {
  const approve = el("button", "adm-req-approve", "✓ Approve");
  const reject = el("button", "adm-req-reject", "✕ Reject");
  approve.dataset.uid = reject.dataset.uid = req.id;
  approve.addEventListener("click", (e) => { e.stopPropagation(); decideRequest(e.currentTarget, req.id, "approved"); });
  reject.addEventListener("click", (e) => { e.stopPropagation(); decideRequest(e.currentTarget, req.id, "rejected"); });
  return [approve, reject];
}

// How a registration is shown. Display only: the stored status is never changed here.
// Students let in by "Allow all students" stay "pending" with autoAdmitted in Firestore;
// they are listed as approved, and an admin can still approve or reject them.
function historyState(r) {
  if (r.status === "approved") return { key: "approved", label: "Approved" };
  if (r.status === "rejected") return { key: "rejected", label: "Rejected" };
  if (r.status === "pending" && r.autoAdmitted === true) return { key: "approved", label: "Approved (Allow All)" };
  return { key: "pending", label: "Pending" };
}
// Every registration the listeners hold, once each.
function allRegistrations() {
  return [...new Map([..._pendingDocs, ..._approvedDocs, ..._rejectedDocs].map((r) => [r.id, r])).values()];
}
// Waiting for a decision. Students admitted by "Allow all students" are in the history instead.
function pendingRequests() {
  return _pendingDocs.filter((r) => historyState(r).key === "pending");
}

function renderHistoryTable() {
  const tbody = document.getElementById("admHistoryBody");
  if (!tbody) return;
  const all = allRegistrations().map((r) => ({ r, state: historyState(r), name: plain(r.name), date: timeOf(r.createdAt) }));
  const counts = { all: all.length, pending: 0, approved: 0, rejected: 0 };
  for (const row of all) counts[row.state.key]++;
  for (const [key, id] of [["all", "histCountAll"], ["pending", "histCountPending"], ["approved", "histCountApproved"], ["rejected", "histCountRejected"]]) document.getElementById(id).textContent = counts[key];
  for (const tab of document.querySelectorAll("[data-history-tab]")) {
    const on = tab.dataset.historyTab === _historyTab;
    tab.classList.toggle("active", on);
    tab.setAttribute("aria-selected", String(on));
  }
  const search = document.getElementById("admHistorySearch").value.toLowerCase().trim();
  const shown = sortRows(all.filter(({ r, state }) => (_historyTab === "all" || state.key === _historyTab)
    && (!search || [r.name, r.phone, phoneText(r.phone), r.email, r.city].map(plain).join(" ").toLowerCase().includes(search))),
    document.getElementById("admHistorySort").value);
  tbody.replaceChildren(...shown.map(({ r, state, name, date }) => {
    const actions = el("div", "adm-row-actions");
    if (r.status === "pending" && _accessSetting?.allowAll !== true) actions.append(...decisionButtons(r)); // as on the pending cards; none while "Allow all students" is on
    if (r.status === "approved" || r.status === "rejected") actions.append(rowMenu(name, [{ text: "Delete record", className: "adm-menu-item--danger", run: () => deleteRequest(r) }]));
    const tr = el("tr", "",
      cell("Registration Date", fullDate(date)), cell("Student Name", el("strong", "", name || "—")), cell("Age", plain(r.age) || "—"),
      cell("City / School", plain(r.city) || "—"), cell("Phone Number", phoneText(r.phone) || "—"), cell("Email", plain(r.email) || "—"),
      cell("Registration Status", el("span", `adm-status adm-status--${state.key}`, state.label)), cell("Actions", actions));
    tr.dataset.registration = r.id;
    return tr;
  }));
  showEmpty("admHistoryEmpty", shown, all.length, "No registrations yet.", "No registrations match this search.");
}

/* ── Generated reports: the two admissions folders ──
   Which folder a report is in comes from where it is stored, never from today's date:
     studentReports (saved by /api/report, from the launch of the 2027 cycle): 2027 Admissions.
       A record that names another admissionYear is kept there and flagged for review.
     completedSessions (saved by the previous version of the app): 2026 Admissions, when it
       has a valid completion date. Without one it is shown there but flagged for review.
   Folders are views over the stored records. Nothing is copied, moved or written. */
const ADMISSION_FOLDERS = {
  2026: { title: "2026 Admissions", about: "Reports saved by the previous version of CuriousAI, for the 2026 admissions cycle. Kept exactly as they were saved." },
  2027: { title: "2027 Admissions", about: "The current admissions cycle. Every report saved from the launch of the 2027 cycle appears here." },
};
const STREAM_FILTER = { science: ["PCM", "PCB"], commerce: ["COMMERCE"], arts: ["ARTS"] };
const streamKeyOf = (text, id) => {
  const known = Object.entries(STREAM_FILTER).find(([, ids]) => ids.includes(plain(id)));
  if (known) return known[0];
  const t = plain(text).toLowerCase();
  return t.includes("science") ? "science" : t.includes("commerce") ? "commerce" : t.includes("arts") || t.includes("humanities") ? "arts" : "none";
};

function reportRecords() {
  const current = [..._studentReports.entries()].map(([id, d]) => {
    const year = d.admissionYear === undefined || d.admissionYear === null ? 2027 : Number(d.admissionYear);
    return { id, source: "current", folder: "2027", name: plain(d.name), age: plain(d.age), city: plain(d.city), phone: phoneText(d.phone),
      stream: plain(d.stream), streamKey: streamKeyOf(d.stream, d.streamId), status: "ready",
      date: timeOf(d.updatedAt) ?? timeOf(d.createdAt),
      review: year === 2027 ? null : "This record names a different admissions year." };
  });
  const older = _adminSessions.map((s) => {
    const date = timeOf(s.completedAt);
    const stream = streamOf(s);
    return { id: s._docId, source: "older", folder: "2026", session: s, name: plain(s.name), age: plain(s.age), city: plain(s.city), phone: phoneText(s.phone),
      stream, streamKey: streamKeyOf(stream), status: stream ? "ready" : "incomplete", date,
      review: date ? null : "No completion date was recorded." };
  });
  return [...current, ...older];
}

function renderFolderTiles(containerId) {
  const box = document.getElementById(containerId);
  if (!box) return;
  const records = reportRecords();
  box.replaceChildren(...["2027", "2026"].map((year) => {
    const inFolder = records.filter((r) => r.folder === year);
    const ready = inFolder.filter((r) => r.status === "ready").length;
    const review = inFolder.filter((r) => r.review).length;
    const tile = el("button", "adm-folder-tile",
      el("span", "adm-folder-tile-icon", "📁"),
      el("span", "adm-folder-tile-text",
        el("span", "adm-folder-tile-title", ADMISSION_FOLDERS[year].title, ...(year === "2027" ? [el("span", "adm-folder-tile-tag", "Current")] : [])),
        el("span", "adm-folder-tile-count", `${ready} report${ready === 1 ? "" : "s"} ready`),
        ...(review ? [el("span", "adm-folder-tile-review", `${review} need${review === 1 ? "s" : ""} review`)] : [])),
      el("span", "adm-folder-tile-go", "→"));
    tile.type = "button";
    tile.dataset.folder = year;
    tile.addEventListener("click", () => showAdminView("folder", { folder: year }));
    return tile;
  }));
}

function renderFolderTable() {
  const year = _adminView.folder;
  const tbody = document.getElementById("admFolderBody");
  if (!tbody || !ADMISSION_FOLDERS[year]) return;
  document.getElementById("admFolderTitle").textContent = ADMISSION_FOLDERS[year].title;
  document.getElementById("admFolderSub").textContent = ADMISSION_FOLDERS[year].about;
  const all = reportRecords().filter((r) => r.folder === year);
  const flagged = all.filter((r) => r.review).length;
  const note = document.getElementById("admFolderReview");
  note.textContent = flagged ? `${flagged} record${flagged === 1 ? "" : "s"} in this folder need${flagged === 1 ? "s" : ""} review: the admissions year cannot be confirmed from what was stored. They are marked "Needs review".` : "";
  note.classList.toggle("hidden", !flagged);
  const search = document.getElementById("admFolderSearch").value.toLowerCase().trim();
  const stream = document.getElementById("admFolderStream").value;
  const status = document.getElementById("admFolderStatus").value;
  const shown = sortRows(all.filter((r) => (stream === "all" || r.streamKey === stream)
    && (status === "all" || (status === "review" ? !!r.review : r.status === status))
    && (!search || [r.name, r.city, r.phone].join(" ").toLowerCase().includes(search))),
    document.getElementById("admFolderSort").value);
  tbody.replaceChildren(...shown.map((r) => {
    const open = () => openReportRecord(r);
    const statusCell = cell("Report Status",
      el("span", `adm-status adm-status--${r.status}`, r.status === "ready" ? "Report ready" : "Incomplete"),
      ...(r.review ? [" ", el("span", "adm-status adm-status--review", "Needs review")] : []));
    if (r.review) statusCell.title = r.review;
    const action = el("div", "adm-row-actions");
    if (r.status === "ready") {
      const view = el("button", "adm-view-btn", "View Report");
      view.type = "button";
      view.addEventListener("click", (e) => { e.stopPropagation(); open(); });
      action.append(view);
    } else {
      action.append(el("span", "adm-muted", "Report not generated"));
    }
    if (r.source === "older") action.append(rowMenu(r.name, [{ text: "Delete record", className: "adm-menu-item--danger", run: () => deleteOlderSession(r) }]));
    const tr = el("tr", r.status === "ready" ? "is-openable" : "",
      cell("Date", fullDate(r.date)), cell("Student Name", el("strong", "", r.name || "—")), cell("Age", r.age || "—"),
      cell("City / School", r.city || "—"), cell("Phone Number", r.phone || "—"), cell("Recommended Stream", r.stream || "—"),
      statusCell, cell("Action", action));
    tr.dataset.record = r.id;
    if (r.status === "ready") {
      tr.tabIndex = 0;
      tr.setAttribute("aria-label", `Open the report for ${r.name || "this student"}`);
      tr.addEventListener("click", open);
      tr.addEventListener("keydown", (e) => { if (e.target === tr && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); open(); } });
    }
    return tr;
  }));
  showEmpty("admFolderEmpty", shown, all.length, "No reports in this folder yet.", "No reports match these filters.");
}

// A report row opens the report stored for exactly that record: by registration ID for the
// 2027 cycle, by its own document ID for older records.
function openReportRecord(record) {
  if (record.source === "current") {
    showAdminView("report", { folder: record.folder, registrationId: record.id });
    openRegistrationReport(record.id);
  } else {
    openStudentReport(record.session);
  }
}

// Older records only (completedSessions). Same Firestore call and confirmation as before.
async function deleteOlderSession(record) {
  if (!confirm(`Permanently delete ${record.name || "this student"}'s session? This cannot be undone.`)) return;
  try {
    await fbDb.collection("completedSessions").doc(record.id).delete();
  } catch (err) {
    console.error("Delete session error:", err);
    alert("The record could not be deleted. Please try again.");
  }
}

function listenStudentReports() {
  if (fbReportsUnsubscribe) { fbReportsUnsubscribe(); fbReportsUnsubscribe = null; }
  fbReportsUnsubscribe = fbDb.collection("studentReports")
    .orderBy("updatedAt", "desc")
    .onSnapshot((snapshot) => {
      _studentReports = new Map(snapshot.docs.map((d) => [d.id, d.data()]));
      if (_reportProblems.reports) { _reportProblems.reports = null; renderReportProblems(); }
      renderAdminView();
    }, (err) => {
      console.error("Student reports listener error:", err?.code ?? "unknown");
      _reportProblems.reports = readProblem(err, "Saved reports (2027 Admissions)", "studentReports");
      renderReportProblems();
    });
}

function shortDate(timestamp) {
  return typeof timestamp?.toDate === "function"
    ? timestamp.toDate().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";
}

// Firestore timestamp to Date. Missing or malformed values count as "now".
function dateOf(timestamp) {
  return typeof timestamp?.toDate === "function" ? timestamp.toDate() : new Date();
}

function requestDetails(req, className) {
  return el("div", className,
    el("span", "adm-req-detail", `📱 +91${plain(req.phone) || "—"}`), " ",
    el("span", "adm-req-detail", `✉️ ${plain(req.email) || "—"}`));
}

function requestInfo(req) {
  return el("div", "adm-req-info",
    el("div", "adm-req-name", plain(req.name) || "—"),
    el("div", "adm-req-meta", `${plain(req.city) || "—"} · Age ${plain(req.age) || "—"}`,
      // Admitted while "Allow all students" was on. Still pending: an admin can approve or reject.
      ...(req.autoAdmitted === true && req.status === "pending" ? [el("span", "adm-req-auto", "Admitted automatically")] : [])));
}

/* ═══ "ALLOW ALL STUDENTS" (settings/access) ══════════════
   One global switch, stored in Firestore so it survives restarts and deployments and takes
   effect without one. Only allowlisted admins can change it: firestore.rules checks that, and
   that each change records who made it, when, and the next version number. A change is saved in
   a transaction, so two admins saving at once cannot overwrite each other unseen.
   Turning it on admits students who verify their phone from then on. It never changes an
   existing request: students already waiting still need an admin's decision.
═══════════════════════════════════════════════════════════ */
let fbAccessUnsubscribe = null;
let _accessSetting = null; // { allowAll, version } as last read from Firestore

function showAccessSetting(message) {
  const toggle = document.getElementById("allowAllToggle");
  const state = document.getElementById("allowAllState");
  if (!toggle || !state) return;
  toggle.checked = _accessSetting?.allowAll === true;
  toggle.disabled = !_accessSetting || !_adminUid;
  state.textContent = message ?? (!_accessSetting ? "Loading…"
    : _accessSetting.allowAll ? "On: new students enter without approval."
    : "Off: each new student waits for your approval.");
}

function listenAccessSetting() {
  if (fbAccessUnsubscribe) { fbAccessUnsubscribe(); fbAccessUnsubscribe = null; }
  _accessSetting = null;
  showAccessSetting();
  fbAccessUnsubscribe = fbDb.collection("settings").doc("access").onSnapshot((snap) => {
    const data = snap.exists ? snap.data() : {};
    _accessSetting = { allowAll: data.allowAll === true, version: Number.isInteger(data.version) ? data.version : 0 };
    showAccessSetting();
    if (_adminView.name === "history") renderHistoryTable();
  }, (err) => {
    console.error("Access setting error:", err?.code ?? "unknown");
    _accessSetting = null;
    showAccessSetting("Could not load this setting. New students will wait for approval.");
    if (_adminView.name === "history") renderHistoryTable();
  });
}

async function saveAccessSetting(allowAll) {
  const ref = fbDb.collection("settings").doc("access");
  await fbDb.runTransaction(async (t) => {
    const current = await t.get(ref);
    const version = current.exists && Number.isInteger(current.data().version) ? current.data().version : 0;
    t.set(ref, { allowAll, updatedAt: firebase.firestore.FieldValue.serverTimestamp(), updatedBy: _adminUid, version: version + 1 });
  });
}

async function changeAccessSetting(toggle) {
  const want = toggle.checked;
  const sure = confirm(want
    ? "Turn on \"Allow all students\"?\n\nStudents who verify their phone from now on will enter straight away, without your approval. Students already waiting still need your decision."
    : "Turn off \"Allow all students\"?\n\nNew students will wait for your approval again. Students already admitted keep their access unless you reject them.");
  if (!sure || !_adminUid) { showAccessSetting(); return; }
  toggle.disabled = true;
  document.getElementById("allowAllState").textContent = "Saving…";
  try {
    await saveAccessSetting(want);
  } catch (err) {
    console.error("Access setting save error:", err?.code ?? "unknown");
    showAccessSetting("Could not save the change. Nothing was changed.");
    return;
  }
  showAccessSetting();
}

function listenPendingRequests() {
  if (fbPendingUnsubscribe) { fbPendingUnsubscribe(); fbPendingUnsubscribe = null; }

  fbPendingUnsubscribe = fbDb.collection("sessionRequests")
    .where("status", "==", "pending")
    .orderBy("createdAt", "desc")
    .onSnapshot((snapshot) => {
      _pendingDocs = snapshot.docs.map(d => ({ ...d.data(), id: d.id }));
      renderPendingCards(pendingRequests());
      renderAdminView();
    }, (err) => {
      console.error("Pending requests listener error:", err);
    });
}

function listenSessionHistory() {
  if (fbApprovedUnsubscribe) { fbApprovedUnsubscribe(); fbApprovedUnsubscribe = null; }
  if (fbRejectedUnsubscribe) { fbRejectedUnsubscribe(); fbRejectedUnsubscribe = null; }

  fbApprovedUnsubscribe = fbDb.collection("sessionRequests")
    .where("status", "==", "approved")
    .orderBy("createdAt", "desc")
    .onSnapshot(snap => {
      _approvedDocs = snap.docs.map(d => ({ ...d.data(), id: d.id }));
      updateHistoryCounts();
      renderAdminView();
    }, err => { console.error("Approved listener error:", err); });

  fbRejectedUnsubscribe = fbDb.collection("sessionRequests")
    .where("status", "==", "rejected")
    .orderBy("createdAt", "desc")
    .onSnapshot(snap => {
      _rejectedDocs = snap.docs.map(d => ({ ...d.data(), id: d.id }));
      updateHistoryCounts();
      renderAdminView();
    }, err => { console.error("Rejected listener error:", err); });
}

function updateHistoryCounts() {
  const approvedEl = document.getElementById("admApprovedCount");
  const rejectedEl = document.getElementById("admRejectedCount");
  if (approvedEl) approvedEl.textContent = _approvedDocs.length;
  if (rejectedEl) rejectedEl.textContent = _rejectedDocs.length;
}

function renderPendingCards(requests) {
  const grid      = document.getElementById("pendingRequestsGrid");
  const emptyEl   = document.getElementById("pendingEmpty");
  const badgeEl   = document.getElementById("pendingBadge");

  badgeEl.textContent = requests.length;
  badgeEl.style.display = requests.length > 0 ? "inline-flex" : "none";

  grid.querySelectorAll(".adm-req-card").forEach(c => c.remove());

  if (requests.length === 0) {
    emptyEl.style.display = "flex";
    return;
  }
  emptyEl.style.display = "none";

  requests.forEach((req, idx) => {
    const registered = timeOf(req.createdAt);
    const minutesAgo = registered ? Math.floor((Date.now() - registered.getTime()) / 60000) : null;
    const timeAgo = minutesAgo === null ? "" : minutesAgo < 1 ? "just now"
      : minutesAgo < 60 ? `${minutesAgo} minute${minutesAgo!==1?"s":""} ago`
      : minutesAgo < 1440 ? `${Math.floor(minutesAgo/60)} hour${Math.floor(minutesAgo/60)!==1?"s":""} ago`
      : `${Math.floor(minutesAgo/1440)} day${Math.floor(minutesAgo/1440)!==1?"s":""} ago`;

    const card = el("div", "adm-req-card",
      el("div", "adm-req-header",
        el("div", "adm-req-avatar", initialsOf(req.name)),
        requestInfo(req),
        el("div", "adm-req-time", timeAgo)),
      requestDetails(req, "adm-req-details"),
      el("div", "adm-req-registered", `Registered ${fullDate(registered)}`),
      el("div", "adm-req-actions", ...decisionButtons(req).flatMap((b, i) => (i ? [" ", b] : [b]))));
    card.style.animationDelay = `${idx * 0.05}s`;
    grid.appendChild(card);
  });
}

// Opens the report saved for exactly this registration ID, read again so it is the latest.
async function openRegistrationReport(registrationId) {
  const viewer = document.getElementById("admReportViewer");
  const body = document.getElementById("admViewerBody");
  const status = document.getElementById("admViewerStatus");
  const pdf = document.getElementById("admViewerPdf");
  _viewerReport = null;
  pdf.disabled = true;
  status.textContent = "";
  document.getElementById("admViewerName").textContent = "Loading report…";
  document.getElementById("admViewerMeta").textContent = "";
  body.replaceChildren();
  viewer.dataset.registration = registrationId;
  const problem = (message) => { if (viewer.dataset.registration === registrationId) { document.getElementById("admViewerName").textContent = "Report not available"; status.textContent = message; } };
  let data;
  try {
    interviewEngine = interviewEngine || await loadInterviewEngine();
    const snap = await fbDb.collection("studentReports").doc(registrationId).get();
    if (viewer.dataset.registration !== registrationId) return; // another report was opened meanwhile
    if (!snap.exists) return problem("No report has been saved for this registration.");
    data = snap.data();
  } catch (err) {
    console.error("Report load error:", err?.code ?? "unknown");
    return problem("The report could not be loaded. Check your connection and try again.");
  }
  if (plain(data.registrationId) !== registrationId) return problem("This record does not match the registration, so it is not shown.");
  try {
    const report = JSON.parse(String(data.report ?? ""));
    body.replaceChildren(...reportNodes(report));
    _viewerReport = report;
    loadReportCovers().catch(() => {}); // ready before the admin taps Download
  } catch (err) {
    body.replaceChildren();
    return problem("This report was saved in a form this page cannot show.");
  }
  document.getElementById("admViewerName").textContent = plain(data.name) || "—";
  document.getElementById("admViewerMeta").textContent = [
    plain(data.age) && `Age ${plain(data.age)}`, plain(data.city), plain(data.phone), plain(data.email),
    `Registered ${shortDate(data.registrationCreatedAt)}`, `Report saved ${shortDate(data.updatedAt ?? data.createdAt)}`,
    `Registration ${registrationId}`,
  ].filter(Boolean).join(" · ");
  pdf.disabled = false;
}

// Empties the report view when another view is shown, so no report stays on the page.
function clearReportViewer() {
  const viewer = document.getElementById("admReportViewer");
  if (!viewer) return;
  delete viewer.dataset.registration;
  document.getElementById("admViewerBody").replaceChildren();
  _viewerReport = null;
}

// The same four-page PDF the student downloads, made on this computer from the saved report.
async function downloadViewerReport() {
  const status = document.getElementById("admViewerStatus");
  const report = _viewerReport;
  if (!report) return;
  try {
    const bytes = await brandedReportPdf(report);
    if (_viewerReport !== report) return; // another report was opened meanwhile
    saveReportFile(bytes);
    status.textContent = "PDF ready.";
  } catch (err) {
    console.error("Admin PDF failed:", err?.code ?? err?.message ?? "unknown");
    status.textContent = coverProblem(err)
      ? "The PDF could not be made: its cover pages could not be loaded. Check your connection and try again."
      : "The PDF could not be made from this report.";
  }
}

/* ═══ ADMIN: REPORT SAVING AND LOADING PROBLEMS ═══════════
   A student never sees a failed save, and an unreadable collection looks like an empty folder,
   so problems are shown here, on every admin view: whether the server can store reports (asked
   of /api/report, admins only), and whether the saved reports could be read.
═══════════════════════════════════════════════════════════ */
let _reportProblems = { storage: null, reports: null, older: null };

function readProblem(err, what, collection) {
  return err?.code === "permission-denied"
    ? `${what} could not be loaded: access was refused. Check that the latest firestore.rules, which allow admins to read ${collection}, are published.`
    : `${what} could not be loaded. Check your connection and press Refresh.`;
}

function renderReportProblems() {
  const box = document.getElementById("admAlerts");
  if (!box) return;
  box.replaceChildren(...Object.values(_reportProblems).filter(Boolean).map((text) => el("p", "adm-alert", text)));
}

const STORAGE_REASONS = {
  missing: "FIREBASE_SERVICE_ACCOUNT is not set in Vercel",
  invalid: "FIREBASE_SERVICE_ACCOUNT in Vercel is not a valid service account key",
  wrong_project: "FIREBASE_SERVICE_ACCOUNT in Vercel is a key for a different Firebase project",
  "key unreadable": "the private key in FIREBASE_SERVICE_ACCOUNT could not be read",
  "token 400": "Google refused the service account key",
  "token 401": "Google refused the service account key",
  "firestore 403": "the service account is not allowed to write to Firestore (it needs the Cloud Datastore User role)",
  "firestore 404": "the Firestore database was not found for this project",
  timeout: "Google did not answer in time",
  network: "the server could not reach Google",
};

async function checkReportStorage() {
  const uid = _adminUid;
  let problem = null;
  try {
    const token = await fbAuth.currentUser?.getIdToken?.();
    const response = await fetch("/api/report", { method: "GET", headers: token ? { Authorization: `Bearer ${token}` } : {} });
    const reply = await response.json().catch(() => ({}));
    const reason = STORAGE_REASONS[reply?.reason] ?? (typeof reply?.reason === "string" ? reply.reason : "unknown reason");
    problem = response.status === 404 ? "New reports are not being saved: the report service (/api/report) was not found on the server. Check the deployment."
      : !response.ok ? `Could not check whether reports are being saved (HTTP ${response.status}). Press Refresh to try again.`
      : reply?.storage === "ready" ? null
      : reply?.storage === "not_configured" ? `New reports are not being saved: report storage is not set up on the server (${reason}). See FIRESTORE_MIGRATION.md section 9.`
      : `New reports may not be saving: the server could not store them (${reason}).`;
  } catch {
    problem = "Could not check whether reports are being saved: the server could not be reached. Press Refresh to try again.";
  }
  if (uid !== _adminUid) return; // signed out or switched account meanwhile
  _reportProblems.storage = problem;
  renderReportProblems();
}

function renderAdminDashboard() {
  if (!_adminUid || fbAuth.currentUser?.uid !== _adminUid) { closeAdminDashboard(); return; }
  checkReportStorage();
  listenAccessSetting();
  listenPendingRequests();
  listenSessionHistory();
  listenCompletedSessions();
  listenStudentReports();
}

// Records saved by the previous version of the app (the 2026 Admissions folder). Read without
// ordering, so a record with no completion date still appears (flagged), instead of being
// left out by Firestore. The header statistics count exactly what they counted before: the
// records that have a completion date.
function listenCompletedSessions() {
  if (fbCompletedUnsubscribe) { fbCompletedUnsubscribe(); fbCompletedUnsubscribe = null; }

  fbCompletedUnsubscribe = fbDb.collection("completedSessions")
    .onSnapshot((snapshot) => {
      _adminSessions = snapshot.docs.map(d => {
        const data = d.data();
        return {
          ...data,
          _docId: d.id,
          _counted: "completedAt" in data,
          date: dateOf(data.completedAt).toISOString(),
        };
      }).sort((a, b) => (timeOf(b.completedAt)?.getTime() ?? -Infinity) - (timeOf(a.completedAt)?.getTime() ?? -Infinity));

      if (_reportProblems.older) { _reportProblems.older = null; renderReportProblems(); }
      const counted = _adminSessions.filter(s => s._counted);
      document.getElementById("admTotalCount").textContent    = counted.length;
      document.getElementById("admCompleteCount").textContent = counted.filter(streamOf).length;
      document.getElementById("admSciCount").textContent      = counted.filter(s => streamOf(s).toLowerCase().includes("science")).length;

      renderAdminView();
    }, (err) => {
      console.error("Completed sessions listener error:", err?.code ?? "unknown");
      _reportProblems.older = readProblem(err, "Older reports (2026 Admissions)", "completedSessions");
      renderReportProblems();
    });
}

function openStudentReport(session) {
  // Stored records can hold anything, so make every value the type the report expects.
  const report = JSON.parse(JSON.stringify(session.reportData || {}));
  const scores = session.scores || {};
  S.name       = plain(session.name);
  S.age        = plain(session.age);
  S.phone      = plain(session.phone);
  S.email      = plain(session.email);
  S.city       = plain(session.city);
  S.scores     = Object.fromEntries(Object.keys(CAT_LABEL).map(k => [k, percent(scores[k])]));
  S.pool       = (Array.isArray(session.pool) ? session.pool : [])
    .map(p => ({ e: plain(p?.e), t: plain(p?.t), d: plain(p?.d), s: plain(p?.s) }));
  S.ranked     = (Array.isArray(session.ranked) ? session.ranked : []).filter(i => Number.isInteger(i) && S.pool[i]);
  S.reportData = {
    ...report,
    streamRecommendation: plain(report.streamRecommendation),
    subjectCombo:         plain(report.subjectCombo),
    interestProfile:      plain(report.interestProfile),
    detailedGuidance:     plain(report.detailedGuidance),
    strengthsIdentified:  (Array.isArray(report.strengthsIdentified) ? report.strengthsIdentified : []).map(plain),
  };

  document.getElementById("adminDashboard").classList.add("hidden");
  const dash = document.getElementById("dashboard");
  dash.classList.remove("hidden");
  dash.style.opacity = "0"; dash.style.transition = "opacity 0.35s";
  requestAnimationFrame(() => { dash.style.opacity = "1"; });

  document.getElementById("dsStudentName").textContent = S.name + (S.city ? ` · ${S.city}` : "");
  document.getElementById("dashLoading").style.display = "none";
  renderDashboard(S.reportData);

  // Admin view: Back to its folder, Refresh and Logout; no New Session.
  const btnBackAdmin = document.getElementById("btnBackAdmin");
  const btnRestart   = document.getElementById("btnRestart");
  const legacyAdmin  = ["btnLegacyRefresh", "btnLegacyLogout"].map(id => document.getElementById(id));
  if (btnBackAdmin) { btnBackAdmin.classList.remove("hidden"); btnBackAdmin.textContent = "← 2026 Admissions"; }
  if (btnRestart)   btnRestart.classList.add("hidden");
  legacyAdmin.forEach(b => b?.classList.remove("hidden"));
  _adminView = { name: "folder", folder: "2026", registrationId: null };

  const leave = () => {
    dash.classList.add("hidden");
    btnBackAdmin.classList.add("hidden");
    btnBackAdmin.textContent = "← Admin Dashboard";
    legacyAdmin.forEach(b => b?.classList.add("hidden"));
    if (btnRestart) btnRestart.classList.remove("hidden");
  };
  if (btnBackAdmin) {
    btnBackAdmin.onclick = () => {
      leave();
      openAdminDashboard({ name: "folder", folder: "2026" }).catch((err) => {
        console.error("Admin check failed:", err);
        closeAdminDashboard();
      });
    };
  }
  // Reads this one record again and redraws it. Gone: back to the folder.
  if (legacyAdmin[0]) legacyAdmin[0].onclick = async () => {
    try {
      const snap = await fbDb.collection("completedSessions").doc(session._docId).get();
      if (snap.exists) openStudentReport({ ...snap.data(), _docId: session._docId });
      else btnBackAdmin.onclick();
    } catch (err) {
      console.error("Refresh failed:", err?.code ?? "unknown");
    }
  };
  if (legacyAdmin[1]) legacyAdmin[1].onclick = () => { leave(); document.getElementById("btnAdminLogout").click(); };
}