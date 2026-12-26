/** 将 SSR 标记还原成可比较的纯文本（去掉 React 文本节点分隔注释与全部标签）。 */
export function textOf(html: string): string {
  return html
    .replace(/<!-- -->/g, '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function countOf(html: string, needle: string): number {
  return html.split(needle).length - 1;
}
