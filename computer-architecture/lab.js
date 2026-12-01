"use strict";

const byId = (id) => document.getElementById(id);
const hex = (value) => "0x" + value.toString(16).toUpperCase().padStart(2, "0");

function report(id, message, error = false) {
  const status = byId(id + "-status");
  status.textContent = message;
  status.dataset.error = String(error);
}

function table(parent, caption, headings, rows) {
  const viewport = document.createElement("div");
  viewport.className = "table-wrap";
  viewport.tabIndex = 0;
  viewport.setAttribute("role", "region");
  viewport.setAttribute("aria-label", caption);
  const data = document.createElement("table");
  data.className = "trace";
  data.createCaption().textContent = caption;
  const header = data.createTHead().insertRow();
  for (const heading of headings) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = heading;
    header.append(cell);
  }
  const body = data.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    const label = document.createElement("th");
    label.scope = "row";
    label.textContent = values[0];
    row.append(label);
    for (const value of values.slice(1)) {
      const cell = row.insertCell();
      cell.textContent = value;
      if (value === "IF*" || value === "ID*") cell.className = "held";
    }
  }
  viewport.append(data);
  parent.append(viewport);
}

function experiment(id, run) {
  byId(id + "-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = new FormData(event.currentTarget);
    const output = byId(id + "-output");
    output.replaceChildren();
    try {
      report(id, run(input, output));
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      report(id, error.message, true);
    }
  });
}

function operand(text, width, label) {
  const cleaned = text.trim();
  const maximum = 2 ** width - 1;
  const minimum = -(2 ** (width - 1));
  const value = /^(?:-?\d+|0x[0-9a-f]+|0b[01]+)$/i.test(cleaned) ? Number(cleaned) : NaN;
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new RangeError(`Operand ${label} must be a value within the selected width (${minimum} to ${maximum}).`);
  }
  return value & maximum;
}

experiment("alu", (input, output) => {
  const width = Number(input.get("width"));
  const mask = 2 ** width - 1;
  const signBit = 2 ** (width - 1);
  const signed = (value) => value >= signBit ? value - mask - 1 : value;
  const bits = (value) => value.toString(2).padStart(width, "0");
  const a = operand(input.get("left"), width, "A");
  const b = operand(input.get("right"), width, "B");
  const operation = input.get("operation");
  let result;
  let carry = "—";
  let overflow = "—";
  if (operation === "ADD" || operation === "SUB") {
    const subtract = operation === "SUB";
    const exact = subtract ? signed(a) - signed(b) : signed(a) + signed(b);
    const raw = subtract ? a - b : a + b;
    carry = Number(subtract ? raw >= 0 : raw > mask);
    overflow = Number(exact < -signBit || exact >= signBit);
    result = raw & mask;
  } else {
    const logic = { AND: a & b, OR: a | b, XOR: a ^ b };
    result = logic[operation];
  }
  const negative = Number(signed(result) < 0);
  const zero = Number(result === 0);
  table(output, "Operand and result representations", ["Value", "Binary", "Unsigned", "Signed"], [
    ["A", bits(a), a, signed(a)],
    ["B", bits(b), b, signed(b)],
    ["Result", bits(result), result, signed(result)]
  ]);
  const flags = carry === "—" ? "C and V are undefined in this logical-operation model." : `C = ${carry}, V = ${overflow}.`;
  return `Stored result ${bits(result)}. N = ${negative}, Z = ${zero}. ${flags}`;
});

const fetchProgram = ["LOAD", "ADD", "STORE"];
const fetchStep = byId("clock-step");
const fetchEnable = byId("clock-enable");
const fetchPhases = [
  ["Request address", "The next enabled edge copies the PC to the memory address register."],
  ["Read memory", "The next enabled edge copies the addressed instruction to the memory data register."],
  ["Latch instruction", "The next enabled edge latches the instruction and advances the PC by four bytes."]
];
let fetch;

function showFetch(message) {
  const output = byId("fetch-output");
  output.replaceChildren();
  const finished = fetch.pc === fetchProgram.length * 4;
  fetchStep.disabled = finished;
  report("fetch", finished ? "Fetch complete. Reset to repeat the sequence." : `${message} ${fetchPhases[fetch.phase][1]}`);
  const caption = fetch.edge > 11 ? "Register values after each edge (most recent 12 rows)" : "Register values after each edge";
  table(output, caption, ["Edge", "Action", "PC", "MAR", "MDR", "IR"], fetch.trace);
}

