import React, { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import aetherChatLogo from './assets/AetherChat.svg';
import AuthScreen from './components/AuthScreen.jsx';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Button,
} from '@mui/material';
import {
  MessageSquare, Plus, Trash2, Settings, Send, Sparkles,
  User, Bot, Check, Copy, X, AlertTriangle, Compass,
  Terminal, ShieldAlert, Cpu, Mic, MicOff, Volume2, VolumeX,
  Layers, Download, FileText, FileJson, UserCheck, Paperclip, Image,
  Search, PanelLeftClose, PanelLeftOpen, LogOut, LogIn, Lock
} from 'lucide-react';

const API_BASE = (import.meta.env.VITE_API_BASE || 'http://127.0.0.1:8000/api').replace(/\/+$/, '');
const AUTH_TOKEN_KEY = 'aetherchat_token';

const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024; // 15 MB
const ACCEPTED_FILE_EXTENSIONS =
  'image/*,.pdf,.txt,.md,.csv,.json,.xml,.html,.css,.js,.jsx,.ts,.tsx,.py,.java,.c,.cpp,.go,.rs,.sql,.yaml,.yml,.log,.sh';

const EXTENSION_MIME_MAP = {
  pdf: 'application/pdf',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  json: 'application/json',
  xml: 'application/xml',
  html: 'text/html',
  css: 'text/css',
  js: 'application/javascript',
  jsx: 'text/plain',
  ts: 'text/plain',
  tsx: 'text/plain',
  py: 'text/plain',
  java: 'text/plain',
  c: 'text/plain',
  cpp: 'text/plain',
  go: 'text/plain',
  rs: 'text/plain',
  sql: 'text/plain',
  yaml: 'text/plain',
  yml: 'text/plain',
  log: 'text/plain',
  sh: 'text/plain',
};

const TEXT_MIME_SET = new Set([
  'application/json',
  'application/xml',
  'application/javascript',
  'application/x-javascript',
  'application/x-sh',
  'application/sql',
  'application/x-yaml',
]);

const resolveAttachmentMimeType = (file) => {
  const rawMime = (file?.type || '').toLowerCase();
  if (rawMime) return rawMime;
  const ext = (file?.name || '').split('.').pop()?.toLowerCase();
  return EXTENSION_MIME_MAP[ext] || '';
};

const isSupportedAttachmentMime = (mimeType) =>
  mimeType.startsWith('image/') ||
  mimeType === 'application/pdf' ||
  mimeType.startsWith('text/') ||
  TEXT_MIME_SET.has(mimeType);

const embedFileNameInDataUrl = (dataUrl, mimeType, fileName) => {
  const base64Marker = ';base64,';
  const idx = dataUrl.indexOf(base64Marker);
  if (idx === -1) return dataUrl;
  const safeMime = mimeType || 'application/octet-stream';
  const encodedName = encodeURIComponent(fileName);
  return `data:${safeMime};name=${encodedName}${dataUrl.slice(idx)}`;
};

const parseAttachmentData = (rawDataUrl) => {
  if (!rawDataUrl || typeof rawDataUrl !== 'string') return null;
  const commaIdx = rawDataUrl.indexOf(',');
  const header = commaIdx !== -1 ? rawDataUrl.slice(0, commaIdx) : '';
  const mimeMatch = /^data:([^;,]+)/i.exec(header);
  const mimeType = (mimeMatch ? mimeMatch[1] : 'application/octet-stream').toLowerCase();
  const nameMatch = /;name=([^;]+)/i.exec(header);
  let fileName = nameMatch ? decodeURIComponent(nameMatch[1]) : '';
  if (!fileName) {
    fileName = mimeType === 'application/pdf' ? 'Attached PDF' : 'Attached File';
  }
  return {
    src: rawDataUrl,
    mimeType,
    fileName,
    isImage: mimeType.startsWith('image/'),
    isPdf: mimeType === 'application/pdf',
  };
};

