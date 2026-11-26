import React from 'react';

interface FormattedMessageProps {
  text: string;
}

function renderInline(line: string, keyPrefix: string): React.ReactNode[] {
  // Safely tokenize **bold** and `code` without raw HTML injection
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  const parts = line.split(pattern);

  return parts.map((part, idx) => {
    const key = `${keyPrefix}_${idx}`;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={key} className="font-semibold text-zinc-950 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={key}
          className="px-1.5 py-0.5 text-[12px] font-mono rounded bg-zinc-200/80 dark:bg-zinc-800 text-indigo-700 dark:text-indigo-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

export const FormattedMessage: React.FC<FormattedMessageProps> = ({ text }) => {
  const segments = text.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-2.5 text-sm leading-relaxed">
      {segments.map((segment, segIdx) => {
        if (segment.startsWith('```') && segment.endsWith('```')) {
          const inner = segment.slice(3, -3).replace(/^[a-zA-Z0-9_-]+\n/, '');
          return (
            <pre
              key={`code_${segIdx}`}
              className="p-3 rounded-lg bg-zinc-900 dark:bg-zinc-950 text-zinc-100 text-xs font-mono overflow-x-auto border border-zinc-800"
            >
              <code>{inner.trim()}</code>
            </pre>
          );
        }

        const blocks = segment
          .split(/\n\n+/)
          .map((b) => b.trim())
          .filter(Boolean);

        return blocks.map((block, blockIdx) => {
          const lines = block.split('\n');
          const keyBase = `s${segIdx}_b${blockIdx}`;

          if (lines.length === 1 && /^#{1,3}\s+/.test(lines[0])) {
            const headingText = lines[0].replace(/^#{1,3}\s+/, '');
            return (
              <h4
                key={keyBase}
                className="text-sm font-semibold text-zinc-950 dark:text-white pt-1"
              >
                {renderInline(headingText, keyBase)}
              </h4>
            );
          }

          const allBullets = lines.every((l) => /^[-*•]\s+/.test(l.trim()));
          if (allBullets) {
            return (
              <ul key={keyBase} className="space-y-1 pl-4 list-disc">
                {lines.map((l, i) => (
                  <li key={`${keyBase}_li${i}`}>
                    {renderInline(l.trim().replace(/^[-*•]\s+/, ''), `${keyBase}_li${i}`)}
                  </li>
                ))}
              </ul>
            );
          }

          const allNumbered = lines.every((l) => /^\d+\.\s+/.test(l.trim()));
          if (allNumbered) {
            return (
              <ol key={keyBase} className="space-y-1 pl-5 list-decimal">
                {lines.map((l, i) => (
                  <li key={`${keyBase}_ol${i}`}>
                    {renderInline(l.trim().replace(/^\d+\.\s+/, ''), `${keyBase}_ol${i}`)}
                  </li>
                ))}
              </ol>
            );
          }

          return (
            <div key={keyBase} className="space-y-1">
              {lines.map((line, i) => (
                <p key={`${keyBase}_p${i}`}>
                  {renderInline(line, `${keyBase}_p${i}`)}
                </p>
              ))}
            </div>
          );
        });
      })}
    </div>
  );
};
