/**
 * 长文分段工具：把超长文本按语义边界切成不超过 maxLen 的片段。
 * 优先在句末标点（。！？；.!?;\n）处切，其次逗号，最后硬切。
 */

const HARD_BREAK = /[。！？!?；;…\n]/;
const SOFT_BREAK = /[，,、：:]/;

export function splitText(text: string, maxLen: number): string[] {
  const chars = [...text];
  if (chars.length <= maxLen) return [text];

  const chunks: string[] = [];
  let buf: string[] = [];

  const flush = () => {
    const s = buf.join("").trim();
    if (s) chunks.push(s);
    buf = [];
  };

  for (let i = 0; i < chars.length; i++) {
    buf.push(chars[i]);
    if (buf.length >= maxLen) {
      // 到达上限：回退到最近的语义断点
      let cut = -1;
      // 先找硬断点
      for (let j = buf.length - 1; j >= Math.floor(maxLen * 0.5); j--) {
        if (HARD_BREAK.test(buf[j])) {
          cut = j;
          break;
        }
      }
      // 再找软断点
      if (cut === -1) {
        for (let j = buf.length - 1; j >= Math.floor(maxLen * 0.5); j--) {
          if (SOFT_BREAK.test(buf[j])) {
            cut = j;
            break;
          }
        }
      }
      if (cut === -1) {
        // 没有断点，硬切
        flush();
      } else {
        const head = buf.slice(0, cut + 1);
        const tail = buf.slice(cut + 1);
        buf = head;
        flush();
        buf = tail;
      }
    }
  }
  flush();
  return chunks;
}
