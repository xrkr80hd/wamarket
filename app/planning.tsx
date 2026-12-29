import TeamStatus from "./team-status";
import {ChevronLeft, ChevronRight} from "lucide-react";
import { useState } from "react";
import { useWorkspace, RecordEditor, LocationSelect } from "./operations";
import {
  saveRecord,
  mutate,
  people,
  user,
  workflow,
} from "../lib/preview-store";
import { chicagoDate } from "../lib/daily-quotes";
export function PlanningCalendar({ onOpen }: any = {}) {
  const s = useWorkspace(),
    [view, V] = useState("Month"),
    [date, D] = useState(chicagoDate()),
    [loc, L] = useState(""),
    [who, W] = useState(""),
    [edit, E] = useState<any>(null),
    [preview, P] = useState(""),
    [showBusiness, ShowBusiness] = useState(true),
    [showMine, ShowMine] = useState(true),
    [mine, Mine] = useState<any>(null);
  const business = s.records.filter(
    (r: any) =>
      ["event", "project", "video", "content", "todo"].includes(r.kind) &&
      !r.archived &&
      r.date &&
      (!loc || r.dealership === loc || r.dealerships?.includes(loc)) &&
      (!who || r.owner === who),
  );
  // Personal schedule: lives in each person's private store, never shared.
  const personal = ((s.personal || {})[user().id] || [])
    .filter((e: any) => e.entryType === "event" && e.date)
    .map((e: any) => ({ ...e, kind: "personal", personal: true }));
  let entries = [
    ...(showBusiness ? business : []),
    ...(showMine ? personal : []),
  ];
  function savePersonal(ev: any) {
    mutate((st: any) => {
      const list = ((st.personal ||= {})[user().id] ||= []);
      const i = list.findIndex((x: any) => x.id === ev.id);
      const clean = { ...ev, entryType: "event" };
      delete clean.kind;
      delete clean.personal;
      if (i >= 0) list[i] = clean;
      else list.push({ ...clean, id: crypto.randomUUID() });
    });
  }
  function removePersonal(id: string) {
    mutate((st: any) => {
      st.personal[user().id] = (st.personal[user().id] || []).filter(
        (x: any) => x.id !== id,
      );
    });
  }
  const dt = new Date(date + "T12:00:00"),
    start = new Date(dt.getFullYear(), dt.getMonth(), 1),
    end = new Date(dt.getFullYear(), dt.getMonth() + 1, 0);
  const str = (d: Date) =>
    d.getFullYear() +
    "-" +
    String(d.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(d.getDate()).padStart(2, "0");
  let days: Date[] = [];
  if (view === "Month") {
    const first = new Date(start);
    first.setDate(1 - start.getDay());
    days = Array.from({ length: 42 }, (_, i) => {
      const d = new Date(first);
      d.setDate(d.getDate() + i);
      return d;
    });
  } else if (view === "Week") {
    const first = new Date(dt);
    first.setDate(dt.getDate() - dt.getDay());
    days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(first);
      d.setDate(d.getDate() + i);
      return d;
    });
  }
  function forDay(day: string) {
    return entries.filter(
      (r: any) =>
        r.date === day ||
        (r.recurrence === "Weekly" &&
          r.date < day &&
          new Date(r.date + "T12:00:00").getDay() ===
            new Date(day + "T12:00:00").getDay()),
    );
  }
  function openDay(day: string) {
    if (forDay(day).length) P(day);
    else
      E({
        kind: "content",
        date: day,
        title: "",
        status: "Draft",
        owner: user().name,
      });
  }
  function shift(n: number) {
    const d = new Date(dt);
    if (view === "Week") d.setDate(d.getDate() + n * 7);
    else {
      const day = d.getDate();
      d.setDate(1);
      d.setMonth(d.getMonth() + n);
      d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth()+1, 0).getDate()));
    }
    D(str(d));
  }
  function reschedule(id: string, target: string) {
    const p = personal.find((x: any) => x.id === id);
    if (p) return savePersonal({ ...p, date: target });
    const r = s.records.find((r: any) => r.id === id);
    if (!r) return;
    let endDate = r.endDate;
    if (endDate) {
      const diff = Date.parse(target) - Date.parse(r.date);
      endDate = new Date(Date.parse(endDate) + diff).toISOString().slice(0, 10);
    }
    saveRecord({ ...r, date: target, endDate });
  }
  return (
    <>
      <div className="calendar-toolbar" aria-label="Calendar controls">
        <div className="calendar-actions">
        <button
          className="primary"
          onClick={() =>
            E({
              kind: "event",
              title: "",
              date,
              status: "Planned",
              owner: user().name,
            })
          }
        >
          ＋ Business entry
        </button>
        <button
          className="calendar-mine-button"
          onClick={() => Mine({ title: "", date, time: "", notes: "" })}
        >
          ＋ My event
        </button>
        </div>
        <div className="calendar-navigation" role="group" aria-label="Calendar navigation">
        <select
          aria-label="Calendar view"
          value={view}
          onChange={(e) => V(e.target.value)}
        >
          {["Month", "Week", "Agenda"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <button type="button" className="calendar-arrow" onClick={() => shift(-1)} aria-label="Previous period"><ChevronLeft size={18} aria-hidden="true" /></button>
        <input
          type="date"
          aria-label="Calendar date"
          value={date}
          onChange={(e) => {if(e.target.value) D(e.target.value)}}
        />
        <button type="button" className="calendar-arrow" onClick={() => shift(1)} aria-label="Next period"><ChevronRight size={18} aria-hidden="true" /></button>
        </div>
        <div className="calendar-filters">
        <LocationSelect value={loc} onChange={L} />
        <select
          aria-label="Calendar assignee"
          value={who}
          onChange={(e) => W(e.target.value)}
        >
          <option value="">All people</option>
          {people.map((p) => (
            <option key={p.id}>{p.name}</option>
          ))}
        </select>
        </div>
      </div>
      <div className="calendar-layers" role="group" aria-label="Calendar layers">
        <label className="layer-business">
          <input
            type="checkbox"
            checked={showBusiness}
            onChange={(e) => ShowBusiness(e.target.checked)}
          />
          <i aria-hidden="true" /> Business
        </label>
        <label className="layer-personal">
          <input
            type="checkbox"
            checked={showMine}
            onChange={(e) => ShowMine(e.target.checked)}
          />
          <i aria-hidden="true" /> My schedule <small>(only you see this)</small>
        </label>
      </div>
      <h2 className="calendar-period-title">
        {view === "Week" && days.length ? `${days[0].toLocaleDateString("en-US",{month:"short",day:"numeric"})} – ${days[6].toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"})}` : dt.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
      </h2>
      <p className="calendar-help">
        Tap an empty day to plan content. Tap a day or item for a quick
        overview.
      </p>
      {view === "Agenda" ? (
        <div className="card panel">
          {entries
            .sort((a: any, b: any) => a.date.localeCompare(b.date))
            .filter((r: any) => r.date >= str(start) && r.date <= str(end))
            .map((r: any) => (
              <button
                className={"agenda-item" + (r.personal ? " is-personal" : "")}
                key={r.id}
                onClick={() => P(r.date)}
              >
                <b>{r.date}</b>
                <span>{r.title}</span>
                <small>
                  {r.kind} · {r.owner} · {r.status}
                </small>
              </button>
            ))}
        </div>
      ) : (
        <div className="ops-calendar">
          <div className="calendar-weekheads">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
          <div className="calendar-days">
            {days.map((d) => (
              <div
                className={
                  "calendar-day " + (str(d) === chicagoDate() ? "is-today" : "")
                }
                key={str(d)}
                tabIndex={0}
                role="button"
                aria-label={"Plan content on " + str(d)}
                onClick={(e) => {
                  if (
                    !(e.target as HTMLElement).closest("button,input,select,a")
                  )
                    openDay(str(d));
                }}
                onKeyDown={(e) => {
                  if (
                    e.target === e.currentTarget &&
                    (e.key === "Enter" || e.key === " ")
                  ) {
                    e.preventDefault();
                    openDay(str(d));
                  }
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  reschedule(e.dataTransfer.getData("text/plain"), str(d));
                }}
              >
                <div className="calendar-day-heading">
                  <button
                    className="day-number"
                    aria-label={"Plan content on " + str(d)}
                    onClick={() => openDay(str(d))}
                  >
                    {d.getDate()}
                  </button>
                  {forDay(str(d)).length > 0 && (
                    <button
                      className="calendar-day-count"
                      onClick={() => P(str(d))}
                    >
                      {forDay(str(d)).length}{" "}
                      {forDay(str(d)).length === 1 ? "event" : "events"}
                    </button>
                  )}
                </div>
                {forDay(str(d))
                  .slice(0, 2)
                  .map((r: any) => (
                    <button
                      className={"calendar-event" + (r.personal ? " is-personal" : "")}
                      title={r.title}
                      key={r.id}
                      draggable
                      onDragStart={(e) =>
                        e.dataTransfer.setData("text/plain", r.id)
                      }
                      onClick={() => P(str(d))}
                    >
                      <small>{r.personal ? (r.time || "Mine") : r.kind}</small>
                      {r.title}
                    </button>
                  ))}
              </div>
            ))}
          </div>
        </div>
      )}
      {preview && (
        <div className="overlay" onClick={() => P("")}>
          <section
            className="modal calendar-day-preview"
            role="dialog"
            aria-modal="true"
            aria-label="Day overview"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modalhead">
              <div>
                <h2>
                  {new Date(preview + "T12:00:00").toLocaleDateString("en-US", {
                    weekday: "long",
                    month: "short",
                    day: "numeric",
                  })}
                </h2>
                <small>{forDay(preview).length} events</small>
              </div>
              <button
                type="button"
                aria-label="Close day overview"
                onClick={() => P("")}
              >
                ×
              </button>
            </div>
            {forDay(preview).map((r: any) => (
              <article key={r.id} className={r.personal ? "is-personal" : ""}>
                <small>
                  {r.personal
                    ? "My schedule" + (r.time ? " · " + r.time : "")
                    : r.kind === "project"
                    ? "Campaign"
                    : r.kind === "todo"
                      ? "Task"
                      : r.kind === "content"
                        ? "Content"
                        : r.kind === "video"
                          ? "Video"
                          : "Event"}{" "}
                  {!r.personal && " · " + r.status}
                </small>
                <h3>{r.title}</h3>
                <p>
                  {String(
                    r.notes ||
                      r.description ||
                      r.objectives ||
                      "No description yet.",
                  ).slice(0, 240)}
                </p>
                {r.owner && <small>{r.owner}</small>}
                {r.personal ? (
                  <div className="ops-actions">
                    <button type="button" onClick={() => { P(""); Mine(r); }}>
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm("Delete this event from your schedule?"))
                          removePersonal(r.id);
                      }}
                    >
                      Delete
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      P("");
                      onOpen ? onOpen(r) : E(r);
                    }}
                  >
                    Show more →
                  </button>
                )}
              </article>
            ))}
            <button
              type="button"
              className="primary"
              onClick={() => {
                E({
                  kind: "content",
                  date: preview,
                  title: "",
                  status: "Draft",
                  owner: user().name,
                });
                P("");
              }}
            >
              ＋ Plan content for this day
            </button>
          </section>
        </div>
      )}
      {edit && <RecordEditor record={edit} onClose={() => E(null)} />}
      {mine && (
        <div className="overlay" onClick={() => Mine(null)}>
          <form
            className="modal personal-event-editor"
            role="dialog"
            aria-modal="true"
            aria-label="My event"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              if (!mine.title.trim() || !mine.date) return;
              savePersonal(mine);
              Mine(null);
            }}
          >
            <div className="modalhead">
              <h2>{mine.id ? "Edit my event" : "New event on my schedule"}</h2>
              <button type="button" aria-label="Close" onClick={() => Mine(null)}>
                ×
              </button>
            </div>
            <p className="calendar-help">Only you can see your schedule.</p>
            <label>
              What
              <input
                required
                autoFocus
                value={mine.title}
                onChange={(e) => Mine({ ...mine, title: e.target.value })}
                placeholder="Dentist, call vendor, day off…"
              />
            </label>
            <div className="ops-formgrid">
              <label>
                Date
                <input
                  type="date"
                  required
                  value={mine.date}
                  onChange={(e) => Mine({ ...mine, date: e.target.value })}
                />
              </label>
              <label>
                Time (optional)
                <input
                  type="time"
                  value={mine.time || ""}
                  onChange={(e) => Mine({ ...mine, time: e.target.value })}
                />
              </label>
            </div>
            <label>
              Notes
              <textarea
                rows={3}
                value={mine.notes || ""}
                onChange={(e) => Mine({ ...mine, notes: e.target.value })}
              />
            </label>
            <button className="primary" type="submit">
              Save to my schedule
            </button>
          </form>
        </div>
      )}
    </>
  );
}
export function TaskBoard({ onReview }: any) {
  const s = useWorkspace(),
    [view, V] = useState("List"),
    [who, W] = useState(""),
    [edit, E] = useState<any>(null),
    [loc, L] = useState("");
  const tasks = [
    ...s.records
      .filter((r: any) => r.kind === "todo" && !r.archived)
      .map((r: any) => ({ ...r, standalone: true })),
    ...s.records
      .filter((r: any) => !r.archived)
      .flatMap((r: any) =>
        (r.tasks || []).map((t: any, index: number) => ({
          ...t,
          id: r.id + ":" + index,
          record: r,
          index,
          owner: t.assignee === "Trav" ? "Travis" : t.assignee,
          date: t.due,
          dealership: r.dealership,
        })),
      ),
  ].filter(
    (t: any) =>
      !t.archived &&
      (!who || t.owner === who) &&
      (!loc || t.dealership === loc),
  );
  const statuses = ["To Do", "In Progress", "Complete"];
  function change(t: any, status: string) {
    if (t.standalone) saveRecord({ ...t, status });
    else
      saveRecord({
        ...t.record,
        tasks: t.record.tasks.map((x: any, i: number) =>
          i === t.index ? { ...x, status } : x,
        ),
      });
  }
  const card = (t: any) => (
    <article
      className="card panel"
      data-select-kind={t.standalone ? "record" : "task"}
      data-select-parent={t.record?.id}
      data-select-id={t.standalone ? t.id : String(t.index)}
      key={t.id}
    >
      <small>
        {t.record?.title || "Independent task"} · {t.dealership || "Group-wide"}
      </small>
      <h3>{t.title}</h3>
      <p>
        {t.owner || "Unassigned"} · {t.date || "No deadline"} ·{" "}
        {t.urgency || "Normal"}
      </p>
      <select
        aria-label={"Status for " + t.title}
        value={t.status || "To Do"}
        onChange={(e) => change(t, e.target.value)}
      >
        {[...new Set([...statuses, t.status].filter(Boolean))].map((x: any) => (
          <option key={x}>{x}</option>
        ))}
      </select>
      {t.annotationId && (
        <button
          onClick={() => {
            const a = s.annotations.find((a: any) => a.id === t.annotationId);
            if (a) {
              sessionStorage.setItem(
                "wam-seek",
                JSON.stringify({ ...a, time: a.start }),
              );
              onReview(a.videoId);
            }
          }}
        >
          Jump to video feedback
        </button>
      )}
      {t.standalone && <button onClick={() => E(t)}>Edit</button>}
      <TeamStatus
        record={t.standalone ? t : t.record}
        taskIndex={t.standalone ? undefined : t.index}
      />
    </article>
  );
  return (
    <>
      <div className="ops-toolbar">
        <button
          className="primary"
          onClick={() =>
            E({ kind: "todo", title: "", status: "To Do", owner: "Travis" })
          }
        >
          ＋ Add task
        </button>
        <select
          aria-label="Task view"
          value={view}
          onChange={(e) => V(e.target.value)}
        >
          {["Kanban", "List", "Calendar"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select
          aria-label="Task assignee"
          value={who}
          onChange={(e) => W(e.target.value)}
        >
          <option value="">All people</option>
          {people.map((p) => (
            <option key={p.id}>{p.name}</option>
          ))}
        </select>
        <LocationSelect value={loc} onChange={L} />
      </div>
      {view === "Calendar" ? (
        <div className="card panel">
          {tasks
            .filter((t: any) => t.date)
            .sort((a: any, b: any) => a.date.localeCompare(b.date))
            .map(card)}
        </div>
      ) : view === "List" ? (
        <div className="ops-cards">{tasks.map(card)}</div>
      ) : (
        <div className="ops-kanban">
          {statuses.map((status) => (
            <section key={status}>
              <h3>
                {status}{" "}
                <small>
                  {
                    tasks.filter((t: any) =>
                      status === "To Do"
                        ? !["In Progress", "Complete"].includes(t.status)
                        : t.status === status,
                    ).length
                  }
                </small>
              </h3>
              {tasks
                .filter((t: any) =>
                  status === "To Do"
                    ? !["In Progress", "Complete"].includes(t.status)
                    : t.status === status,
                )
                .map(card)}
            </section>
          ))}
        </div>
      )}
      {edit && <RecordEditor record={edit} onClose={() => E(null)} />}
    </>
  );
}
export function Reports() {
  const s = useWorkspace(),
    active = s.records.filter((r: any) => !r.archived),
    tasks = active.flatMap((r: any) => r.tasks || []),
    content = active.filter((r: any) => r.kind === "content"),
    counts = workflow.map((status) => [
      status,
      active.filter((r: any) => r.status === status).length,
    ]);
  return (
    <>
      <p className="notice">
        Preview operations only · includes unverified uploaded history and
        sample records. No connected social analytics or verified publication.
      </p>
      <div className="stats">
        {[
          [
            tasks.filter((t: any) => t.status === "Complete").length,
            "Tasks complete",
          ],
          [
            tasks.filter((t: any) => t.status !== "Complete").length,
            "Outstanding tasks",
          ],
          [
            content.filter((r: any) => r.status === "Scheduled").length,
            "Planned as scheduled",
          ],
          [
            content.filter((r: any) => r.status === "Published").length,
            "Marked published (unverified)",
          ],
        ].map(([n, l]) => (
          <div className="card stat" key={l}>
            <small>{l}</small>
            <strong>{n}</strong>
          </div>
        ))}
      </div>
      <div className="twocol">
        <section className="card panel">
          <h2>Campaign & production pipeline</h2>
          {counts.map(([status, n]) => (
            <div className="report-row" key={status}>
              <span>{status}</span>
              <meter
                min="0"
                max={Math.max(1, ...counts.map((x) => Number(x[1])))}
                value={n}
              />
              <b>{n}</b>
            </div>
          ))}
        </section>
        <section className="card panel">
          <h2>Recent activity</h2>
          {s.activity.slice(0, 15).map((a: any) => (
            <p key={a.id}>
              <b>{a.by}</b> · {a.text}
              <small className="block">{new Date(a.at).toLocaleString()}</small>
            </p>
          ))}
        </section>
      </div>
      <section className="card panel">
        <h2>Content per dealership</h2>
        {s.records
          .filter((r: any) => r.kind === "dealership")
          .map((l: any) => (
            <div className="report-row" key={l.id}>
              <span>{l.title}</span>
              <b>
                {
                  active.filter(
                    (r: any) =>
                      ["video", "content", "asset"].includes(r.kind) &&
                      r.dealership === l.title,
                  ).length
                }{" "}
                deliverables / assets
              </b>
            </div>
          ))}
      </section>
    </>
  );
}
