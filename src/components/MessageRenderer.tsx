import React from 'react';

interface MessageRendererProps {
  content: string;
  highlightDialogue: boolean;
  isStreaming?: boolean;
}

/**
 * Parses roleplay prose cleanly into styled React segments:
 * - **bold**
 * - *narration / actions*
 * - "dialogue", “dialogue”, 「dialogue」
 */
function renderInlineTokens(text: string, highlightDialogue: boolean): React.ReactNode[] {
  if (!highlightDialogue) {
    // Minimal bold/italic rendering without dialogue accenting
    const parts = text.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return <strong key={idx}>{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
        return (
          <em key={idx} className="rp-narration">
            {part.slice(1, -1)}
          </em>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  }

  const tokenRegex =
    /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|"[^"\n]+?"|“[^”\n]+?”|「[^」\n]+?」)/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="rp-narration">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (
      (part.startsWith('"') && part.endsWith('"') && part.length > 2) ||
      (part.startsWith('“') && part.endsWith('”') && part.length > 2) ||
      (part.startsWith('「') && part.endsWith('」') && part.length > 2)
    ) {
      return (
        <span key={idx} className="rp-dialogue">
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const MessageRenderer: React.FC<MessageRendererProps> = ({
  content,
  highlightDialogue,
  isStreaming = false,
}) => {
  const paragraphs = content.split(/\n{2,}/);

  return (
    <div className="rp-prose">
      {paragraphs.map((para, pIdx) => {
        const trimmed = para.trim();
        if (trimmed === '---' || trimmed === '***') {
          return <hr key={pIdx} className="rp-divider" />;
        }

        const lines = para.split('\n');
        const isLastPara = pIdx === paragraphs.length - 1;

        return (
          <p key={pIdx} className="rp-paragraph">
            {lines.map((line, lIdx) => (
              <React.Fragment key={lIdx}>
                {renderInlineTokens(line, highlightDialogue)}
                {lIdx < lines.length - 1 && <br />}
              </React.Fragment>
            ))}
            {isStreaming && isLastPara && <span className="streaming-cursor" />}
          </p>
        );
      })}
      {isStreaming && content.length === 0 && (
        <p className="rp-paragraph">
          <span className="streaming-dots">생각하는 중…</span>
        </p>
      )}
    </div>
  );
};
