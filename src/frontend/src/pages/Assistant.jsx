import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { aiApi } from '../api';

const STORAGE_KEY = 'assistant_chat';
const MAX_HISTORY = 12; // mensajes que se envían como contexto (el servidor admite hasta 20)
const MAX_CHARS = 2000;
const SUGGESTIONS = ['assistant.suggestion_deals', 'assistant.suggestion_lowest', 'assistant.suggestion_budget', 'assistant.suggestion_rpg'];
const LIST_ITEM = /^\s*(?:[-*•]|\d+[.)])\s+/;

// Negrita con **texto**, sin interpretar HTML (el texto del modelo nunca se inserta como HTML)
const renderInline = (text) => text.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (
  part.startsWith('**') && part.endsWith('**') && part.length > 4
    ? <strong key={i}>{part.slice(2, -2)}</strong>
    : part
));

// Formato mínimo: párrafos y listas con "-", "*" o "1."
const FormattedReply = ({ text }) => {
  const blocks = [];
  text.split('\n').forEach((line) => {
    if (!line.trim()) { blocks.push(null); return; }
    const last = blocks[blocks.length - 1];
    if (LIST_ITEM.test(line)) {
      const item = line.replace(LIST_ITEM, '');
      if (last && last.type === 'list') last.items.push(item);
      else blocks.push({ type: 'list', items: [item] });
    } else if (last && last.type === 'paragraph') {
      last.lines.push(line);
    } else {
      blocks.push({ type: 'paragraph', lines: [line] });
    }
  });
  return blocks.filter(Boolean).map((block, i) => (block.type === 'list'
    ? <ul key={i}>{block.items.map((item, j) => <li key={j}>{renderInline(item)}</li>)}</ul>
    : <p key={i}>{renderInline(block.lines.join(' '))}</p>));
};

const loadChat = () => {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
};

const errorText = (error, t) => {
  const status = error.response?.status;
  if (status === 429) return t('assistant.error_rate');
  if (status === 503) return t('assistant.error_unavailable');
  const detail = error.response?.data?.detail;
  return typeof detail === 'string' ? detail : t('common.error');
};

const Assistant = () => {
  const { t } = useTranslation();
  const [messages, setMessages] = useState(loadChat);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef(null);

  // La conversación se conserva al navegar a la ficha de un juego y volver
  useEffect(() => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  const ask = async (question) => {
    const text = question.trim().slice(0, MAX_CHARS);
    if (!text || loading) return;
    const conversation = [...messages, { role: 'user', content: text }];
    setMessages(conversation);
    setInput('');
    setError('');
    setLoading(true);
    try {
      const history = conversation.slice(-MAX_HISTORY)
        .map(({ role, content }) => ({ role, content: content.slice(0, MAX_CHARS) }));
      const result = await aiApi.assistant(history);
      setMessages([...conversation, { role: 'assistant', content: result.reply, games: result.games, tools: result.tools_used }]);
    } catch (err) {
      setError(errorText(err, t));
      setMessages(messages); // se descarta la pregunta sin respuesta para poder reintentarla
      setInput(text);
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = (event) => {
    event.preventDefault();
    ask(input);
  };

  const onKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      ask(input);
    }
  };

  const reset = () => {
    setMessages([]);
    setError('');
  };

  return (
    <div className="page assistant-page">
      <div className="section-header">
        <div>
          <h1>{t('assistant.title')}</h1>
          <p className="muted">{t('assistant.subtitle')}</p>
        </div>
        {messages.length > 0 && <button className="btn" onClick={reset} disabled={loading}>{t('assistant.new_chat')}</button>}
      </div>

      <section className="card chat" aria-live="polite">
        {messages.length === 0 && (
          <div className="chat-empty">
            <p className="muted">{t('assistant.empty')}</p>
            <div className="chips">
              {SUGGESTIONS.map((key) => (
                <button key={key} className="chip chip-button" onClick={() => ask(t(key))}>{t(key)}</button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message, index) => (
          <div key={index} className={`chat-message ${message.role}`}>
            <span className="sr-only">{message.role === 'user' ? t('assistant.you') : t('assistant.bot')}:</span>
            <div className="chat-bubble">
              {message.role === 'assistant' ? <FormattedReply text={message.content} /> : <p>{message.content}</p>}
              {message.games?.length > 0 && (
                <div className="chat-games">
                  {message.games.map((game) => (
                    <a key={game.game_id} className="chat-game" href={`#/game/${encodeURIComponent(game.game_id)}`}>
                      {game.cover_image_url
                        ? <img src={game.cover_image_url} alt="" loading="lazy" />
                        : <span className="cover-placeholder" aria-hidden="true">🎮</span>}
                      <span>{game.title}</span>
                    </a>
                  ))}
                </div>
              )}
              {message.tools?.length > 0 && (
                <p className="chat-tools muted small">
                  {t('assistant.tools_used')}: {[...new Set(message.tools)].map((tool) => t(`assistant.tool.${tool}`, { defaultValue: tool })).join(' · ')}
                </p>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="chat-message assistant">
            <div className="chat-bubble muted">{t('assistant.thinking')}</div>
          </div>
        )}
        <div ref={endRef} />
      </section>

      {error && <p className="error" role="alert">{error}</p>}

      <form className="chat-form" onSubmit={onSubmit}>
        <label htmlFor="assistant-input" className="sr-only">{t('assistant.placeholder')}</label>
        <textarea id="assistant-input" rows={2} maxLength={MAX_CHARS} value={input} disabled={loading}
                  placeholder={t('assistant.placeholder')} onChange={(e) => setInput(e.target.value)} onKeyDown={onKeyDown} />
        <button className="btn btn-primary" disabled={loading || !input.trim()}>{t('assistant.send')}</button>
      </form>
      <p className="muted small">{t('assistant.disclaimer')}</p>
    </div>
  );
};

export default Assistant;
