interface Sent { id: number; type: string; value?: string }
interface Answer { ok: boolean; value?: string | null }

export function fakeNative(reply?: (sent: Sent) => Answer) {
  const sent: Sent[] = []
  const answer = (index: number, a: Answer) => window.clickerApp?.onmessage?.({ data: JSON.stringify({ id: sent[index].id, ...a }) })
  window.clickerApp = {
    onmessage: null,
    postMessage: (text: string) => {
      const index = sent.push(JSON.parse(text)) - 1
      if (reply) queueMicrotask(() => answer(index, reply(sent[index])))
    },
  }
  return { sent, answer }
}
