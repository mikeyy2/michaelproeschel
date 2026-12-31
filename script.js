const root = document.documentElement;
const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- Background: blend each section's --tone as you scroll ---------- */
const sections = [...document.querySelectorAll("[data-tone]")];
let tones = [];

const readTones = () => {
  tones = sections.map((s) => {
    const hex = getComputedStyle(s).getPropertyValue("--tone").trim();
    return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  });
};

function paint() {
  const line = innerHeight / 2;
  // The section under the middle of the screen, blending near its lower edge
  let i = sections.findIndex((s) => s.getBoundingClientRect().bottom > line);
  if (i < 0) i = sections.length - 1;
  const band = innerHeight * 0.25;
  const { top, bottom } = sections[i].getBoundingClientRect();
  let from = tones[i], to = from, t = 0;
  if (i < sections.length - 1 && bottom - line < band) {
    to = tones[i + 1];
    t = 0.5 - (bottom - line) / band / 2;
  } else if (i > 0 && line - top < band) {
    to = tones[i - 1];
    t = 0.5 - (line - top) / band / 2;
  }
  const rgb = from.map((c, k) => Math.round(c + (to[k] - c) * t));
  root.style.setProperty("--bg", `rgb(${rgb})`);
  $("theme-color").content = `rgb(${rgb})`; // tints the phone's status bar to match
}

let queued = false;
const queuePaint = () => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; paint(); });
};
addEventListener("scroll", queuePaint, { passive: true });
addEventListener("resize", queuePaint);

/* ---------- Theme toggle ---------- */
const themeBtn = $("theme-toggle");
let themeTimer;
themeBtn.addEventListener("click", () => {
  // .theming turns on the color fade only while switching, so scrolling stays instant
  root.classList.add("theming");
  root.offsetWidth;
  clearTimeout(themeTimer);
  themeTimer = setTimeout(() => root.classList.remove("theming"), 900);
  root.dataset.mode = root.dataset.mode === "light" ? "dark" : "light";
  try { localStorage.setItem("mode", root.dataset.mode); } catch (e) {}
  readTones();
  paint();
});
readTones();
paint();

/* ---------- Intro: scrolling stays locked until this finishes ---------- */
const blockTouch = (e) => e.preventDefault(); // iOS Safari can ignore overflow: hidden

