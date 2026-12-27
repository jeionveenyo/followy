"use client";
/**
 * A long, wide table that scrolls with the page instead of in its own box:
 * everything above it scrolls away, the header row then stays at the top of
 * the window, and the left-right scrollbar and the footer (page links) are
 * always at the bottom of it.
 *
 * A box that scrolls sideways can't have a header that sticks to the window,
 * so the header row is drawn twice: once in the table (for column widths and
 * screen readers) and once in a sticky strip on top of it that follows along.
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

type Size = { widths: number[]; table: number; head: number; box: number };

export function PageTable({ head, children, footer, minWidth }: { /** The header `<tr>`. */ head: ReactNode; /** The `<tbody>`. */ children: ReactNode; /** Page links, under the scrollbar. */ footer?: ReactNode; minWidth: number }) {
  const strip = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);

  useLayoutEffect(() => {
    const box = body.current!;
    const table = box.querySelector("table")!;
    const measure = () => {
      const next: Size = {
        widths: [...table.tHead!.rows[0]!.cells].map((c) => c.getBoundingClientRect().width),
        table: table.getBoundingClientRect().width, head: table.tHead!.getBoundingClientRect().height, box: box.clientWidth,
      };
      setSize((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    watch.observe(table);
    for (const cell of table.tHead!.rows[0]!.cells) watch.observe(cell);
    return () => watch.disconnect();
  }, []);

  // The strip repeats the header for the eye only: Tab reaches the real one.
  useLayoutEffect(() => {
    strip.current?.querySelectorAll<HTMLElement>("input, button, a").forEach((e) => { e.tabIndex = -1; });
  });

  /** Keep the three parts at the same left-right position. */
  function follow(from: HTMLDivElement) {
    for (const part of [strip.current, body.current, bar.current]) if (part && part !== from && part.scrollLeft !== from.scrollLeft) part.scrollLeft = from.scrollLeft;
  }

  return (
    <div className="page-table rounded-[10px] border border-line">
      <div ref={strip} aria-hidden="true" className="page-table-strip" style={size ? { height: size.head, marginBottom: -size.head } : { display: "none" }}>
        {size && (
          <table className="data-table" style={{ width: size.table, tableLayout: "fixed" }}>
            <colgroup>{size.widths.map((w, i) => <col key={i} style={{ width: w }} />)}</colgroup>
            <thead>{head}</thead>
          </table>
        )}
      </div>
      <div ref={body} className="page-table-body" onScroll={(e) => follow(e.currentTarget)}>
        <table className="data-table" style={{ minWidth }}><thead>{head}</thead>{children}</table>
      </div>
      <div className="page-table-foot">
        <div ref={bar} aria-hidden="true" className="table-box page-table-bar" onScroll={(e) => follow(e.currentTarget)} hidden={!size || size.table <= size.box + 1}>
          <div style={{ width: size?.table, height: 1 }} />
        </div>
        {footer && <div className="border-t border-line px-3.5 py-2.5">{footer}</div>}
      </div>
    </div>
  );
}
