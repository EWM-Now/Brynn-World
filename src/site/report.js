// "🚩 Report" on someone's planet: a small form that goes to Mission Control (POST /api/reports).
// Loaded only when a visitor clicks the button. No sign-in needed; the server limits how many each
// visitor can send and never stores their address.
import { el } from '../shared/dom.js';

const REASONS = [
  ['spam', 'Spam or scam'], ['hateful', 'Hateful or violent'], ['sexual', 'Sexual content'],
  ['harassment', 'Bullying or harassment'], ['personal', 'Shares someone\'s private info'],
  ['impersonation', 'Pretending to be someone else'], ['other', 'Something else'],
];

let dialog = null;

export function openReport(slug, name) {
  if (!dialog) {
    const msg = el('p', { class: 'report-msg', role: 'status' });
    const details = el('textarea', { name: 'details', maxlength: 500, rows: 3, placeholder: 'What\'s wrong? (optional). Please don\'t include anyone\'s private info.' });
    const send = el('button', { class: 'btn btn-shop', type: 'submit' }, 'Send report');
    const form = el('form', { class: 'report-form' },
      el('h2', { text: '🚩 Report this planet' }),
      el('p', { class: 'report-sub', text: `Tell the Brynn.World team about a problem with ${name}.World. They'll take a look.` }),
      el('fieldset', {}, el('legend', { text: 'What\'s the problem?' }),
        ...REASONS.map(([value, label], i) => el('label', { class: 'report-reason' },
          el('input', { type: 'radio', name: 'reason', value, required: i === 0 }), el('span', { text: label })))),
      details, msg,
      el('div', { class: 'report-btns' }, el('button', { class: 'btn btn-ghost', type: 'button', onclick: () => dialog.close() }, 'Cancel'), send));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const reason = form.reason.value;
      if (!reason) { msg.textContent = 'Pick what the problem is.'; return; }
      send.disabled = true;
      try {
        const res = await fetch('/api/reports', {
          method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug, reason, details: details.value }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'That didn\'t send. Try again in a minute.');
        form.replaceChildren(el('h2', { text: '💌 Thanks!' }),
          el('p', { class: 'report-sub', text: 'Your report went to the Brynn.World team.' }),
          el('div', { class: 'report-btns' }, el('button', { class: 'btn btn-shop', type: 'button', onclick: () => dialog.close() }, 'Close')));
      } catch (err) {
        msg.textContent = err.message;
        send.disabled = false;
      }
    });
    dialog = el('dialog', { class: 'report-dialog', 'aria-label': 'Report this planet' }, form);
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
    document.body.append(dialog);
  }
  dialog.showModal();
}
