const API = "https://poidh.xyz";
const YEAR = 2026;
const BOUNTY = "https://poidh.xyz/base/bounty/1592";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const short = (address) => (address ? `${address.slice(0, 6)}…${address.slice(-4)}` : "");
const isYear = (ts) => {
  const n = Number(ts);
  return Boolean(n) && new Date(n * 1000).getUTCFullYear() === YEAR;
};

async function getJSON(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  return response.json();
}

async function resolveAddress(input) {
  const value = input.trim();
  if (/^0x[a-fA-F0-9]{40}$/.test(value)) return value;
  if (!value.includes(".")) throw new Error("Enter a wallet address or an ENS name.");
  const response = await fetch(`https://api.ensideas.com/ens/resolve/${encodeURIComponent(value)}`);
  if (!response.ok) throw new Error("Couldn't resolve that ENS name.");
  const data = await response.json();
  if (!data.address) throw new Error("That ENS name has no address.");
  return data.address;
}

async function buildWrap(address) {
  const data = await getJSON(`${API}/account/${address}/data`);
  const bounties = (data.bounties || []).filter((b) => isYear(b.createdAt));
  const claims = (data.claims || []).filter((c) => isYear(c.createdAt));

  const created = bounties.filter((b) => b.relationship?.createdByProfile).length;
  const funded = bounties.filter((b) => b.relationship?.fundedByProfile).length;
  const paid = bounties.reduce(
    (sum, b) => (b.relationship?.fundedByProfile ? sum + Number(b.relationship.contributionAmountFormatted || 0) : sum),
    0,
  );

  const wonClaims = claims.filter((c) => c.claimStatus === "won");
  const amounts = await Promise.all(
    wonClaims.slice(0, 20).map(async (claim) => {
      if (!claim.bounty?.dataUrl) return 0;
      try {
        const bounty = await getJSON(claim.bounty.dataUrl);
        return bounty.amount ? Number(bounty.amount) / 1e18 : Number(bounty.amountFormatted || 0);
      } catch {
        return 0;
      }
    }),
  );
  const earned = amounts.reduce((a, b) => a + b, 0);

  const months = new Array(12).fill(0);
  [...bounties, ...claims].forEach((item) => {
    const date = new Date(Number(item.createdAt) * 1000);
    if (date.getUTCFullYear() === YEAR) months[date.getUTCMonth()] += 1;
  });
  const peak = Math.max(...months);
  const busiest = peak > 0 ? months.indexOf(peak) : -1;

  const moments = [
    ...bounties
      .filter((b) => b.relationship?.createdByProfile)
      .map((b) => ({ kind: "bounty", title: b.title, url: b.url, ts: Number(b.createdAt) })),
    ...claims.map((c) => ({
      kind: c.claimStatus === "won" ? "win" : "claim",
      title: c.title || c.bounty?.title || "Claim",
      url: c.bounty?.url || `${API}/account/${address}`,
      ts: Number(c.createdAt),
    })),
  ]
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 6);

  return { data, created, funded, paid, earned, claims: claims.length, won: wonClaims.length, months, peak, busiest, moments };
}

function render(address, wrap) {
  const root = $("#result");
  const profile = wrap.data.profile || {};
  const name = profile.name || profile.farcasterHandle || short(address);
  const avatar = profile.pfpUrl
    ? `<img class="avatar" src="${esc(profile.pfpUrl)}" alt="" loading="lazy" onerror="this.remove()">`
    : `<div class="avatar"></div>`;

  const highlight = wrap.peak > 0
    ? `Your busiest month was <span>${MONTHS[wrap.busiest]}</span> — ${wrap.peak} move${wrap.peak === 1 ? "" : "s"}.`
    : `No poidh activity in ${YEAR} — yet. Pics or it didn't happen.`;

  const moments = wrap.moments.length
    ? `<div class="moments">
        <h2>Moments that stood out</h2>
        ${wrap.moments.map((m) => `
          <a class="moment" href="${esc(m.url)}" target="_blank" rel="noopener">
            <span class="moment-kind ${m.kind}">${m.kind === "win" ? "won" : m.kind}</span>
            <span class="moment-title">${esc(m.title)}</span>
            <span class="moment-when">${new Date(m.ts * 1000).toLocaleDateString("en", { month: "short", day: "numeric" })}</span>
          </a>`).join("")}
      </div>`
    : "";

  root.innerHTML = `
    <div class="card">
      <div class="who">
        ${avatar}
        <div>
          <p class="name">${esc(name)}</p>
          <div class="addr">${esc(address)}</div>
        </div>
      </div>

      <div class="stats">
        <div class="stat hi"><b>${wrap.created}</b><span>bounties posted</span></div>
        <div class="stat"><b>${wrap.funded}</b><span>bounties backed</span></div>
        <div class="stat"><b>${wrap.claims}</b><span>claims submitted</span></div>
        <div class="stat pink"><b>${wrap.won}</b><span>claims won</span></div>
        <div class="stat"><b>${wrap.paid.toFixed(4)}</b><span>ETH in</span></div>
        <div class="stat"><b>${wrap.earned.toFixed(4)}</b><span>ETH earned</span></div>
      </div>

      <p class="highlight">${highlight}</p>

      <div class="actions">
        <button id="download" type="button">Download share card</button>
        <button id="share" class="ghost" type="button">Share</button>
        <button id="copy" class="ghost" type="button">Copy link</button>
      </div>

      ${moments}
    </div>`;

  root.hidden = false;
  $("#download").addEventListener("click", () => downloadCard(address, wrap));
  $("#share").addEventListener("click", () => shareCard(address, wrap));
  $("#copy").addEventListener("click", () => copyLink(address));
}

