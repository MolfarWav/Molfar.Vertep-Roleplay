// The "Soul" tab reports its unsaved edits to the card editor, which keeps the report in its state. A report that is
// made again after every render loops: "Maximum update depth exceeded" on the first edit of a soul. The loop came from
// `useT` handing out a new function on every render.
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { useRef, useState } from "react";
import type { Root } from "react-dom/client";

// There is no DOM library here, and none is needed: the tree renders nothing, only its effects matter.
const STUBS = ["window", "document", "location", "localStorage", "fetch"] as const;
const g = globalThis as any;
const before = new Map<string, unknown>(STUBS.map((k) => [k, g[k]]));
const doc: any = { nodeType: 9, nodeName: "#document", addEventListener() {}, activeElement: null };
const container: any = { nodeType: 1, nodeName: "DIV", tagName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", ownerDocument: doc, addEventListener() {}, textContent: "" };

let createRoot: typeof import("react-dom/client").createRoot;
let flushSync: typeof import("react-dom").flushSync;
let useT: typeof import("../src/hooks/use-t").useT;
let useRelativeTime: typeof import("../src/hooks/use-t").useRelativeTime;
let useApp: typeof import("../src/lib/store").useApp;
let useSideReport: typeof import("../src/components/dashboard/soul-tab").useSideReport;

beforeAll(async () => {
  g.location = { pathname: "/app/u/roleplay/", origin: "http://x", hash: "", search: "" };
  g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  g.fetch = async () => new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
  // before there is a `document`: some libraries under the tab write their CSS into it as they load
  ({ useSideReport } = await import("../src/components/dashboard/soul-tab"));
  ({ useT, useRelativeTime } = await import("../src/hooks/use-t"));
  ({ useApp } = await import("../src/lib/store"));
  g.window = { document: doc, HTMLIFrameElement: class {} };
  g.document = doc;
  ({ createRoot } = await import("react-dom/client"));
  ({ flushSync } = await import("react-dom"));
}, 60_000); // the first import of the tab's module graph is slow on a busy machine

afterAll(() => {
  for (const [k, v] of before) {
    if (v === undefined) delete g[k];
    else g[k] = v;
  }
});

describe("useT", () => {
  it("keeps its identity between renders and changes with the language", () => {
    const seen: { t: ReturnType<typeof useT>; ago: ReturnType<typeof useRelativeTime> }[] = [];
    let rerender: () => void = () => {};
    function Probe() {
      const [, setTick] = useState(0);
      rerender = () => setTick((n) => n + 1);
      seen.push({ t: useT(), ago: useRelativeTime() });
      return null;
    }
    const was = useApp.getState().settings;
    const speak = (language: "en" | "uk") => flushSync(() => useApp.setState({ settings: { ...was, language } }));
    speak("en");
    const root: Root = createRoot(container);
    flushSync(() => root.render(<Probe />));
    flushSync(() => rerender());
    expect(seen).toHaveLength(2);
    expect(seen[1]!.t).toBe(seen[0]!.t);
    expect(seen[1]!.ago).toBe(seen[0]!.ago);
    expect(seen[1]!.t("soul.tab")).toBe("Soul");

    speak("uk");
    expect(seen[2]!.t).not.toBe(seen[1]!.t);
    expect(seen[2]!.ago).not.toBe(seen[1]!.ago);
    expect(seen[2]!.t("soul.tab")).toBe("Душа");

    flushSync(() => root.unmount());
    useApp.setState({ settings: was });
  });
});

describe("useSideReport", () => {
  it("reports an edit once, though the editor re-renders with every report", async () => {
    let edit: (key: string) => void = () => {};
    const reports: (string | null)[] = [];
    const errors: string[] = [];

    function Tab({ editedKey, onSide }: { editedKey: string; onSide: Parameters<typeof useSideReport>[1] }) {
      const run = useRef({ save: async () => true, discard: () => {}, keep: () => () => {} });
      useSideReport(editedKey, onSide, run);
      return null;
    }
    function Editor() {
      const [editedKey, setEditedKey] = useState("");
      const [, setSide] = useState<unknown>(null);
      const [onSide] = useState(() => (side: { label: string } | null) => {
        reports.push(side?.label ?? null);
        setSide(side);
      });
      edit = setEditedKey;
      return <Tab editedKey={editedKey} onSide={onSide} />;
    }

    const root: Root = createRoot(container, { onUncaughtError: (e) => errors.push(String(e)) });
    flushSync(() => root.render(<Editor />));
    reports.length = 0;
    const settle = () => new Promise((r) => setTimeout(r, 50));
    flushSync(() => edit("Ann"));
    await settle(); // a loop goes on by itself here: in the app it ends as "Maximum update depth exceeded"
    const seen = [...reports];
    flushSync(() => root.unmount());
    await settle();

    expect(errors).toEqual([]);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toContain("Ann");
  });
});
