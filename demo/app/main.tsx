import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import AppPage from "../../app/app/page";
import Home from "../../app/page";
import { call, failure, messages, path, person, version, viewAs } from "./backend";
import { PEOPLE, type PersonId } from "./seed";

const ids = Object.keys(PEOPLE) as PersonId[];
const first = (id: PersonId) => PEOPLE[id].name.split(" ")[0];

function Notice() {
  const who = person.use();
  return (
    <header className="demo-bar">
      <p>
        <b>LendLoop helps neighbours lend each other tools.</b> This is the whole app, backend included, running in your
        browser with made-up people.
      </p>
      <div className="demo-people" role="group" aria-label="View as">
        <span>View as</span>
        {ids.map((id) => (
          <button key={id} aria-pressed={who === id} title={`${PEOPLE[id].name}, ${PEOPLE[id].note}`} onClick={() => viewAs(id)}>
            {first(id)}
          </button>
        ))}
      </div>
      <nav>
        <a href="tour.html">How it works</a>
        <a href="https://github.com/csjony/lendloop">Source</a>
      </nav>
    </header>
  );
}

/** What the n8n workflows received and sent, newest first. */
function Automations() {
  const log = messages.use();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [note, setNote] = useState("");
  const seen = useRef(0);
  useEffect(() => {
    if (open) seen.current = log.length;
    setUnread(log.length - seen.current);
  }, [log, open]);

  async function runOverdue() {
    const n = (await call("overdue")) as number;
    version.set(version.get() + 1);
    setNote(n ? "" : "Nobody else to remind today: each overdue loan gets one reminder a day.");
  }

  return (
    <aside className={open ? "demo-log open" : "demo-log"} aria-label="Messages sent">
      <button className="demo-log-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        Messages sent {unread > 0 && !open && <span className="count">{unread}</span>}
        <span aria-hidden="true">{open ? "–" : "+"}</span>
      </button>
      {open && (
        <div className="demo-log-body">
          <p className="muted small">
            Each request, answer and return goes to n8n as a signed webhook. The demo&apos;s stand-in checks the signature,
            then shows the message n8n would send.
          </p>
          <button className="secondary" onClick={runOverdue}>
            Run the morning overdue check
          </button>
          {note && <p className="small">{note}</p>}
          <ul>
            {log.map((m, i) => (
              <li key={log.length - i}>
                <b>{m.title}</b>
                <span>{m.detail}</span>
                <details>
                  <summary>Signature checked · see the data</summary>
                  <pre>{JSON.stringify(m.body, null, 2)}</pre>
                </details>
              </li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}

function Demo() {
  const at = path.use();
  const who = person.use();
  const broken = failure.use();
  useEffect(() => {
    document.getElementById("boot")?.remove();
  }, []);
  return (
    <>
      <Notice />
      {broken ? (
        <main className="container">
          <p className="error">The demo could not start in this browser ({broken}).</p>
          <p>
            <a href="tour.html">See the tour with pictures instead</a>.
          </p>
        </main>
      ) : at === "/" ? (
        <Home />
      ) : (
        <AppPage key={who} />
      )}
      {!broken && <Automations />}
    </>
  );
}

createRoot(document.getElementById("root")!).render(<Demo />);
