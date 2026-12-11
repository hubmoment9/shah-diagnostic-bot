// Shah Diagnostic WhatsApp Bot - Meta WhatsApp Cloud API
// Koi extra package nahi chahiye. Node 18+ par chalega: node server.js
const http = require('http');
const fs = require('fs');

const PORT = process.env.PORT || 3000;
const VERIFY_TOKEN = process.env.VERIFY_TOKEN || 'shah-diagnostic-123';
let ACCESS_TOKEN = process.env.WHATSAPP_TOKEN || (fs.existsSync('token.txt') ? fs.readFileSync('token.txt','utf8').trim() : '');
const PHONE_NUMBER_ID = process.env.PHONE_NUMBER_ID || '717523721451230';
const SETUP_KEY = process.env.SETUP_KEY || '';
const PUBLIC_URL = process.env.PUBLIC_URL || '';
const SHEET_WEBHOOK = process.env.SHEET_WEBHOOK || '';    // Google Sheet webhook (optional)

const PACKAGES = {
  '1': { name: 'Basic Health Profile', mrp: 2700, price: 950, tests: 'CBC, LFT, RFT, HbA1c, Sugar Fasting, Thyroid' },
  '2': { name: 'Profile for Mens', mrp: 2850, price: 950, tests: 'CBC, LFT, RFT, Lipid, HbA1c, Sugar Fasting, Urine Routine' },
  '3': { name: 'Profile for Females', mrp: 3800, price: 1600, tests: 'CBC, Thyroid, CA 125, FSH, LH, Prolactin' },
  '4': { name: 'Advance Health Profile', mrp: 5900, price: 2150, tests: 'CBC, LFT, RFT, Ferritin, ESR, CRP, Vitamin D3' },
  '5': { name: 'Basic Arthritis Profile', mrp: 3000, price: 1400, tests: 'PSA Total, ASO, Rheumatoid Factor, ESR, CRP' },
  '6': { name: 'Vitamin & Joint Profile', mrp: 3200, price: 1400, tests: 'Vitamin D3, Vitamin B12, Uric Acid, Calcium, CRP, Rheumatoid Factor' },
  '7': { name: 'Full Body Check-up Profile', mrp: 6500, price: 2500, tests: 'Lipid, Liver, Thyroid, Diabetic, Renal, Vitamin, Iron, CBC, Urinogram, Blood Group + FREE Cancer Screening' },
};

const MENU = `Assalamualaikum! *Shah Diagnostic* me aapka swagat hai. 🏥
Your Health... Our Priority...

Package chunein, number likh kar bhejein:
1️⃣ Basic Health Profile — Rs. 950
2️⃣ Profile for Mens — Rs. 950
3️⃣ Profile for Females — Rs. 1600
4️⃣ Advance Health Profile — Rs. 2150
5️⃣ Basic Arthritis Profile — Rs. 1400
6️⃣ Vitamin & Joint Profile — Rs. 1400
7️⃣ Full Body Check-up — Rs. 2500
8️⃣ Address aur Timing

🏠 Free Home Visit uplabdh hai.
📞 Call: 8652145115`;

const sessions = {}; // number -> {step, pkg, name}

