const VERIFY_TOKEN = process.env.VERIFY_TOKEN || 'shah-diagnostic-123';
const WHATSAPP_TOKEN = process.env.WHATSAPP_TOKEN;
const PHONE_NUMBER_ID = process.env.PHONE_NUMBER_ID || '717523721451230';
const sessions = globalThis.__shahSessions || (globalThis.__shahSessions = {});
const MENU = `Welcome to Shah Diagnostic Centre 🏥\n\nPlease choose an option:\n1️⃣ View Health Packages\n2️⃣ Book a Test\n3️⃣ Talk to Support\n\nReply with 1, 2, or 3`;
const PACKAGES = `Our Health Packages:\n\n🩺 Basic Health Checkup – ₹999\n   CBC, Blood Sugar, Lipid Profile, LFT, KFT\n\n❤️ Full Body Checkup – ₹1,999\n   Basic + Thyroid, Vitamin D, Vitamin B12, HbA1c\n\n👨‍👩‍👧 Family Package – ₹3,499\n   Full Body for 2 adults\n\nReply BOOK to book, or MENU to go back`;
async function sendText(to, body) {
  const res = await fetch(`https://graph.facebook.com/v21.0/${PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body } })
  });
  const data = await res.json().catch(() => ({}));
  console.log('send', res.status, JSON.stringify(data));
}
function replyFor(from, rawText) {
  const text = String(rawText || '').trim().toLowerCase();
  const session = sessions[from] || (sessions[from] = { step: 'menu' });
  if (session.step === 'awaiting_name') {
    session.name = rawText; session.step = 'awaiting_test';
    return `Thanks ${rawText}! Which test/package would you like to book?`;
  }
  if (session.step === 'awaiting_test') {
    session.test = rawText; session.step = 'awaiting_time';
    return `Got it: ${rawText}. What date & time works for you? (e.g. Tomorrow 10 AM)`;
  }
  if (session.step === 'awaiting_time') {
    session.time = rawText; session.step = 'menu';
    const msg = `✅ Booking confirmed!\n\nName: ${session.name}\nTest: ${session.test}\nTime: ${session.time}\n\nOur team will call you to confirm. Reply MENU for options.`;
    delete sessions[from];
    return msg;
  }
  if (['hi','hello','hey','menu','start'].includes(text)) { session.step = 'menu'; return MENU; }
  if (text === '1' || text.includes('package')) return PACKAGES;
  if (text === '2' || text === 'book' || text.includes('book')) { session.step = 'awaiting_name'; return 'Great! Please share your full name to book a test.'; }
  if (text === '3' || text.includes('support')) return 'Our support team will contact you shortly. You can also call us directly. Reply MENU for options.';
  return MENU;
}
module.exports = async (req, res) => {
  if (req.method === 'GET') {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    if (mode === 'subscribe' && token === VERIFY_TOKEN) return res.status(200).send(challenge);
    return res.status(403).send('Forbidden');
  }
  if (req.method === 'POST') {
    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      console.log('webhook', JSON.stringify(body));
      const value = body && body.entry && body.entry[0] && body.entry[0].changes && body.entry[0].changes[0] && body.entry[0].changes[0].value;
      const msg = value && value.messages && value.messages[0];
      if (msg && msg.from) {
        const text = (msg.text && msg.text.body) || '';
        await sendText(msg.from, replyFor(msg.from, text));
      }
    } catch (e) { console.error(e); }
    return res.status(200).send('OK');
  }
  return res.status(405).send('Method Not Allowed');
};
