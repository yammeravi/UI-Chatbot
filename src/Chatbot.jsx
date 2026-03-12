import { useEffect, useRef, useState } from "react";
import wizardLogo from "./assets/med-image.png";

function Chatbot({
  mode,
  changeMode,
  messages = [],
  onMessagesChange,
  sessionId,
  conversationId,
  userEmail,
}) {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const [files, setFiles] = useState([]);
  const fileInputRef = useRef(null);

  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef(null);

  const messagesEndRef = useRef(null);

  // Your real backend API
  const API_URL =
    "https://medtech-funcapp001-dev.azurewebsites.net/api/mainfunction";

  /* ===================== SCROLL TO BOTTOM ===================== */
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  /* ===================== INIT SPEECH RECOGNITION ===================== */
  useEffect(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;

    const recognition = new SR();
    recognition.lang = navigator.language || "en-US";
    recognition.interimResults = true;

    recognition.onresult = (e) => {
      let transcript = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        transcript += e.results[i][0].transcript;
      }
      setInput((prev) => {
        const sep = prev && transcript ? " " : "";
        return (prev + sep + transcript).trimStart();
      });
    };

    recognition.onend = () => setIsListening(false);

    recognitionRef.current = recognition;
  }, []);

  const toggleMic = () => {
    if (!recognitionRef.current) {
      alert("Speech recognition not supported.");
      return;
    }
    if (isListening) {
      recognitionRef.current.stop();
    } else {
      setIsListening(true);
      recognitionRef.current.start();
    }
  };

  /* ===================== FILE HANDLERS ===================== */
  const onFilesSelected = (e) => {
    const selected = Array.from(e.target.files || []);
    if (!selected.length) return;

    const next = [...files];
    for (const f of selected) {
      if (!next.some((x) => x.name === f.name && x.size === f.size)) {
        next.push(f);
      }
    }
    setFiles(next);
    e.target.value = "";
  };

  const removeFile = (index) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  /* ===================== ROBUST BASE64 ENCODER ===================== */
  // Convert ArrayBuffer -> base64 using chunked approach to avoid call stack/memory issues
  const arrayBufferToBase64 = (buffer) => {
    let binary = "";
    const bytes = new Uint8Array(buffer);
    const chunkSize = 0x8000; // 32KB chunks

    for (let i = 0; i < bytes.length; i += chunkSize) {
      const chunk = bytes.subarray(i, i + chunkSize);
      binary += String.fromCharCode.apply(null, chunk);
    }
    return btoa(binary);
  };

  // Convert File -> { name, size, type, base64 }
  const fileToBase64 = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => {
        try {
          const buffer = reader.result; // ArrayBuffer
          const base64 = arrayBufferToBase64(buffer);
          resolve({
            name: file.name,
            size: file.size,
            type: file.type || "application/octet-stream",
            base64, // raw base64 string, no prefix
          });
        } catch (err) {
          reject(err);
        }
      };

      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(file); // 👈 key change: ArrayBuffer instead of DataURL
    });

  const isSendEnabled = input.trim().length > 0 || files.length > 0;

  /* ===================== SEND MESSAGE ===================== */
  const sendMessage = async () => {
    if (!isSendEnabled) return;

    const userQuery = input.trim();
    const fileUploadFlag = files.length > 0;

    // Optional: prevent huge uploads (avoid memory spikes/timeouts)
    const MAX_BYTES = 10 * 1024 * 1024; // 10 MB
    const tooBig = files.find((f) => f.size > MAX_BYTES);
    if (tooBig) {
      alert(
        `"${tooBig.name}" exceeds ${Math.round(
          MAX_BYTES / (1024 * 1024)
        )} MB. Please upload a smaller file.`
      );
      return;
    }

    // 1) Encode files to base64 (in parallel)
    let encodedFiles = [];
    try {
      encodedFiles = await Promise.all(files.map(fileToBase64));
    } catch (err) {
      console.error("Base64 encoding failed:", err);
      alert("Failed to read one of the files. Please try again.");
      return;
    }

    // 2) Final payload
    const payload = {
      user_query: userQuery,
      user_email: userEmail,
      session_id: sessionId,
      conversation_id: conversationId,
      file_upload: fileUploadFlag,
      files: encodedFiles.map((f) => ({
        name: f.name,
        size: f.size,
        type: f.type,
        base64: f.base64, // 👈 raw base64 only
        // If your backend later wants data URL format:
        // data_url: `data:${f.type};base64,${f.base64}`
      })),
    };

    console.log("🚀 FINAL PAYLOAD TO BACKEND (with base64):", payload);

    // 3) UI message (avoid storing base64 in state)
    const nextMsgs = [
      ...messages,
      {
        text: userQuery,
        sender: "user",
        files: files.map((f) => ({ name: f.name, size: f.size })),
        timestamp: new Date().toLocaleString(),
      },
    ];

    onMessagesChange?.(nextMsgs);
    setInput("");
    setFiles([]);
    setLoading(true);

    // 4) POST to backend
    let botReplyText = "Unable to reach server.";
    try {
      const res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      // If the API might respond with non-JSON on error, guard the parse:
      let data = {};
      try {
        data = await res.json();
      } catch {
        // keep default botReplyText
      }

      botReplyText = data.reply || (res.ok ? "No response." : "Server error.");
    } catch (err) {
      console.error("API error:", err);
    }

    const reply = {
      text: botReplyText,
      sender: "bot",
      timestamp: new Date().toLocaleString(),
    };

    onMessagesChange?.([...nextMsgs, reply]);
    setLoading(false);
  };

  /* ===================== UI HELPERS ===================== */
  const fmt = (n) =>
    n < 1024
      ? `${n} B`
      : n < 1024 * 1024
      ? `${(n / 1024).toFixed(1)} KB`
      : `${(n / (1024 * 1024)).toFixed(1)} MB`;

  const showWelcome = (messages?.length || 0) === 0;

  const handleCopy = (msg) => {
    navigator.clipboard.writeText(msg.text || "");
    msg._copied = true;
    onMessagesChange([...messages]);
    setTimeout(() => {
      msg._copied = false;
      onMessagesChange([...messages]);
    }, 1200);
  };

  /* ===================== ICONS ===================== */
  const BotIcon = (
    <svg width="22" height="22" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="10" fill="url(#botGrad)" />
      <defs>
        <linearGradient id="botGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#b30000" />
          <stop offset="100%" stopColor="#ff1a1a" />
        </linearGradient>
      </defs>
      <rect x="7" y="8" width="10" height="8" rx="4" fill="#fff" opacity="0.9" />
      <circle cx="10" cy="12" r="1" fill="#b30000" />
      <circle cx="14" cy="12" r="1" fill="#b30000" />
    </svg>
  );

  const UserIcon = (
    <svg width="22" height="22" viewBox="0 0 24 24">
      <circle cx="12" cy="8" r="4" fill="#fff" />
      <path d="M4 20a8 8 0 0116 0" fill="#fff" />
      <circle cx="12" cy="12" r="11" fill="none" stroke="url(#usrGrad)" strokeWidth="2" />
      <defs>
        <linearGradient id="usrGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#b30000" />
          <stop offset="100%" stopColor="#ff1a1a" />
        </linearGradient>
      </defs>
    </svg>
  );

  /* ===================== FULL UI (UNCHANGED STRUCTURE) ===================== */
  return (
    <div className="chat-area-wrapper">
      {/* HEADER */}
      <header className="chat-header">
        <div className="header-left d-flex d-md-none align-items-center gap-2">
          <button
            className="icon-btn"
            type="button"
            data-bs-toggle="offcanvas"
            data-bs-target="#mobileSidebar"
          >
            <svg width="22" height="22" viewBox="0 0 24 24">
              <path
                d="M3 6h18M3 12h18M3 18h18"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>

          <img
            src={wizardLogo}
            alt="Logo"
            className="chatgpt-logo"
            style={{ width: "40px", height: "40px" }}
          />
          <h1 style={{ fontSize: "18px", margin: 0 }}>MED Tech-Wizard</h1>
        </div>

        <div className="header-right"></div>
      </header>

      {/* CHAT AREA */}
      <div className="chat-area">
        {/* WELCOME MESSAGE */}
        {showWelcome && (
          <div className="welcome-center">Welcome, how can I help you?</div>
        )}

        {/* MESSAGES */}
        {!showWelcome &&
          messages.map((msg, idx) => (
            <div key={idx + "_outer"}>
              <div
                className={`timestamp ${
                  msg.sender === "user" ? "user-ts" : "bot-ts"
                }`}
              >
                {msg.timestamp}
              </div>

              {/* MESSAGE */}
              <div className={`msg-block ${msg.sender}`}>
                <div className="msg-avatar">
                  {msg.sender === "user" ? UserIcon : BotIcon}
                </div>

                <div
                  className={`msg-text ${
                    msg.sender === "bot" ? "bot-msg-container" : ""
                  }`}
                >
                  <div className="msg-paragraph">{msg.text}</div>

                  {Array.isArray(msg.files) && msg.files.length > 0 && (
                    <div className="attachments">
                      {msg.files.map((f, i) => (
                        <div
                          key={i}
                          className="file-chip"
                          title={`${f.name} • ${fmt(f.size || 0)}`}
                        >
                          <span className="file-ext">
                            {f.name.split(".").pop().toLowerCase()}
                          </span>
                          <span className="file-name">{f.name}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* COPY ICON inside bot bubble */}
                  {msg.sender === "bot" && (
                    <div className="copy-icon-container">
                      <button
                        className="copy-btn-small"
                        onClick={() => handleCopy(msg)}
                        title="Copy"
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                          <path
                            d="M16 1H6a2 2 0 0 0-2 2v12h2V3h10V1zm3 4H10a2 
                          2 0 0 0-2 2v14a2 2 0 0 0 2 2h9a2 
                          2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 
                          16H10V7h9v14z"
                          />
                        </svg>
                      </button>

                      {msg._copied && <span className="copied-text">Copied!</span>}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}

        <div ref={messagesEndRef} />
      </div>

      {/* TYPING INDICATOR */}
      <div className="status-row">
        {loading ? (
          <div className="typing-bubble">
            <span></span>
            <span></span>
            <span></span>
          </div>
        ) : (
          <div className="typing-placeholder"></div>
        )}
      </div>

      {/* INPUT BAR */}
      <div className="input-bar">
        <input
          ref={fileInputRef}
          id="file-input"
          type="file"
          multiple
          onChange={onFilesSelected}
          style={{ display: "none" }}
        />

        <label className="icon-btn attach-btn" htmlFor="file-input">
          <svg width="22" height="22" viewBox="0 0 24 24">
            <path
              d="M16.5 6.5l-7.8 7.8a3 3 0 104.2 4.2l7.1-7.1a5 5 0 
              10-7.1-7.1L5.7 11.5"
              stroke="currentColor"
              strokeWidth="1.5"
              fill="none"
            />
          </svg>
        </label>

        <textarea
          placeholder="Message MED Tech-Wizard..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) =>
            e.key === "Enter" && !e.shiftKey ? (e.preventDefault(), sendMessage()) : null
          }
        />

        <button
          className={`mic-btn mic-input ${isListening ? "active" : ""}`}
          onClick={toggleMic}
          title="Voice input"
        >
          <svg width="26" height="26" viewBox="0 0 24 24">
            <defs>
              <linearGradient id="micGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#b30000" />
                <stop offset="100%" stopColor="#ff1a1a" />
              </linearGradient>
            </defs>
            <path
              fill="url(#micGrad)"
              d="M12 14a3 3 0 003-3V7a3 3 0 00-6 0v4a3 3 0 003 3zm5-3a5 5 0 01-10 0H5a7 7 0 0014 0h-2zM11 18h2v3h-2v-3z"
            />
          </svg>
        </button>

        <button className="send-btn" disabled={!isSendEnabled} onClick={sendMessage}>
          Send
        </button>
      </div>

      {/* SELECTED FILES */}
      {files.length > 0 && (
        <div className="selected-files">
          {files.map((f, i) => (
            <div className="file-chip removable" key={i}>
              <span className="file-ext">{f.name.split(".").pop().toLowerCase()}</span>
              <span className="file-name">{f.name}</span>
              <button className="remove-chip" onClick={() => removeFile(i)}>
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default Chatbot;