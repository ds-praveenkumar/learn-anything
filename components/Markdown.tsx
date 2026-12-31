import React from "react";

function inline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g);
  return parts.map((p, i) => {
    if (p.startsWith("**") && p.endsWith("**") && p.length > 4) {
      return <strong key={i}>{p.slice(2, -2)}</strong>;
    }
    if (p.startsWith("`") && p.endsWith("`") && p.length > 2) {
      return <code key={i}>{p.slice(1, -1)}</code>;
    }
    if (p.startsWith("*") && p.endsWith("*") && p.length > 2) {
      return <em key={i}>{p.slice(1, -1)}</em>;
    }
    return <React.Fragment key={i}>{p}</React.Fragment>;
  });
}

function renderTextBlock(block: string, key: number) {
  const lines = block.split("\n");
  const trimmed = lines.map((l) => l.trim()).filter(Boolean);
  if (!trimmed.length) return null;
  if (trimmed.every((l) => /^[-*•]\s+/.test(l))) {
    return (
      <ul key={key}>
        {trimmed.map((l, i) => (
          <li key={i}>{inline(l.replace(/^[-*•]\s+/, ""))}</li>
        ))}
      </ul>
    );
  }
  if (trimmed.every((l) => /^\d+[.)]\s+/.test(l))) {
    return (
      <ol key={key}>
        {trimmed.map((l, i) => (
          <li key={i}>{inline(l.replace(/^\d+[.)]\s+/, ""))}</li>
        ))}
      </ol>
    );
  }
  return (
    <p key={key}>
      {lines.map((l, i) => (
        <React.Fragment key={i}>
          {i > 0 && <br />}
          {inline(l)}
        </React.Fragment>
      ))}
    </p>
  );
}

export function Markdown({ text }: { text: string }) {
  const nodes: React.ReactNode[] = [];
  const fence = /```([\w+-]*)\n?([\s\S]*?)```/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let key = 0;
  while ((m = fence.exec(text))) {
    if (m.index > last) {
      text
        .slice(last, m.index)
        .split(/\n{2,}/)
        .forEach((b) => {
          const n = renderTextBlock(b, key++);
          if (n) nodes.push(n);
        });
    }
    nodes.push(
      <pre key={key++}>
        <code>{m[2].replace(/\n$/, "")}</code>
      </pre>
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) {
    text
      .slice(last)
      .split(/\n{2,}/)
      .forEach((b) => {
        const n = renderTextBlock(b, key++);
        if (n) nodes.push(n);
      });
  }
  return <div className="md">{nodes}</div>;
}