function resetFetch() {
  fetch = { phase: 0, pc: 0, address: null, data: "—", instruction: "—", edge: 0, trace: [["0", "Initial state", hex(0), "—", "—", "—"]] };
  fetchEnable.checked = true;
  showFetch("Ready.");
}

fetchStep.addEventListener("click", () => {
  let action = "Registers held";
  if (fetchEnable.checked) {
    action = fetchPhases[fetch.phase][0];
    switch (fetch.phase) {
      case 0:
        fetch.address = fetch.pc;
        break;
      case 1:
        fetch.data = fetchProgram[fetch.address / 4];
        break;
      case 2:
        fetch.instruction = fetch.data;
        fetch.pc += 4;
        break;
    }
    fetch.phase = (fetch.phase + 1) % fetchPhases.length;
  }
  fetch.edge++;
  fetch.trace.push([
    fetch.edge, action, hex(fetch.pc), fetch.address === null ? "—" : hex(fetch.address),
    fetch.data, fetch.instruction
  ]);
  if (fetch.trace.length > 12) fetch.trace.shift();
  showFetch(`Edge ${fetch.edge}. ${action}.`);
});

byId("clock-reset").addEventListener("click", () => {
  resetFetch();
  fetchStep.focus();
});
resetFetch();

experiment("pipeline", (input, output) => {
  const load = "LOAD R1, [X]";
  const add = "ADD R2, R1, R3";
  const xor = "XOR R4, R5, R6";
  const dependent = input.get("ordering") === "dependent";
  const stages = ["IF", "ID", "EX", "MEM", "WB"];
  const cycles = dependent ? 8 : 7;
  const sequence = dependent
    ? [[load, 0, stages], [add, 1, ["IF", "ID", "ID*", "EX", "MEM", "WB"]], [xor, 2, ["IF", "IF*", "ID", "EX", "MEM", "WB"]]]
    : [[load, 0, stages], [xor, 1, stages], [add, 2, stages]];
  const headings = Array.from({ length: cycles }, (_, index) => index + 1);
  const rows = sequence.map(([instruction, offset, trace]) => {
    const cells = Array(cycles).fill("—");
    cells.splice(offset, trace.length, ...trace);
    return [instruction, ...cells];
  });
  table(output, "Cycles by pipeline stage", ["Instruction", ...headings], rows);
  return `${cycles} cycles for three instructions. CPI = ${(cycles / 3).toFixed(2)}. ${dependent ? "One load-use stall." : "Zero stalls."}`;
});

function references(text, format, max, description) {
  const trimmed = text.trim();
  if (!trimmed || /^,|,$|,\s*,/.test(trimmed)) {
    throw new RangeError(`Enter one to 32 ${description} separated by spaces or commas.`);
  }
  const parts = trimmed.split(/[\s,]+/);
  if (parts.length > 32 || parts.some((part) => !format.test(part) || Number(part) > max)) {
    throw new RangeError(`Enter one to 32 ${description} with values from 0 to ${max}, using the indicated format.`);
  }
  return parts.map(Number);
}

experiment("cache", (input, output) => {
  const lines = Number(input.get("lines"));
  const bytes = Number(input.get("block"));
  const addresses = references(input.get("addresses"), /^(?:0x[0-9a-f]+|\d+)$/i, 255, "byte addresses");
  const tags = Array(lines).fill(null);
  let hits = 0;
  const rows = addresses.map((address, index) => {
    const block = Math.floor(address / bytes);
    const offset = address % bytes;
    const line = block % lines;
    const tag = Math.floor(block / lines);
    const previous = tags[line];
    const hit = tag === previous;
    hits += Number(hit);
    tags[line] = tag;
    return [index + 1, hex(address), tag, line, offset, previous ?? "—", hit ? "Hit" : "Miss"];
  });
  table(output, "Cache access trace (tag, index and offset in decimal)", [
    "Access", "Address", "Tag", "Index", "Byte offset", "Previous tag at index", "Outcome"
  ], rows);
  const misses = addresses.length - hits;
  return `${hits} of ${addresses.length} accesses hit, ${misses} missed. Hit rate ${(100 * hits / addresses.length).toFixed(1)}%.`;
});

