export type QuickPunctuationId =
  | "indent"
  | "quote"
  | "book"
  | "dash"
  | "ellipsis"
  | "comma"
  | "period"
  | "question"
  | "exclaim";

export interface QuickPunctuationItem {
  readonly id: QuickPunctuationId;
  readonly label: string;
  readonly accessibilityLabel: string;
  readonly open?: string;
  readonly close?: string;
  readonly text?: string;
}

export const QUICK_PUNCTUATION_ITEMS: ReadonlyArray<QuickPunctuationItem> = [
  {
    id: "indent",
    label: "缩进",
    accessibilityLabel: "首行全角缩进或新起缩进段",
  },
  {
    id: "quote",
    label: "“ ”",
    accessibilityLabel: "中文双引号",
    open: "“",
    close: "”",
  },
  {
    id: "book",
    label: "《 》",
    accessibilityLabel: "中文书名号",
    open: "《",
    close: "》",
  },
  {
    id: "dash",
    label: "——",
    accessibilityLabel: "破折号",
    text: "——",
  },
  {
    id: "ellipsis",
    label: "……",
    accessibilityLabel: "省略号",
    text: "……",
  },
  {
    id: "comma",
    label: "，",
    accessibilityLabel: "中文逗号",
    text: "，",
  },
  {
    id: "period",
    label: "。",
    accessibilityLabel: "中文句号",
    text: "。",
  },
  {
    id: "question",
    label: "？",
    accessibilityLabel: "中文问号",
    text: "？",
  },
  {
    id: "exclaim",
    label: "！",
    accessibilityLabel: "中文感叹号",
    text: "！",
  },
];

export interface TextSelectionRange {
  readonly start: number;
  readonly end: number;
}

const FULLWIDTH_INDENT = "　　";

function clampSelection(
  source: string,
  selection: TextSelectionRange
): TextSelectionRange {
  const len = source.length;
  const rawStart = Math.max(0, Math.min(len, selection.start));
  const rawEnd = Math.max(0, Math.min(len, selection.end));
  return rawStart <= rawEnd
    ? { start: rawStart, end: rawEnd }
    : { start: rawEnd, end: rawStart };
}

export function applyQuickPunctuation(
  source: string,
  selection: TextSelectionRange,
  itemId: QuickPunctuationId
): { text: string; selection: TextSelectionRange } {
  const { start, end } = clampSelection(source, selection);
  const item = QUICK_PUNCTUATION_ITEMS.find((entry) => entry.id === itemId);
  if (!item) {
    return { text: source, selection: { start, end } };
  }

  if (item.id === "indent") {
    const lineStart = source.lastIndexOf("\n", start - 1) + 1;
    const lineHasIndent = source.startsWith(FULLWIDTH_INDENT, lineStart);
    if (!lineHasIndent) {
      const nextText =
        source.slice(0, lineStart) +
        FULLWIDTH_INDENT +
        source.slice(lineStart);
      const delta = FULLWIDTH_INDENT.length;
      return {
        text: nextText,
        selection: { start: start + delta, end: end + delta },
      };
    }
    const insert = `\n${FULLWIDTH_INDENT}`;
    const nextText = source.slice(0, start) + insert + source.slice(end);
    const caret = start + insert.length;
    return {
      text: nextText,
      selection: { start: caret, end: caret },
    };
  }

  if (item.open && item.close) {
    const selected = source.slice(start, end);
    const wrapped = `${item.open}${selected}${item.close}`;
    const nextText = source.slice(0, start) + wrapped + source.slice(end);
    const caret =
      selected.length > 0
        ? start + wrapped.length
        : start + item.open.length;
    return {
      text: nextText,
      selection: { start: caret, end: caret },
    };
  }

  const token = item.text ?? "";
  const nextText = source.slice(0, start) + token + source.slice(end);
  const caret = start + token.length;
  return {
    text: nextText,
    selection: { start: caret, end: caret },
  };
}
