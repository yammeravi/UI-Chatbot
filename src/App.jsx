import { useEffect, useMemo, useState } from "react";
import Chatbot from "./Chatbot";
import wizardSidebarLogo from "./assets/med-image.png";

const DEFAULT_MESSAGES = [];

const makeNewConversation = () => ({
  id:
    (typeof crypto !== "undefined" && crypto.randomUUID)
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  title: "New Chat",
  messages: [...DEFAULT_MESSAGES],
});

function App() {
  /* ----------------------------------------------------
     SESSION ID + USER EMAIL
  ---------------------------------------------------- */
  const [sessionId] = useState(() => {
    const saved = localStorage.getItem("session_id_v1");
    if (saved) return saved;

    const sid = crypto.randomUUID();
    localStorage.setItem("session_id_v1", sid);
    return sid;
  });

  const userEmail = "testuser@example.com"; // Update if you use real login


  /* ----------------------------------------------------
     THEME MANAGEMENT
  ---------------------------------------------------- */
  const [mode, setMode] = useState(() =>
    localStorage.getItem("theme") || "dark"
  );

  useEffect(() => {
    document.body.setAttribute("data-theme", mode);
    localStorage.setItem("theme", mode);
  }, [mode]);

  const changeMode = (selected) => setMode(selected);
  const toggleTheme = () =>
    changeMode(mode === "dark" ? "light" : "dark");


  /* ----------------------------------------------------
     CONVERSATION SYSTEM
  ---------------------------------------------------- */
  const [conversations, setConversations] = useState(() => {
    const saved = localStorage.getItem("conversations_v1");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {}
    }
    return [makeNewConversation()];
  });

  const [activeId, setActiveId] = useState(() => {
    const saved = localStorage.getItem("active_conv_id_v1");
    if (saved) return saved;
    return conversations[0]?.id || null;
  });

  useEffect(() => {
    localStorage.setItem("conversations_v1", JSON.stringify(conversations));
  }, [conversations]);

  useEffect(() => {
    if (activeId)
      localStorage.setItem("active_conv_id_v1", activeId);
  }, [activeId]);

  const activeConversation = useMemo(
    () =>
      conversations.find((c) => c.id === activeId) ||
      conversations[0],
    [conversations, activeId]
  );

  const handleNewChat = () => {
    const newConv = makeNewConversation();
    setConversations((prev) => [newConv, ...prev]);
    setActiveId(newConv.id);
  };

  const handleSelectChat = (id) => setActiveId(id);

  const handleDeleteChat = (id) => {
    setConversations((prev) => prev.filter((c) => c.id !== id));

    if (id === activeId) {
      const remaining = conversations.filter((c) => c.id !== id);
      if (remaining.length > 0) {
        setActiveId(remaining[0].id);
      } else {
        const nc = makeNewConversation();
        setConversations([nc]);
        setActiveId(nc.id);
      }
    }
  };

  const deriveTitle = (msgs) => {
    const first = msgs.find(
      (m) => m.sender === "user" && m.text?.trim()
    );
    if (!first) return "New Chat";
    const text = first.text.trim();
    return text.length > 28 ? text.slice(0, 28) + "…" : text;
  };

  const upsertActiveMessages = (msgs) => {
    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversation.id
          ? { ...c, messages: msgs, title: deriveTitle(msgs) }
          : c
      )
    );
  };


  /* ----------------------------------------------------
     UI + SIDEBAR (NO CHANGES MADE)
  ---------------------------------------------------- */
  const renderSidebar = (opts = { closeDrawer: false }) => (
    <>
      <div
        className="d-flex align-items-center"
        style={{ marginBottom: "20px", gap: "10px" }}
      >
        <img
          src={wizardSidebarLogo}
          alt="Wizard Logo"
          style={{ width: "42px", height: "42px" }}
        />
        <span style={{ fontSize: "20px", fontWeight: "bold" }}>
          MED Tech-Wizard
        </span>
      </div>

      <div style={{ marginBottom: "14px" }}>
        <button
          className="new-chat-btn"
          onClick={() => {
            handleNewChat();
            if (opts.closeDrawer) opts.closeDrawer();
          }}
        >
          + New Chat
        </button>
      </div>

      <div className="sidebar-section" style={{ flex: 1, overflowY: "auto" }}>
        <h3>Recent</h3>

        {conversations.map((c) => {
          const isActive = c.id === activeId;
          const title =
            c.title === "New Chat"
              ? deriveTitle(c.messages)
              : c.title;

          return (
            <div
              key={c.id}
              className="sidebar-item"
              style={{
                fontWeight: isActive ? 700 : 400,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <button
                onClick={() => {
                  handleSelectChat(c.id);
                  if (opts.closeDrawer) opts.closeDrawer();
                }}
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  color: "inherit",
                  display: "flex",
                  gap: "10px",
                  flex: 1,
                  textAlign: "left",
                }}
              >
                <span>💬</span>
                <span
                  style={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {title}
                </span>
              </button>

              <button
                className="delete-chat-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDeleteChat(c.id);
                }}
                title="Delete chat"
              >
                🗑️
              </button>
            </div>
          );
        })}
      </div>

      <div
        style={{
          marginTop: "20px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <button
          className="icon-btn theme-toggle"
          onClick={() => {
            toggleTheme();
            if (opts.closeDrawer) opts.closeDrawer();
          }}
          title="Toggle Theme"
        >
          <svg
            width="30"
            height="30"
            viewBox="0 0 24 24"
            style={{
              color: mode === "dark" ? "#fff" : "#222",
            }}
          >
            <circle cx="12" cy="12" r="16" fill="currentColor" opacity="0.10" />
            <path
              fill="currentColor"
              d="M21 12.8A9 9 0 0111.2 3a7 7 0 009.8 9.8z"
            />
          </svg>
        </button>

        <div className="user-avatar">YN</div>
      </div>
    </>
  );

  return (
    <>
      <div className="full-layout">
        <aside className="sidebar d-none d-md-flex" style={{ flexDirection: "column" }}>
          {renderSidebar()}
        </aside>

        {/* -------------------------------
            PASS NEW PROPS TO CHATBOT
        -------------------------------- */}
        <Chatbot
          mode={mode}
          changeMode={changeMode}
          messages={activeConversation?.messages || []}
          onMessagesChange={upsertActiveMessages}
          sessionId={sessionId}
          conversationId={activeConversation?.id}
          userEmail={userEmail}
        />
      </div>

      <div
        className="offcanvas offcanvas-start"
        id="mobileSidebar"
        tabIndex="-1"
        style={{
          width: "260px",
          background: "rgba(0,0,0,0.4)",
          backdropFilter: "blur(10px)",
        }}
      >
        <div className="offcanvas-header">
          <h5 className="offcanvas-title">Menu</h5>
          <button
            className="btn-close btn-close-white"
            data-bs-dismiss="offcanvas"
          ></button>
        </div>

        <div className="offcanvas-body">
          {renderSidebar({
            closeDrawer: () =>
              document
                .querySelector("#mobileSidebar .btn-close")
                ?.click(),
          })}
        </div>
      </div>
    </>
  );
}

export default App;