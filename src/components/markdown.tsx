// A small Markdown renderer for agent output: headings, lists, tables, quotes,
// bold and inline code. Written by hand to avoid a dependency; it renders React
// elements only, so agent text can never inject HTML.

/** [label](https://…) links. Only http and https addresses are turned into links. */
const LINK = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/;

function inline(text: string): React.ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g).map((part, index) => {
    const link = LINK.exec(part);
    if (link) {
      return (
        <a
          key={index}
          href={link[2]}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="text-cyan-200 underline decoration-cyan-200/40 underline-offset-2 transition hover:text-snow"
        >
          {link[1]}
        </a>
      );
    }
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={index} className="font-semibold text-snow">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={index} className="rounded bg-ink-800 px-1.5 py-0.5 font-mono text-[0.85em] text-cyan-200">
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => cell.trim());

const isNumeric = (value: string) => /^[−+$-]?[\d,.]+[%×]?$/.test(value);

export function Markdown({ source }: { source: string }) {
  const lines = source.split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const key = blocks.length;

    if (!line.trim()) {
      i++;
    } else if (line.startsWith("# ")) {
      blocks.push(
        <h1 key={key} className="text-2xl font-semibold tracking-tight text-snow">
          {inline(line.slice(2))}
        </h1>,
      );
      i++;
    } else if (line.startsWith("## ")) {
      blocks.push(
        <h2 key={key} className="mt-4 border-t border-line pt-6 text-lg font-semibold text-snow">
          {inline(line.slice(3))}
        </h2>,
      );
      i++;
    } else if (line.startsWith("### ")) {
      blocks.push(
        <h3 key={key} className="mt-2 text-sm font-semibold uppercase tracking-wider text-violet-300">
          {inline(line.slice(4))}
        </h3>,
      );
      i++;
    } else if (line.startsWith("> ")) {
      blocks.push(
        <blockquote key={key} className="border-l-2 border-electric/60 pl-4 text-sm leading-6 text-fog">
          {inline(line.slice(2))}
        </blockquote>,
      );
      i++;
    } else if (/^(-|\d+\.) /.test(line)) {
      // Numbered lists from AI models are shown as plain bullets.
      const items: string[] = [];
      while (i < lines.length && /^(-|\d+\.) /.test(lines[i])) items.push(lines[i++].replace(/^(-|\d+\.) /, ""));
      blocks.push(
        <ul key={key} className="space-y-2">
          {items.map((item, index) => (
            <li key={index} className="flex gap-3 text-sm leading-6 text-mist">
              <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-aqua" aria-hidden="true" />
              <span>{inline(item)}</span>
            </li>
          ))}
        </ul>,
      );
    } else if (line.trim().startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(cells(lines[i++]));
      const [head, , ...body] = rows;
      blocks.push(
        <div key={key} className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full min-w-max border-collapse text-left text-sm">
            <thead>
              <tr className="bg-ink-800/80">
                {head.map((cell, index) => (
                  <th key={index} scope="col" className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-fog">
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {body.map((row, rowIndex) => (
                <tr key={rowIndex} className="border-t border-line/70">
                  {row.map((cell, index) => (
                    <td
                      key={index}
                      className={`px-4 py-2.5 ${isNumeric(cell) ? "font-mono text-[0.8rem] tabular-nums text-snow" : "text-mist"}`}
                    >
                      {inline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
    } else {
      blocks.push(
        <p key={key} className="text-sm leading-6 text-mist">
          {inline(line)}
        </p>,
      );
      i++;
    }
  }

  return <div className="space-y-4">{blocks}</div>;
}