async function playIntro() {
  const name = $("typewriter");
  const bio = $("bio");
  const type = async (text) => {
    for (const ch of text) { name.textContent += ch; await wait(72); }
  };

  name.textContent = "";
  await wait(300);
  await type("Hi, I'm Mikey");
  await wait(700);
  for (let i = 0; i < 5; i++) { name.textContent = name.textContent.slice(0, -1); await wait(45); }
  await wait(180);
  await type("Michael Proeschel");

  // Fake pointer right-clicks and pastes the bio
  const ptr = document.createElement("div");
  ptr.id = "fake-ptr";
  ptr.innerHTML = `<svg viewBox="-1 -1 15 23" width="19" height="29"><path d="M0 0V18L4 13L6.5 20L9 19L6.5 12H12Z" fill="#fff" stroke="#1a1a1a" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
  const menu = document.createElement("div");
  menu.className = "fake-ctx";
  menu.innerHTML = `<div class="dim">Undo <b>⌘Z</b></div><hr><div class="dim">Cut <b>⌘X</b></div><div class="dim">Copy <b>⌘C</b></div><div id="paste">Paste <b>⌘V</b></div><hr><div class="dim">Select All <b>⌘A</b></div>`;
  menu.setAttribute("aria-hidden", "true");
  document.body.append(ptr, menu);

  const moveTo = (x, y) => { ptr.style.left = x + "px"; ptr.style.top = y + "px"; };
  const click = async () => { ptr.classList.add("click"); await wait(90); ptr.classList.remove("click"); };
  const box = bio.getBoundingClientRect();
  const x = box.left + 18, y = box.top + 10;

  moveTo(innerWidth * 0.72, y - 40);
  await wait(350);
  ptr.style.opacity = 1;
  await wait(80);
  moveTo(x, y);
  await wait(620);
  await click();
  menu.style.left = x + 6 + "px";
  menu.style.top = y + 8 + "px";
  menu.classList.add("open");
  await wait(480);
  const paste = $("paste").getBoundingClientRect();
  moveTo(paste.left + 60, paste.top + 8);
  await wait(480);
  $("paste").classList.add("hi");
  await wait(260);
  await click();
  menu.classList.remove("open");
  await wait(140);
  bio.classList.add("pasted");
  ptr.style.opacity = 0;
  await wait(400);
  ptr.remove();
  menu.remove();
}

if (root.classList.contains("intro")) {
  history.scrollRestoration = "manual";
  scrollTo(0, 0);
  addEventListener("touchmove", blockTouch, { passive: false });
  playIntro().catch(console.error).finally(() => {
    $("typewriter").textContent = "Hi, I'm Michael Proeschel";
    removeEventListener("touchmove", blockTouch);
    root.classList.remove("intro");
  });
}

/* ---------- StockSight: trace the line with the pointer ---------- */
const svg = $("stock-svg");
const cross = $("stock-cross");
const pts = [...$("stock-line").points];
svg.addEventListener("pointermove", (e) => {
  const r = svg.getBoundingClientRect();
  const x = Math.max(0, Math.min(420, ((e.clientX - r.left) / r.width) * 520));
  const k = Math.max(1, pts.findIndex((p) => p.x >= x));
  const a = pts[k - 1], b = pts[k];
  const y = a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
  cross.querySelector("line").setAttribute("transform", `translate(${x})`);
  cross.querySelector("circle").setAttribute("transform", `translate(${x} ${y})`);
  cross.style.opacity = 1;
});
svg.addEventListener("pointerleave", () => { cross.style.opacity = 0; });

/* ---------- Ryder: draws himself when he scrolls into view ---------- */
const ryder = $("ryder");

// The tail bends instead of rotating: points where it meets the body stay put,
// and points swing further the closer they are to the tip.
const tail = ryder.querySelector(".tail path");
const tailShape = tail.getAttribute("d");
const bendTail = (angle) => {
  const bx = 402, by = 177; // middle of the tail's base
  tail.setAttribute("d", tailShape.replace(/(-?[\d.]+)[ ,](-?[\d.]+)/g, (_, px, py) => {
    const x = px - bx, y = py - by;
    const reach = Math.max(0, Math.min(1, (px - 409) / 90));
    const a = angle * reach ** 1.2;
    return `${(bx + x * Math.cos(a) - y * Math.sin(a)).toFixed(2)} ${(by + x * Math.sin(a) + y * Math.cos(a)).toFixed(2)}`;
  }));
};

let wagUntil = 0, wagging = false;
const wag = () => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  wagUntil = performance.now() + 1500; // clicking again keeps the same wag going
  if (wagging) return;
  wagging = true;
  let last = performance.now(), phase = 0, power = 0;
  const step = (now) => {
    const dt = Math.min(50, Math.max(0, now - last)) / 1000;
    last = now;
    phase += dt * 15;
    // Ease in to full swing, then settle back to rest
    power += ((now < wagUntil ? 1 : 0) - power) * (1 - Math.exp(-dt * 5));
    if (now > wagUntil && power < 0.01) {
      tail.setAttribute("d", tailShape);
      wagging = false;
      return;
    }
    bendTail(Math.sin(phase) * power * 0.3);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
};
ryder.querySelector("button").addEventListener("click", wag);

if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const dog = [...ryder.querySelectorAll(".dog .ink")];
  const words = [...ryder.querySelectorAll(".says .ink")];
  const lines = [...dog, ...words];
  ryder.classList.add("waiting");
  const paws = [...ryder.querySelectorAll(".paw")];
  const dogStart = ryder.querySelector(".dog-word .ink");
  [...lines, ...paws].forEach((l) => { l.style.opacity = 0; });

  // Each paw presses down in turn, at walking pace, while "dog" is written
  const walk = () => paws.forEach((paw, i) => {
    paw.animate(
      [
        { opacity: 0, transform: "scale(1.3)" },
        { opacity: 1, transform: "scale(0.94)", offset: 0.55 },
        { opacity: 1, transform: "scale(1)" },
      ],
      { duration: 380, delay: i * 210, easing: "ease-out", fill: "both" }
    );
  });

  const draw = async (strokes, pace, lift) => {
    for (const line of strokes) {
      if (line === dogStart) walk();
      const len = line.getTotalLength();
      line.style.opacity = 1;
      await line.animate(
        { strokeDasharray: [`0 ${len}`, `${len} ${len}`] },
        { duration: Math.max(40, len * pace * (line.closest(".dog-word, .dog-word + g, .dog-word + g + g") ? 1.5 : 1)), easing: "ease-in-out" }
      ).finished;
      await wait(lift); // lifting the pen
    }
  };

  new IntersectionObserver(async (entries, io) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    await draw(dog, 1.15, 45);
    wag();
    await draw(words, 0.8, 25);
    ryder.classList.remove("waiting");
  }, { threshold: 0.5 }).observe(ryder.querySelector("svg"));
}

$("year").textContent = new Date().getFullYear();
