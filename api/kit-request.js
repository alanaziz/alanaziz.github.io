// POST /api/kit-request — the "Let's work together" form on the homepage.
// Forwards the message to Alan and sends nothing to the person who filled it in:
// Alan replies, and shares the media kit, by hand.

const { FREE_DOMAINS, sendEmail } = require('./_lib/shared');

const TOPICS = { partnership: 'Partnership', inquiry: 'Inquiry' };
const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i;
const MIN_FILL_MS = 3000; // faster than this is a bot, not a person typing

function clean(v, max) {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Use POST.' });
  }

  const b = req.body || {};

  // Bots: the honeypot is a field people never see; t is how long the form
  // was open, timed on the visitor's own clock so a wrong device clock can't
  // trip it. Either one tripping gets a fake success, so a bot learns nothing.
  if (b.website || !(Number(b.t) >= MIN_FILL_MS)) {
    return res.status(200).json({ ok: true });
  }

  const topic = TOPICS[b.topic] ? b.topic : 'partnership';
  const name = clean(b.name, 80);
  const email = clean(b.email, 200).toLowerCase();
  const subject = clean(b.subject, 150);
  // the homepage form says so; anything else came from the media kit
  const page = b.source === 'home' ? 'alanaziz.com' : 'alanaziz.com/media-kit';
  const message = typeof b.message === 'string' ? b.message.trim().slice(0, 4000) : '';

  if (!name) return res.status(400).json({ error: 'Add your name.', field: 'name' });
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'That email address doesn’t look right.', field: 'email' });
  if (message.length < 10) return res.status(400).json({ error: 'Tell me a little about your brand and what you’re looking to do.', field: 'message' });

  const domain = email.split('@')[1];
  const free = FREE_DOMAINS.has(domain);
  const notify = process.env.KIT_NOTIFY || 'inquiry@alanaziz.com';
  try {
    await sendEmail({
      to: notify,
      reply_to: email,
      subject: `[${TOPICS[topic]}]${free ? ' [free email]' : ''} ${name}${subject ? ` — ${subject}` : ''}`,
      text: [
        `${TOPICS[topic]} enquiry from ${page}`,
        '',
        `Name:    ${name}`,
        `Email:   ${email}${free ? '  (free mailbox — check who this is)' : `  (company domain: ${domain})`}`,
        `Subject: ${subject || '—'}`,
        '',
        message,
        '',
        'Nothing was sent to them. Hit reply to answer, and attach the media kit if you want to.',
      ].join('\n'),
    });
  } catch (err) {
    console.error('kit-request failed', err);
    return res.status(502).json({ error: 'Your message didn’t go through. Please email inquiry@alanaziz.com instead.' });
  }

  return res.status(200).json({ ok: true });
};
