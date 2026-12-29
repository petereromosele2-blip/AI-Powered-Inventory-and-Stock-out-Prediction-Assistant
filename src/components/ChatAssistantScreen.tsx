import { FormEvent, ReactNode, useEffect, useRef, useState } from 'react';
import { AlertCircle, Send, Trash2 } from 'lucide-react';
import { ChatMessage, InventorySummary } from '../types/inventory';
import { buildCompactChatPayload, getZScore } from '../lib/inventoryEngine';
import { formatGbp } from '../lib/formatters';

interface ChatAssistantScreenProps {
  summary: InventorySummary;
  messages: ChatMessage[];
  onMessagesChange: (next: ChatMessage[]) => void;
}

const SUGGESTED_PROMPTS = [
  'Which SKUs are High risk today and what should we order first?',
  'Break down our recommended purchase order spend by supplier.',
  'Which items are Overstock and tying up the most capital?',
  'Which supplier contact email should I use to expedite SKU011?',
];

function renderFormattedInline(text: string): ReactNode[] {
  // Safely render **bold** spans without dangerouslySetInnerHTML
  const segments = text.split(/(\*\*[^*]+\*\*)/g);
  return segments.map((seg, idx) => {
    if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#14263F]">
          {seg.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{seg}</span>;
  });
}

function SafeMessageBody({ text }: { text: string }) {
  const lines = text.split('\n');
  const blocks: ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyPrefix: number) => {
    if (listItems.length > 0) {
      blocks.push(
        <ul key={`ul-${keyPrefix}`} className="list-disc pl-5 space-y-1 my-1.5">
          {listItems.map((li, i) => (
            <li key={i}>{renderFormattedInline(li)}</li>
          ))}
        </ul>
      );
      listItems = [];
    }
  };

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushList(idx);
      return;
    }
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      listItems.push(trimmed.slice(2));
      return;
    }
    flushList(idx);
    if (trimmed.startsWith('### ')) {
      blocks.push(
        <h4 key={`h-${idx}`} className="font-semibold text-[#14263F] mt-2 mb-1">
          {renderFormattedInline(trimmed.slice(4))}
        </h4>
      );
    } else if (trimmed.startsWith('## ')) {
      blocks.push(
        <h3 key={`h-${idx}`} className="font-semibold text-[#14263F] mt-2.5 mb-1">
          {renderFormattedInline(trimmed.slice(3))}
        </h3>
      );
    } else {
      blocks.push(
        <p key={`p-${idx}`} className="my-1 leading-relaxed">
          {renderFormattedInline(trimmed)}
        </p>
      );
    }
  });
  flushList(lines.length);

  return <div className="text-sm text-slate-800">{blocks}</div>;
}