function schedule(processes, quantum) {
  const pending = processes.map((process) => ({ ...process, remaining: process.burst }));
  pending.sort((a, b) => a.arrival - b.arrival || a.id - b.id);
  const ready = [];
  const timeline = [];
  let time = 0;
  let next = 0;

  function admit() {
    while (next < pending.length && pending[next].arrival <= time) ready.push(pending[next++]);
  }

  while (next < pending.length || ready.length) {
    admit();
    if (!ready.length) {
      const arrival = pending[next].arrival;
      timeline.push({ process: "Idle", start: time, end: arrival });
      time = arrival;
      admit();
    }
    const process = ready.shift();
    process.firstRun ??= time;
    const length = Math.min(quantum, process.remaining);
    timeline.push({ process: `P${process.id}`, start: time, end: time + length });
    time += length;
    process.remaining -= length;
    admit();
    if (process.remaining > 0) ready.push(process);
    else process.completion = time;
  }
  pending.sort((a, b) => a.id - b.id);
  const results = pending.map((process) => [
    `P${process.id}`, process.firstRun, process.completion,
    process.firstRun - process.arrival, process.completion - process.arrival
  ]);
  const mean = (column) => (results.reduce((total, row) => total + row[column], 0) / results.length).toFixed(2);
  return { timeline, results, response: mean(3), turnaround: mean(4) };
}

function showSchedule(output, label, result) {
  const title = document.createElement("h3");
  title.textContent = label;
  const viewport = document.createElement("div");
  viewport.className = "table-wrap";
  viewport.tabIndex = 0;
  viewport.setAttribute("role", "region");
  viewport.setAttribute("aria-label", `${label} timeline`);
  const timeline = document.createElement("ol");
  timeline.className = "timeline";
  timeline.setAttribute("aria-label", `${label} execution order in ticks`);
  for (const segment of result.timeline) {
    const item = document.createElement("li");
    item.className = `slice ${segment.process.toLowerCase()}`;
    item.style.setProperty("--duration", segment.end - segment.start);
    const process = document.createElement("strong");
    process.textContent = segment.process;
    const times = document.createElement("span");
    times.textContent = `${segment.start}–${segment.end}`;
    item.append(process, " ", times);
    timeline.append(item);
  }
  viewport.append(timeline);
  output.append(title, viewport);
  table(output, `${label} process times (ticks)`, ["Process", "First execution", "Completion", "Response", "Turnaround"], result.results);
}

experiment("schedule", (input, output) => {
  const processes = [1, 2, 3].map((id) => ({
    id, arrival: Number(input.get("arrival" + id)), burst: Number(input.get("burst" + id))
  }));
  const quantum = Number(input.get("quantum"));
  const fcfs = schedule(processes, Infinity);
  const rr = schedule(processes, quantum);
  showSchedule(output, "FCFS", fcfs);
  showSchedule(output, "Round robin", rr);
  return `Mean response time in ticks. FCFS ${fcfs.response}, RR ${rr.response}. Mean turnaround time in ticks. FCFS ${fcfs.turnaround}, RR ${rr.turnaround}.`;
});

experiment("paging", (input, output) => {
  const pages = references(input.get("pages"), /^\d+$/, 99, "page numbers");
  const count = Number(input.get("frames"));
  const policy = input.get("policy");
  const frames = Array(count).fill(null);
  const stamps = Array(count).fill(0);
  let faults = 0;
  const rows = pages.map((page, step) => {
    let frame = frames.indexOf(page);
    let evicted = "—";
    const hit = frame !== -1;
    if (!hit) {
      faults++;
      frame = frames.indexOf(null);
      if (frame === -1) frame = stamps.indexOf(Math.min(...stamps));
      evicted = frames[frame] ?? "—";
      frames[frame] = page;
    }
    if (!hit || policy === "LRU") stamps[frame] = step;
    return [step + 1, page, hit ? "Hit" : "Fault", evicted, ...frames.map((value) => value ?? "—")];
  });
  const labels = frames.map((_, index) => `Frame ${index + 1}`);
  table(output, `${policy} reference trace`, ["Step", "Page", "Outcome", "Evicted page", ...labels], rows);
  return `${policy} produces ${faults} page faults in ${pages.length} references. Hits ${pages.length - faults}.`;
});
