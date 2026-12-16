const MESSAGE =
  "Code comments are banned. Say it in code instead: a clearer name, a type, a smaller function, or a test or lint rule. Put the why in the PR description.";

function removalRange(source, start, end) {
  const text = source.text;
  let lineStart = start;
  while (lineStart > 0 && (text[lineStart - 1] === " " || text[lineStart - 1] === "\t")) lineStart--;
  let lineEnd = end;
  while (lineEnd < text.length && (text[lineEnd] === " " || text[lineEnd] === "\t")) lineEnd++;
  const ownLine = (lineStart === 0 || text[lineStart - 1] === "\n") && (lineEnd === text.length || text[lineEnd] === "\n");
  if (ownLine) return [lineStart, Math.min(text.length, lineEnd + 1)];
  return [lineStart, end];
}

const noComments = {
  meta: {
    type: "suggestion",
    fixable: "code",
    messages: { banned: MESSAGE },
    schema: [],
  },
  create(context) {
    const source = context.sourceCode;
    const insideEmptyJsx = [];
    return {
      JSXExpressionContainer(node) {
        if (node.expression.type !== "JSXEmptyExpression") return;
        insideEmptyJsx.push(node.range);
        context.report({
          node,
          messageId: "banned",
          fix: (fixer) => fixer.removeRange(removalRange(source, node.range[0], node.range[1])),
        });
      },
      "Program:exit"() {
        for (const comment of source.getAllComments()) {
          if (comment.type === "Shebang") continue;
          if (insideEmptyJsx.some(([a, b]) => comment.range[0] >= a && comment.range[1] <= b)) continue;
          context.report({
            loc: comment.loc,
            messageId: "banned",
            fix: (fixer) => fixer.removeRange(removalRange(source, comment.range[0], comment.range[1])),
          });
        }
      },
    };
  },
};

export default noComments;