export function ChatAssistantScreen({
  summary,
  messages,
  onMessagesChange,
}: ChatAssistantScreenProps) {
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  async function sendMessage(text: string) {
    const clean = text.trim();
    if (!clean || isLoading) return;

    setErrorMsg(null);
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: clean,
      timestamp: new Date().toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    const nextMessages = [...messages, userMsg];
    onMessagesChange(nextMessages);
    setInput('');
    setIsLoading(true);

    try {
      const payload = {
        message: clean,
        history: messages
          .filter((m) => !m.error)
          .slice(-8)
          .map((m) => ({ role: m.role, content: m.content })),
        calculatedData: buildCompactChatPayload(summary),
      };

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as { reply?: string; error?: string };

      if (!res.ok || !data.reply) {
        const message =
          data.error || 'Could not reach the assistant right now. Please try again.';
        setErrorMsg(message);
        onMessagesChange([
          ...nextMessages,
          {
            id: `e-${Date.now()}`,
            role: 'assistant',
            content: message,
            timestamp: new Date().toLocaleTimeString('en-GB', {
              hour: '2-digit',
              minute: '2-digit',
            }),
            error: true,
          },
        ]);
        return;
      }

      onMessagesChange([
        ...nextMessages,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.reply,
          timestamp: new Date().toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        },
      ]);
    } catch {
      const fallback = 'Network error while reaching the server assistant.';
      setErrorMsg(fallback);
      onMessagesChange([
        ...nextMessages,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          content: fallback,
          timestamp: new Date().toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          error: true,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendMessage(input);
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Main chat pane */}
      <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl flex flex-col min-h-[580px] max-h-[calc(100vh-140px)] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#14263F]">
              Inventory decision assistant
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Grounded strictly in calculated scenario results — never raw forecasts
            </p>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                onMessagesChange([]);
                setErrorMsg(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#B42318] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Clear chat
            </button>
          )}
        </div>

        {/* Message feed */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {messages.length === 0 ? (
            <div className="py-10 max-w-xl">
              <h3 className="text-base font-semibold text-[#14263F]">
                Ask about stock-out risks, orders, or scenario impact
              </h3>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                Every question receives the live calculated metrics for all {summary.totalSkus}{' '}
                SKUs under your current what-if settings. The assistant quotes those exact
                figures, recommends an action with a reason, and tells you when the data
                cannot answer.
              </p>
              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SUGGESTED_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="text-left p-3 text-xs font-medium text-[#14263F] bg-[#F4F6F8] hover:bg-[#0F766E]/10 hover:text-[#0F766E] border border-slate-200 rounded-lg transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 ${
                    msg.role === 'user'
                      ? 'bg-[#14263F] text-white'
                      : msg.error
                      ? 'bg-[#B42318]/10 border border-[#B42318]/25 text-[#B42318]'
                      : 'bg-[#F4F6F8] border border-slate-200 text-slate-800'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">
                      {msg.content}
                    </p>
                  ) : msg.error ? (
                    <div className="flex items-start gap-2 text-xs font-medium">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{msg.content}</span>
                    </div>
                  ) : (
                    <SafeMessageBody text={msg.content} />
                  )}
                  <div
                    className={`mt-1.5 text-[10px] font-mono tabular-nums ${
                      msg.role === 'user' ? 'text-white/65 text-right' : 'text-slate-400'
                    }`}
                  >
                    {msg.timestamp}
                  </div>
                </div>
              </div>
            ))
          )}

          {isLoading && (
            <div className="flex justify-start">
              <div className="bg-[#F4F6F8] border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-600">
                Analysing calculated metrics...
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input bar */}
        <form
          onSubmit={handleSubmit}
          className="px-6 py-4 border-t border-slate-200 bg-white"
        >
          {errorMsg && (
            <p className="text-xs text-[#B42318] mb-2">{errorMsg}</p>
          )}
          <div className="flex items-center gap-3">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about urgent reorders, supplier spend, or overstock..."
              maxLength={1500}
              disabled={isLoading}
              className="flex-1 px-4 py-2.5 text-sm bg-[#F4F6F8] border border-slate-200 rounded-lg text-[#14263F] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E] disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] disabled:opacity-45 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              Send
            </button>
          </div>
        </form>
      </section>

      {/* Live context snapshot sent to the server */}
      <aside className="lg:col-span-4 space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-[#14263F]">
            Active scenario sent to assistant
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Only these pre-calculated numbers are shared with the server model.
          </p>
          <dl className="space-y-2.5 text-xs">
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Demand change</dt>
              <dd className="font-mono font-semibold tabular-nums text-[#14263F]">
                {summary.scenario.demandChangePct > 0 ? '+' : ''}
                {summary.scenario.demandChangePct}%
              </dd>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Supplier delay</dt>
              <dd className="font-mono font-semibold tabular-nums text-[#14263F]">
                {summary.scenario.supplierDelayDays > 0 ? '+' : ''}
                {summary.scenario.supplierDelayDays}d
              </dd>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Service level</dt>
              <dd className="font-mono font-semibold tabular-nums text-[#14263F]">
                {summary.scenario.serviceLevel}% (z ={' '}
                {getZScore(summary.scenario.serviceLevel).toFixed(2)})
              </dd>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">High / Medium risk</dt>
              <dd className="font-mono font-semibold tabular-nums text-[#14263F]">
                <span className="text-[#B42318]">{summary.highRiskCount}</span> /{' '}
                <span className="text-[#B45309]">{summary.mediumRiskCount}</span>
              </dd>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Overstock / OK</dt>
              <dd className="font-mono font-semibold tabular-nums text-[#14263F]">
                <span className="text-[#5B4B9E]">{summary.overstockCount}</span> /{' '}
                <span className="text-[#1E7B3C]">{summary.okCount}</span>
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Recommended order spend</dt>
              <dd className="font-mono font-semibold tabular-nums text-[#0F766E]">
                {formatGbp(summary.totalOrderSpendGbp)}
              </dd>
            </div>
          </dl>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-[#14263F] mb-2">
            Try follow-up questions
          </h3>
          <div className="space-y-2">
            {SUGGESTED_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => void sendMessage(prompt)}
                disabled={isLoading}
                className="w-full text-left px-3 py-2 text-xs text-slate-700 bg-[#F4F6F8] hover:bg-[#0F766E]/10 hover:text-[#0F766E] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
