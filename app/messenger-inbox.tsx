import { ChatSoundControls, useChatSound } from "./chat-sound";
import { createPortal } from "react-dom";
import { useState, useEffect, useRef } from "react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Textarea } from "../components/ui/textarea";
import { Bubble, BubbleContent } from "../components/ui/bubble";
import {
  ArrowLeft,
  PictureInPicture2,
  MessageCircle,
  Paperclip,
  FolderInput,
  FolderOpen,
  Send,
  Search,
  X,
  PenSquare,
  Users,
  Download,
} from "lucide-react";
import FolderBrowser from "./folder-browser";
import VoiceMemo from "./voice-memo";
import { assetTree } from "../lib/asset-tree";
import { useWorkspace, FilePreview } from "./operations";
import { ProfileAvatar } from "./local-accounts";
import {
  getState,
  user,
  people,
  mutate,
  conversation,
  addAsset,
  fileURL,
  downloadFile,
} from "../lib/preview-store";
import {
  ensureTeamChat,
  directChat,
  sendChatMedia,
} from "../lib/chat-media";
export default function MessengerInbox({
  active = true,
  floating = false,
  onClose,
  onExpand,
  onUnread = () => {},
  requestedConversation = "",
}: any) {
  const s = useWorkspace(),
    me = user(),
    [cid, C] = useState("team"),
    [list, List] = useState(false),
    [newDM, DM] = useState(false),
    [query, Q] = useState(""),
    [search, S] = useState(""),
    [text, T] = useState(""),
    [reply, R] = useState<any>(null),
    [editing, Edit] = useState(""),
    [files, F] = useState<File[]>([]),
    [assets, A] = useState<string[]>([]),
    [picker, Pick] = useState(false),
    [busy, B] = useState(false),
    [error, E] = useState("");
  const fileInput = useRef<HTMLInputElement>(null),
    end = useRef<HTMLDivElement>(null),
    uploaded = useRef(new Map<File, string>());
  const [pop, Pop] = useState<Window | null>(null);
  const [filing, setFiling] = useState<any>(null);
  const [spot, setSpot] = useState<any>(() => {
    try {
      return JSON.parse(localStorage.getItem("wam-chat-spot") || "null");
    } catch {
      return null;
    }
  });
  const box = useRef<HTMLElement>(null),
    grab = useRef<any>(null);
  const [, redraw] = useState(0);
  useEffect(() => {
    const fit = () => redraw((n) => n + 1);
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  // The separate window keeps the same light or dark theme as the workspace.
  useEffect(() => {
    const app = document.querySelector("#root .app"),
      host = pop?.document.getElementById("collab-popout");
    if (!app || !host) return;
    const match = () => {
      host.className = app.className + " chat-window-root";
      host.setAttribute("style", app.getAttribute("style") || "");
    };
    match();
    const watch = new MutationObserver(match);
    watch.observe(app, {
      attributes: true,
      attributeFilter: ["class", "style"],
    });
    return () => watch.disconnect();
  }, [pop]);
  useEffect(
    () => () => {
      pop?.close();
    },
    [pop],
  );
  useEffect(() => {
    if (
      requestedConversation &&
      s.conversations.some(
        (c: any) => c.id === requestedConversation && c.members.includes(me.id),
      )
    ) {
      C(requestedConversation);
      List(false);
    }
  }, [requestedConversation, s.conversations.length, me.id]);
  useChatSound(s, me.id);
  const visible = active || floating || !!pop;
  const allowed = s.conversations.filter(
      (c: any) =>
        (c.id === "team" || c.type === "Direct") && c.members.includes(me.id),
    ),
    current = allowed.find((c: any) => c.id === cid) || allowed[0];
  const messages = current
    ? s.messages.filter(
        (m: any) =>
          !m.archived &&
          m.conversationId === current.id &&
          (!search || m.text?.toLowerCase().includes(search.toLowerCase())),
      )
    : [];
  const label = (c: any) =>
    c.id === "team"
      ? "COLLAB chat"
      : c.members
          .filter((id: string) => id !== me.id)
          .map(
            (id: string) =>
              people.find((p) => p.id === id)?.name || "Team member",
          )
          .join(", ");
  useEffect(() => {
    ensureTeamChat();
  }, [me.id, people.length]);
  useEffect(() => {
    onUnread(
      s.messages.filter(
        (m: any) =>
          !m.archived &&
          allowed.some((c: any) => c.id === m.conversationId) &&
          m.sender_id !== me.id &&
          m.created_at > (s.read[me.id + m.conversationId] || ""),
      ).length,
    );
  }, [
    s.messages.length,
    me.id,
    current?.id,
    s.read[me.id + (current?.id || "")],
  ]);
  useEffect(() => {
    if (visible && current && !list) {
      const last = s.messages
        .filter((m: any) => m.conversationId === current.id && !m.archived)
        .at(-1)?.created_at;
      if (last && s.read[me.id + current.id] !== last)
        mutate((s) => (s.read[me.id + current.id] = last));
    }
    end.current?.scrollIntoView({ block: "nearest" });
  }, [visible, current?.id, s.messages.length, list]);
  if (!visible) return null;
  async function popOut() {
    try {
      if (pop && !pop.closed) {
        pop.focus();
        return;
      }
      const api = (window as any).documentPictureInPicture;
      const w: Window = api
        ? await api.requestWindow({ width: 460, height: 650 })
        : window.open("", "wam-collab-chat", "popup=yes,width=460,height=650");
      if (!w) throw Error("Allow pop-ups to open COLLAB chat");
      w.document.title = "COLLAB chat";
      w.document.body.style.margin = "0";
      document
        .querySelectorAll('style,link[rel="stylesheet"]')
        .forEach((el) => w.document.head.appendChild(el.cloneNode(true)));
      const host = w.document.createElement("div");
      host.id = "collab-popout";
      const app = (pop?.document || document).querySelector(
        ".app",
      ) as HTMLElement;
      host.className = (app?.className || "app") + " chat-window-root";
      if (app) host.setAttribute("style", app.getAttribute("style") || "");
      w.document.body.replaceChildren(host);
      w.addEventListener("pagehide", () => Pop(null), { once: true });
      Pop(w);
    } catch (e: any) {
      E(e.message);
    }
  }
  const wide = window.innerWidth > 800;
  // Keep the whole header on screen, so the box can always be grabbed again.
  function place(p: any) {
    const w = box.current?.offsetWidth || 410,
      h = box.current?.offsetHeight || 560;
    return {
      x: Math.max(8, Math.min(p.x, window.innerWidth - w - 8)),
      y: Math.max(8, Math.min(p.y, window.innerHeight - h - 8)),
    };
  }
  const at = place(spot || { x: window.innerWidth, y: 104 });
  const dragProps =
    floating && !pop && wide
      ? {
          title: "Drag to move",
          onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
            if (
              e.button ||
              (e.target as HTMLElement).closest(
                "button,summary,input,label,.chat-sound-panel",
              )
            )
              return;
            const r = box.current!.getBoundingClientRect();
            grab.current = { x: e.clientX - r.left, y: e.clientY - r.top };
            e.currentTarget.setPointerCapture(e.pointerId);
          },
          onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
            if (grab.current)
              setSpot(
                place({
                  x: e.clientX - grab.current.x,
                  y: e.clientY - grab.current.y,
                }),
              );
          },
          onPointerUp: () => {
            if (!grab.current) return;
            grab.current = null;
            try {
              localStorage.setItem("wam-chat-spot", JSON.stringify(spot));
            } catch {}
          },
          onPointerCancel: () => {
            grab.current = null;
          },
        }
      : {};
  const tree = assetTree(s.records);
  const canFile = (a: any) =>
    me.role !== "viewer" &&
    (me.role === "owner" || a.createdById === me.id || !a.folder);
  function fileAway(folder: string) {
    try {
      mutate((st) => {
        const a = st.records.find((r: any) => r.id === filing.id);
        a.folder = folder;
        a.dealership = tree.dealershipOf(folder);
        a.updated = new Date().toISOString();
      }, "Saved " + filing.title + " to a folder");
      setFiling(null);
    } catch (e: any) {
      E(e.message);
    }
  }
  function open(id: string) {
    C(id);
    List(false);
    R(null);
    Edit("");
    T("");
    F([]);
    A([]);
    E("");
    DM(false);
  }
  async function send(e: any) {
    e.preventDefault();
    if (!current) return;
    B(true);
    E("");
    const failed: File[] = [];
    let failures: string[] = [];
    try {
      conversation(current.id);
      if (editing) {
        if (!text.trim()) throw Error("Enter message text");
        mutate((s) => {
          const m = s.messages.find(
            (m: any) =>
              m.id === editing &&
              m.conversationId === current.id &&
              m.sender_id === me.id,
          );
          if (!m) throw Error("Only the sender can edit this message");
          m.text = text;
          m.edited = true;
        });
        Edit("");
        T("");
        return;
      }
      const ids = [...assets];
      for (const file of files) {
        try {
          let id = uploaded.current.get(file);
          if (!id) {
            id = await addAsset(file, {
              privateConversation: current.id,
              chatUploadPending: true,
              uploadedBy: me.name,
            });
            uploaded.current.set(file, id);
          }
          ids.push(id);
        } catch (e: any) {
          failed.push(file);
          failures.push(file.name + ": " + e.message);
        }
      }
      if (!text.trim() && !ids.length)
        throw Error(failures.join(" · ") || "Write a message or attach media");
      sendChatMedia(current.id, { text, assetIds: ids, replyTo: reply?.id });
      T("");
      F(failed);
      A([]);
      R(null);
      if (failures.length)
        E("Message sent with available files. Retry: " + failures.join(" · "));
    } catch (e: any) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  const conversationList = (
    <div className="inbox-conversations">
      <div className="inbox-list-title">
        <h2>Chats</h2>
        <Button
          variant="ghost"
          size="icon"
          aria-label="New direct message"
          onClick={() => {
            DM(!newDM);
            Q("");
          }}
        >
          <PenSquare size={18} />
        </Button>
      </div>
      <div className="inbox-search">
        <Search size={15} />
        <Input
          aria-label="Search people and chats"
          placeholder={newDM ? "Choose a person…" : "Search chats…"}
          value={query}
          onChange={(e) => Q(e.target.value)}
        />
      </div>
      {newDM ? (
        <>
          <small className="inbox-hint">New direct message</small>
          {people
            .filter(
              (p) =>
                p.id !== me.id &&
                p.active !== false &&
                p.name.toLowerCase().includes(query.toLowerCase()),
            )
            .map((p) => (
              <Button
                variant="ghost"
                className="chat-row"
                key={p.id}
                onClick={() => {
                  try {
                    open(directChat(p.id));
                  } catch (e: any) {
                    E(e.message);
                  }
                }}
              >
                <ProfileAvatar id={p.id} />
                <div>
                  <b>
                    {p.name}{" "}
                    <span
                      className={
                        p.online ? "presence-dot online" : "presence-dot"
                      }
                      aria-label={p.online ? "Online" : "Offline"}
                    />
                  </b>
                  <small>
                    {p.role === "executive"
                      ? "Executive reviewer"
                      : p.role === "owner"
                        ? "Marketing lead"
                        : "Team member"}
                  </small>
                </div>
              </Button>
            ))}
        </>
      ) : (
        allowed
          .filter((c: any) =>
            label(c).toLowerCase().includes(query.toLowerCase()),
          )
          .sort((a: any, b: any) =>
            a.id === "team" ? -1 : b.id === "team" ? 1 : 0,
          )
          .map((c: any) => {
            const last = s.messages
                .filter((m: any) => m.conversationId === c.id && !m.archived)
                .at(-1),
              unread = s.messages.filter(
                (m: any) =>
                  m.conversationId === c.id &&
                  !m.archived &&
                  m.sender_id !== me.id &&
                  m.created_at > (s.read[me.id + c.id] || ""),
              ).length;
            return (
              <Button
                variant="ghost"
                className={
                  "chat-row " + (current?.id === c.id ? "current" : "")
                }
                key={c.id}
                onClick={() => open(c.id)}
              >
                {c.id === "team" ? (
                  <span className="team-chat-avatar">
                    <Users size={22} />
                  </span>
                ) : (
                  <ProfileAvatar
                    id={c.members.find((id: string) => id !== me.id)}
                  />
                )}
                <div>
                  <b>{label(c)}</b>
                  <small>
                    {last?.text ||
                      (last?.attachments?.length || last?.attachment_id
                        ? "Shared media"
                        : c.id === "team"
                          ? "One shared team conversation"
                          : "Start a conversation")}
                  </small>
                </div>
                {unread > 0 && <span className="chat-unread">{unread}</span>}
              </Button>
            );
          })
      )}
      <small className="inbox-hint">
        Local preview · messages stay on this device
      </small>
    </div>
  );
  const panel = (
    <section
      className={
        "team-messenger inbox-messenger " +
        (floating && !pop ? "messenger-popout" : "messenger-page") +
        (list ? " show-chat-list" : "")
      }
      ref={box}
      style={
        floating && !pop && wide
          ? { left: at.x, top: at.y, right: "auto", bottom: "auto" }
          : undefined
      }
      aria-label="Messenger"
    >
      <div className="inbox-top" {...dragProps}>
        <div>
          <MessageCircle size={18} />
          <b>COLLAB chat</b>
        </div>
        <div>
          <ChatSoundControls key={me.id} id={me.id} />
          <Button
            variant="ghost"
            size="icon"
            aria-label="Pop out COLLAB chat"
            title={pop ? "Chat is in its own window" : "Pop out to its own window"}
            onClick={popOut}
          >
            <PictureInPicture2 size={17} />
          </Button>
          {onClose && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Close Messenger"
              onClick={() => {
                if (pop) {
                  pop.close();
                  Pop(null);
                } else onClose?.();
              }}
            >
              <X size={18} />
            </Button>
          )}
        </div>
      </div>
      <div className="inbox-layout">
        {conversationList}
        <div className="inbox-thread">
          {current ? (
            <>
              <div className="inbox-thread-head">
                <Button
                  variant="ghost"
                  size="icon"
                  className="chat-back"
                  aria-label="Show chats"
                  onClick={() => List(true)}
                >
                  <ArrowLeft size={19} />
                </Button>
                {current.id === "team" ? (
                  <span className="team-chat-avatar">
                    <Users size={19} />
                  </span>
                ) : (
                  <ProfileAvatar
                    id={current.members.find((id: string) => id !== me.id)}
                  />
                )}
                <div>
                  <h3>{label(current)}</h3>
                  <small>
                    {people
                      .filter((p) => p.id !== me.id && p.online)
                      .map((p) => p.name)
                      .join(", ") || "No teammates online"}
                    {people.some((p) => p.id !== me.id && p.online)
                      ? " online"
                      : ""}
                  </small>
                  <small>
                    {current.id === "team"
                      ? current.members.length +
                        " team members · " +
                        people
                          .filter((p) => p.id !== me.id && p.online)
                          .map((p) => p.name)
                          .join(", ") +
                        (people.some((p) => p.id !== me.id && p.online)
                          ? " online"
                          : "Nobody else online")
                      : "Private conversation"}
                  </small>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="New direct message"
                  onClick={() => {
                    List(true);
                    DM(true);
                  }}
                >
                  <PenSquare size={17} />
                </Button>
              </div>
              <div className="inbox-thread-search">
                <Input
                  aria-label="Search messages"
                  placeholder="Search this chat…"
                  value={search}
                  onChange={(e) => S(e.target.value)}
                />
              </div>
              <div className="inbox-messages" role="log" aria-label="Messages">
                {messages.map((m: any) => {
                  const ids =
                    m.attachments || [m.attachment_id].filter(Boolean);
                  return (
                    <article
                      className={
                        "message-row " + (m.sender_id === me.id ? "mine" : "")
                      }
                      key={m.id}
                    >
                      <small>
                        {m.sender_name} ·{" "}
                        {new Date(m.created_at).toLocaleTimeString("en-US", {
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                        {m.edited ? " · edited" : ""}
                      </small>
                      {m.replyTo && (
                        <small>
                          ↳{" "}
                          {s.messages.find(
                            (x: any) =>
                              x.id === m.replyTo &&
                              x.conversationId === current.id,
                          )?.text || "Media reply"}
                        </small>
                      )}
                      <Bubble variant="secondary" className="suite-bubble">
                        <BubbleContent>
                          {m.text && <p>{m.text}</p>}
                          {ids.map((id: string) => {
                            const a = s.records.find((r: any) => r.id === id);
                            return (
                              <div className="chat-attachment" key={id}>
                                {a && /^(video|audio)\//.test(a.type || "") && (
                                  <div className="chat-attachment-player">
                                    <FilePreview id={id} type={a.type} />
                                  </div>
                                )}
                                {a && !/^(video|audio)\//.test(a.type || "") && (
                                  <button
                                    type="button"
                                    className="chat-attachment-preview"
                                    aria-label={"Open " + (a.title || "attachment")}
                                    onClick={async () => {
                                      try {
                                        const u = await fileURL(id);
                                        if (u) window.open(u, "_blank", "noopener");
                                        else E("This file isn’t available.");
                                      } catch (e: any) {
                                        E(e.message);
                                      }
                                    }}
                                  >
                                    <FilePreview id={id} type={a.type} controls={false} />
                                  </button>
                                )}
                                <div className="chat-attachment-bar">
                                  <span className="chat-attachment-name" title={a?.title}>
                                    {a?.title || "Attachment"}
                                    {a?.folder && (
                                      <small>
                                        {tree
                                          .chain(a.folder)
                                          .map((c: any) => c.title)
                                          .join(" › ")}
                                      </small>
                                    )}
                                  </span>
                                  {a && canFile(a) && (
                                    <button
                                      type="button"
                                      className="chat-attachment-download chat-attachment-file"
                                      aria-label={"Save " + a.title + " to a folder"}
                                      title="Save to folder"
                                      onClick={() => setFiling(a)}
                                    >
                                      <FolderInput size={15} />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="chat-attachment-download"
                                    aria-label={"Download " + (a?.title || "attachment")}
                                    title="Download"
                                    onClick={async () => {
                                      try {
                                        await downloadFile(id, a?.originalName || a?.title || "attachment");
                                      } catch (e: any) {
                                        E(e.message);
                                      }
                                    }}
                                  >
                                    <Download size={15} />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                          {m.annotation && (
                            <Button
                              variant="ghost"
                              onClick={() => {
                                sessionStorage.setItem(
                                  "wam-seek",
                                  JSON.stringify(m.annotation),
                                );
                                window.dispatchEvent(
                                  new CustomEvent("wam-open-review", {
                                    detail: m.annotation,
                                  }),
                                );
                                onClose?.();
                              }}
                            >
                              ▶ Open video at marked time
                            </Button>
                          )}
                        </BubbleContent>
                      </Bubble>
                      <div className="inbox-message-actions">
                        <Button variant="ghost" onClick={() => R(m)}>
                          Reply
                        </Button>
                        {m.sender_id === me.id && (
                          <>
                            <Button
                              variant="ghost"
                              onClick={() => {
                                Edit(m.id);
                                T(m.text || "");
                              }}
                            >
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              onClick={() => {
                                if (confirm("Delete this message?"))
                                  mutate(
                                    (s) =>
                                      (s.messages.find(
                                        (x: any) => x.id === m.id,
                                      ).archived = true),
                                  );
                              }}
                            >
                              Delete
                            </Button>
                          </>
                        )}
                      </div>
                    </article>
                  );
                })}
                {!messages.length && (
                  <div className="inbox-empty">
                    <MessageCircle size={32} />
                    <h3>{label(current)}</h3>
                    <small>
                      {people
                        .filter((p) => p.id !== me.id && p.online)
                        .map((p) => p.name)
                        .join(", ") || "No teammates online"}
                      {people.some((p) => p.id !== me.id && p.online)
                        ? " online"
                        : ""}
                    </small>
                    <p>
                      Start with a message, photo, video or voice memo.
                    </p>
                  </div>
                )}
                <div ref={end} />
              </div>
              {error && (
                <div className="inbox-error" role="alert">
                  {error}
                </div>
              )}
              <form className="inbox-compose" onSubmit={send}>
                {reply && (
                  <div className="compose-context">
                    <small>
                      Reply to {reply.sender_name}: {reply.text || "Media"}
                    </small>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Cancel reply"
                      onClick={() => R(null)}
                    >
                      <X size={14} />
                    </Button>
                  </div>
                )}
                {editing && (
                  <div className="compose-context">
                    <small>Editing your message</small>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        Edit("");
                        T("");
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                )}
                {(files.length > 0 || assets.length > 0) && (
                  <div className="chat-pending-files">
                    {files.map((f, i) => (
                      <div key={"file" + i}>
                        {f.type.startsWith("image/") && (
                          <PendingThumb file={f} />
                        )}
                        <span>{f.name}</span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={"Remove " + f.name}
                          onClick={() => F(files.filter((_, j) => i !== j))}
                        >
                          <X size={13} />
                        </Button>
                      </div>
                    ))}
                    {assets.map((id) => (
                      <div key={id}>
                        <span>
                          {s.records.find((r: any) => r.id === id)?.title}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Remove selected asset"
                          onClick={() => A(assets.filter((x) => x !== id))}
                        >
                          <X size={13} />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="compose-input-row">
                  <Textarea
                    aria-label="Message"
                    placeholder="Message… (paste images with Ctrl/⌘+V)"
                    rows={2}
                    maxLength={4000}
                    value={text}
                    onChange={(e) => T(e.target.value)}
                    onPaste={(e) => {
                      // Paste screenshots / copied images straight into chat.
                      if (editing) return;
                      const pasted = Array.from(e.clipboardData?.items || [])
                        .filter((it) => it.kind === "file")
                        .map((it) => it.getAsFile())
                        .filter(Boolean) as File[];
                      if (!pasted.length) return;
                      e.preventDefault();
                      const stamp = new Date()
                        .toISOString()
                        .slice(0, 19)
                        .replace(/[:T]/g, "-");
                      F([
                        ...files,
                        ...pasted.map((f, i) =>
                          !f.name || f.name === "image.png"
                            ? new File(
                                [f],
                                "Pasted image " + stamp + (i ? "-" + i : "") +
                                  "." + ((f.type.split("/")[1] || "png").replace("jpeg", "jpg")),
                                { type: f.type || "image/png" },
                              )
                            : f,
                        ),
                      ]);
                    }}
                    onDragOver={(e) => {
                      if (e.dataTransfer.types.includes("Files")) e.preventDefault();
                    }}
                    onDrop={(e) => {
                      if (editing || !e.dataTransfer.files.length) return;
                      e.preventDefault();
                      F([...files, ...Array.from(e.dataTransfer.files)]);
                    }}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        !e.shiftKey &&
                        !e.nativeEvent.isComposing
                      ) {
                        e.preventDefault();
                        if (text.trim() || files.length || assets.length)
                          e.currentTarget.form?.requestSubmit();
                      }
                    }}
                  />
                  <Button
                    type="submit"
                    className="primary chat-send"
                    size="icon"
                    aria-label={
                      editing ? "Save edited message" : "Send message"
                    }
                    disabled={
                      busy || (!text.trim() && !files.length && !assets.length)
                    }
                  >
                    <Send size={18} />
                  </Button>
                </div>
                <div className="compose-tools">
                  <input
                    ref={fileInput}
                    type="file"
                    multiple
                    hidden
                    onChange={(e) => {
                      F([...files, ...Array.from(e.target.files || [])]);
                      e.target.value = "";
                    }}
                  />
                  <button
                    type="button"
                    className="chat-tool"
                    aria-label="Attach photos, videos or documents"
                    title="Photo, video or document"
                    disabled={busy || !!editing}
                    onClick={() => fileInput.current?.click()}
                  >
                    <Paperclip size={18} />
                  </button>
                  <VoiceMemo
                    disabled={busy || !!editing}
                    onError={E}
                    onFile={(file: File) => F((v) => [...v, file])}
                  />
                  <button
                    type="button"
                    className="chat-tool"
                    aria-label="Add from Assets"
                    title="Add from Assets"
                    disabled={busy || !!editing}
                    onClick={() => Pick(true)}
                  >
                    <FolderOpen size={18} />
                  </button>
                  <small>
                    {busy
                      ? "Saving…"
                      : ""}
                  </small>
                </div>
              </form>
            </>
          ) : (
            <div className="inbox-empty">
              <p>Choose a chat.</p>
            </div>
          )}
        </div>
      </div>
      {picker && (
        <FolderBrowser
          title="Add from Assets"
          action="Attach"
          taken={assets}
          onDone={(ids: string[]) => {
            A([...new Set([...assets, ...ids])]);
            Pick(false);
          }}
          onClose={() => Pick(false)}
        />
      )}
      {filing && (
        <FolderBrowser
          mode="folder"
          title={"Save “" + filing.title + "”"}
          action="Save here"
          note={
            filing.privateConversation && filing.privateConversation !== "team"
              ? "Shared in a private chat, so only people in that chat will see it in the folder."
              : ""
          }
          onDone={fileAway}
          onClose={() => setFiling(null)}
        />
      )}
    </section>
  );
  return pop && !pop.closed
    ? createPortal(panel, pop.document.getElementById("collab-popout")!)
    : panel;
}
function PendingThumb({ file }: { file: File }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url ? <img className="chat-pending-thumb" src={url} alt="" /> : null;
}
