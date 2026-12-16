export function restrictedSyntax(selectors, message) {
  return {
    meta: { type: "problem", messages: { banned: message }, schema: [] },
    create(context) {
      const report = (node) => context.report({ node, messageId: "banned" });
      return Object.fromEntries(selectors.map((selector) => [selector, report]));
    },
  };
}