async function sendText(to, body) {
  const res = await fetch(`https://graph.facebook.com/v21.0/${PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body } }),
  });
  if (!res.ok) console.error('Send error:', await res.text());
}

function saveLead(lead) {
  const line = [new Date().toISOString(), lead.number, lead.name, lead.pkg, lead.when, lead.mode].join(',') + '\n';
  fs.appendFileSync('leads.csv', line);
  if (SHEET_WEBHOOK) fetch(SHEET_WEBHOOK, { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(lead) }).catch(()=>{});
}

async function sendImage(to, file, caption) {
  if (!PUBLIC_URL) return;
  const res = await fetch(`https://graph.facebook.com/v21.0/${PHONE_NUMBER_ID}/messages`, {
    method: 'POST', headers: { Authorization: `Bearer ${ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'image', image: { link: `${PUBLIC_URL}/images/${file}`, caption } }),
  });
  if (!res.ok) console.error('Image error:', await res.text());
}
const IMAGES = {'1':'1-basic.jpg','2':'2-mens.png','3':'3-females.jpg','4':'4-advance.jpg','5':'5-arthritis.jpg','6':'6-vitamin.jpg','7':'7-fullbody.jpg'};
async function handle(from, text) {
  const s = sessions[from] || (sessions[from] = { step: 'menu' });
  text = (text || '').trim();

  if (s.step === 'name') { s.name = text; s.step = 'when';
    return sendText(from, `Shukriya ${text} ji. Kis date aur time par test karwana hai? Jaise: Kal subah 9 baje`); }
  if (s.step === 'when') { s.when = text; s.step = 'mode';
    return sendText(from, 'Ghar par sample dein (Home Visit) ya center aayenge?\n1️⃣ Home Visit\n2️⃣ Center'); }
  if (s.step === 'mode') {
    s.mode = text === '1' ? 'Home Visit' : 'Center';
    saveLead({ number: from, name: s.name, pkg: s.pkg, when: s.when, mode: s.mode });
    sessions[from] = { step: 'menu' };
    return sendText(from, `✅ Booking mil gayi hai!\nPackage: ${s.pkg}\nNaam: ${s.name}\nTime: ${s.when}\n${s.mode}\n\nHamari team jald hi call karke confirm karegi.\n— Shah Diagnostic, Sewri\n📞 8652145115`);
  }

  if (PACKAGES[text]) {
    const p = PACKAGES[text]; s.pkg = p.name; s.step = 'name';
    await sendImage(from, IMAGES[text], p.name);
    return sendText(from, `🩺 *${p.name}*\nTests: ${p.tests}\nMRP Rs. ${p.mrp}/- ➜ *Sirf Rs. ${p.price}/-*\n🏠 Free Home Visit\n\nBooking ke liye patient ka poora naam bhejein:`);
  }
  if (text === '8') return sendText(from, '📍 Shah Diagnostic\nShop No. 7, A-Wing, R.A.K. Road, Sewri (W), Mumbai-400 015\n📞 8652145115');
  return sendText(from, MENU);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'GET' && url.pathname === '/webhook') {
    if (url.searchParams.get('hub.verify_token') === VERIFY_TOKEN)
      return res.end(url.searchParams.get('hub.challenge'));
    res.statusCode = 403; return res.end('Forbidden');
  }
  if (req.method === 'POST' && url.pathname === '/webhook') {
    let body = ''; req.on('data', c => body += c);
    req.on('end', async () => {
      res.end('OK');
      try {
        const msg = JSON.parse(body)?.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
        if (msg) await handle(msg.from, msg.text?.body || msg.button?.text || '');
      } catch (e) { console.error(e); }
    });
    return;
  }
  if (req.method === 'GET' && url.pathname.startsWith('/images/')) {
    const f = 'images/' + url.pathname.split('/').pop();
    if (fs.existsSync(f)) { res.setHeader('Content-Type', f.endsWith('.png') ? 'image/png' : 'image/jpeg'); return res.end(fs.readFileSync(f)); }
  }
  if (url.pathname === '/setup' && SETUP_KEY && url.searchParams.get('key') === SETUP_KEY) {
    if (req.method === 'GET') { res.setHeader('Content-Type','text/html'); return res.end('<form method="POST"><textarea name="token" rows="6" cols="80"></textarea><br><button>Save Token</button></form>'); }
    if (req.method === 'POST') { let b=''; req.on('data',c=>b+=c); req.on('end',()=>{ const t=new URLSearchParams(b).get('token')||''; if(t.length>20){ fs.writeFileSync('token.txt',t.trim(),{mode:0o600}); ACCESS_TOKEN=t.trim(); } res.end('Saved'); }); return; }
  }
  res.end('Shah Diagnostic Bot chal raha hai');
});
server.listen(PORT, () => console.log('Bot server port', PORT, 'par chal raha hai'));