function drawCard(address, wrap) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext("2d");

  const bg = ctx.createLinearGradient(0, 0, 1200, 630);
  bg.addColorStop(0, "#0b0b0b");
  bg.addColorStop(1, "#18210b");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1200, 630);

  ctx.fillStyle = "#c9ff4d";
  ctx.beginPath();
  ctx.arc(1130, -30, 230, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ff5ca8";
  ctx.beginPath();
  ctx.arc(-30, 690, 210, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#f4efe4";
  ctx.font = "800 26px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText("PICS OR IT DIDN'T HAPPEN", 64, 82);

  ctx.font = "900 96px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText("poidh Wrapped", 60, 190);

  ctx.fillStyle = "#c9ff4d";
  ctx.font = "900 96px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText(String(YEAR), 60, 288);

  ctx.fillStyle = "#f4efe4";
  ctx.font = "700 30px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText(address, 64, 336);

  const stats = [
    ["POSTED", wrap.created],
    ["BACKED", wrap.funded],
    ["CLAIMS", wrap.claims],
    ["WINS", wrap.won],
    ["ETH IN", wrap.paid.toFixed(3)],
    ["ETH OUT", wrap.earned.toFixed(3)],
  ];

  stats.forEach(([label, value], index) => {
    const col = index % 3;
    const row = Math.floor(index / 3);
    const x = 64 + col * 380;
    const y = 410 + row * 104;
    ctx.fillStyle = index === 3 ? "#ff5ca8" : "#c9ff4d";
    ctx.font = "900 52px ui-sans-serif, system-ui, sans-serif";
    ctx.fillText(String(value), x, y);
    ctx.fillStyle = "#b9b4a8";
    ctx.font = "800 18px ui-sans-serif, system-ui, sans-serif";
    ctx.fillText(label, x, y + 24);
  });

  ctx.fillStyle = "#77736a";
  ctx.font = "600 18px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText("poidh.xyz/base/bounty/1592", 64, 606);

  return canvas;
}

async function downloadCard(address, wrap) {
  const canvas = drawCard(address, wrap);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `poidh-wrapped-2026-${address.slice(0, 6)}.png`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

async function shareCard(address, wrap) {
  const canvas = drawCard(address, wrap);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  const file = new File([blob], "poidh-wrapped-2026.png", { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: "poidh Wrapped 2026", text: "My year on poidh." });
  } else {
    await downloadCard(address, wrap);
  }
}

async function copyLink(address) {
  const url = `${location.origin}${location.pathname}?address=${address}`;
  try {
    await navigator.clipboard.writeText(url);
    $("#status").textContent = "Link copied.";
  } catch {
    $("#status").textContent = url;
  }
}

async function run(input) {
  const status = $("#status");
  status.className = "status";
  status.textContent = "Reading the chain…";
  $("#result").hidden = true;
  try {
    const address = await resolveAddress(input);
    const wrap = await buildWrap(address);
    render(address, wrap);
    status.textContent = "";
    history.replaceState(null, "", `?address=${address}`);
  } catch (error) {
    status.className = "status error";
    status.textContent = error.message || "Something went wrong.";
  }
}

$("#lookup").addEventListener("submit", (event) => {
  event.preventDefault();
  const value = $("#who").value.trim();
  if (value) run(value);
});

document.querySelectorAll(".chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    $("#who").value = chip.dataset.address;
    run(chip.dataset.address);
  });
});

const preset = new URLSearchParams(location.search).get("address");
if (preset) {
  $("#who").value = preset;
  run(preset);
}