const MODEL_OPTIONS = [
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (⚡ Fast)' },
  { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash (🚀 Balanced)' },
  { id: 'gemini-flash-latest', label: 'Gemini Flash Latest (✨ Auto)' }
];

const PERSONA_PRESETS = [
  {
    id: 'general',
    title: 'General Assistant',
    desc: 'Helpful, balanced AI for everyday tasks.',
    instruction: '',
    icon: <Bot size={16} />
  },
  {
    id: 'architect',
    title: 'Software Architect',
    desc: 'Provides production-ready, modular code & edge cases.',
    instruction: 'You are a Principal Software Architect. Provide modular, production-ready code with edge case considerations, security best practices, and performance tips.',
    icon: <Terminal size={16} />
  },
  {
    id: 'tutor',
    title: 'Socratic Tutor',
    desc: 'Guides learning by asking step-by-step questions.',
    instruction: 'You are a patient Socratic Tutor. Do not give direct answers immediately; guide the user by asking step-by-step conceptual questions.',
    icon: <Cpu size={16} />
  },
  {
    id: 'designer',
    title: 'UI/UX Designer',
    desc: 'Critiques designs & recommends modern CSS aesthetics.',
    instruction: 'You are a Lead UI/UX Designer. Provide modern design feedback, color palette recommendations, and clean glassmorphic CSS snippets.',
    icon: <Sparkles size={16} />
  },
  {
    id: 'copywriter',
    title: 'Creative Copywriter',
    desc: 'Crafts persuasive copy and refines writing tone.',
    instruction: 'You are an expert Copywriter and Editor. Help refine writing tone, fix grammar, and craft engaging headlines.',
    icon: <Compass size={16} />
  }
];

const STARTER_PROMPTS = [
  {
    icon: <Sparkles className="starter-icon" size={20} />,
    title: "Quantum Computing",
    desc: "Explain quantum computing in simple, easy-to-understand terms.",
    prompt: "Explain quantum computing in simple terms. Use analogies a high-schooler would understand."
  },
  {
    icon: <Terminal className="starter-icon" size={20} />,
    title: "Write a script",
    desc: "Create a Python script to scrape website headers.",
    prompt: "Write a clean Python script using requests and BeautifulSoup to scrape headers from a webpage. Add comments explaining the code."
  },
  {
    icon: <Compass className="starter-icon" size={20} />,
    title: "Creative Writing",
    desc: "Draft a sci-fi short story plot about time travel.",
    prompt: "Draft a short outline for a sci-fi short story where a watchmaker accidentally invents local time-travel."
  },
  {
    icon: <Cpu className="starter-icon" size={20} />,
    title: "Code Review",
    desc: "Explain Big O time and space complexity.",
    prompt: "Explain Big O notation and list the time complexities of common sorting algorithms (Bubble Sort, Merge Sort, Quick Sort)."
  }
];

export default function App() {
  // Authentication state
  const [authToken, setAuthToken] = useState(() => (
    typeof window !== 'undefined' ? (window.localStorage.getItem(AUTH_TOKEN_KEY) || '') : ''
  ));
  const [currentUser, setCurrentUser] = useState(null);
  const [isAuthChecking, setIsAuthChecking] = useState(() => (
    typeof window !== 'undefined' ? Boolean(window.localStorage.getItem(AUTH_TOKEN_KEY)) : false
  ));
  const [isGuest, setIsGuest] = useState(false);
  const [authNotice, setAuthNotice] = useState('');
  const [sessionExpired, setSessionExpired] = useState(false);

  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);

  // Search Filter state
  const [searchQuery, setSearchQuery] = useState('');

  // Model Selection state
  const [selectedModel, setSelectedModel] = useState('gemini-3.5-flash-lite');

  // Image Attachment & Drag-and-Drop state
  const [attachedImage, setAttachedImage] = useState(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const fileInputRef = useRef(null);
  const dragCounterRef = useRef(0);

  // Image Lightbox Modal state
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);
  const [selectedImageSrc, setSelectedImageSrc] = useState(null);

  // Logout Confirmation Modal state
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

  // Settings & Prompt states
  const [systemInstruction, setSystemInstruction] = useState('');
  const [tempSystemInstruction, setTempSystemInstruction] = useState('');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Export Menu state
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);

  // Sidebar Drawer / Collapse state (open by default on desktop, closed on mobile/tablet)
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => (
    typeof window !== 'undefined' ? window.innerWidth > 900 : true
  ));

  const closeSidebarOnMobile = () => {
    if (typeof window !== 'undefined' && window.innerWidth <= 900) {
      setIsSidebarOpen(false);
    }
  };

  // Voice Input (Speech-to-Text) & Read Aloud (Text-to-Speech) states
  const [isListening, setIsListening] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState(null);
  const [availableVoices, setAvailableVoices] = useState([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState('');
  const recognitionRef = useRef(null);

  // UI notifications
  const [errorMsg, setErrorMsg] = useState(null);
  const [apiConfigured, setApiConfigured] = useState(true);
  const [copiedCodeId, setCopiedCodeId] = useState(null);
  const [copiedMsgId, setCopiedMsgId] = useState(null);
  const copyMsgTimeoutRef = useRef(null);

  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);
  const skipFetchSessionRef = useRef(null);
  const isSubmittingRef = useRef(false);

  // Initialize Web Speech API for Speech Recognition
  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onresult = (event) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        setInputText(transcript);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.onerror = (event) => {
        console.error("Speech recognition error:", event.error);
        setIsListening(false);
      };

      recognitionRef.current = recognition;
    }
  }, []);

  // Load available SpeechSynthesis voices and pick a clear natural default
  useEffect(() => {
    if (!('speechSynthesis' in window)) return;

    const voicePriorityScore = (voice) => {
      const name = voice.name || '';
      if (/natural|neural/i.test(name)) return 4;
      if (/google/i.test(name)) return 3;
      if (/aria|jenny|sonia|libby|samantha|zira|daniel|karen/i.test(name)) return 2;
      return 1;
    };

    const loadVoices = () => {
      const allVoices = window.speechSynthesis.getVoices();
      if (!allVoices.length) return;

      const englishVoices = allVoices.filter(v => /^en/i.test(v.lang));
      const pool = englishVoices.length > 0 ? englishVoices : allVoices;
      const sorted = [...pool].sort((a, b) => voicePriorityScore(b) - voicePriorityScore(a));

      setAvailableVoices(sorted);
      setSelectedVoiceURI(prev => (
        prev && sorted.some(v => v.voiceURI === prev) ? prev : (sorted[0]?.voiceURI || '')
      ));
    };

    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    };
  }, []);

  const toggleListening = () => {
    if (!recognitionRef.current) {
      setErrorMsg("Voice input is not supported in this browser. Please use Chrome, Edge, or Brave.");
      return;
    }
    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      setIsListening(true);
      try {
        recognitionRef.current.start();
      } catch (e) {
        console.error(e);
      }
    }
  };

  const handleSpeak = (msgId, text) => {
    if (!('speechSynthesis' in window)) {
      setErrorMsg("Text-to-speech is not supported in your browser.");
      return;
    }

    if (speakingMsgId === msgId) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
      return;
    }

    window.speechSynthesis.cancel();

    const cleanText = text
      .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
      .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
      .replace(/\$([^$\n]+)\$/g, '$1')
      .replace(/\\times/g, ' times ')
      .replace(/\\log/g, ' log ')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/^\s*[-*+]\s+/gm, '')
      .replace(/[*_~>|\\]/g, '')
      .replace(/([^.!?:;\n])\n+/g, '$1. ')
      .replace(/\n+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();

    if (!cleanText) return;

    const utterance = new SpeechSynthesisUtterance(cleanText);
    const chosenVoice = availableVoices.find(v => v.voiceURI === selectedVoiceURI);
    if (chosenVoice) {
      utterance.voice = chosenVoice;
      utterance.lang = chosenVoice.lang;
    } else {
      utterance.lang = 'en-US';
    }
    utterance.rate = 0.88;
    utterance.pitch = 1.04;
    utterance.volume = 1.0;

    utterance.onend = () => setSpeakingMsgId(null);
    utterance.onerror = () => setSpeakingMsgId(null);

    setSpeakingMsgId(msgId);
    window.speechSynthesis.speak(utterance);
  };

  const handleImageClick = (src) => {
    setSelectedImageSrc(src);
    setIsImageModalOpen(true);
  };

  // Close image modal on Escape key (MUI Dialog handles its own Escape/backdrop close)
  useEffect(() => {
    if (!isImageModalOpen) return;
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setIsImageModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isImageModalOpen]);

  // Shared Attachment Processor (file picker & drag-and-drop)
  const processImageFile = (file) => {
    if (!file) return;

    if (isGuest) {
      setErrorMsg("Please sign in to upload attachments.");
      return;
    }

    const mimeType = resolveAttachmentMimeType(file);
    if (!isSupportedAttachmentMime(mimeType)) {
      setErrorMsg("Unsupported file type. Attach an image, PDF, or text/code file (.txt, .md, .csv, .json, .py, .js, etc.).");
      return;
    }

    if (file.size > MAX_ATTACHMENT_BYTES) {
      setErrorMsg("File is too large (max 15 MB). Please choose a smaller file.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const isImage = mimeType.startsWith('image/');
      const dataUrl = isImage
        ? reader.result
        : embedFileNameInDataUrl(reader.result, mimeType, file.name);

      setAttachedImage({
        file: file,
        preview: dataUrl,
        mime_type: mimeType,
        data: dataUrl,
        isImage,
      });
    };
    reader.readAsDataURL(file);
  };

  // Image Selection Handler
  const handleImageSelect = (e) => {
    processImageFile(e.target.files[0]);
  };

  const hasDraggedFiles = (e) => Array.from(e.dataTransfer?.types || []).includes('Files');

  const handleDragEnter = (e) => {
    if (!hasDraggedFiles(e)) return;
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current += 1;
    setIsDraggingFile(true);
  };

  const handleDragOver = (e) => {
    if (!hasDraggedFiles(e)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  const handleDragLeave = (e) => {
    if (!hasDraggedFiles(e)) return;
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) {
      setIsDraggingFile(false);
    }
  };

  const handleDrop = (e) => {
    if (!hasDraggedFiles(e)) return;
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDraggingFile(false);

    if (isGuest) {
      setErrorMsg("Please sign in to upload attachments.");
      return;
    }

    const file = e.dataTransfer?.files?.[0];
    if (file) {
      processImageFile(file);
    }
  };

  const handleRemoveImage = () => {
    setAttachedImage(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Export handlers
  const exportAsMarkdown = () => {
    if (messages.length === 0) return;
    const sessionTitle = sessions.find(s => s.id === activeSessionId)?.title || "Conversation";

    let mdContent = `# Chat Export: ${sessionTitle}\n`;
    mdContent += `*Exported on ${new Date().toLocaleString()}*\n\n---\n\n`;

    messages.forEach((msg) => {
      const roleLabel = msg.role === 'user' ? '👤 User' : '🤖 AetherChat';
      mdContent += `### ${roleLabel}\n${msg.content}\n\n`;
    });

    const blob = new Blob([mdContent], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${sessionTitle.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_export.md`;
    link.click();
    URL.revokeObjectURL(url);
    setIsExportMenuOpen(false);
  };

  const exportAsJSON = () => {
    if (messages.length === 0) return;
    const sessionTitle = sessions.find(s => s.id === activeSessionId)?.title || "Conversation";
    const exportData = {
      title: sessionTitle,
      sessionId: activeSessionId,
      exportedAt: new Date().toISOString(),
      messages: messages.map(m => ({ role: m.role, content: m.content, createdAt: m.created_at }))
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${sessionTitle.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_export.json`;
    link.click();
    URL.revokeObjectURL(url);
    setIsExportMenuOpen(false);
  };

  const copyFullTranscript = () => {
    if (messages.length === 0) return;
    let transcript = messages.map(m => `${m.role === 'user' ? 'User' : 'AetherChat'}: ${m.content}`).join('\n\n');
    navigator.clipboard.writeText(transcript);
    setIsExportMenuOpen(false);
    setErrorMsg("Full conversation transcript copied to clipboard!");
  };

  // Check API health on load
  useEffect(() => {
    fetch(`${API_BASE}/health`)
      .then(res => res.json())
      .then(data => {
        setApiConfigured(data.api_key_configured);
        if (!data.api_key_configured) {
          setErrorMsg("Gemini API key is not configured. Please create backend/.env and add GEMINI_API_KEY.");
        }
      })
      .catch(() => {
        setErrorMsg(`Cannot connect to backend server at ${API_BASE}. Make sure the FastAPI server is running.`);
      });
  }, []);

  const handleLogout = (expiredMessage = null, expired = false) => {
    window.localStorage.removeItem(AUTH_TOKEN_KEY);
    setAuthToken('');
    setCurrentUser(null);
    setIsGuest(false);
    setAuthNotice(expiredMessage || '');
    setSessionExpired(expired);
    setSessions([]);
    setActiveSessionId(null);
    setMessages([]);
    setInputText('');
    setAttachedImage(null);
    setSearchQuery('');
    setIsExportMenuOpen(false);
    setIsSettingsOpen(false);
    setIsLogoutModalOpen(false);
    setSystemInstruction('');
    setTempSystemInstruction('');
    setErrorMsg(null);
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
    }
  };

  const handleContinueAsGuest = () => {
    setIsGuest(true);
    setSessionExpired(false);
    setAuthNotice('');
    setSessions([]);
    setActiveSessionId(null);
    setMessages([]);
    setInputText('');
    setAttachedImage(null);
    setErrorMsg(null);
  };

  const handleAuthSuccess = (token, user) => {
    window.localStorage.setItem(AUTH_TOKEN_KEY, token);
    setAuthToken(token);
    setCurrentUser(user);
    setIsGuest(false);
    setSessionExpired(false);
    setAuthNotice('');
    setSessions([]);
    setActiveSessionId(null);
    setMessages([]);
    setErrorMsg(null);
  };

  const authFetch = async (url, options = {}) => {
    const storedToken = window.localStorage.getItem(AUTH_TOKEN_KEY);
    if (!storedToken) {
      handleLogout("Your session expired. Please sign in again.", true);
      throw new Error("Authentication required. Please sign in again.");
    }
    const headers = {
      ...(options.headers || {}),
      Authorization: `Bearer ${storedToken}`,
    };
    const res = await fetch(url, { ...options, headers });
    if (res.status === 401) {
      handleLogout("Your session expired. Please sign in again.", true);
      throw new Error("Authentication required. Please sign in again.");
    }
    return res;
  };

  // Sync login/logout across open tabs when localStorage token changes
  useEffect(() => {
    const handleStorageChange = (e) => {
      if (e.key !== null && e.key !== AUTH_TOKEN_KEY) return;
      if (!e.newValue) {
        window.localStorage.removeItem(AUTH_TOKEN_KEY);
        setAuthToken('');
        setCurrentUser(null);
        setIsGuest(false);
        setSessions([]);
        setActiveSessionId(null);
        setMessages([]);
        setInputText('');
        setAttachedImage(null);
        setAuthNotice("Your session expired. Please sign in again.");
        setSessionExpired(true);
      } else if (e.newValue !== authToken) {
        setAuthToken(e.newValue);
        setCurrentUser(null);
        setIsGuest(false);
        setAuthNotice('');
        setSessionExpired(false);
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [authToken]);

  // Validate stored auth token on mount
  useEffect(() => {
    if (!authToken) {
      setIsAuthChecking(false);
      return;
    }
    if (currentUser) {
      setIsAuthChecking(false);
      return;
    }

    let active = true;
    setIsAuthChecking(true);
    fetch(`${API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error('Session expired');
        }
        const user = await res.json();
        if (active) {
          setCurrentUser(user);
          setSessionExpired(false);
          setAuthNotice('');
        }
      })
      .catch(() => {
        if (active) {
          window.localStorage.removeItem(AUTH_TOKEN_KEY);
          setAuthToken('');
          setCurrentUser(null);
          setIsGuest(false);
          setAuthNotice("Your session expired. Please sign in again.");
          setSessionExpired(true);
        }
      })
      .finally(() => {
        if (active) {
          setIsAuthChecking(false);
        }
      });

    return () => {
      active = false;
    };
  }, [authToken, currentUser]);

  // Fetch all chat sessions when authenticated
  useEffect(() => {
    if (authToken && currentUser && !isGuest) {
      fetchSessions();
    }
  }, [authToken, currentUser, isGuest]);

  // Fetch messages only when switching active session
  useEffect(() => {
    if (isGuest) {
      setIsExportMenuOpen(false);
      setAttachedImage(null);
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        setSpeakingMsgId(null);
      }
      return;
    }
    if (activeSessionId) {
      if (skipFetchSessionRef.current === activeSessionId) {
        skipFetchSessionRef.current = null;
      } else {
        fetchMessages(activeSessionId);
      }
    } else {
      setMessages([]);
    }
    setIsExportMenuOpen(false);
    setAttachedImage(null);
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
    }
  }, [activeSessionId, isGuest]);

  // Keep system instruction synced with the active session metadata
  useEffect(() => {
    if (activeSessionId) {
      const activeSession = sessions.find(s => s.id === activeSessionId);
      if (activeSession) {
        setSystemInstruction(activeSession.system_instruction || '');
        setTempSystemInstruction(activeSession.system_instruction || '');
      }
    } else {
      setSystemInstruction('');
      setTempSystemInstruction('');
    }
  }, [activeSessionId, sessions]);

  // Auto-scroll to bottom of chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  // Auto-resize input textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 180)}px`;
    }
  }, [inputText]);

  const fetchSessions = async () => {
    if (!authToken || isGuest) return;
    try {
      const res = await authFetch(`${API_BASE}/sessions`);
      if (res.ok) {
        const data = await res.json();
        setSessions(data);
        if (data.length > 0 && !activeSessionId) {
          setActiveSessionId(data[0].id);
        }
      }
    } catch (err) {
      console.error("Error fetching sessions:", err);
    }
  };

  const fetchMessages = async (sessionId) => {
    if (!authToken || isGuest) return;
    try {
      const res = await authFetch(`${API_BASE}/sessions/${sessionId}/messages`);
      if (res.ok) {
        const data = await res.json();
        setMessages(data);
      }
    } catch (err) {
      console.error("Error fetching messages:", err);
    }
  };

  const handleDeleteSession = async (sessionId, e) => {
    e.stopPropagation();
    if (isGuest) {
      setSessions(prev => prev.filter(s => s.id !== sessionId));
      if (activeSessionId === sessionId) {
        setActiveSessionId(null);
        setMessages([]);
      }
      return;
    }
    try {
      const res = await authFetch(`${API_BASE}/sessions/${sessionId}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        setSessions(prev => prev.filter(s => s.id !== sessionId));
        if (activeSessionId === sessionId) {
          setActiveSessionId(null);
        }
      }
    } catch (err) {
      setErrorMsg("Failed to delete chat session.");
    }
  };

  const handleSaveSystemInstruction = () => {
    setSystemInstruction(tempSystemInstruction);
    setIsSettingsOpen(false);
  };

  const submitMessage = async (sessionId, text) => {
    const currentImage = attachedImage;
    if (!text.trim() && !currentImage) return;
    if (isSubmittingRef.current || isTyping) return;
    if (isGuest && currentImage) {
      setErrorMsg("Please sign in to upload attachments.");
      return;
    }

    // Lock synchronously before any await so rapid clicks/Enters cannot create duplicate sessions
    isSubmittingRef.current = true;
    setIsTyping(true);
    setErrorMsg(null);

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
    }

    const previousHistory = messages
      .filter(m => (m.role === 'user' || m.role === 'model') && m.content)
      .map(m => ({ role: m.role, content: m.content }));

    const userMsgId = Date.now();
    const defaultLabel = currentImage?.isImage ? "Analyze this image" : "Analyze this file";
    const userMsg = {
      id: userMsgId,
      role: 'user',
      content: text || defaultLabel,
      imagePreview: currentImage ? currentImage.preview : null
    };

    const modelMsgId = userMsgId + 1;
    setMessages(prev => [...prev, userMsg, { id: modelMsgId, role: 'model', content: '' }]);
    setInputText('');
    setAttachedImage(null);
    if (fileInputRef.current) fileInputRef.current.value = '';

    let targetSessionId = sessionId;

    try {
      let response;
      if (isGuest) {
        if (!targetSessionId) {
          const guestSessionId = `guest-${userMsgId}`;
          const guestTitle = text.length > 30 ? `${text.slice(0, 30)}...` : (text || 'Temporary Chat');
          const guestSession = {
            id: guestSessionId,
            title: guestTitle,
            system_instruction: tempSystemInstruction || null,
            created_at: new Date().toISOString(),
          };
          targetSessionId = guestSessionId;
          setSessions([guestSession]);
          setActiveSessionId(guestSessionId);
          setIsSettingsOpen(false);
        }

        response = await fetch(`${API_BASE}/guest/stream`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: text,
            model_name: selectedModel,
            system_instruction: tempSystemInstruction || null,
            history: previousHistory,
          }),
        });
      } else {
        if (!targetSessionId) {
          const sessionRes = await authFetch(`${API_BASE}/sessions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: "New Conversation",
              system_instruction: tempSystemInstruction || null
            })
          });
          if (!sessionRes.ok) {
            throw new Error("Failed to start a new chat session.");
          }
          const newSession = await sessionRes.json();
          targetSessionId = newSession.id;
          skipFetchSessionRef.current = newSession.id;
          setSessions(prev => [newSession, ...prev]);
          setActiveSessionId(newSession.id);
          setIsSettingsOpen(false);
        }

        const payloadBody = {
          prompt: text || (currentImage?.isImage ? "Analyze this attached image in detail." : "Analyze this attached file in detail."),
          model_name: selectedModel
        };

        if (currentImage) {
          payloadBody.image = {
            mime_type: currentImage.mime_type,
            data: currentImage.data,
            file_name: currentImage.file?.name || null
          };
        }

        response = await authFetch(`${API_BASE}/sessions/${targetSessionId}/stream`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payloadBody),
        });
      }

      if (!response.ok) {
        throw new Error("HTTP error " + response.status);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let accumulatedText = "";
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop();

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith('data: ')) {
            const dataStr = trimmed.substring(6);
            let data;
            try {
              data = JSON.parse(dataStr);
            } catch {
              // ignore partial json
              continue;
            }
            if (data.error) {
              throw new Error(data.error);
            }
            if (data.text) {
              accumulatedText += data.text;
              setMessages(prev =>
                prev.map(m => m.id === modelMsgId ? { ...m, content: accumulatedText } : m)
              );
            }
          }
        }
      }

      if (!accumulatedText) {
        throw new Error("No response received from AI. Please check your GEMINI_API_KEY in backend/.env.");
      }

      if (!isGuest) {
        fetchSessions();
      }

    } catch (err) {
      console.error(err);
      setErrorMsg(err.message || "Failed to get response from AI. Please try again.");
      if (!targetSessionId) {
        setMessages(prev => prev.filter(m => m.id !== userMsgId && m.id !== modelMsgId));
        setInputText(text);
      } else {
        setMessages(prev => prev.filter(m => m.id !== modelMsgId));
      }
    } finally {
      isSubmittingRef.current = false;
      setIsTyping(false);
    }
  };

  const handleSend = () => {
    if ((!inputText.trim() && !attachedImage) || isSubmittingRef.current || isTyping) return;
    submitMessage(activeSessionId, inputText);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleCopyCode = (text, blockId) => {
    navigator.clipboard.writeText(text);
    setCopiedCodeId(blockId);
    setTimeout(() => setCopiedCodeId(null), 2000);
  };

  const handleCopyResponse = async (msgId, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(msgId);
      if (copyMsgTimeoutRef.current) clearTimeout(copyMsgTimeoutRef.current);
      copyMsgTimeoutRef.current = setTimeout(() => setCopiedMsgId(null), 2000);
    } catch {
      setErrorMsg("Failed to copy response to clipboard.");
    }
  };

  const filteredSessions = sessions.filter(s =>
    s.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const MarkdownComponents = {
    code({ node, inline, className, children, ...props }) {
      const match = /language-(\w+)/.exec(className || '');
      const codeContent = String(children).replace(/\n$/, '');
      const blockId = node.position ? `${node.position.start.line}-${node.position.start.column}` : Math.random().toString();

      if (!inline && match) {
        const lang = match[1];
        return (
          <div className="code-block-container" style={{ margin: '14px 0', borderRadius: '8px', overflow: 'hidden' }}>
            <div className="code-header">
              <span className="code-lang">{lang}</span>
              <button
                className="copy-btn"
                onClick={() => handleCopyCode(codeContent, blockId)}
              >
                {copiedCodeId === blockId ? (
                  <>
                    <Check size={12} /> Copied
                  </>
                ) : (
                  <>
                    <Copy size={12} /> Copy
                  </>
                )}
              </button>
            </div>
            <pre className="code-block-content" style={{ margin: 0, padding: '14px', background: '#060d11', overflowX: 'auto' }}>
              <code className={className} {...props} style={{ background: 'transparent', padding: 0, border: 'none' }}>
                {children}
              </code>
            </pre>
          </div>
        );
      }
      return (
        <code className={className} {...props}>
          {children}
        </code>
      );
    }
  };

  if (isAuthChecking) {
    return (
      <div className="auth-screen">
        <div className="auth-loading">
          <img src={aetherChatLogo} alt="AetherChat" width={36} height={36} />
          <span>Loading your workspace...</span>
        </div>
      </div>
    );
  }

  if (!currentUser && !isGuest) {
    return (
      <AuthScreen
        apiBase={API_BASE}
        onAuthSuccess={handleAuthSuccess}
        onContinueAsGuest={handleContinueAsGuest}
        notice={authNotice}
        sessionExpired={sessionExpired}
      />
    );
  }

  return (
    <div className="app-container">
      {isSidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setIsSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <div className={`sidebar ${isSidebarOpen ? 'open' : 'collapsed'}`}>
        <div className="sidebar-header">
          <div className="sidebar-brand">
            <div className="logo-icon">
              <img src={aetherChatLogo} alt="AetherChat" width={20} height={20} />
            </div>
            <div className="logo-text">AetherChat</div>
          </div>
          <button
            className="sidebar-close-btn"
            type="button"
            onClick={() => setIsSidebarOpen(false)}
            aria-label="Close sidebar"
            title="Close sidebar"
          >
            <PanelLeftClose size={18} />
          </button>
        </div>

        <button className="new-chat-btn" onClick={() => {
          setActiveSessionId(null);
          setMessages([]);
          setAttachedImage(null);
          closeSidebarOnMobile();
        }}>
          <Plus size={16} /> New Chat
        </button>

        {/* Sidebar Search Bar */}
        <div className="sidebar-search-wrapper">
          <Search size={14} className="sidebar-search-icon" />
          <input
            type="text"
            className="sidebar-search-input"
            placeholder="Search chats..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              className="clear-search-btn"
              onClick={() => setSearchQuery('')}
              title="Clear search"
            >
              <X size={12} />
            </button>
          )}
        </div>

        <div className="sessions-list">
          {filteredSessions.length === 0 && searchQuery ? (
            <div className="no-sessions-found">
              No chats matching "{searchQuery}"
            </div>
          ) : (
            filteredSessions.map(session => (
              <div
                key={session.id}
                className={`session-item ${session.id === activeSessionId ? 'active' : ''}`}
                onClick={() => {
                  setActiveSessionId(session.id);
                  closeSidebarOnMobile();
                }}
              >
                <div className="session-info">
                  <MessageSquare size={16} />
                  <span className="session-title">{session.title}</span>
                </div>
                <div className="session-actions">
                  <button
                    className="action-btn delete"
                    onClick={(e) => handleDeleteSession(session.id, e)}
                    title="Delete Conversation"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="sidebar-user-footer">
          {currentUser ? (
            <>
              <div className="sidebar-user-info">
                <div className="sidebar-user-avatar">
                  {(currentUser.name || currentUser.email || 'U').charAt(0).toUpperCase()}
                </div>
                <div className="sidebar-user-meta">
                  <span className="sidebar-user-name">{currentUser.name}</span>
                  <span className="sidebar-user-email">{currentUser.email}</span>
                </div>
              </div>
              <button
                type="button"
                className="sidebar-logout-btn"
                onClick={() => setIsLogoutModalOpen(true)}
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut size={16} />
              </button>
            </>
          ) : (
            <button
              type="button"
              className="sidebar-signin-btn full-width"
              onClick={() => handleLogout(null, false)}
              title="Sign in to save chats and upload files"
            >
              <LogIn size={15} />
              <span>Sign In / Sign Up</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Chat Area */}
      <div
        className="chat-main"
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {isDraggingFile && (
          <div className="drop-overlay">
            <div className="drop-overlay-card">
              {isGuest ? (
                <>
                  <Lock size={34} />
                  <span>Please sign in to upload attachments</span>
                </>
              ) : (
                <>
                  <Image size={34} />
                  <span>Drop an image, PDF, or text/code file here to attach</span>
                </>
              )}
            </div>
          </div>
        )}
        {errorMsg && (
          <div className="toast">
            <ShieldAlert size={16} />
            <span>{errorMsg}</span>
            <button onClick={() => setErrorMsg(null)} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer', marginLeft: '10px' }}>
              <X size={14} />
            </button>
          </div>
        )}

        {/* Chat Header */}
        <div className="chat-header">
          <div className="chat-header-left">
            {!isSidebarOpen && (
              <button
                className="sidebar-open-btn"
                type="button"
                onClick={() => setIsSidebarOpen(true)}
                aria-label="Open sidebar"
                title="Open sidebar"
              >
                <PanelLeftOpen size={18} />
              </button>
            )}
            <div className="chat-header-info">
              <h1 className="chat-header-title">
                {activeSessionId
                  ? (sessions.find(s => s.id === activeSessionId)?.title || "Conversation")
                  : "New Conversation"}
              </h1>
            </div>
          </div>

          <div className="header-actions">
            {/* Voice Character Selector */}
            {availableVoices.length > 0 && (
              <div className="model-selector-wrapper">
                <Volume2 size={14} className="model-select-icon" />
                <select
                  className="model-select voice-select"
                  value={selectedVoiceURI}
                  onChange={(e) => {
                    setSelectedVoiceURI(e.target.value);
                    if ('speechSynthesis' in window) {
                      window.speechSynthesis.cancel();
                      setSpeakingMsgId(null);
                    }
                  }}
                  title="Select Read Aloud Voice"
                >
                  {availableVoices.map(v => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name.replace(/^Microsoft\s+/i, '').replace(/\s+Online\s+\(Natural\)/i, ' (Natural)')}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Model Selector Dropdown */}
            <div className="model-selector-wrapper">
              <Layers size={14} className="model-select-icon" />
              <select
                className="model-select"
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                title="Select Gemini Model"
              >
                {MODEL_OPTIONS.map(m => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Export Chat Menu */}
            {messages.length > 0 && (
              <div className="export-wrapper" style={{ position: 'relative' }}>
                <button
                  className="export-btn"
                  onClick={() => setIsExportMenuOpen(!isExportMenuOpen)}
                  title="Export Conversation"
                >
                  <Download size={14} />
                  <span>Export</span>
                </button>

                {isExportMenuOpen && (
                  <div className="export-menu">
                    <button className="export-option" onClick={exportAsMarkdown}>
                      <FileText size={14} />
                      <span>Export as Markdown (.md)</span>
                    </button>
                    <button className="export-option" onClick={exportAsJSON}>
                      <FileJson size={14} />
                      <span>Export as JSON (.json)</span>
                    </button>
                    <button className="export-option" onClick={copyFullTranscript}>
                      <Copy size={14} />
                      <span>Copy Full Transcript</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {!activeSessionId && (
              <button
                className="settings-toggle-btn"
                onClick={() => setIsSettingsOpen(!isSettingsOpen)}
              >
                <Settings size={14} />
                {isSettingsOpen ? "Hide Instructions" : "Custom Instructions"}
              </button>
            )}
          </div>
        </div>

        {/* Main Content Pane */}
        {messages.length === 0 ? (
          <div className="welcome-container">
            <div className="welcome-logo">
              <img src={aetherChatLogo} alt="AetherChat" width={36} height={36} />
            </div>
            <h2 className="welcome-title">Welcome to AetherChat</h2>
            <p className="welcome-subtitle">
              A premium AI interface. Attach an image, select a model above, speak or type below, or choose a prompt card.
            </p>

            {/* Assistant Mode Bar */}
            <div className="persona-studio-section" style={{ width: '100%', marginBottom: '28px' }}>
              <div className="persona-studio-header">
                <UserCheck size={16} />
                <span>Assistant Mode</span>
              </div>
              <div className="persona-presets-grid">
                {PERSONA_PRESETS.map((p) => (
                  <div
                    key={p.id}
                    className={`persona-card ${tempSystemInstruction === p.instruction ? 'active' : ''}`}
                    onClick={() => setTempSystemInstruction(p.instruction)}
                  >
                    <div className="persona-card-top">
                      <div className="persona-icon">{p.icon}</div>
                      <span className="persona-title">{p.title}</span>
                    </div>
                    <div className="persona-desc">{p.desc}</div>
                  </div>
                ))}
              </div>
            </div>

            {isSettingsOpen && (
              <div className="system-config-panel" style={{ marginBottom: '32px', maxWidth: '700px' }}>
                <div className="system-config-header">
                  <Settings size={16} />
                  <span>Custom System Instructions</span>
                </div>
                <textarea
                  className="system-textarea"
                  placeholder="e.g. 'You are a Senior Python Developer. Explain all code blocks step-by-step and write clean, modular scripts.'"
                  value={tempSystemInstruction}
                  onChange={(e) => setTempSystemInstruction(e.target.value)}
                />
                <div className="system-config-footer">
                  <button className="save-system-btn" onClick={handleSaveSystemInstruction}>
                    Apply Instructions
                  </button>
                </div>
              </div>
            )}

            <div className="starters-grid">
              {STARTER_PROMPTS.map((item, index) => (
                <div
                  key={index}
                  className="starter-card"
                  onClick={() => submitMessage(activeSessionId, item.prompt)}
                >
                  <div className="starter-icon">{item.icon}</div>
                  <div className="starter-card-title">{item.title}</div>
                  <div className="starter-card-desc">{item.desc}</div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="messages-container">
            <div className="messages-list-wrapper">
              {messages.map((msg) => {
                if (msg.role === 'model' && !msg.content && !isTyping) {
                  return null;
                }
                return (
                  <div key={msg.id} className={`message-wrapper ${msg.role}`}>
                    {msg.role === 'model' && (
                      <div className="message-avatar">
                        <img src={aetherChatLogo} alt="AetherChat" width={22} height={22} />
                      </div>
                    )}
                    <div className="message-bubble-container">
                      {(() => {
                        const attachment = parseAttachmentData(msg.image_data || msg.imagePreview);
                        if (!attachment) return null;
                        if (attachment.isImage) {
                          return (
                            <img
                              src={attachment.src}
                              alt="User uploaded attachment"
                              className="user-message-image clickable"
                              onClick={() => handleImageClick(attachment.src)}
                              title="Click to view"
                            />
                          );
                        }
                        return (
                          <a
                            href={attachment.src}
                            download={attachment.fileName}
                            className="user-message-file-card"
                            title={`Download ${attachment.fileName}`}
                          >
                            <FileText size={18} />
                            <div className="user-message-file-meta">
                              <span className="user-message-file-name">{attachment.fileName}</span>
                              <span className="user-message-file-type">
                                {attachment.isPdf ? 'PDF Document' : 'Text / Code File'}
                              </span>
                            </div>
                            <Download size={14} className="user-message-file-dl" />
                          </a>
                        );
                      })()}
                      <div className="message-bubble" style={{ maxWidth: '100%' }}>
                        {msg.role === 'model' ? (
                          msg.content ? (
                            <ReactMarkdown
                              remarkPlugins={[remarkMath]}
                              rehypePlugins={[rehypeKatex]}
                              components={MarkdownComponents}
                            >
                              {msg.content}
                            </ReactMarkdown>
                          ) : (
                            <div className="typing-indicator">
                              <div className="typing-dot"></div>
                              <div className="typing-dot"></div>
                              <div className="typing-dot"></div>
                            </div>
                          )
                        ) : (
                          <p style={{ whiteSpace: 'pre-wrap' }}>{msg.content}</p>
                        )}
                      </div>
                      {msg.role === 'model' && msg.content && (
                        <div className="message-actions-toolbar">
                          <button
                            className={`speak-btn ${copiedMsgId === msg.id ? 'copied' : ''}`}
                            type="button"
                            onClick={() => handleCopyResponse(msg.id, msg.content)}
                            title={copiedMsgId === msg.id ? "Copied" : "Copy response"}
                          >
                            {copiedMsgId === msg.id ? <Check size={14} /> : <Copy size={14} />}
                            <span>{copiedMsgId === msg.id ? "Copied" : "Copy"}</span>
                          </button>
                          <button
                            className={`speak-btn ${speakingMsgId === msg.id ? 'speaking' : ''}`}
                            type="button"
                            onClick={() => handleSpeak(msg.id, msg.content)}
                            title={speakingMsgId === msg.id ? "Stop Read Aloud" : "Read Aloud"}
                          >
                            {speakingMsgId === msg.id ? <VolumeX size={14} /> : <Volume2 size={14} />}
                            <span>{speakingMsgId === msg.id ? "Stop" : "Read Aloud"}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              <div ref={messagesEndRef} />
            </div>
          </div>
        )}

        {/* Input Bar */}
        <div className="input-area-container">
          {/* Attachment Preview Bar */}
          {attachedImage && (
            <div className="image-preview-bar">
              <div className="image-preview-thumb-container">
                {attachedImage.isImage ? (
                  <img src={attachedImage.preview} alt="Upload preview" className="image-preview-thumb" />
                ) : (
                  <div className="file-preview-badge">
                    <FileText size={20} />
                  </div>
                )}
                <button className="remove-image-btn" onClick={handleRemoveImage} title="Remove attachment">
                  <X size={12} />
                </button>
              </div>
              <span className="image-preview-filename">{attachedImage.file.name}</span>
            </div>
          )}

          <div className="input-wrapper">
            <textarea
              ref={textareaRef}
              className="chat-input"
              rows={1}
              placeholder={
                isListening
                  ? "Listening to your voice... Speak now..."
                  : (activeSessionId ? "Message AetherChat or drop a file..." : "Ask anything or drop an image, PDF, or code file...")
              }
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
            />

            {/* Hidden File Input */}
            <input
              type="file"
              ref={fileInputRef}
              style={{ display: 'none' }}
              accept={ACCEPTED_FILE_EXTENSIONS}
              onChange={handleImageSelect}
            />

            <button
              className={`attach-btn ${isGuest ? 'guest-locked' : ''}`}
              onClick={() => {
                if (isGuest) {
                  setErrorMsg("Please sign in to upload attachments.");
                  return;
                }
                fileInputRef.current?.click();
              }}
              title={isGuest ? "Sign in to upload attachments" : "Attach Image, PDF, or Text/Code File"}
              type="button"
            >
              <Paperclip size={16} />
            </button>

            <button
              className={`mic-btn ${isListening ? 'listening' : ''}`}
              onClick={toggleListening}
              title={isListening ? "Stop Listening" : "Voice Input (Speech to Text)"}
              type="button"
            >
              {isListening ? <MicOff size={16} /> : <Mic size={16} />}
            </button>

            <button
              className="send-btn"
              type="button"
              onClick={handleSend}
              disabled={(!inputText.trim() && !attachedImage) || isTyping}
            >
              <Send size={16} />
            </button>
          </div>
          <div className="footer-note">
            {isGuest
              ? "Guest mode: temporary chat (not saved). Sign in to save history and upload files."
              : "AetherChat can make mistakes. Please verify important information."}
          </div>
        </div>
      </div>

      {/* Full-size Image Lightbox Popup Modal */}
      {isImageModalOpen && selectedImageSrc && (
        <div
          className="image-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
          onClick={() => setIsImageModalOpen(false)}
        >
          <div className="image-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="image-modal-header">
              <div className="image-modal-title">
                <Image size={16} />
                <span>Image Preview</span>
              </div>
              <button
                className="image-modal-close"
                type="button"
                onClick={() => setIsImageModalOpen(false)}
                title="Close (Esc)"
                aria-label="Close image preview"
              >
                <X size={18} />
              </button>
            </div>
            <div className="image-modal-body">
              <img src={selectedImageSrc} alt="Full-size attachment" className="image-modal-image" />
            </div>
          </div>
        </div>
      )}

      {/* Logout Confirmation Modal (MUI Dialog) */}
      <Dialog
        open={isLogoutModalOpen}
        onClose={() => setIsLogoutModalOpen(false)}
        aria-labelledby="logout-dialog-title"
        aria-describedby="logout-dialog-description"
        slotProps={{
          backdrop: {
            sx: {
              backgroundColor: 'rgba(4, 10, 14, 0.78)',
              backdropFilter: 'blur(8px)',
            },
          },
          paper: {
            sx: {
              backgroundColor: '#0d1b22',
              color: '#f8fafc',
              border: '1px solid rgba(16, 185, 129, 0.28)',
              borderRadius: '16px',
              minWidth: { xs: 'calc(100vw - 32px)', sm: 380 },
              maxWidth: 420,
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65)',
              p: 1,
            },
          },
        }}
      >
        <DialogTitle
          id="logout-dialog-title"
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1.25,
            fontWeight: 700,
            fontSize: '1.08rem',
            color: '#f8fafc',
            pb: 1,
          }}
        >
          <LogOut size={20} color="#f87171" />
          Log out of AetherChat?
        </DialogTitle>
        <DialogContent sx={{ pb: 2 }}>
          <DialogContentText
            id="logout-dialog-description"
            sx={{ color: '#94a3b8', fontSize: '0.88rem', lineHeight: 1.5 }}
          >
            Your saved chats will stay safe in your account. You&apos;ll need to sign in again to access them.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2, gap: 1 }}>
          <Button
            onClick={() => setIsLogoutModalOpen(false)}
            variant="outlined"
            sx={{
              color: '#f8fafc',
              borderColor: 'rgba(255, 255, 255, 0.14)',
              textTransform: 'none',
              fontWeight: 600,
              borderRadius: '10px',
              '&:hover': {
                borderColor: 'rgba(16, 185, 129, 0.5)',
                backgroundColor: 'rgba(255, 255, 255, 0.06)',
              },
            }}
          >
            Cancel
          </Button>
          <Button
            onClick={() => handleLogout(null, false)}
            variant="contained"
            color="error"
            autoFocus
            sx={{
              textTransform: 'none',
              fontWeight: 600,
              borderRadius: '10px',
              boxShadow: 'none',
              '&:hover': {
                backgroundColor: '#dc2626',
                boxShadow: 'none',
              },
            }}
          >
            Log Out
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}
